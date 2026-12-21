import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Platform, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeContext, themeById } from './src/theme';
import { ThemeParticles } from './src/particles';
import { useFonts, Unbounded_500Medium, Unbounded_700Bold, Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import { LinearGradient } from 'expo-linear-gradient';
import { StoreContext, useBackend, ME_ID, ONLINE, PENDING_BUY_KEY } from './src/store';
import { setLang, t } from './src/i18n';
import { TabBar } from './src/components';
import { AuraBackdrop } from './src/scenes';
import { FeedScreen, RankScreen, BadgesScreen, LoreScreen, PostScreen, ShopScreen } from './src/screens';
import { FriendsScreen, AuthScreen } from './src/social';
import { LeftPanel, RightPanel } from './src/desktop';
import { Onboarding, tutorialSeen } from './src/onboarding';
import { FeedSkeleton, TabTransition } from './src/fx';
import { ProfileSheet } from './src/profile';

const EQUIP_KEY = 'aurafarm.equipe';

function Main({ onLang }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 1180; // PC : panneaux de chaque côté du fil
  const store = useBackend();
  const [tab, setTab] = useState('feed');
  // aura et décor équipés (gardés sur l'appareil). Ce que tu possèdes vient du serveur (store).
  const [equip, setEquip] = useState({ theme: 'or', decor: 'montagne' });
  useEffect(() => {
    AsyncStorage.getItem(EQUIP_KEY).then((v) => { if (v) setEquip((e) => ({ ...e, ...JSON.parse(v) })); }).catch(() => {});
  }, []);
  const { ownedThemes, ownedDecors } = store;
  // un objet équipé mais plus possédé (autre compte sur l'appareil…) : retour au gratuit
  const themeId = ownedThemes.includes(equip.theme) ? equip.theme : 'or';
  const decorId = ownedDecors.includes(equip.decor) ? equip.decor : 'montagne';
  // tuto de la première ouverture (null tant qu'on ne sait pas s'il a déjà été vu)
  const [showTuto, setShowTuto] = useState(null);
  useEffect(() => { tutorialSeen().then((seen) => setShowTuto(!seen)); }, []);

  const myPosts = useMemo(() => store.posts.filter((p) => p.user === ME_ID), [store.posts]);

  const onPublish = (post) => store.publish(post);

  const equipLocal = (patch) => {
    setEquip((e) => {
      const next = { ...e, ...patch };
      AsyncStorage.setItem(EQUIP_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };
  const onEquip = (kind, id) => {
    // cadre, pseudo, bannière : gardés sur le profil (visibles par tous)
    if (kind === 'frame' || kind === 'name' || kind === 'banner') { store.equipCosmetic(kind, id); return; }
    // Pack Légende : met l'aura et le décor Aurore boréale (tous les autres sont dans leurs onglets)
    if (kind === 'pack') { equipLocal({ theme: 'aurore', decor: 'aurore' }); return; }
    if (kind === 'ultimate' || kind === 'boost') return;
    equipLocal({ [kind === 'decor' ? 'decor' : 'theme']: id });
  };

  // retour de Stripe : dès que l'achat est confirmé, on l'équipe tout de suite pour qu'il se voie
  // (Pack Légende : l'aura et le décor Aurore boréale)
  const bought = store.boughtItems || [];
  useEffect(() => {
    if (Platform.OS !== 'web' || store.status !== 'ready') return;
    let pending = null;
    try { pending = window.localStorage.getItem(PENDING_BUY_KEY); } catch { return; }
    if (!pending) return;
    if (store.purchaseReturn === 'annule') { try { window.localStorage.removeItem(PENDING_BUY_KEY); } catch { /* rien */ } return; }
    if (!bought.includes(pending)) return; // Stripe n'a pas encore prévenu le serveur
    try { window.localStorage.removeItem(PENDING_BUY_KEY); } catch { /* rien */ }
    const [kind, id] = pending.split(':');
    if (pending === 'pack') equipLocal({ theme: 'aurore', decor: 'aurore' });
    else if (kind === 'theme' || kind === 'decor') equipLocal({ [kind]: id });
    else if (kind === 'frame' || kind === 'name' || kind === 'banner') store.equipCosmetic(kind, id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.status, store.purchaseReturn, bought.join('|')]);

  // le thème équipé est aussi gardé sur le profil, pour que les autres le voient
  const serverTheme = store.me?.theme;
  useEffect(() => {
    if (store.status === 'ready' && serverTheme && serverTheme !== themeId) store.setTheme(themeId).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.status, serverTheme, themeId]);

  // retour de la page de paiement : on ouvre la boutique pour montrer l'achat
  // (post en plus : on revient sur « Nouvel exploit » pour poster tout de suite)
  const [returnItem] = useState(() => {
    try { return Platform.OS === 'web' ? window.localStorage.getItem(PENDING_BUY_KEY) : null; } catch { return null; }
  });
  useEffect(() => { if (store.purchaseReturn && store.status === 'ready') setTab(returnItem === 'post' && store.purchaseReturn === 'ok' ? 'post' : 'shop'); }, [store.purchaseReturn, store.status, returnItem]);

  const top = insets.top;
  const fullScreen = tab === 'post' || tab === 'shop';
  const signedIn = showTuto === false && store.status === 'ready';

  return (
    <StoreContext.Provider value={store}>
     <ThemeContext.Provider value={themeById(themeId)}>
      <View style={{ flex: 1, backgroundColor: '#030305' }}>
        <StatusBar style="light" />
        <AuraBackdrop scene={decorId} />
        {/* le décor reste, mais plongé dans le noir : les exploits ressortent par-dessus */}
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0.28)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.86)']} locations={[0, 0.3, 0.65, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        <ThemeParticles />
        {showTuto && <Onboarding top={top} bottom={insets.bottom} onDone={() => setShowTuto(false)} />}
        {!showTuto && (store.status === 'loading' || showTuto === null) && (
          <FeedSkeleton top={top} />
        )}
        {showTuto === false && store.status === 'signedOut' && (
          <View style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flex: 1, width: '100%', maxWidth: 460 }}><AuthScreen top={top} /></View>
          </View>
        )}
        {/* téléphone : plein écran. Tablette : colonne centrée. PC : colonne + panneaux latéraux */}
        {signedIn && (
          <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 28, paddingHorizontal: wide ? 24 : 0 }}>
            {wide && <View style={{ width: 250, flexShrink: 0 }}><LeftPanel top={top} tab={tab} setTab={setTab} /></View>}
            <View style={{ flex: 1, maxWidth: 520, minWidth: 0 }}>
              <TabTransition tab={tab}>
              {tab === 'feed' && <FeedScreen top={top} hideBrand={wide} />}
              {tab === 'rank' && <RankScreen top={top} />}
              {tab === 'friends' && <FriendsScreen top={top} />}
              {tab === 'badges' && <BadgesScreen top={top} myPosts={myPosts} />}
              {tab === 'lore' && <LoreScreen top={top} onOpenShop={() => setTab('shop')} onLang={onLang} onTutorial={() => setShowTuto(true)} />}
              {tab === 'post' && <PostScreen top={top} onPublish={onPublish} onPublished={() => setTab('feed')} onCancel={() => setTab('feed')} />}
              {tab === 'shop' && (
                <ShopScreen top={top} bottom={insets.bottom} themeId={themeId} decorId={decorId}
                  ownedThemes={ownedThemes} ownedDecors={ownedDecors} onEquip={onEquip} onBack={() => setTab(wide ? 'feed' : 'lore')} />
              )}
              </TabTransition>
              {!fullScreen && !wide && <TabBar tab={tab} setTab={setTab} bottom={insets.bottom} />}
            </View>
            {wide && <View style={{ width: 300, flexShrink: 0 }}><RightPanel top={top} setTab={setTab} /></View>}
          </View>
        )}
        {signedIn && store.profileId && <ProfileSheet />}
      </View>
     </ThemeContext.Provider>
    </StoreContext.Provider>
  );
}

// Sans les clés Supabase, l'appli ne peut rien charger : on le dit clairement au lieu de planter.
function MissingConfig() {
  return (
    <View style={{ flex: 1, backgroundColor: '#070B1F', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
      <StatusBar style="light" />
      <Text style={{ color: '#F6D58E', fontSize: 22, fontWeight: '800', textAlign: 'center' }}>{t('Configuration manquante')}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 12, maxWidth: 420 }}>
        {t('Les clés Supabase ne sont pas renseignées. Ajoute-les dans le fichier .env.local (voir le README), puis relance l’appli.')}
      </Text>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ Unbounded_500Medium, Unbounded_700Bold, Unbounded_800ExtraBold, Anton_400Regular });
  // changer de langue redessine tous les écrans (les textes sont traduits au rendu)
  const [, setLangTick] = useState(0);
  const onLang = (id) => { setLang(id); setLangTick((n) => n + 1); };
  // le ciel de nuit en attendant la police, pour ne pas voir le texte changer de forme
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: '#030305' }} />;
  return (
    <SafeAreaProvider>
      {ONLINE ? <Main onLang={onLang} /> : <MissingConfig />}
    </SafeAreaProvider>
  );
}
