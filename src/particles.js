import React, { useMemo, useState } from 'react';
import { View, Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useTheme } from './theme';
import { useLoop } from './motion';

// ─── L'ambiance animée de chaque thème, par-dessus le décor et sous l'interface ─
// neige (Givre), braises (Braise), lucioles (Jade), poussière de lumière (Lumière blanche),
// comètes (Comète), étincelles (Spectre), poussière d'aurore (Aurore boréale).

const COUNT = { snow: 26, embers: 18, fireflies: 14, motes: 16, comets: 4, sparkles: 16, aurora: 18 };

function seeded(seed) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}

export function ThemeParticles() {
  const t = useTheme();
  const win = useWindowDimensions();
  const [size, setSize] = useState(null);
  const w = size?.width || win.width;
  const h = size?.height || win.height;
  const type = t.particles || 'none';
  const n = COUNT[type] || 0;

  const seeds = useMemo(() => {
    const rnd = seeded(type.length * 97 + 13);
    return Array.from({ length: n }, (_, i) => ({
      x: rnd(), y: rnd(), size: rnd(), dur: rnd(), delay: rnd(), second: i % 2 === 1,
    }));
  }, [type, n]);

  if (!n) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {seeds.map((p, i) => <Particle key={`${type}${i}`} type={type} p={p} w={w} h={h} t={t} />)}
    </View>
  );
}

function Particle({ type, p, w, h, t }) {
  const { C, auraAlpha, aura2Alpha } = t;
  const falling = type === 'snow' || type === 'embers' || type === 'motes' || type === 'aurora';
  const dur = {
    snow: 9000 + p.dur * 7000, embers: 5000 + p.dur * 4000, motes: 12000 + p.dur * 8000, aurora: 10000 + p.dur * 7000,
    fireflies: 1800 + p.dur * 2200, sparkles: 1200 + p.dur * 1600, comets: 7000 + p.dur * 6000,
  }[type];
  const v = useLoop(dur, { linear: falling || type === 'comets', delay: p.delay * (type === 'comets' ? 6000 : dur) });
  const x = p.x * w;

  if (type === 'snow') {
    const s = 2 + p.size * 3.5;
    return (
      <Animated.View style={{ position: 'absolute', left: x, top: -10, width: s, height: s, borderRadius: s, backgroundColor: '#FFFFFF', opacity: 0.55 + p.size * 0.4,
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, h + 20] }) },
          { translateX: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 14, 0, -14, 0] }) },
        ] }} />
    );
  }
  if (type === 'embers' || type === 'motes' || type === 'aurora') {
    // particules qui montent et s'éteignent
    const s = type === 'motes' ? 4 + p.size * 5 : 2 + p.size * 3;
    const color = type === 'aurora' ? (p.second ? aura2Alpha(0.9) : auraAlpha(0.9)) : type === 'motes' ? 'rgba(255,255,255,0.6)' : C.aura;
    const rise = type === 'embers' ? h * 0.65 : h * 0.9;
    return (
      <Animated.View style={{ position: 'absolute', left: x, top: h * (0.75 + p.y * 0.3), width: s, height: s, borderRadius: s, backgroundColor: color,
        shadowColor: type === 'motes' ? '#FFFFFF' : C.aura, shadowOpacity: 1, shadowRadius: s * 1.5,
        opacity: v.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 0.8, 0] }),
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] }) },
          { translateX: v.interpolate({ inputRange: [0, 0.3, 0.6, 1], outputRange: [0, type === 'embers' ? 16 : 10, -8, 6] }) },
        ] }} />
    );
  }
  if (type === 'fireflies') {
    const s = 3 + p.size * 3;
    return (
      <Animated.View style={{ position: 'absolute', left: x, top: p.y * h, width: s, height: s, borderRadius: s, backgroundColor: C.auraHot,
        shadowColor: C.aura, shadowOpacity: 1, shadowRadius: 8, opacity: v,
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 10 - p.size * 20] }) },
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -8 + p.dur * 16] }) },
        ] }} />
    );
  }
  if (type === 'sparkles') {
    const s = 8 + p.size * 10;
    return (
      <Animated.View style={{ position: 'absolute', left: x, top: p.y * h, opacity: v,
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>
        <Icon name="star-four-points" size={s} color={p.second ? aura2Alpha(0.95) : C.auraHot} />
      </Animated.View>
    );
  }
  if (type === 'comets') {
    // une comète traverse l'écran en diagonale de temps en temps
    const len = 70 + p.size * 80;
    const dx = w * 0.7;
    const dy = h * 0.35;
    return (
      <Animated.View style={{ position: 'absolute', left: -len, top: p.y * h * 0.5,
        opacity: v.interpolate({ inputRange: [0, 0.02, 0.14, 0.18, 1], outputRange: [0, 1, 1, 0, 0] }),
        transform: [
          { translateX: v.interpolate({ inputRange: [0, 0.18, 1], outputRange: [x * 0.5, x * 0.5 + dx, x * 0.5 + dx] }) },
          { translateY: v.interpolate({ inputRange: [0, 0.18, 1], outputRange: [0, dy, dy] }) },
          { rotate: `${(Math.atan2(dy, dx) * 180) / Math.PI}deg` },
        ] }}>
        <LinearGradient colors={[auraAlpha(0), auraAlpha(0.9), '#FFFFFF']} locations={[0, 0.85, 1]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ width: len, height: 3, borderRadius: 2 }} />
      </Animated.View>
    );
  }
  return null;
}
