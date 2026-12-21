import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Animated, Easing, StyleSheet, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { themedStyles, FONT } from './theme';
import { Glass, GlassButton, Halo, AuraChip } from './components';
import { TITLES } from './data';
import { useReduceMotion } from './motion';
import { WordReveal } from './fx';
import { t } from './i18n';

const useThemed = themedStyles((th) => makeStyles(th));

// Le tuto ne s'affiche qu'une fois par appareil (ou quand on le redemande depuis son profil).
const KEY = 'aurafarm.tutoVu';
export async function tutorialSeen() {
  try { return (await AsyncStorage.getItem(KEY)) === '1'; } catch { return false; }
}
export function markTutorialSeen() {
  AsyncStorage.setItem(KEY, '1').catch(() => {});
}

const STEPS = [
  {
    icon: 'camera-iris',
    title: 'Poste tes exploits',
    text: 'Un saut en parachute, un record en salle, un premier combat gagné… Prends la photo ou choisis-la dans ta galerie, avec l’endroit où tu l’as fait.',
  },
  {
    icon: 'star-four-points',
    title: 'Gagne de l’aura',
    text: 'Chaque exploit rapporte des points selon ce que tu as fait. Les likes les multiplient, et ceux des membres à grosse aura comptent plus.',
    extra: 'chips',
  },
  {
    icon: 'trophy-outline',
    title: 'Fais grandir ton lore',
    text: 'Monte au classement, passe de PNJ à Divinité, et retrouve tous tes exploits sur ta carte du monde.',
    extra: 'titles',
  },
  {
    icon: 'account-multiple-plus-outline',
    title: 'Farm avec tes potes',
    text: 'Ajoute tes amis par pseudo ou en scannant leur QR code. Le fil Amis montre leurs exploits, Pour toi ceux de tout le monde.',
  },
];

export function Onboarding({ top, bottom, onDone }) {
  const { C, st, glow } = useThemed();
  const reduce = useReduceMotion();
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const last = i === STEPS.length - 1;
  const step = STEPS[i];

  // chaque écran arrive en glissant légèrement dans le sens où l'on avance
  const go = (n) => {
    if (n === i || n < 0 || n >= STEPS.length) return;
    if (reduce) { setI(n); return; }
    const dir = n > i ? 1 : -1;
    Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }).start(() => {
      setI(n);
      slide.setValue(24 * dir);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.timing(slide, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    });
  };

  const finish = () => { markTutorialSeen(); onDone(); };

  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <ScrollView style={{ width: '100%', maxWidth: 460 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingTop: top + 24, paddingBottom: Math.max(bottom, 20) + 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[{ color: C.auraHot, fontSize: 22, fontFamily: FONT.heavy, letterSpacing: -0.5 }, glow(14)]}>aurafarm</Text>
          {!last && (
            <Pressable onPress={finish} hitSlop={12} accessibilityRole="button">
              <Text style={{ color: C.sub, fontWeight: '700' }}>{t('Passer')}</Text>
            </Pressable>
          )}
        </View>

        <Glass radius={32} style={{ padding: 24, marginTop: 26 }}>
          <Animated.View style={{ opacity: fade, transform: [{ translateX: slide }], alignItems: 'center', minHeight: 350 }}>
            <View style={{ height: 150, alignItems: 'center', justifyContent: 'center' }}>
              <Halo size={84} intensity={0.75} breathe>
                <View style={[st.iconDisc, { borderColor: C.aura }]}>
                  <Icon name={step.icon} size={40} color={C.auraHot} />
                </View>
              </Halo>
            </View>

            <WordReveal text={t(step.title)} style={st.title} stagger={70} />
            <View style={{ marginTop: 10, maxWidth: 360 }}>
              <WordReveal text={t(step.text)} style={st.text} stagger={18} />
            </View>

            {step.extra === 'chips' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 }}>
                <AuraChip value="+40" />
                <Icon name="close" size={14} color={C.sub} />
                <Icon name="heart" size={18} color={C.aura} />
                <Icon name="arrow-right" size={16} color={C.sub} />
                <AuraChip value="+96" big />
              </View>
            )}
            {step.extra === 'titles' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 18 }}>
                {TITLES.map((ti, k) => (
                  <Glass key={ti.name} radius={999} blur={false} style={[st.pill, k === TITLES.length - 1 && { borderColor: C.aura }]}>
                    <Text style={{ color: k === TITLES.length - 1 ? C.auraHot : C.sub, fontWeight: '700', fontSize: 12 }}>{t(ti.name)}</Text>
                  </Glass>
                ))}
              </View>
            )}
          </Animated.View>

          <View style={st.dots} accessibilityRole="tablist">
            {STEPS.map((_, k) => (
              <Pressable key={k} onPress={() => go(k)} hitSlop={8} accessibilityRole="tab" accessibilityState={{ selected: k === i }} accessibilityLabel={t('Étape {n} sur {total}', { n: k + 1, total: STEPS.length })}>
                <View style={[st.dot, k === i && { width: 22, backgroundColor: C.aura }]} />
              </Pressable>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            {i > 0 && <GlassButton label={t('Retour')} ghost onPress={() => go(i - 1)} style={{ flex: 1 }} />}
            <GlassButton label={last ? t('C’est parti') : t('Suivant')} onPress={last ? finish : () => go(i + 1)} style={{ flex: i > 0 ? 1.4 : 1 }} />
          </View>
        </Glass>
      </ScrollView>
    </View>
  );
}

const makeStyles = ({ C }) => StyleSheet.create({
  iconDisc: { width: 84, height: 84, borderRadius: 42, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(7,11,31,0.55)' },
  title: { color: C.text, fontFamily: FONT.display, fontSize: 30, lineHeight: 36, letterSpacing: 0.7, textTransform: 'uppercase', textAlign: 'center', marginTop: 6 },
  text: { color: C.sub, fontSize: 15, lineHeight: 22 },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 24 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
});
