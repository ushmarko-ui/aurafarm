import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Image, StyleSheet } from 'react-native';
import Svg, { Path, Circle, Defs, RadialGradient, Stop, Polyline } from 'react-native-svg';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useTheme } from './theme';
import { catById, computeAura, formatDate } from './data';
import { t } from './i18n';
import { LAND_PATH } from './worldPath';
import { Glass } from './components';

// projection équirectangulaire, dans le même repère que LAND_PATH
const project = ({ lat, lng }) => [lng + 180, 90 - lat];

const WORLD = { box: [0, 8, 360, 146], ratio: 146 / 360 };
const LOCAL_RATIO = 0.62;

function viewBoxFor(points, mode) {
  if (mode === 'monde' || points.length === 0) return WORLD.box;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  // assez large pour tout voir, jamais moins de ~8° pour garder du contexte
  const span = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...ys) - Math.min(...ys)) / LOCAL_RATIO, 8) * 1.45;
  return [cx - span / 2, cy - (span * LOCAL_RATIO) / 2, span, span * LOCAL_RATIO];
}

// Carte du monde où chaque post brille à l'endroit où il a été fait.
export function SouvenirMap({ posts }) {
  const { C, auraAlpha } = useTheme();
  const [mode, setMode] = useState('lieux');
  const [width, setWidth] = useState(0);
  const located = useMemo(() => posts.filter((p) => p.coords).sort((a, b) => a.date - b.date), [posts]);
  const [selectedId, setSelectedId] = useState(null);
  const selected = located.find((p) => p.id === selectedId) || located[located.length - 1];

  const pts = located.map((p) => project(p.coords));
  const box = viewBoxFor(pts, mode);
  const ratio = mode === 'monde' ? WORLD.ratio : LOCAL_RATIO;
  const height = width * ratio;
  const px = width ? box[2] / width : 1; // taille d'un pixel écran dans le repère de la carte

  return (
    <Glass radius={28} style={{ marginTop: 4 }}>
      <View style={s.header}>
        <Text style={{ color: C.sub, fontSize: 12, fontWeight: '600' }}>{located.length > 1 ? t('{n} lieux', { n: located.length }) : t('{n} lieu', { n: located.length })}</Text>
        <Glass radius={999} blur={false} style={s.toggle}>
          {[['lieux', t('Mes lieux')], ['monde', t('Monde')]].map(([id, label]) => (
            <Pressable key={id} onPress={() => setMode(id)} style={[s.toggleItem, mode === id && s.toggleOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === id }}>
              <Text style={{ color: mode === id ? C.text : C.sub, fontWeight: '600', fontSize: 12 }}>{label}</Text>
            </Pressable>
          ))}
        </Glass>
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: height || 220 }}>
        {width > 0 && (
          <Svg width={width} height={height} viewBox={box.join(' ')}>
            <Defs>
              <RadialGradient id="souvenirGlow">
                <Stop offset="0" stopColor={C.aura} stopOpacity="0.75" />
                <Stop offset="0.45" stopColor={C.aura} stopOpacity="0.22" />
                <Stop offset="1" stopColor={C.aura} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Path d={LAND_PATH} fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.22)" strokeWidth={px * 0.8} strokeLinejoin="round" />
            {pts.length > 1 && (
              <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={auraAlpha(0.35)} strokeWidth={px * 1.2} strokeDasharray={`${px * 4} ${px * 4}`} />
            )}
            {located.map((p, i) => {
              const [x, y] = pts[i];
              const on = selected && p.id === selected.id;
              return (
                <React.Fragment key={p.id}>
                  <Circle cx={x} cy={y} r={px * (on ? 26 : 18)} fill="url(#souvenirGlow)" />
                  {on && <Circle cx={x} cy={y} r={px * 9} fill="none" stroke={C.auraHot} strokeWidth={px * 1.2} />}
                  <Circle cx={x} cy={y} r={px * 4} fill={C.auraHot} />
                  <Circle cx={x} cy={y} r={px * 20} fill="transparent" onPress={() => setSelectedId(p.id)} />
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>

      {selected ? (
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
            <Text style={{ color: C.sub, fontSize: 12, marginTop: 2 }}>{selected.place}, {formatDate(selected.date)}</Text>
          </View>
          <Text style={{ color: C.aura, fontWeight: '700' }}>+{computeAura(selected).total} ✦</Text>
        </View>
      ) : (
        <Text style={[s.detail, { color: C.sub }]}>{t("Tes exploits apparaîtront ici, à l'endroit où tu les as faits.")}</Text>
      )}
    </Glass>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
  toggle: { flexDirection: 'row', padding: 3, backgroundColor: 'rgba(0,0,0,0.35)' },
  toggleItem: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  toggleOn: { backgroundColor: 'rgba(255,255,255,0.16)' },
  detail: { flexDirection: 'row', alignItems: 'center', padding: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.12)' },
  thumb: { width: 48, height: 48, borderRadius: 14 },
});
