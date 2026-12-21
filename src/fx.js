// Micro-animations réutilisables : onglet glissant, cœur liquide, maintenir pour confirmer,
// bouton qui devient une barre, mots qui apparaissent un par un, squelette de chargement.
// Toutes respectent le réglage « réduire les animations » du téléphone.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, Easing, StyleSheet } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { themedStyles, FONT } from './theme';
import { useReduceMotion, useLoop } from './motion';
import { Glass } from './components';

const useThemed = themedStyles(() => ({}));
const tap = (style) => Haptics.impactAsync(style).catch(() => {});

// ─── Onglet glissant ───────────────────────────────────────────────────
// La pastille de l'onglet choisi glisse d'un onglet à l'autre (au lieu d'apparaître d'un coup).
export function Segmented({ options, value, onChange, style, glassProps, textStyle, textOnStyle }) {
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o[0] === value));
  const x = useRef(new Animated.Value(idx)).current;
  const squash = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) { x.setValue(idx); return; }
    // la pastille s'étire un peu pendant le trajet, puis reprend sa forme
    Animated.parallel([
      Animated.spring(x, { toValue: idx, friction: 9, tension: 140, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(squash, { toValue: 1.12, duration: 110, useNativeDriver: true }),
        Animated.spring(squash, { toValue: 1, friction: 5, useNativeDriver: true }),
      ]),
    ]).start();
  }, [idx, reduce]);
  const seg = w > 0 ? (w - 8) / options.length : 0;
  return (
    <Glass radius={999} {...glassProps} style={[{ flexDirection: 'row', padding: 4 }, style]}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none" />
      {seg > 0 && (
        <Animated.View pointerEvents="none" style={{
          position: 'absolute', top: 4, bottom: 4, left: 4, width: seg, borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
          transform: [{ translateX: Animated.multiply(x, seg) }, { scaleX: squash }],
        }} />
      )}
      {options.map(([key, label, icon]) => {
        const on = key === value;
        return (
          <Pressable key={key} onPress={() => { if (!on) { tap(Haptics.ImpactFeedbackStyle.Light); onChange(key); } }}
            style={{ flex: 1, borderRadius: 999, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}
            accessibilityRole="tab" accessibilityState={{ selected: on }}>
            {!!icon && <Icon name={icon} size={15} color={(on ? textOnStyle : textStyle)?.color} style={{ marginRight: 6 }} />}
            <Text style={on ? textOnStyle : textStyle}>{label}</Text>
          </Pressable>
        );
      })}
    </Glass>
  );
}

// ─── Cœur liquide ──────────────────────────────────────────────────────
// Liker remplit le cœur comme un liquide qui monte ; retirer le like le vide.
export function LiquidHeart({ liked, size = 24, color, idle }) {
  const reduce = useReduceMotion();
  const fill = useRef(new Animated.Value(liked ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; fill.setValue(liked ? 1 : 0); return; }
    if (reduce) { fill.setValue(liked ? 1 : 0); return; }
    Animated.timing(fill, { toValue: liked ? 1 : 0, duration: liked ? 520 : 300, easing: liked ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: false }).start();
  }, [liked, reduce]);
  const h = fill.interpolate({ inputRange: [0, 1], outputRange: [0, size] });
  return (
    <View style={{ width: size, height: size }}>
      <Icon name="heart-outline" size={size} color={idle} style={StyleSheet.absoluteFill} />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, overflow: 'hidden' }}>
        <Icon name="heart" size={size} color={color} style={{ position: 'absolute', bottom: 0, left: 0 }} />
      </Animated.View>
    </View>
  );
}

