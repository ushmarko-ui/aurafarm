import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Image, StyleSheet, PanResponder, Platform, Modal, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useTheme } from './theme';
import { catById, computeAura, formatDate } from './data';
import { t } from './i18n';
import { Glass } from './components';

// Carte qu'on déplace et qu'on zoome comme Google Maps : fond OpenStreetMap (assombri sur le web),
// glisser pour se déplacer, pincer / molette / double-tap pour zoomer. Aucune dépendance native.

const TILE = 256;
const MINZ = 1;
const MAXZ = 18;
const WEB = Platform.OS === 'web';
const tileUrl = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
// fond clair d'OpenStreetMap passé en sombre pour coller au thème
const DARK = WEB ? { filter: 'invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.5)' } : null;

// position GPS -> coordonnées « monde » entre 0 et 1 (projection Web Mercator, celle des cartes en ligne)
function toWorld({ lat, lng }) {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}
const clampZ = (z) => Math.max(MINZ, Math.min(MAXZ, z));
const wrap01 = (x) => ((x % 1) + 1) % 1;
const wrapHalf = (d) => d - Math.round(d); // écart horizontal le plus court, la carte faisant le tour du monde

function clampCam({ x, y, z }, h) {
  const zz = clampZ(z);
  const half = h / 2 / (TILE * 2 ** zz);
  return { x: wrap01(x), y: half >= 0.5 ? 0.5 : Math.max(half, Math.min(1 - half, y)), z: zz };
}

// cadrage qui montre tous les points
function fitCam(pts, w, h) {
  if (!pts.length) return clampCam({ x: 0.53, y: 0.4, z: Math.log2(Math.max(w, 1) / TILE) }, h);
  const ref = pts[0][0];
  const xs = pts.map((p) => ref + wrapHalf(p[0] - ref));
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.min((w - 90) / Math.max((x1 - x0) * TILE, 1e-9), (h - 90) / Math.max((y1 - y0) * TILE, 1e-9));
  return clampCam({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(12, Math.log2(span)) }, h);
}

// zoome de dz en gardant immobile le point de l'écran (mx, my)
function zoomAt(cam, dz, mx, my, w, h) {
  const s0 = TILE * 2 ** cam.z;
  const z = clampZ(cam.z + dz);
  const s1 = TILE * 2 ** z;
  const wx = cam.x + (mx - w / 2) / s0;
  const wy = cam.y + (my - h / 2) / s0;
  return clampCam({ x: wx - (mx - w / 2) / s1, y: wy - (my - h / 2) / s1, z }, h);
}

const ease = (k) => 1 - (1 - k) ** 3;

function Tiles({ cam, w, h, level }) {
  const tz = Math.max(0, Math.min(MAXZ, level));
  const n = 2 ** tz;
  const ts = TILE * 2 ** (cam.z - tz);
  const cx = cam.x * n;
  const cy = cam.y * n;
  const left = cx - w / 2 / ts;
  const top = cy - h / 2 / ts;
  const out = [];
  for (let tx = Math.floor(left); tx <= Math.floor(cx + w / 2 / ts); tx++) {
    for (let ty = Math.max(0, Math.floor(top)); ty <= Math.min(n - 1, Math.floor(cy + h / 2 / ts)); ty++) {
      const x = ((tx % n) + n) % n;
      out.push(
        <Image
          key={`${tz}/${tx}/${ty}`}
          source={{ uri: tileUrl(tz, x, ty) }}
          fadeDuration={0}
          style={{ position: 'absolute', left: Math.floor((tx - left) * ts), top: Math.floor((ty - top) * ts), width: Math.ceil(ts) + 1, height: Math.ceil(ts) + 1 }}
        />
      );
    }
  }
  return out;
}

// regroupe les exploits qui se chevauchent à l'écran
function clusters(located, cam, w, h) {
  const size = TILE * 2 ** cam.z;
  const groups = [];
  for (const p of located) {
    const sx = wrapHalf(p.w[0] - cam.x) * size + w / 2;
    const sy = (p.w[1] - cam.y) * size + h / 2;
    if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
    const g = groups.find((q) => Math.hypot(q.sx - sx, q.sy - sy) < 34);
    if (g) g.posts.push(p);
    else groups.push({ sx, sy, posts: [p] });
  }
  return groups;
}

