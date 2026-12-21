import React, { useEffect, useId, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, Easing, StyleSheet, Image, ActivityIndicator, Platform, ScrollView, Modal } from 'react-native';
import Svg, { Defs, RadialGradient as SvgRadial, LinearGradient as SvgLinear, Stop, Rect, Mask } from 'react-native-svg';
import { useLoop, useReduceMotion } from './motion';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { themedStyles, FONT, ThemeContext, themeById, frameById, nameStyleById, bannerById } from './theme';
import { catById, computeAura, titleFor, auraIntensity, exploitIntensity, timeAgo } from './data';
import { useStore } from './store';
import { t, num } from './i18n';
import { LiquidHeart, HoldToConfirm } from './fx';
import { LikersSheet, PhotoZoom, PostViewer, CommentsSheet } from './profile';
const useThemed = themedStyles((t) => makeStyles(t));

// ─── Verre ──────────────────────────────────────────────────────────────
// iOS 26+ : le vrai Liquid Glass d'Apple. Ailleurs : flou + reflet, pour s'en approcher.
const NATIVE_GLASS = (() => {
  if (Platform.OS !== 'ios') return false;
  try { return isGlassEffectAPIAvailable() && isLiquidGlassAvailable(); } catch { return false; }
})();
const CAN_BLUR = Platform.OS !== 'android'; // sans BlurTargetView, Android affiche juste un voile

export function Glass({ style, radius = 22, tint, solid, blur = true, interactive = false, children, ...rest }) {
  const { auraAlpha, glass } = useThemed();
  if (NATIVE_GLASS) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor={tint || (glass ? auraAlpha(glass) : undefined)} isInteractive={interactive} style={[{ borderRadius: radius, overflow: 'hidden' }, style]} {...rest}>
        {children}
      </GlassView>
    );
  }
  // Verre fumé : presque noir, un liseré de lumière en haut à la couleur de l'aura, coins plus tranchants.
  // `solid` : couleur opaque (boutons) ; `tint` : voile coloré (éléments choisis).
  const r = radius >= 999 ? radius : Math.round(radius * 0.72);
  const fill = solid || tint || (CAN_BLUR ? 'rgba(9,9,13,0.64)' : 'rgba(12,12,17,0.94)');
  return (
    <View style={[{ borderRadius: r, overflow: 'hidden', backgroundColor: fill, borderWidth: 1, borderColor: solid ? 'rgba(255,255,255,0.22)' : glass ? auraAlpha(0.22) : 'rgba(255,255,255,0.08)' }, style]} {...rest}>
      {CAN_BLUR && blur && !solid && <BlurView intensity={38} tint="dark" style={StyleSheet.absoluteFill} />}
      {solid ? (
        <LinearGradient pointerEvents="none" colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.12)']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      ) : (
        <>
          <LinearGradient pointerEvents="none" colors={[auraAlpha(glass ? 0.14 : 0.07), 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 0.8 }} style={StyleSheet.absoluteFill} />
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', auraAlpha(0.6), 'rgba(0,0,0,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ position: 'absolute', top: 0, left: '8%', right: '8%', height: 1 }} />
        </>
      )}
      {children}
    </View>
  );
}

// ─── Le halo : la lumière autour des gens et des exploits ────────────────
// Son animation dépend de l'aura équipée (voir fx dans theme.js).
export function Halo({ size, intensity = 0, breathe = false, children }) {
  const { auraAlpha, aura2Alpha, fx } = useThemed();
  const on = intensity > 0;
  const moving = on && (breathe || fx === 'pulse');
  const beat = useLoop(fx === 'pulse' ? 1800 : 2400, { enabled: moving });
  const flicker = useLoop(1500, { enabled: on && fx === 'flicker', linear: true });
  const shift = useLoop(3200, { enabled: on && fx === 'shift' });

  const rings = on ? Math.max(1, Math.round(intensity * 4)) : 0;
  const reach = size * (0.15 + intensity * 0.9);
  const alpha = 0.05 + 0.07 * intensity;
  const ringViews = (colorFn) => Array.from({ length: rings }).map((_, i) => {
    const d = size + (reach * 2 * (rings - i)) / rings;
    return <View key={i} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, backgroundColor: colorFn(alpha) }} />;
  });

  const layer = [StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }];
  const ringsStyle = {
    transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1, fx === 'pulse' ? 1.14 : 1.08] }) }],
    opacity: fx === 'flicker'
      ? flicker.interpolate({ inputRange: [0, 0.15, 0.3, 0.42, 0.6, 0.75, 0.9, 1], outputRange: [1, 0.72, 0.95, 0.65, 1, 0.8, 0.92, 1] })
      : fx === 'pulse' ? beat.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) : 1,
  };

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View pointerEvents="none" style={[layer, ringsStyle]}>{ringViews(auraAlpha)}</Animated.View>
      {on && fx === 'shift' && (
        <Animated.View pointerEvents="none" style={[layer, { opacity: shift }]}>{ringViews(aura2Alpha)}</Animated.View>
      )}
      {on && fx === 'orbit' && <OrbitFx size={size} radius={size / 2 + reach * 0.55} />}
      {on && fx === 'sparkle' && <SparkleFx size={size} radius={size / 2 + reach * 0.5} />}
      {children}
    </View>
  );
}

// trois éclats qui tournent autour du halo
function OrbitFx({ size, radius }) {
  const { C } = useThemed();
  const spin = useLoop(5200, { linear: true });
  const dot = Math.max(3, size * 0.09);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        const d = dot * (i === 0 ? 1.3 : 0.85);
        return <View key={i} style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, backgroundColor: C.auraHot, transform: [{ translateX: Math.cos(a) * radius }, { translateY: Math.sin(a) * radius }], shadowColor: C.aura, shadowOpacity: 1, shadowRadius: 6 }} />;
      })}
    </Animated.View>
  );
}