// ─── Maintenir pour confirmer ──────────────────────────────────────────
// Le bouton se remplit tant qu'on appuie ; lâcher avant la fin annule. Pas de fenêtre « Êtes-vous sûr ? ».
export function HoldToConfirm({ label, doneLabel, onConfirm, color = '#E5484D', duration = 1100, style }) {
  const reduce = useReduceMotion();
  const p = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const anim = useRef(null);
  const start = () => {
    if (done) return;
    tap(Haptics.ImpactFeedbackStyle.Light);
    anim.current = Animated.timing(p, { toValue: 1, duration: reduce ? 600 : duration, easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => {
      if (!finished) return;
      setDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      onConfirm();
    });
  };
  const cancel = () => {
    if (done) return;
    anim.current?.stop();
    Animated.timing(p, { toValue: 0, duration: 220, useNativeDriver: false }).start();
  };
  return (
    <Pressable onPressIn={start} onPressOut={cancel} accessibilityRole="button" accessibilityHint={label} style={style}>
      <View style={{ borderRadius: 999, overflow: 'hidden', backgroundColor: 'rgba(229,72,77,0.16)', borderWidth: 1, borderColor: 'rgba(229,72,77,0.45)', paddingHorizontal: 12, paddingVertical: 6, flexDirection: 'row', alignItems: 'center' }}>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: color, width: p.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        <Icon name="trash-can-outline" size={15} color="#FFFFFF" />
        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12, marginLeft: 5 }}>{done ? doneLabel : label}</Text>
      </View>
    </Pressable>
  );
}