// preview : carte figée dans le profil, un tap l'ouvre en plein écran (où l'on navigue)
function MapCanvas({ located, selected, onSelect, height, onExpand, expanded, onClose, topInset = 0, preview = false }) {
  const { C } = useTheme();
  const [w, setW] = useState(0);
  const [cam, setCamState] = useState(null);
  const camRef = useRef(null);
  const size = useRef({ w: 0, h: height });
  const anim = useRef(null);
  const touched = useRef(false);
  const overlay = useRef(null);
  const g = useRef({}).current;
  size.current = { w, h: height };

  const setCam = useCallback((c) => {
    camRef.current = c;
    setCamState(c);
  }, []);
  const stop = () => anim.current && cancelAnimationFrame(anim.current);

  const animateTo = useCallback((target) => {
    stop();
    const from = camRef.current;
    if (!from) return setCam(target);
    const dx = wrapHalf(target.x - from.x);
    const t0 = Date.now();
    const step = () => {
      const k = ease(Math.min(1, (Date.now() - t0) / 320));
      setCam(clampCam({ x: from.x + dx * k, y: from.y + (target.y - from.y) * k, z: from.z + (target.z - from.z) * k }, size.current.h));
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [setCam]);

  const pts = useMemo(() => located.map((p) => p.w), [located]);
  const fit = useCallback(() => animateTo(fitCam(pts, size.current.w, size.current.h)), [pts, animateTo]);

  // premier cadrage (et quand les exploits changent, tant qu'on n'a pas touché la carte)
  useEffect(() => {
    if (w && (!camRef.current || !touched.current)) setCam(fitCam(pts, w, height));
  }, [w, height, pts, setCam]);
  useEffect(() => stop, []);

  const zoomBy = (dz) => {
    touched.current = true;
    const c = camRef.current;
    if (c) animateTo(zoomAt(c, dz, size.current.w / 2, size.current.h / 2, size.current.w, size.current.h));
  };

  const responder = useMemo(() => {
    const pos = (touch) => [touch.locationX, touch.locationY];
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: (e, gs) => Math.abs(gs.dx) + Math.abs(gs.dy) > 6 || (e.nativeEvent.touches || []).length > 1,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (e, gs) => {
        stop();
        touched.current = true;
        g.last = [gs.x0, gs.y0];
        g.pinch = null;
        g.moved = false;
        g.t0 = Date.now();
        g.tap = pos(e.nativeEvent);
      },
      onPanResponderMove: (e, gs) => {
        const c = camRef.current;
        if (!c) return;
        const { w: W, h: H } = size.current;
        const touches = e.nativeEvent.touches || [];
        if (touches.length >= 2) {
          const [a, b] = [pos(touches[0]), pos(touches[1])];
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          if (!g.pinch) g.pinch = { d, m, cam: c };
          const p = g.pinch;
          const s0 = TILE * 2 ** p.cam.z;
          const z = clampZ(p.cam.z + Math.log2(d / p.d));
          const s1 = TILE * 2 ** z;
          const wx = p.cam.x + (p.m[0] - W / 2) / s0;
          const wy = p.cam.y + (p.m[1] - H / 2) / s0;
          setCam(clampCam({ x: wx - (m[0] - W / 2) / s1, y: wy - (m[1] - H / 2) / s1, z }, H));
          g.moved = true;
          g.last = null;
          return;
        }
        g.pinch = null;
        if (!g.last) g.last = [gs.moveX, gs.moveY];
        const s = TILE * 2 ** c.z;
        const dx = gs.moveX - g.last[0];
        const dy = gs.moveY - g.last[1];
        g.last = [gs.moveX, gs.moveY];
        if (Math.abs(gs.dx) + Math.abs(gs.dy) > 6) g.moved = true;
        setCam(clampCam({ x: c.x - dx / s, y: c.y - dy / s, z: c.z }, H));
      },
      onPanResponderRelease: () => {
        if (g.moved || Date.now() - g.t0 > 300) return;
        // double-tap : zoom avant à l'endroit touché
        const now = Date.now();
        if (g.lastTap && now - g.lastTap < 320) {
          g.lastTap = 0;
          const c = camRef.current;
          const { w: W, h: H } = size.current;
          if (c) animateTo(zoomAt(c, 1, g.tap[0], g.tap[1], W, H));
        } else g.lastTap = now;
      },
    });
  }, [g, setCam, animateTo]);

  // molette / pavé tactile sur ordinateur
  useEffect(() => {
    const el = overlay.current;
    if (!WEB || preview || !el || !el.addEventListener) return;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    const onWheel = (ev) => {
      ev.preventDefault();
      const c = camRef.current;
      if (!c) return;
      stop();
      touched.current = true;
      const r = el.getBoundingClientRect();
      const k = ev.ctrlKey ? 0.012 : 0.0025;
      setCam(zoomAt(c, -ev.deltaY * k, ev.clientX - r.left, ev.clientY - r.top, r.width, r.height));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [w, preview, setCam]);

  const tapGroup = (grp) => {
    touched.current = true;
    const c = camRef.current;
    const spread = grp.posts.some((p) => Math.abs(wrapHalf(p.w[0] - grp.posts[0].w[0])) + Math.abs(p.w[1] - grp.posts[0].w[1]) > 1e-7);
    if (grp.posts.length > 1 && spread && c && c.z < MAXZ - 1) {
      animateTo(zoomAt(c, 2, grp.sx, grp.sy, size.current.w, size.current.h));
      return;
    }
    // même endroit : chaque tap passe à l'exploit suivant
    const i = grp.posts.findIndex((p) => selected && p.id === selected.id);
    onSelect(grp.posts[(i + 1) % grp.posts.length].id);
  };

  const groups = cam && w ? clusters(located, cam, w, height) : [];
  const level = cam ? Math.round(cam.z) : 0;

  return (
    <View style={{ height, overflow: 'hidden', backgroundColor: '#0f1115' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {cam && w > 0 && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, DARK]}>
          <Tiles cam={cam} w={w} h={height} level={level - 1} />
          <Tiles cam={cam} w={w} h={height} level={level} />
        </View>
      )}
      {preview ? (
        <Pressable onPress={onExpand} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t('Agrandir la carte')} />
      ) : (
        <View ref={overlay} style={StyleSheet.absoluteFill} {...responder.panHandlers} />
      )}

      <View style={StyleSheet.absoluteFill} pointerEvents={preview ? 'none' : 'box-none'}>
      {groups.map((grp) => {
        const on = selected && grp.posts.some((p) => p.id === selected.id);
        const p = on ? selected : grp.posts[grp.posts.length - 1];
        const d = on ? 46 : 36;
        return (
          <Pressable
            key={grp.posts.map((q) => q.id).join()}
            onPress={() => tapGroup(grp)}
            accessibilityRole="button"
            accessibilityLabel={p.title || t(catById(p.cat).label)}
            style={[s.marker, { left: grp.sx - d / 2, top: grp.sy - d / 2, width: d, height: d, borderColor: on ? C.auraHot : C.aura, shadowColor: C.aura, zIndex: on ? 2 : 1 }]}
          >
            {p.photo ? (
              <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%', borderRadius: d / 2 }} />
            ) : (
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', borderRadius: d / 2 }]}>
                <Icon name={catById(p.cat).icon} size={on ? 22 : 17} color={C.aura} />
              </View>
            )}
            {grp.posts.length > 1 && (
              <View style={[s.count, { backgroundColor: C.aura }]}>
                <Text style={s.countText}>{grp.posts.length}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
      </View>

      {expanded && (
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer la carte')} style={[s.close, { top: topInset + 10 }]}>
          <Glass radius={999} blur={false} style={s.ctrl}>
            <Icon name="close" size={20} color={C.text} />
          </Glass>
        </Pressable>
      )}
      <View style={[s.ctrls, { top: (expanded ? topInset : 0) + 10 }]} pointerEvents="box-none">
        {preview ? <MapButton icon="arrow-expand" label={t('Agrandir la carte')} onPress={onExpand} /> : (
          <>
            <MapButton icon="plus" label={t('Zoomer')} onPress={() => zoomBy(1)} />
            <MapButton icon="minus" label={t('Dézoomer')} onPress={() => zoomBy(-1)} />
            {located.length > 0 && <MapButton icon="crosshairs-gps" label={t('Voir tous mes lieux')} onPress={fit} />}
          </>
        )}
      </View>
      <Text style={s.credit} pointerEvents="none">© OpenStreetMap</Text>
    </View>
  );
}

function MapButton({ icon, label, onPress }) {
  const { C } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ marginBottom: 8 }}>
      {({ pressed }) => (
        <Glass radius={12} blur={false} style={[s.ctrl, { backgroundColor: 'rgba(12,14,20,0.78)', opacity: pressed ? 0.7 : 1 }]}>
          <Icon name={icon} size={20} color={C.text} />
        </Glass>
      )}
    </Pressable>
  );
}

function Detail({ selected, empty }) {
  const { C } = useTheme();
  if (!selected) return <Text style={[s.detail, { color: C.sub }]}>{empty}</Text>;
  return (
    <View style={s.detail}>
      {selected.photo ? (
        <Image source={{ uri: selected.photo }} style={s.thumb} />
      ) : (
        <View style={[s.thumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)' }]}>
          <Icon name={catById(selected.cat).icon} size={22} color={C.aura} />
        </View>
      )}
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{selected.title || t(catById(selected.cat).label)}</Text>
        <Text style={{ color: C.sub, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{selected.place}, {formatDate(selected.date)}</Text>
      </View>
      <Text style={{ color: C.aura, fontWeight: '700' }}>+{computeAura(selected).total} ✦</Text>
    </View>
  );
}

// Carte du monde où chaque exploit est épinglé à l'endroit où il a été fait.
export function SouvenirMap({ posts }) {
  const { C } = useTheme();
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [full, setFull] = useState(false);
  const located = useMemo(
    () => posts.filter((p) => p.coords).sort((a, b) => a.date - b.date).map((p) => ({ ...p, w: toWorld(p.coords) })),
    [posts]
  );
  const [selectedId, setSelectedId] = useState(null);
  const selected = located.find((p) => p.id === selectedId) || located[located.length - 1];
  const empty = t("Tes exploits apparaîtront ici, à l'endroit où tu les as faits.");

  return (
    <Glass radius={28} style={{ marginTop: 4 }}>
      <View style={s.header}>
        <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{located.length > 1 ? t('{n} lieux', { n: located.length }) : t('{n} lieu', { n: located.length })}</Text>
        <Text style={{ color: C.sub, fontSize: 11 }}>{t('Touche la carte pour l’ouvrir en grand')}</Text>
      </View>
      {!full && <MapCanvas preview located={located} selected={selected} onSelect={setSelectedId} height={260} onExpand={() => setFull(true)} />}
      <Detail selected={selected} empty={empty} />

      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: '#0f1115' }}>
          {full && <MapCanvas located={located} selected={selected} onSelect={setSelectedId} height={winH} expanded onClose={() => setFull(false)} topInset={insets.top} />}
          {selected && (
            <Glass radius={22} style={[s.fullDetail, { bottom: insets.bottom + 16 }]}>
              <Detail selected={selected} empty={empty} />
            </Glass>
          )}
        </View>
      </Modal>
    </Glass>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 },
  detail: { flexDirection: 'row', alignItems: 'center', padding: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.12)' },
  thumb: { width: 48, height: 48, borderRadius: 14 },
  marker: { position: 'absolute', borderRadius: 999, borderWidth: 2, overflow: 'visible', backgroundColor: '#1b1f2a', shadowOpacity: 0.7, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
  count: { position: 'absolute', right: -6, top: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#111', fontSize: 11, fontWeight: '800' },
  ctrls: { position: 'absolute', right: 10 },
  ctrl: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: 12 },
  credit: { position: 'absolute', left: 6, bottom: 4, fontSize: 9, color: 'rgba(255,255,255,0.55)' },
  fullDetail: { position: 'absolute', left: 12, right: 12 },
});