// des cristaux de lumière qui s'allument à tour de rôle autour du halo
const SPARKS = [[-0.8, -0.6, 0], [0.85, -0.35, 600], [0.55, 0.8, 1200], [-0.65, 0.7, 1800], [0.1, -1, 900]];
function SparkleFx({ size, radius }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      {SPARKS.map(([x, y, delay], i) => <Spark key={i} x={x * radius} y={y * radius} delay={delay} size={Math.max(8, size * 0.22)} />)}
    </View>
  );
}
function Spark({ x, y, delay, size }) {
  const { C } = useThemed();
  const v = useLoop(1100, { delay });
  return (
    <Animated.View style={{ position: 'absolute', opacity: v, transform: [{ translateX: x }, { translateY: y }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
      <Icon name="star-four-points" size={size} color={C.auraHot} />
    </Animated.View>
  );
}

// person : { name, aura, photo, ultimate }. Avec `me`, c'est ton propre profil.
export function Avatar({ person, name, aura = 0, size = 40, halo = true, breathe = false, me = false }) {
  const { C, auraAlpha } = useThemed();
  const store = useStore();
  const p = me ? store.me : person || {};
  const label = (p.name || name || '?').trim() || '?';
  const lvl = person || me ? p.aura || 0 : aura;
  // l'anneau prend la couleur du thème équipé par la personne
  const own = p.theme ? themeById(p.theme).auraAlpha : auraAlpha;
  const ring = p.ultimate ? ULTIMATE_GOLD : p.theme && p.theme !== 'or' ? own(0.9) : auraIntensity(lvl) > 0.3 ? own(0.7) : 'rgba(255,255,255,0.28)';
  const disc = p.photo ? (
    <Image source={{ uri: p.photo }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: p.ultimate ? 2 : 1.5, borderColor: p.ultimate ? ULTIMATE_GOLD : own(0.8) }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: p.ultimate ? 2 : 1, borderColor: ring, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: size * 0.4 }}>{label[0].toUpperCase()}</Text>
    </View>
  );
  const badged = p.ultimate ? <View>{disc}<UltimateBadge size={size} /></View> : disc;
  const frame = frameById(p.frame);
  const withBadge = frame ? <FrameRing frame={frame} size={size}>{badged}</FrameRing> : badged;
  if (!halo) return withBadge;
  return <Halo size={size} intensity={auraIntensity(lvl)} breathe={breathe}>{withBadge}</Halo>;
}

// cadre acheté en boutique : un anneau en dégradé qui tourne autour de la photo, avec son effet :
// Flammes : un second anneau à contre-sens qui crépite et une onde de chaleur ;
// Éclair : des flashs blancs et des étincelles qui jaillissent tout autour ;
// Couronne : des éclats qui scintillent et la couronne qui flotte.
// Il déborde un peu de la photo sans changer sa place dans la page (marge négative).
const FRAME_FX = { flammes: { spin: 2600, pulse: 1100 }, eclair: { spin: 1700, pulse: 2400 }, couronne: { spin: 7000, pulse: 2600 } };
const ARC_SPARKS = [0.1, 0.27, 0.43, 0.6, 0.76, 0.9]; // moment du flash de chaque étincelle (sur un tour d'animation)
function FrameRing({ frame, size, children }) {
  const fx = FRAME_FX[frame.id] || { spin: 5000, pulse: 2000 };
  const spin = useLoop(fx.spin, { linear: true });
  const back = useLoop(Math.round(fx.spin * 1.7), { linear: true });
  const pulse = useLoop(fx.pulse, { linear: true });
  const bob = useLoop(1400, { enabled: !!frame.crown });
  const ring = Math.max(2, Math.round(size * 0.08));
  const outer = size + ring * 2;
  const round = { position: 'absolute', width: outer, height: outer, borderRadius: outer / 2 };
  const turn = (v, dir = 1) => ({ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${360 * dir}deg`] }) });
  const glow = frame.glow || frame.colors[0];
  // l'onde qui s'échappe de l'anneau et s'efface
  const wave = (
    <Animated.View pointerEvents="none" style={[round, { borderWidth: Math.max(1.5, ring * 0.7), borderColor: glow,
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [frame.id === 'eclair' ? 0.5 : 0.8, 0] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, frame.id === 'flammes' ? 1.28 : 1.4] }) }] }]} />
  );
  return (
    <View style={{ width: outer, height: outer, margin: -ring, alignItems: 'center', justifyContent: 'center' }}>
      {wave}
      <Animated.View pointerEvents="none" style={[round, { overflow: 'hidden', transform: [turn(spin)] }]}>
        <LinearGradient colors={frame.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
      {frame.id === 'flammes' && (
        // second anneau qui tourne dans l'autre sens et vacille : la flamme crépite
        <Animated.View pointerEvents="none" style={[round, { overflow: 'hidden', transform: [turn(back, -1)],
          opacity: pulse.interpolate({ inputRange: [0, 0.2, 0.35, 0.55, 0.7, 0.85, 1], outputRange: [0.2, 0.75, 0.35, 0.9, 0.3, 0.7, 0.2] }) }]}>
          <LinearGradient colors={['#FFF3B0', 'rgba(255,61,0,0)', '#FF3D00', 'rgba(255,214,0,0)']} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={{ flex: 1 }} />
        </Animated.View>
      )}
      {frame.id === 'eclair' && (
        // flash blanc, deux fois par tour, comme un arc électrique
        <Animated.View pointerEvents="none" style={[round, { backgroundColor: '#E6FFFF',
          opacity: pulse.interpolate({ inputRange: [0, 0.04, 0.07, 0.1, 0.13, 0.55, 0.58, 0.61, 1], outputRange: [0, 0.95, 0.1, 0.8, 0, 0, 0.9, 0, 0] }) }]} />
      )}
      {/* fond opaque sous la photo : l'anneau ne se voit pas à travers une photo absente ou transparente */}
      <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: '#0D0B14' }} />
      {children}
      {frame.id === 'eclair' && ARC_SPARKS.map((at, i) => {
        const a = (i / ARC_SPARKS.length) * Math.PI * 2 + 0.4;
        const d = Math.max(3, Math.round(size * 0.09));
        const r = outer / 2;
        return (
          <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', width: d, height: d, borderRadius: d / 2, backgroundColor: i % 2 ? '#FFFFFF' : '#18FFFF',
            left: r + Math.cos(a) * r - d / 2, top: r + Math.sin(a) * r - d / 2,
            shadowColor: '#18FFFF', shadowOpacity: 1, shadowRadius: 4,
            opacity: pulse.interpolate({ inputRange: [0, at - 0.06, at, at + 0.08, 1], outputRange: [0, 0, 1, 0, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, at - 0.06, at, at + 0.08, 1], outputRange: [0.3, 0.3, 1.4, 0.6, 0.3] }) },
              { translateX: pulse.interpolate({ inputRange: [0, at, at + 0.08, 1], outputRange: [0, 0, Math.cos(a) * d, 0] }) },
              { translateY: pulse.interpolate({ inputRange: [0, at, at + 0.08, 1], outputRange: [0, 0, Math.sin(a) * d, 0] }) }] }} />
        );
      })}
      {frame.crown && [0.15, 0.4, 0.65, 0.9].map((at, i) => {
        // éclats dorés qui scintillent sur l'anneau
        const a = [-2.4, -0.6, 0.9, 2.4][i];
        const d = Math.max(5, Math.round(size * 0.14));
        const r = outer / 2;
        return (
          <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', width: d, height: d, left: r + Math.cos(a) * r - d / 2, top: r + Math.sin(a) * r - d / 2,
            opacity: pulse.interpolate({ inputRange: [0, Math.max(0.001, at - 0.12), at, Math.min(0.999, at + 0.12), 1], outputRange: [0, 0, 1, 0, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, Math.max(0.001, at - 0.12), at, Math.min(0.999, at + 0.12), 1], outputRange: [0.2, 0.2, 1, 0.2, 0.2] }) }, { rotate: '45deg' }] }}>
            <View style={{ position: 'absolute', left: d * 0.42, top: 0, width: d * 0.16, height: d, backgroundColor: '#FFF8E1', borderRadius: d }} />
            <View style={{ position: 'absolute', top: d * 0.42, left: 0, height: d * 0.16, width: d, backgroundColor: '#FFF8E1', borderRadius: d }} />
          </Animated.View>
        );
      })}
      {frame.crown && (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -Math.round(size * 0.3), alignSelf: 'center',
          transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -Math.max(2, size * 0.05)] }) }, { rotate: bob.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) }] }}>
          <Icon name="crown" size={Math.max(12, Math.round(size * 0.4))} color="#FFD54F" />
        </Animated.View>
      )}
    </View>
  );
}

// pseudo stylé acheté en boutique : couleur et lueur à ajouter au style du nom (version fixe)
export function nameStyle(person) {
  const n = nameStyleById(person?.nameStyle);
  return n ? { color: n.color, textShadowColor: n.glow, textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } } : null;
}

// les effets animés des pseudos : Doré = un reflet qui passe, Néon = un néon qui grésille, Feu = une flamme qui danse
const NAME_FX = {
  dore: { ms: 2600,
    color: { inputRange: [0, 0.4, 0.5, 0.6, 1], outputRange: ['#FFC94A', '#FFC94A', '#FFFBEA', '#FFC94A', '#FFC94A'] },
    radius: { inputRange: [0, 0.4, 0.5, 0.6, 1], outputRange: [6, 6, 22, 6, 6] } },
  neon: { ms: 3200,
    color: { inputRange: [0, 0.1, 0.11, 0.13, 0.14, 0.16, 0.17, 0.62, 0.63, 0.65, 1], outputRange: ['#7DF9FF', '#7DF9FF', '#1E5A66', '#7DF9FF', '#1E5A66', '#1E5A66', '#7DF9FF', '#7DF9FF', '#2A7C88', '#7DF9FF', '#7DF9FF'] },
    radius: { inputRange: [0, 0.1, 0.11, 0.13, 0.14, 0.16, 0.17, 0.62, 0.63, 0.65, 1], outputRange: [14, 14, 0, 14, 0, 0, 16, 14, 2, 14, 14] } },
  feu: { ms: 1500,
    color: { inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['#FF7A2F', '#FFB347', '#FF5A1F', '#FFD36B', '#FF7A2F'] },
    shadow: { inputRange: [0, 0.33, 0.66, 1], outputRange: ['#FF3D00', '#FF8F00', '#FF1744', '#FF3D00'] },
    radius: { inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [8, 16, 10, 18, 8] } },
};
// une seule horloge par effet, partagée par tous les pseudos à l'écran, arrêtée quand plus personne ne l'utilise
const nameClocks = {};
const nameClock = (id) => {
  if (!nameClocks[id]) nameClocks[id] = { v: new Animated.Value(0), n: 0, anim: null };
  return nameClocks[id];
};
function holdNameClock(id, ms) {
  const c = nameClock(id);
  c.n += 1;
  if (c.n === 1) {
    c.v.setValue(0);
    c.anim = Animated.loop(Animated.timing(c.v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: false }));
    c.anim.start();
  }
  return () => {
    c.n -= 1;
    if (c.n === 0 && c.anim) { c.anim.stop(); c.anim = null; }
  };
}
function useNameClock(id, ms, on) {
  useEffect(() => (on ? holdNameClock(id, ms) : undefined), [id, ms, on]);
  return nameClock(id).v;
}

// le nom d'une personne avec son pseudo stylé animé. id : forcer un style (aperçu de la boutique).
export function StyledName({ person, id, style, children, ...rest }) {
  const n = nameStyleById(id !== undefined ? id : person?.nameStyle);
  const fx = n ? NAME_FX[n.id] : null;
  const reduce = useReduceMotion();
  const v = useNameClock(n?.id || 'aucun', fx?.ms || 1000, !!fx && !reduce);
  if (!n) return <Text style={style} {...rest}>{children}</Text>;
  if (!fx || reduce) return <Text style={[style, nameStyle({ nameStyle: n.id })]} {...rest}>{children}</Text>;
  const live = Platform.OS === 'web'
    // sur le web, la lueur animée n'est pas prise en compte : lueur fixe, couleur animée
    ? [nameStyle({ nameStyle: n.id }), { color: v.interpolate(fx.color) }]
    : {
        color: v.interpolate(fx.color),
        textShadowColor: fx.shadow ? v.interpolate(fx.shadow) : n.glow,
        textShadowRadius: v.interpolate(fx.radius),
        textShadowOffset: { width: 0, height: 0 },
      };
  return <Animated.Text style={[style, live]} {...rest}>{children}</Animated.Text>;
}

// bannière achetée en boutique : le fond en haut de la fiche profil.
// Des couleurs vives, des halos de lumière qui dérivent, et un fondu vers le bas (fade) qui se mêle au fond de l'écran.
const STARS = [[8, 18], [18, 52], [27, 28], [36, 64], [45, 14], [55, 44], [63, 24], [72, 58], [81, 34], [90, 12], [94, 48], [12, 70], [50, 72], [68, 8], [32, 40], [86, 66]];
// les halos débordent sur les côtés : en dérivant, ils ne laissent jamais de bord visible
const st_wide = { position: 'absolute', top: 0, bottom: 0, left: -40, right: -40 };
function BannerGlow({ uid, color, cx, cy, r, opacity = 0.85 }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <SvgRadial id={uid} cx={cx} cy={cy} r={r} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.4} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </SvgRadial>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${uid})`} />
    </Svg>
  );
}
export function ProfileBanner({ id, height = 110, style, fade = true }) {
  const b = bannerById(id);
  const uid = 'bn' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const drift = useLoop(b?.waves ? 5200 : 8000, { enabled: !!b });
  const slide = useLoop(4200, { linear: true, enabled: !!b?.waves });
  const tw1 = useLoop(1500, { enabled: !!b?.stars });
  const tw2 = useLoop(2300, { enabled: !!b?.stars, delay: 500 });
  if (!b) return null;
  const [c0, c1, c2] = b.colors;
  const [g0, g1] = b.glows || [c0, c2];
  const sway = (px) => ({ transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-px, px] }) }] });
  return (
    <View pointerEvents="none" style={[{ height, overflow: 'hidden' }, style]}>
      {/* le dégradé principal, qui s'efface vers le bas */}
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinear id={uid + 'c'} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={c0} />
            <Stop offset="0.5" stopColor={c1} />
            <Stop offset="1" stopColor={c2} />
          </SvgLinear>
          <SvgLinear id={uid + 'f'} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity={1} />
            <Stop offset={fade ? '0.45' : '1'} stopColor="#fff" stopOpacity={1} />
            <Stop offset="1" stopColor="#fff" stopOpacity={fade ? 0 : 1} />
          </SvgLinear>
          <Mask id={uid + 'm'} x="0" y="0" width="100" height="100" maskUnits="userSpaceOnUse">
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${uid}f)`} />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${uid}c)`} mask={`url(#${uid}m)`} />
      </Svg>
      {/* deux halos de lumière qui dérivent doucement */}
      <Animated.View style={[st_wide, sway(18)]}>
        <BannerGlow uid={uid + 'g0'} color={g0} cx={b.sun ? 74 : 22} cy={b.sun ? 48 : 22} r={b.sun ? 30 : 42} opacity={b.sun ? 0.95 : 0.7} />
      </Animated.View>
      <Animated.View style={[st_wide, sway(-14)]}>
        <BannerGlow uid={uid + 'g1'} color={g1} cx={b.sun ? 20 : 80} cy={30} r={40} opacity={0.6} />
      </Animated.View>
      {b.sun && (
        // le soleil, posé sur l'horizon, qui respire
        <Animated.View style={{ position: 'absolute', left: '74%', top: '48%', width: 26, height: 26, marginLeft: -13, marginTop: -13, borderRadius: 13, backgroundColor: '#FFF4C2',
          opacity: drift.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
          transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] }) }] }} />
      )}
      {b.waves && [0, 0.5].map((off, i) => (
        // reflets de lumière qui traversent, comme sous l'eau
        <Animated.View key={i} style={{ position: 'absolute', top: 0, bottom: 0, width: 70, left: 0,
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-120 + off * 300, 480 + off * 300] }) }, { skewX: '-24deg' }] }}>
          <LinearGradient colors={['rgba(255,255,255,0.32)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']} locations={[0, 0.5, 0.85]} style={{ flex: 1 }} />
        </Animated.View>
      ))}
      {b.stars && STARS.map(([x, y], i) => {
        const big = i % 4 === 0;
        const v = i % 2 ? tw1 : tw2;
        return (
          <Animated.View key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: big ? 3.5 : 2, height: big ? 3.5 : 2, borderRadius: 2, backgroundColor: '#fff',
            shadowColor: '#fff', shadowOpacity: big ? 1 : 0, shadowRadius: 4,
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: i % 3 ? [0.25, 1] : [1, 0.3] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: big ? [0.7, 1.4] : [1, 1] }) }] }} />
        );
      })}
    </View>
  );
}

