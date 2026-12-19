import React, { useMemo, useState } from 'react';
import { View, Animated, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect, Circle, Path, Ellipse, G } from 'react-native-svg';
import { LinearGradient as Gradient } from 'expo-linear-gradient';
import { useTheme } from './theme';
import { useLoop } from './motion';

// ─── Décors animés : le paysage derrière toute l'appli ──────────────────
// Chaque couche animée est une vue native à part (opacité, translation, rotation) :
// les animations tournent sur le thread natif et ne ralentissent pas l'appli.

// générateur pseudo-aléatoire à graine fixe : le ciel est le même à chaque ouverture
function seeded(seed) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

const Fill = ({ children, style }) => <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;

// étoiles réparties en trois couches qui scintillent chacune à son rythme
function Stars({ w, h, count, maxY = 0.62, seed = 42 }) {
  const layers = useMemo(() => {
    const rnd = seeded(seed);
    const L = [[], [], []];
    for (let i = 0; i < count; i++) L[i % 3].push({ x: rnd() * w, y: rnd() * h * maxY, r: 0.4 + rnd() * 1.2, o: 0.3 + rnd() * 0.6 });
    return L;
  }, [w, h, count, maxY, seed]);
  const a = useLoop(2400);
  const b = useLoop(3300, { delay: 700 });
  const c = useLoop(4100, { delay: 1500 });
  return [a, b, c].map((v, i) => (
    <Fill key={i} style={{ opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) }}>
      <Svg width={w} height={h}>{layers[i].map((st, j) => <Circle key={j} cx={st.x} cy={st.y} r={st.r} fill="#FFFFFF" fillOpacity={st.o} />)}</Svg>
    </Fill>
  ));
}

// une étoile filante de temps en temps
function ShootingStar({ w, h, every = 8000, x = 0.12, y = 0.06 }) {
  const v = useLoop(every, { linear: true, delay: 1200 });
  const dx = w * 0.5;
  const dy = h * 0.2;
  const angle = `${(Math.atan2(dy, dx) * 180) / Math.PI}deg`;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: w * x, top: h * y,
        opacity: v.interpolate({ inputRange: [0, 0.01, 0.08, 0.1, 1], outputRange: [0, 1, 1, 0, 0] }),
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, dx, dx] }) },
          { translateY: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, dy, dy] }) },
          { rotate: angle },
        ],
      }}
    >
      <Gradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.95)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ width: Math.max(60, w * 0.18), height: 2, borderRadius: 1 }} />
    </Animated.View>
  );
}

function ridge(w, h, base, amp, steps, seed) {
  const rnd = seeded(seed);
  // déborde de l'écran pour ne jamais laisser de bord vide
  let d = `M0 ${h * 3} L0 ${h * base}`;
  for (let i = 1; i <= steps; i++) {
    const x = (w * 1.3 * i) / steps;
    const peak = i % 2 ? 1 : 0.45;
    d += ` L${x.toFixed(1)} ${(h * (base - amp * peak * (0.35 + rnd() * 0.65))).toFixed(1)}`;
  }
  return d + ` L${w * 1.3} ${h * 3} Z`;
}

function Moon({ w, h, x, y, uid }) {
  const r = Math.min(w, h) * 0.035;
  const glow = useLoop(5000);
  return (
    <>
      <Fill style={{ opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }) }}>
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={uid + "moonGlow"} cx={w * x} cy={h * y} r={r * 6} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.3" />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={w * x} cy={h * y} r={r * 6} fill={`url(#${uid}moonGlow)`} />
        </Svg>
      </Fill>
      <Fill><Svg width={w} height={h}><Circle cx={w * x} cy={h * y} r={r} fill="#F5F1E6" /></Svg></Fill>
    </>
  );
}

