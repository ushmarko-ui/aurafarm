import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ActivityIndicator, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeContext, themeById } from './src/theme';
import { ThemeParticles } from './src/particles';
import { useFonts, Unbounded_500Medium, Unbounded_700Bold, Unbounded_800ExtraBold } from '@expo-google-fonts/unbounded';
import { StoreContext, useBackend, ME_ID, ONLINE } from './src/store';
import { setLang, t } from './src/i18n';
import { TabBar } from './src/components';
import { AuraBackdrop } from './src/scenes';
import { FeedScreen, RankScreen, BadgesScreen, LoreScreen, PostScreen, ShopScreen } from './src/screens';
import { FriendsScreen, AuthScreen } from './src/social';
import { LeftPanel, RightPanel } from './src/desktop';
import { Onboarding, tutorialSeen } from './src/onboarding';

function Main({ onLang }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 1180; // PC : panneaux de chaque côté du fil
  const store = useBackend();
  const [tab, setTab] = useState('feed');
  // thèmes d'aura : celui qui est équipé, et ceux que tu possèdes (gardés sur l'appareil)
  const [themeId, setThemeId] = useState('or');
  const [ownedThemes, setOwnedThemes] = useState(['or']);
  // décor animé derrière l'appli
  const [decorId, setDecorId] = useState('montagne');
  const [ownedDecors, setOwnedDecors] = useState(['montagne']);
  // tuto de la première ouverture (null tant qu'on ne sait pas s'il a déjà été vu)
  const [showTuto, setShowTuto] = useState(null);
  useEffect(() => { tutorialSeen().then((seen) => setShowTuto(!seen)); }, []);

  const myPosts = useMemo(() => store.posts.filter((p) => p.user === ME_ID), [store.posts]);

  const onPublish = async (post) => {
    await store.publish(post);
    setTab('feed');
  };

  const onEquip = (kind, id) => (kind === 'decor' ? setDecorId(id) : setThemeId(id));

  const top = insets.top;
  const fullScreen = tab === 'post' || tab === 'shop';
  const signedIn = showTuto === false && store.status === 'ready';

  return (
    <StoreContext.Provider value={store}>
     <ThemeContext.Provider value={themeById(themeId)}>
      <View style={{ flex: 1, backgroundColor: '#070B1F' }}>
        <StatusBar style="light" />
        <AuraBackdrop scene={decorId} />
        <ThemeParticles />
        {showTuto && <Onboarding top={top} bottom={insets.bottom} onDone={() => setShowTuto(false)} />}
        {!showTuto && (store.status === 'loading' || showTuto === null) && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#F6D58E" size="large" /></View>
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
              {tab === 'feed' && <FeedScreen top={top} hideBrand={wide} />}
              {tab === 'rank' && <RankScreen top={top} />}
              {tab === 'friends' && <FriendsScreen top={top} />}
              {tab === 'badges' && <BadgesScreen top={top} myPosts={myPosts} />}
              {tab === 'lore' && <LoreScreen top={top} onOpenShop={() => setTab('shop')} onLang={onLang} onTutorial={() => setShowTuto(true)} />}
              {tab === 'post' && <PostScreen top={top} onPublish={onPublish} onCancel={() => setTab('feed')} />}
              {tab === 'shop' && (
                <ShopScreen top={top} bottom={insets.bottom} themeId={themeId} decorId={decorId}
                  ownedThemes={ownedThemes} ownedDecors={ownedDecors} onEquip={onEquip} onBack={() => setTab(wide ? 'feed' : 'lore')} />
              )}
              {!fullScreen && !wide && <TabBar tab={tab} setTab={setTab} bottom={insets.bottom} />}
            </View>
            {wide && <View style={{ width: 300, flexShrink: 0 }}><RightPanel top={top} setTab={setTab} /></View>}
          </View>
        )}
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
  const [fontsLoaded] = useFonts({ Unbounded_500Medium, Unbounded_700Bold, Unbounded_800ExtraBold });
  // changer de langue redessine tous les écrans (les textes sont traduits au rendu)
  const [, setLangTick] = useState(0);
  const onLang = (id) => { setLang(id); setLangTick((n) => n + 1); };
  // le ciel de nuit en attendant la police, pour ne pas voir le texte changer de forme
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: '#070B1F' }} />;
  return (
    <SafeAreaProvider>
      {ONLINE ? <Main onLang={onLang} /> : <MissingConfig />}
    </SafeAreaProvider>
  );
}