// la couronne des Aura Farmers Ultimes, en bas à droite de la photo
export const ULTIMATE_GOLD = '#FFD66B';
export function UltimateBadge({ size }) {
  const d = Math.max(16, Math.round(size * 0.38));
  return (
    <View accessibilityLabel={t('Aura Farmer Ultime')} style={{ position: 'absolute', right: -d * 0.12, bottom: -d * 0.12, width: d, height: d, borderRadius: d / 2, overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.55)', shadowColor: ULTIMATE_GOLD, shadowOpacity: 0.9, shadowRadius: 6 }}>
      <LinearGradient colors={['#FFF1B8', ULTIMATE_GOLD, '#E0A23A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="crown" size={d * 0.62} color="#3A2600" />
      </LinearGradient>
    </View>
  );
}

// bouton principal : du verre teinté par l'aura
function Shimmer() {
  const v = useLoop(3200, { linear: true });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: v.interpolate({ inputRange: [0, 0.45, 1], outputRange: [-220, 420, 420] }) }, { skewX: '-20deg' }] }]}>
      <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ width: 90, height: '100%' }} />
    </Animated.View>
  );
}

// petit enfoncement élastique quand on appuie
export function usePressScale(to = 0.96) {
  const v = useRef(new Animated.Value(1)).current;
  const spring = (toValue) => Animated.spring(v, { toValue, friction: 5, tension: 260, useNativeDriver: true }).start();
  return { style: { transform: [{ scale: v }] }, onPressIn: () => spring(to), onPressOut: () => spring(1) };
}