// ─── Nuit en montagne ───
function Mountains({ w, h, C, uid }) {
  const far = useMemo(() => ridge(w, h, 0.74, 0.16, Math.max(8, Math.round(w / 70)), 7), [w, h]);
  const mid = useMemo(() => ridge(w, h, 0.83, 0.13, Math.max(6, Math.round(w / 95)), 19), [w, h]);
  const near = useMemo(() => ridge(w, h, 0.92, 0.1, Math.max(5, Math.round(w / 130)), 31), [w, h]);
  return (
    <>
      <Fill>
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={uid + "mSky"} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#070B1F" />
              <Stop offset="0.45" stopColor="#141B42" />
              <Stop offset="0.75" stopColor="#2A2D5A" />
              <Stop offset="1" stopColor="#3B3560" />
            </LinearGradient>
            <RadialGradient id={uid + "mAur"} cx={w * 0.28} cy={h * 0.3} rx={w * 0.75} ry={h * 0.28} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={C.aura} stopOpacity="0.3" />
              <Stop offset="1" stopColor={C.aura} stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id={uid + "mHor"} cx={w * 0.5} cy={h * 0.8} rx={w * 0.9} ry={h * 0.3} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={C.aura} stopOpacity="0.42" />
              <Stop offset="1" stopColor={C.aura} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width={w} height={h} fill={`url(#${uid}mSky)`} />
          <Rect width={w} height={h} fill={`url(#${uid}mAur)`} />
          <Rect width={w} height={h} fill={`url(#${uid}mHor)`} />
        </Svg>
      </Fill>
      <Stars w={w} h={h} count={Math.round(Math.min(160, (w * h) / 9000))} />
      <ShootingStar w={w} h={h} />
      <Moon w={w} h={h} x={0.8} y={0.13} uid={uid} />
      <Fill>
        <Svg width={w} height={h}>
          <Path d={far} fill="#232552" />
          <Path d={mid} fill="#161A3E" />
          <Path d={near} fill="#0B0E26" />
        </Svg>
      </Fill>
    </>
  );
}

// ─── Océan de nuit ───
function waveLines(w, h, top) {
  // lignes de vagues périodiques sur 2 largeurs : la translation boucle sans saut
  const lines = [];
  for (let k = 0; k < 9; k++) {
    const y = h * (top + 0.04 + k * 0.042);
    const amp = 2 + k * 0.8;
    const period = w / (3 - k * 0.2);
    let d = `M0 ${y}`;
    for (let x = 0; x <= w * 2; x += period / 8) d += ` L${x.toFixed(1)} ${(y + Math.sin((x / period) * Math.PI * 2) * amp).toFixed(1)}`;
    lines.push({ d, o: 0.05 + k * 0.012 });
  }
  return lines;
}

function Ocean({ w, h, C, uid }) {
  const horizon = 0.6;
  const lines = useMemo(() => waveLines(w, h, horizon), [w, h]);
  const drift = useLoop(14000, { linear: true });
  const shimmer = useLoop(1800);
  const mx = 0.7;
  return (
    <>
      <Fill>
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={uid + "oSky"} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#070C24" />
              <Stop offset={String(horizon * 0.8)} stopColor="#1B2557" />
              <Stop offset={String(horizon)} stopColor="#3A3F78" />
            </LinearGradient>
            <LinearGradient id={uid + "oSea"} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#141E48" />
              <Stop offset="1" stopColor="#040817" />
            </LinearGradient>
            <RadialGradient id={uid + "oHor"} cx={w * mx} cy={h * horizon} rx={w * 0.8} ry={h * 0.18} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={C.aura} stopOpacity="0.35" />
              <Stop offset="1" stopColor={C.aura} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width={w} height={h} fill={`url(#${uid}oSky)`} />
          <Rect y={h * horizon} width={w} height={h * (1 - horizon) + 2} fill={`url(#${uid}oSea)`} />
          <Rect width={w} height={h} fill={`url(#${uid}oHor)`} />
          <Path d={`M0 ${h * horizon} L${w * 0.08} ${h * (horizon - 0.025)} L${w * 0.16} ${h * (horizon - 0.012)} L${w * 0.24} ${h * horizon} Z`} fill="#0C1233" />
        </Svg>
      </Fill>
      <Stars w={w} h={h} count={Math.round(Math.min(120, (w * h) / 11000))} maxY={horizon - 0.04} seed={7} />
      <ShootingStar w={w} h={h} every={10000} x={0.05} y={0.08} />
      <Moon w={w} h={h} x={mx} y={0.2} uid={uid} />
      {/* reflet de la lune : deux couches qui s'allument à tour de rôle */}
      {[0, 1].map((k) => (
        <Fill key={k} style={{ opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: k ? [0.2, 0.9] : [0.9, 0.2] }) }}>
          <Svg width={w} height={h}>
            {Array.from({ length: 10 }).map((_, i) => {
              const y = h * (horizon + 0.02 + i * 0.03);
              const half = w * (0.025 + i * 0.008) * (k ? 0.8 : 1.1);
              return <Rect key={i} x={w * mx - half + (i % 2 ? 4 : -4) * (k ? 1 : -1)} y={y} width={half * 2} height={1.6 + i * 0.25} rx={1} fill="#FFF6DD" fillOpacity={0.5 - i * 0.035} />;
            })}
          </Svg>
        </Fill>
      ))}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: w * 2, height: h, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -w / 3] }) }] }}>
        <Svg width={w * 2} height={h}>{lines.map((l, i) => <Path key={i} d={l.d} stroke="#FFFFFF" strokeOpacity={l.o} strokeWidth={1} fill="none" />)}</Svg>
      </Animated.View>
    </>
  );
}

