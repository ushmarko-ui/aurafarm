import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Platform } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { themedStyles, FONT } from './theme';
import { t } from './i18n';
import { Glass, GlassButton } from './components';

const useThemed = themedStyles((th) => makeStyles(th));

// Android (Chrome) propose parfois d'installer le site d'un coup : on garde sa proposition
// dès le chargement de la page, pour l'offrir avec le bouton « Installer maintenant ».
let installPrompt = null;
const listeners = new Set();
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    listeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    listeners.forEach((f) => f());
  });
}

// déjà ouverte comme une appli (depuis l'icône de l'écran d'accueil) ?
const isInstalled = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
};
const guessDevice = () => {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/android/i.test(ua)) return 'android';
  return 'ios';
};

const STEPS = {
  ios: [
    { icon: 'apple-safari', text: 'Ouvre aura-farm.club dans Safari (pas depuis Instagram, Snapchat ou TikTok).' },
    { icon: 'export-variant', text: 'Touche le bouton Partager : le carré avec une flèche vers le haut, en bas de l’écran (parfois dans le menu ⋯).' },
    { icon: 'plus-box-outline', text: 'Descends dans la liste et touche « Sur l’écran d’accueil ».' },
    { icon: 'check-circle-outline', text: 'Touche « Ajouter ». L’icône AuraFarm apparaît sur ton écran d’accueil : ouvre-la comme une vraie appli, en plein écran.' },
  ],
  android: [
    { icon: 'google-chrome', text: 'Ouvre aura-farm.club dans Chrome.' },
    { icon: 'dots-vertical', text: 'Touche les trois points ⋮ en haut à droite.' },
    { icon: 'cellphone-arrow-down', text: 'Touche « Installer l’application » (ou « Ajouter à l’écran d’accueil »).' },
    { icon: 'check-circle-outline', text: 'Confirme avec « Installer ». L’icône AuraFarm apparaît avec tes autres applis.' },
  ],
};

// la rubrique du profil : comment mettre AuraFarm sur l'écran d'accueil du téléphone
export function InstallGuide() {
  const { C, st, auraAlpha } = useThemed();
  const [device, setDevice] = useState(guessDevice);
  const [open, setOpen] = useState(false);
  const [, refresh] = useState(0);
  useEffect(() => {
    const f = () => refresh((n) => n + 1);
    listeners.add(f);
    return () => listeners.delete(f);
  }, []);
  // dans l'appli téléchargée, ou déjà installée depuis le site : rien à expliquer
  if (Platform.OS !== 'web' || isInstalled()) return null;

  const installNow = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch { /* fermé */ }
    installPrompt = null;
    refresh((n) => n + 1);
  };

  return (
    <View>
      <Text style={st.section}>{t('Installer l’appli')}</Text>
      <Glass radius={24} style={st.card}>
        <Pressable onPress={() => setOpen(!open)} style={st.head} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <View style={[st.badge, { backgroundColor: auraAlpha(0.16) }]}><Icon name="cellphone-arrow-down" size={20} color={C.aura} /></View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={st.title}>{t('AuraFarm sur ton écran d’accueil')}</Text>
            <Text style={st.sub}>{t('Une icône comme une vraie appli, en plein écran, sans passer par le navigateur.')}</Text>
          </View>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={22} color={C.sub} />
        </Pressable>

        {open && (
          <View style={{ marginTop: 14 }}>
            <View style={st.tabs}>
              {[['ios', 'apple', 'iPhone'], ['android', 'android', 'Android']].map(([id, icon, label]) => {
                const on = device === id;
                return (
                  <Pressable key={id} onPress={() => setDevice(id)} style={{ flex: 1 }} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                    <View style={[st.tab, on && { backgroundColor: auraAlpha(0.2) }]}>
                      <Icon name={icon} size={16} color={on ? C.aura : C.sub} />
                      <Text style={[st.tabText, { color: on ? C.aura : C.sub }]}>{label}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {device === 'android' && !!installPrompt && (
              <GlassButton style={{ marginBottom: 14 }} label={t('Installer maintenant')} onPress={installNow} />
            )}

            {STEPS[device].map((s, i) => (
              <View key={i} style={st.step}>
                <View style={[st.num, { borderColor: auraAlpha(0.5) }]}><Text style={[st.numText, { color: C.aura }]}>{i + 1}</Text></View>
                <Icon name={s.icon} size={18} color={C.text} style={{ marginTop: 3, marginRight: 8 }} />
                <Text style={st.stepText}>{t(s.text)}</Text>
              </View>
            ))}
            {device === 'ios' && <Text style={[st.sub, { marginTop: 4 }]}>{t('Sur iPhone, ça ne marche qu’avec Safari.')}</Text>}
          </View>
        )}
      </Glass>
    </View>
  );
}

function makeStyles({ C }) {
  return StyleSheet.create({
    section: { color: C.text, fontFamily: FONT.display, fontSize: 22, letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 32, marginBottom: 14 },
    card: { padding: 14 },
    head: { flexDirection: 'row', alignItems: 'center' },
    badge: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    title: { color: C.text, fontWeight: '700', fontSize: 15 },
    sub: { color: C.sub, fontSize: 13, marginTop: 2, lineHeight: 18 },
    tabs: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    tab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
    tabText: { fontWeight: '700', marginLeft: 6, fontSize: 13 },
    step: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
    num: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
    numText: { fontWeight: '800', fontSize: 12 },
    stepText: { color: C.text, flex: 1, fontSize: 14, lineHeight: 20 },
  });
}