export function GlassButton({ label, onPress, disabled, ghost = false, loading = false, style }) {
  const { C, price } = useThemed();
  const press = usePressScale();
  return (
    <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} disabled={disabled || !onPress} style={[{ opacity: disabled ? 0.4 : 1 }, style]} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}>
     <Animated.View style={[press.style, !ghost && !disabled && { shadowColor: C.aura, shadowOpacity: 0.55, shadowRadius: 22, shadowOffset: { width: 0, height: 6 }, borderRadius: 16 }]}>
      <Glass radius={22} blur={false} interactive={!disabled} tint={ghost ? undefined : C.aura} solid={ghost ? undefined : C.aura} style={{ paddingVertical: 16, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
        {!ghost && !disabled && price > 0 && <Shimmer />}
        {loading && <ActivityIndicator color={ghost ? C.text : C.bg} style={{ marginRight: 10 }} />}
        <Text style={{ color: ghost ? C.text : C.bg, fontFamily: FONT.display, fontSize: 18, letterSpacing: 1, textTransform: 'uppercase' }}>{label}</Text>
      </Glass>
     </Animated.View>
    </Pressable>
  );
}

export function AuraChip({ value, big = false }) {
  const { C, auraAlpha, st: s } = useThemed();
  return (
    <View style={[s.chip, { borderColor: auraAlpha(0.55), backgroundColor: 'rgba(0,0,0,0.55)' }, big && { paddingHorizontal: 14, paddingVertical: 7 }]}>
      <Icon name="star-four-points" size={big ? 15 : 12} color={C.aura} />
      <Text style={[s.chipText, big && { fontSize: 20 }]}>{value}</Text>
    </View>
  );
}