// ─── Aurore boréale ───
function ribbon(w, h, y0, thick, phase) {
  // bande entre deux sinusoïdes, périodique sur une largeur d'écran
  const top = [];
  const bottom = [];
  for (let i = 0; i <= 48; i++) {
    const x = (w * 2 * i) / 48;
    const t = (x / w) * Math.PI * 2 + phase;
    const y = h * (y0 + 0.07 * Math.sin(t) + 0.025 * Math.sin(t * 2.3));
    const th = h * thick * (0.6 + 0.4 * Math.sin(t * 1.5 + 1));
    top.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
    bottom.unshift(`${x.toFixed(1)} ${(y + th).toFixed(1)}`);
  }
  return `M${top.join(' L')} L${bottom.join(' L')} Z`;
}

function Aurora({ w, h, C, aura2Alpha, auraAlpha, uid }) {
  const r1 = useMemo(() => ribbon(w, h, 0.16, 0.16, 0), [w, h]);
  const r2 = useMemo(() => ribbon(w, h, 0.26, 0.12, 2.1), [w, h]);
  const far = useMemo(() => ridge(w, h, 0.8, 0.15, Math.max(7, Math.round(w / 80)), 11), [w, h]);
  const near = useMemo(() => ridge(w, h, 0.9, 0.09, Math.max(5, Math.round(w / 120)), 23), [w, h]);
  const d1 = useLoop(26000, { linear: true });
  const d2 = useLoop(38000, { linear: true });
  const glow = useLoop(4200);
  const band = (d, id, alphaFn, drift, op) => (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: w * 2, height: h, opacity: op, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [0, -w] }) }] }}>
      <Svg width={w * 2} height={h}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={alphaFn(1)} stopOpacity="0" />
            <Stop offset="0.55" stopColor={alphaFn(1)} stopOpacity="0.55" />
            <Stop offset="1" stopColor={alphaFn(1)} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Path d={d} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
  return (
    <>
      <Fill>
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={uid + "aSky"} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#03101A" />
              <Stop offset="0.6" stopColor="#0A2535" />
              <Stop offset="1" stopColor="#163A48" />
            </LinearGradient>
          </Defs>
          <Rect width={w} height={h} fill={`url(#${uid}aSky)`} />
        </Svg>
      </Fill>
      <Stars w={w} h={h} count={Math.round(Math.min(150, (w * h) / 9500))} maxY={0.75} seed={99} />
      {band(r1, uid + 'rib1', auraAlpha, d1, glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }))}
      {band(r2, uid + 'rib2', aura2Alpha, d2, glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }))}
      <Fill>
        <Svg width={w} height={h}>
          <Path d={far} fill="#12303D" />
          <Path d={near} fill="#071820" />
        </Svg>
      </Fill>
    </>
  );
}

