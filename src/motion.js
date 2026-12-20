import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

// respecte le réglage « réduire les animations » du téléphone
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((r) => alive && setReduce(!!r)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (r) => setReduce(!!r));
    return () => { alive = false; sub?.remove?.(); };
  }, []);
  return reduce;
}

// une valeur qui boucle de 0 à 1 : en aller-retour doux, ou en continu (linear)
export function useLoop(duration, { enabled = true, linear = false, delay = 0 } = {}) {
  const v = useRef(new Animated.Value(0)).current;
  const reduce = useReduceMotion();
  useEffect(() => {
    if (!enabled || reduce) { v.setValue(0); return; }
    const ease = linear ? Easing.linear : Easing.inOut(Easing.sin);
    // en continu : 0 → 1 puis retour instantané à 0. (Une boucle d'une seule animation
    // s'arrête après le premier tour sur le web : la séquence de deux étapes, elle, boucle partout.)
    const steps = linear
      ? [
          Animated.timing(v, { toValue: 1, duration, easing: ease, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]
      : [
          Animated.timing(v, { toValue: 1, duration, easing: ease, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration, easing: ease, useNativeDriver: true }),
        ];
    let anim;
    const t = setTimeout(() => {
      anim = Animated.loop(Animated.sequence(steps));
      anim.start();
    }, delay);
    return () => { clearTimeout(t); anim && anim.stop(); };
  }, [enabled, reduce, duration, linear, delay]);
  return v;
}