export function ScreenTitle({ children, size = 30 }) {
  const { C } = useThemed();
  // titre d'affiche : condensé, en capitales, avec une lueur à la couleur de l'aura
  const { auraAlpha } = useThemed();
  return <Text style={{ color: C.text, fontSize: size * 1.22, lineHeight: size * 1.4, fontFamily: FONT.display, letterSpacing: 0.6, textTransform: 'uppercase', textShadowColor: auraAlpha(0.45), textShadowRadius: 20, textShadowOffset: { width: 0, height: 0 } }}>{children}</Text>;
}

function CatTag({ cat }) {
  const { C } = useThemed();
  return (
    <View style={{ position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.62)', borderLeftWidth: 2, borderLeftColor: cat.base > 0 ? C.aura : C.dim }}>
      <Icon name={cat.icon} size={14} color={cat.base > 0 ? C.aura : C.dim} />
      <Text style={{ color: C.text, fontSize: 11, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' }}>{t(cat.label)}</Text>
      <Text style={{ color: cat.base > 0 ? C.aura : C.dim, fontSize: 12, fontWeight: '700' }}>{t('{n} pts', { n: cat.base })}</Text>
    </View>
  );
}

function PostArt({ post, score }) {
  const { C, st: s } = useThemed();
  const cat = catById(post.cat);
  if (post.photo) {
    return (
      <View style={s.art}>
        <PhotoCarousel photos={post.photos?.length ? post.photos : [post.photo]} />
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.94)']} locations={[0, 0.28, 0.55, 1]} style={StyleSheet.absoluteFill} />
          <CatTag cat={cat} />
          <ArtLabel cat={cat} title={post.title} place={post.place} verified={post.verified} score={score} />
        </View>
      </View>
    );
  }
  const lit = cat.base > 0;
  return (
    <View style={s.art}>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingBottom: 40 }]}>
        <Halo size={84} intensity={exploitIntensity(cat.base)}>
          <Icon name={cat.icon} size={54} color={lit ? C.auraHot : C.dim} />
        </Halo>
      </View>
      <CatTag cat={cat} />
      <ArtLabel cat={cat} title={post.title} place={post.place} verified={post.verified} score={score} />
    </View>
  );
}

// les photos d'un post : on les fait défiler du doigt, une par une, avec des points en dessous
function PhotoCarousel({ photos }) {
  const [size, setSize] = useState(null);
  const [index, setIndex] = useState(0);
  if (photos.length === 1) return <Image source={{ uri: photos[0] }} style={StyleSheet.absoluteFill} />;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {!!size && (
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
          onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / size.width))}>
          {photos.map((u) => <Image key={u} source={{ uri: u }} style={{ width: size.width, height: size.height }} />)}
        </ScrollView>
      )}
      <View pointerEvents="none" style={carousel.count}>
        <Text style={carousel.countText}>{index + 1}/{photos.length}</Text>
      </View>
      <View pointerEvents="none" style={carousel.dots}>
        {photos.map((u, i) => <View key={u} style={[carousel.dot, i === index && carousel.dotOn]} />)}
      </View>
    </View>
  );
}
const carousel = StyleSheet.create({
  count: { position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  countText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  dots: { position: 'absolute', top: 18, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  dotOn: { backgroundColor: '#fff', width: 16 },
});

// en bas de la photo : le titre de l'exploit en gros, le lieu, et l'aura gagnée qui brille
function ArtLabel({ cat, title, place, verified, score }) {
  const { C, glow } = useThemed();
  return (
    <View style={{ position: 'absolute', left: 16, bottom: 14, right: 16, flexDirection: 'row', alignItems: 'flex-end' }}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={{ color: '#fff', fontSize: 27, lineHeight: 31, fontFamily: FONT.display, letterSpacing: 0.4, textTransform: 'uppercase', textShadowColor: 'rgba(0,0,0,0.8)', textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 } }} numberOfLines={3}>{title || t(cat.label)}</Text>
        {!!place && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5 }}>
            <Icon name={verified ? 'map-marker-check' : 'map-marker-outline'} size={14} color={verified ? C.aura : C.sub} />
            <Text style={{ color: C.sub, marginLeft: 4, fontWeight: '700', fontSize: 12, letterSpacing: 0.3, flexShrink: 1 }} numberOfLines={1}>{verified ? t('{place}, position vérifiée', { place }) : place}</Text>
          </View>
        )}
      </View>
      {score != null && (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[{ color: C.auraHot, fontSize: 40, lineHeight: 44, fontFamily: FONT.display }, glow(18)]}>+{score}</Text>
          <Text style={{ color: C.aura, fontSize: 10, fontWeight: '900', letterSpacing: 2, marginTop: -2 }}>✦ AURA</Text>
        </View>
      )}
    </View>
  );
}