// ─── Cosmos ───
function Cosmos({ w, h, C, uid }) {
  const spin = useLoop(90000, { linear: true });
  const pr = Math.min(w, h) * 0.11;
  const size = Math.hypot(w, h) * 1.1; // calque de nébuleuse assez grand pour tourner sans laisser de coin vide
  return (
    <>
      <Fill><Svg width={w} height={h}><Rect width={w} height={h} fill="#05030F" /></Svg></Fill>
      <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, left: (w - size) / 2, top: (h - size) / 2, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <Svg width={size} height={size}>
          <Defs>
            <RadialGradient id={uid + "neb1"} cx={size * 0.38} cy={size * 0.4} rx={size * 0.32} ry={size * 0.2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={C.aura} stopOpacity="0.38" />
              <Stop offset="1" stopColor={C.aura} stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id={uid + "neb2"} cx={size * 0.62} cy={size * 0.6} rx={size * 0.3} ry={size * 0.22} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#7B5CFF" stopOpacity="0.32" />
              <Stop offset="1" stopColor="#7B5CFF" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id={uid + "neb3"} cx={size * 0.55} cy={size * 0.35} rx={size * 0.2} ry={size * 0.14} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#3FA7FF" stopOpacity="0.22" />
              <Stop offset="1" stopColor="#3FA7FF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width={size} height={size} fill={`url(#${uid}neb1)`} />
          <Rect width={size} height={size} fill={`url(#${uid}neb2)`} />
          <Rect width={size} height={size} fill={`url(#${uid}neb3)`} />
        </Svg>
      </Animated.View>
      <Stars w={w} h={h} count={Math.round(Math.min(240, (w * h) / 5500))} maxY={1} seed={5} />
      <ShootingStar w={w} h={h} every={6000} x={0.55} y={0.05} />
      <Fill>
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={uid + "planet"} cx={w * 0.78 - pr * 0.4} cy={h * 0.78 - pr * 0.4} r={pr * 1.5} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={C.auraHot} />
              <Stop offset="0.5" stopColor={C.aura} />
              <Stop offset="1" stopColor="#1A1040" />
            </RadialGradient>
          </Defs>
          <G rotation={-18} origin={`${w * 0.78}, ${h * 0.78}`}>
            <Ellipse cx={w * 0.78} cy={h * 0.78} rx={pr * 1.9} ry={pr * 0.45} fill="none" stroke={C.auraHot} strokeOpacity="0.35" strokeWidth={pr * 0.12} />
          </G>
          <Circle cx={w * 0.78} cy={h * 0.78} r={pr} fill={`url(#${uid}planet)`} />
          <G rotation={-18} origin={`${w * 0.78}, ${h * 0.78}`}>
            <Path d={`M${w * 0.78 - pr * 1.9} ${h * 0.78} A${pr * 1.9} ${pr * 0.45} 0 0 0 ${w * 0.78 + pr * 1.9} ${h * 0.78}`} fill="none" stroke={C.auraHot} strokeOpacity="0.5" strokeWidth={pr * 0.12} />
          </G>
        </Svg>
      </Fill>
    </>
  );
}

let backdropCount = 0;

const SCENES = { montagne: Mountains, ocean: Ocean, aurore: Aurora, cosmos: Cosmos };

// Remplit son parent : l'écran entier derrière l'appli, ou une vignette dans la boutique.
export function AuraBackdrop({ scene = 'montagne', style }) {
  const theme = useTheme();
  const win = useWindowDimensions();
  const [size, setSize] = useState(null);
  const [uid] = useState(() => `bd${++backdropCount}_`); // ids SVG propres à chaque décor affiché
  const w = Math.round(size?.width || win.width);
  const h = Math.round(size?.height || win.height);
  const Scene = SCENES[scene] || Mountains;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#070B1F' }, style]} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {w > 0 && h > 0 && <Scene w={w} h={h} uid={uid} {...theme} />}
      {/* chaque thème payant teinte tout le ciel de sa couleur */}
      {theme.sky > 0 && <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.auraAlpha(theme.sky) }]} />}
    </View>
  );
}