// ─── Bouton qui devient une barre ──────────────────────────────────────
// À l'envoi, le bouton s'aplatit en barre de progression, puis redevient un bouton « envoyé ».
// state : idle | sending | done
export function MorphButton({ label, sendingLabel, doneLabel, state, onPress, disabled, style }) {
  const { C } = useThemed();
  const reduce = useReduceMotion();
  const squeeze = useRef(new Animated.Value(0)).current; // 0 = bouton, 1 = barre
  const prog = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = reduce ? 0 : 1;
    if (state === 'sending') {
      prog.setValue(0);
      Animated.sequence([
        Animated.timing(squeeze, { toValue: 1, duration: 260 * d, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        // on ne connaît pas la progression réelle de l'envoi : la barre avance vite puis ralentit vers 90 %
        Animated.timing(prog, { toValue: 0.9, duration: 4500 * d, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      ]).start();
    } else if (state === 'done') {
      Animated.sequence([
        Animated.timing(prog, { toValue: 1, duration: 220 * d, useNativeDriver: false }),
        Animated.spring(squeeze, { toValue: 0, friction: 6, tension: 120, useNativeDriver: false }),
      ]).start();
    } else {
      squeeze.setValue(0); prog.setValue(0);
    }
  }, [state, reduce]);
  const green = '#22C55E';
  const isDone = state === 'done';
  const height = squeeze.interpolate({ inputRange: [0, 1], outputRange: [54, 8] });
  const textOpacity = squeeze.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <Pressable onPress={onPress} disabled={disabled || state !== 'idle'} accessibilityRole="button"
      accessibilityLabel={state === 'sending' ? sendingLabel : isDone ? doneLabel : label}
      style={[{ opacity: disabled && state === 'idle' ? 0.4 : 1, height: 54, justifyContent: 'center' }, style]}>
      <Animated.View style={{ height, borderRadius: 22, overflow: 'hidden', backgroundColor: isDone ? green : state === 'sending' ? 'rgba(255,255,255,0.14)' : C.aura, alignItems: 'center', justifyContent: 'center' }}>
        {state !== 'idle' && (
          <Animated.View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: green, width: prog.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        )}
        <Animated.View style={{ opacity: textOpacity, flexDirection: 'row', alignItems: 'center' }}>
          {isDone && <Icon name="check" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />}
          <Text style={{ color: isDone ? '#FFFFFF' : C.bg, fontFamily: FONT.display, fontSize: 16, letterSpacing: 0.7, textTransform: 'uppercase' }}>{isDone ? doneLabel : label}</Text>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

// ─── Mots qui apparaissent un par un ───────────────────────────────────
// Rejoue l'apparition à chaque changement de texte.
export function WordReveal({ text, style, delay = 0, stagger = 45, align = 'center' }) {
  const reduce = useReduceMotion();
  const words = text.split(' ');
  const vals = useRef([]);
  if (vals.current.length !== words.length) vals.current = words.map(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) { vals.current.forEach((v) => v.setValue(1)); return; }
    vals.current.forEach((v) => v.setValue(0));
    Animated.stagger(stagger, vals.current.map((v) => Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start();
  }, [text, reduce]);
  const { textAlign, ...rest } = StyleSheet.flatten(style) || {};
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: align === 'center' ? 'center' : 'flex-start' }} accessible accessibilityLabel={text}>
      {words.map((wd, i) => {
        const v = vals.current[i];
        return (
          <Animated.Text key={`${i}-${wd}`} style={[rest, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
            {wd}{i < words.length - 1 ? ' ' : ''}
          </Animated.Text>
        );
      })}
    </View>
  );
}

// ─── Squelette de chargement ───────────────────────────────────────────
// La forme des posts apparaît tout de suite et respire, puis le vrai contenu prend le relais.
export function FeedSkeleton({ top = 0 }) {
  const pulse = useLoop(900);
  const op = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.9] });
  const bar = (w, h = 12, extra) => <Animated.View style={[{ width: w, height: h, borderRadius: h / 2, backgroundColor: 'rgba(255,255,255,0.14)', opacity: op }, extra]} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: top + 20, paddingHorizontal: 20 }} accessibilityLabel="Chargement" accessible>
      <View style={{ width: '100%', maxWidth: 520 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
          {bar(130, 26)}
          {bar(70, 30)}
        </View>
        {[0, 1].map((k) => (
          <Glass key={k} radius={28} style={{ padding: 14, marginBottom: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Animated.View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.14)', opacity: op }} />
              <View style={{ marginLeft: 12, gap: 6 }}>{bar(120)}{bar(80, 10)}</View>
            </View>
            <Animated.View style={{ height: 260, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 14, opacity: op }} />
            <View style={{ marginTop: 14, gap: 8 }}>{bar('80%')}{bar('55%')}</View>
          </Glass>
        ))}
      </View>
    </View>
  );
}

// ─── Passage d'un onglet à l'autre ─────────────────────────────────────
// Le nouvel écran arrive du côté de l'onglet choisi (à droite si on avance dans la barre,
// à gauche si on recule), en fondu avec un léger zoom. La boutique arrive de la droite,
// « Nouvel exploit » monte du bas. Avec « réduire les animations » : simple fondu rapide.
const TAB_ORDER = ['feed', 'rank', 'friends', 'badges', 'lore', 'shop'];

export function TabTransition({ tab, children }) {
  const prev = useRef(tab);
  let from = { x: 0, y: 0 };
  if (tab !== prev.current) {
    if (tab === 'post') from = { x: 0, y: 46 };
    else if (prev.current === 'post') from = { x: 0, y: -18 };
    else from = { x: TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(prev.current) ? 34 : -34, y: 0 };
  }
  useEffect(() => { prev.current = tab; }, [tab]);
  return <Enter key={tab} from={from}>{children}</Enter>;
}

function Enter({ from: fromProp, children }) {
  const reduce = useReduceMotion();
  const from = useRef(fromProp).current; // le point de départ est fixé à l'arrivée de l'écran
  const still = !from.x && !from.y; // premier affichage : pas d'animation
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    if (reduce) Animated.timing(v, { toValue: 1, duration: 140, useNativeDriver: true }).start();
    else Animated.spring(v, { toValue: 1, damping: 22, stiffness: 240, mass: 0.9, useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const move = reduce ? [] : [
    { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [from.x, 0] }) },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from.y, 0] }) },
    { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.975, 1] }) },
  ];
  return (
    <Animated.View style={{ flex: 1, opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0.9, 1] }), transform: move }}>
      {children}
    </Animated.View>
  );
}