// menu du drapeau : pourquoi signaler ce post
function ReportMenu({ onPick, onClose }) {
  const { C, st: s } = useThemed();
  const options = [
    ['fake', 'emoticon-confused-outline', t('C’est fake'), t('L’exploit est faux ou la photo n’est pas la sienne.')],
    ['hors_sujet', 'help-circle-outline', t('Rien à voir avec l’aura'), t('Ce n’est pas un exploit : selfie, mème, pub…')],
  ];
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 22 }} accessibilityLabel={t('Fermer')}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Glass radius={26} style={{ padding: 18 }}>
            <Text style={{ color: C.text, fontSize: 22, fontFamily: FONT.display, letterSpacing: 0.7, textTransform: 'uppercase', marginBottom: 4 }}>{t('Signaler ce post')}</Text>
            <Text style={[s.meta, { marginBottom: 10 }]}>{t('Après 3 signalements, le post est masqué jusqu’à ce qu’un admin le vérifie.')}</Text>
            {options.map(([id, icon, label, hint]) => (
              <Pressable key={id} onPress={() => onPick(id)} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 16, marginTop: 6, backgroundColor: pressed ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)' })}>
                <Icon name={icon} size={24} color={C.aura} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
                  <Text style={s.meta}>{hint}</Text>
                </View>
              </Pressable>
            ))}
            <Pressable onPress={onClose} style={{ alignSelf: 'center', marginTop: 14 }} hitSlop={10} accessibilityRole="button">
              <Text style={{ color: C.sub, fontWeight: '600' }}>{t('Annuler')}</Text>
            </Pressable>
          </Glass>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// chaque post s'affiche à la couleur du thème équipé par son auteur (visible par tout le monde)
export function PostCard(props) {
  const { people } = useStore();
  const theme = people[props.post.user]?.theme;
  if (!theme) return <PostCardInner {...props} />;
  return (
    <ThemeContext.Provider value={themeById(theme)}>
      <PostCardInner {...props} />
    </ThemeContext.Provider>
  );
}

function PostCardInner({ post, onLike, onDelete, onReport, onKeep, featured = false }) {
  const { C, st: s } = useThemed();
  const { people, openProfile } = useStore();
  const author = people[post.user] || { name: '?', handle: '', aura: 0 };
  const authorAura = author.aura;
  const a = computeAura(post);
  const [open, setOpen] = useState(false);
  const [zoomPhoto, setZoomPhoto] = useState(false);
  // suppression : la poubelle fait apparaître « Maintiens pour supprimer », qu'on garde appuyé
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (!confirmDel || deleting) return undefined;
    const id = setTimeout(() => setConfirmDel(false), 6000);
    return () => clearTimeout(id);
  }, [confirmDel, deleting]);
  const del = async () => {
    setDeleting(true);
    try { await onDelete(post.id); } catch (e) { setDeleting(false); setConfirmDel(false); }
  };
  // signalement : le drapeau ouvre un petit menu avec la raison (fake, ou rien à voir avec l'aura)
  const [reportMenu, setReportMenu] = useState(false);
  const rep = async (reason) => {
    setReportMenu(false);
    try { await onReport(post.id, reason); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } catch { /* réessaiera plus tard */ }
  };
  const [keeping, setKeeping] = useState(false);
  const [showLikers, setShowLikers] = useState(false);
  const [showComments, setShowComments] = useState(false); // liste « qui a liké » (en touchant le nombre de likes)
  const pop = useRef(new Animated.Value(1)).current;
  const float = useRef(new Animated.Value(0)).current;

  const burst = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(0);
  const tapTimer = useRef(null);
  const [viewing, setViewing] = useState(false); // post en plein écran
  useEffect(() => () => clearTimeout(tapTimer.current), []);
  // un tap : le post en plein écran ; deux taps rapides : like
  const onArtPress = () => {
    const now = Date.now();
    clearTimeout(tapTimer.current);
    if (now - lastTap.current < 300) {
      lastTap.current = 0;
      burst.setValue(0);
      Animated.timing(burst, { toValue: 1, duration: 900, useNativeDriver: true }).start();
      if (!post.liked) like();
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } else {
      lastTap.current = now;
      tapTimer.current = setTimeout(() => setViewing(true), 300);
    }
  };

  const like = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 3, useNativeDriver: true }).start();
    if (!post.liked) {
      float.setValue(0);
      Animated.timing(float, { toValue: 1, duration: 900, useNativeDriver: true }).start();
    }
    onLike && onLike(post.id);
  };

  return (
    <Glass radius={28} style={[s.card, featured && { borderColor: 'rgba(255,214,107,0.7)', shadowColor: ULTIMATE_GOLD, shadowOpacity: 0.35, shadowRadius: 20 }]}>
      {featured && (
        <View style={s.featured}>
          <Icon name="crown" size={13} color={ULTIMATE_GOLD} />
          <Text style={{ color: ULTIMATE_GOLD, fontSize: 11, fontWeight: '800', marginLeft: 5 }}>{t('À la une')}</Text>
        </View>
      )}
      <View style={s.cardHead}>
        {/* toucher la photo l'affiche en plein écran ; toucher le nom ouvre la fiche profil */}
        <Pressable onPress={() => (author.photo ? setZoomPhoto(true) : openProfile(post.user))} hitSlop={6} accessibilityRole="imagebutton" accessibilityLabel={author.photo ? t('Agrandir la photo de profil') : t('Voir le profil de {name}', { name: author.name })}>
          <Avatar person={author} size={34} />
        </Pressable>
        <Pressable onPress={() => openProfile(post.user)} style={{ flex: 1, marginLeft: 12 }} accessibilityRole="button" accessibilityLabel={t('Voir le profil de {name}', { name: author.name })}>
          <StyledName person={author} style={s.name} numberOfLines={1}>{author.name} <Text style={s.handle}>{author.handle}</Text></StyledName>
          <Text style={s.meta} numberOfLines={1}>{t(titleFor(authorAura).name)}, {timeAgo(post.date)}</Text>
        </Pressable>
        {zoomPhoto && <PhotoZoom uri={author.photo} onClose={() => setZoomPhoto(false)} />}
        {viewing && <PostViewer postId={post.id} onClose={() => setViewing(false)} />}
        {!!onDelete && (
          confirmDel
            ? <HoldToConfirm label={t('Maintiens pour supprimer')} doneLabel={t('Suppression…')} onConfirm={del} style={{ marginLeft: 8 }} />
            : <Pressable onPress={() => setConfirmDel(true)} hitSlop={8} style={{ marginLeft: 10 }} accessibilityRole="button" accessibilityLabel={t('Supprimer le post')}>
                <Icon name="trash-can-outline" size={20} color={C.dim} />
              </Pressable>
        )}
        {!!onReport && (
          post.reportedByMe
            ? <Icon name="flag" size={20} color={C.dim} style={{ marginLeft: 10 }} accessibilityLabel={t('Tu as signalé ce post')} />
            : <Pressable onPress={() => setReportMenu(true)} hitSlop={8} style={{ marginLeft: 10 }} accessibilityRole="button" accessibilityLabel={t('Signaler ce post')}>
                <Icon name="flag-outline" size={20} color={C.dim} />
              </Pressable>
        )}
      </View>
      {reportMenu && <ReportMenu onPick={rep} onClose={() => setReportMenu(false)} />}

      {showLikers && <LikersSheet post={post} onClose={() => setShowLikers(false)} />}
      {showComments && <CommentsSheet postId={post.id} onClose={() => setShowComments(false)} />}
      {post.flagged && (
        <View style={s.flagBar}>
          <Icon name="flag" size={16} color="#FFB224" />
          <Text style={[s.meta, { flex: 1, marginLeft: 8, color: C.text, lineHeight: 18 }]}>
            {onKeep
              ? t('Signalé {n} fois (fake : {fake}, rien à voir avec l’aura : {off}). Garde-le, ou supprime-le avec la poubelle.', { n: post.reports, fake: post.reports - (post.offTopicReports || 0), off: post.offTopicReports || 0 })
              : t('Signalé par la communauté. Ce post ne rapporte pas d’aura tant qu’il n’est pas vérifié.')}
          </Text>
          {!!onKeep && (
            <Pressable onPress={async () => { setKeeping(true); try { await onKeep(post.id); } finally { setKeeping(false); } }} disabled={keeping} hitSlop={8} accessibilityRole="button" style={{ marginLeft: 10 }}>
              <Text style={{ color: C.aura, fontWeight: '800' }}>{keeping ? '…' : t('Garder')}</Text>
            </Pressable>
          )}
        </View>
      )}

      <Pressable onPress={onArtPress} accessibilityHint={t('Touche deux fois pour liker')} accessibilityLabel={t('Aura gagnée : {n}. Voir le calcul', { n: a.total })}>
        <PostArt post={post} score={a.total} />
        <LikeBurst v={burst} />
      </Pressable>

      <View style={{ padding: 14 }}>
        {!!post.caption && <Text style={s.caption}>{post.caption}</Text>}

        <View style={s.actions}>
          <Pressable onPress={like} style={s.likeBtn} hitSlop={10} accessibilityRole="button" accessibilityLabel={post.liked ? t('Retirer le like') : t('Liker')}>
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <LiquidHeart liked={post.liked} size={24} color={C.aura} idle={C.text} />
            </Animated.View>
            <Text style={s.likeCount} onPress={post.likes ? () => setShowLikers(true) : undefined} accessibilityRole={post.likes ? 'button' : undefined} accessibilityLabel={post.likes ? t('Voir qui a liké « {title} »', { title: post.title }) : undefined}>{num(post.likes)}</Text>
            <Animated.Text
              pointerEvents="none"
              style={[s.floatText, { opacity: float.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }), transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) }] }]}
            >
              {t('✦ aura')}
            </Animated.Text>
          </Pressable>
          <Pressable onPress={() => setShowComments(true)} style={[s.likeBtn, { marginLeft: 18 }]} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Commentaires')}>
            <Icon name="comment-outline" size={23} color={C.text} />
            <Text style={s.likeCount}>{num(post.comments || 0)}</Text>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => setOpen(!open)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityRole="button">
            <Text style={{ color: C.sub, fontWeight: '800', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' }}>{open ? t('Masquer le calcul') : t('Voir le calcul')}</Text>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={C.sub} style={{ marginLeft: 2 }} />
          </Pressable>
        </View>

        {open && (
          <View style={s.breakdown}>
            <Row k={t('Exploit')} v={t('{n} pts', { n: a.base })} />
            <Row k={t('Taux de likes pondéré')} v={`${Math.round(a.rate * 100)} %`} />
            <Row k={t('Multiplicateur')} v={`× ${a.mult.toFixed(2)}`} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: 6 }} />
            <Row k={t('Aura gagnée')} v={`${a.total} ✦`} strong />
            {a.base === 0 && <Text style={[s.meta, { marginTop: 6 }]}>{t("Pas d'exploit, pas d'aura, même avec 10 000 likes.")}</Text>}
          </View>
        )}
      </View>
    </Glass>
  );
}

// le cœur qui grossit au milieu de la photo, et des éclats d'aura qui partent en étoile
const BURST_RAYS = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);
function LikeBurst({ v }) {
  const { C } = useThemed();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      {BURST_RAYS.map((a, i) => (
        <Animated.View key={i} style={{ position: 'absolute', opacity: v.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 0.6, 0] }),
          transform: [
            { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(a) * 110] }) },
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(a) * 110] }) },
            { scale: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1, 0.4] }) },
          ] }}>
          <Icon name="star-four-points" size={i % 2 ? 14 : 20} color={C.auraHot} />
        </Animated.View>
      ))}
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.12, 0.65, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0.3, 1.25, 1, 1.05] }) }] }}>
        <Icon name="heart" size={96} color={C.aura} style={{ textShadowColor: C.aura, textShadowRadius: 24, textShadowOffset: { width: 0, height: 0 } }} />
      </Animated.View>
    </View>
  );
}

function Row({ k, v, strong }) {
  const { C } = useThemed();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: strong ? C.text : C.sub, fontWeight: strong ? '700' : '500' }}>{k}</Text>
      <Text style={{ color: strong ? C.aura : C.text, fontWeight: '700' }}>{v}</Text>
    </View>
  );
}

export const TABS = [
  { id: 'feed', icon: 'home-variant-outline', iconOn: 'home-variant', label: 'Feed' },
  { id: 'rank', icon: 'podium', iconOn: 'podium', label: 'Classement' },
  { id: 'friends', icon: 'account-multiple-outline', iconOn: 'account-multiple', label: 'Amis' },
  { id: 'badges', icon: 'shield-star-outline', iconOn: 'shield-star', label: 'Badges' },
  { id: 'lore', icon: 'account-circle-outline', iconOn: 'account-circle', label: 'Lore' },
];

// pastille avec le nombre de demandes d'amis reçues
export function CountDot({ n, style }) {
  const { C } = useThemed();
  if (!n) return null;
  return (
    <View style={[{ position: 'absolute', minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.aura, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.5)' }, style]}>
      <Text style={{ color: C.bg, fontSize: 10, fontWeight: '800' }}>{n > 9 ? '9+' : n}</Text>
    </View>
  );
}

// barre d'onglets : une capsule noire ; l'onglet actif s'allume (icône + trait de lumière),
// et le bouton + est un bloc de lumière à la couleur de l'aura
export function TabBar({ tab, setTab, bottom }) {
  const { C, price, st: s, glow } = useThemed();
  const { incoming } = useStore();
  const plusPress = usePressScale(0.9);
  return (
    <View style={[s.tabWrap, { bottom: Math.max(bottom, 14) }]}>
      <Glass radius={30} interactive style={s.tabBar}>
        {TABS.map((tb) => {
          const active = tab === tb.id;
          return (
            <Pressable key={tb.id} onPress={() => setTab(tb.id)} style={s.tabItem} accessibilityRole="tab" accessibilityState={{ selected: active }}>
              <View>
                <Icon name={active ? tb.iconOn : tb.icon} size={23} color={active ? C.auraHot : C.dim} style={active ? glow(12) : null} />
                {tb.id === 'friends' && <CountDot n={incoming.length} style={{ top: -4, right: -10 }} />}
              </View>
              <Text numberOfLines={1} style={{ color: active ? C.aura : C.dim, fontSize: 11, fontFamily: FONT.display, letterSpacing: 0.2, textTransform: 'uppercase', marginTop: 3 }}>{t(tb.label)}</Text>
              <View style={[s.tabLight, active && { backgroundColor: C.aura, shadowColor: C.aura, shadowOpacity: 1, shadowRadius: 8 }]} />
            </Pressable>
          );
        })}
      </Glass>
      <Pressable onPress={() => setTab('post')} onPressIn={plusPress.onPressIn} onPressOut={plusPress.onPressOut} accessibilityRole="button" accessibilityLabel={t('Nouvel exploit')}>
       <Animated.View style={[plusPress.style, { shadowColor: C.aura, shadowOpacity: 0.7, shadowRadius: 20, borderRadius: 20 }]}>
        <Glass radius={26} interactive tint={C.aura} solid={C.aura} style={s.plus}>
          {price > 0 && <Shimmer />}
          <Icon name="plus" size={32} color={C.bg} />
        </Glass>
       </Animated.View>
      </Pressable>
    </View>
  );
}

const makeStyles = ({ C, auraAlpha, glow }) => StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  chipText: { color: C.auraHot, fontFamily: FONT.display, fontSize: 15, letterSpacing: 0.4, ...glow(10) },
  card: { marginBottom: 22 },
  featured: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: 14, marginTop: 12, marginBottom: -4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255,214,107,0.12)', borderWidth: 1, borderColor: 'rgba(255,214,107,0.4)' },
  cardHead: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  flagBar: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, marginBottom: 10, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,178,36,0.1)', borderWidth: 1, borderColor: 'rgba(255,178,36,0.35)' },
  name: { color: C.text, fontWeight: '800', fontSize: 15 },
  handle: { color: C.sub, fontWeight: '500', fontSize: 13 },
  meta: { color: C.sub, fontSize: 12, fontWeight: '500' },
  art: { height: 400, overflow: 'hidden', backgroundColor: '#07070A' },
  caption: { color: C.text, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 16 },
  likeBtn: { flexDirection: 'row', alignItems: 'center' },
  likeCount: { color: C.text, fontWeight: '700', marginLeft: 6 },
  floatText: { position: 'absolute', left: 0, top: -6, color: C.aura, fontWeight: '800', fontSize: 14, ...glow(10) },
  breakdown: { marginTop: 12, backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 10, padding: 12, borderLeftWidth: 2, borderLeftColor: C.aura },
  tabWrap: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabBar: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 4, paddingTop: 9, paddingBottom: 5 },
  tabItem: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
  tabLight: { width: 16, height: 3, borderRadius: 2, marginTop: 5, backgroundColor: 'transparent' },
  plus: { width: 62, height: 62, alignItems: 'center', justifyContent: 'center' },
});
