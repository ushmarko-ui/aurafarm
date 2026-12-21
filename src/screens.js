import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Animated, Pressable, TextInput, Image, StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, RefreshControl, Modal } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { themedStyles, THEMES, ThemeContext, themeById, formatPrice, DECORS, decorById, PACK, ULTIMATE, FONT, FRAMES, NAME_STYLES, BANNERS, BOOST, EXTRA_POST } from './theme';
import { AuraBackdrop } from './scenes';
import { CATEGORIES, catById, computeAura, titleFor, nextTitle, TITLES, exploitIntensity, guessCategory, formatMonth, auraIntensity } from './data';
import { useStore, ME_ID } from './store';
import { InstallGuide } from './install';
import { t, num, dayParts, LANGS, getLang } from './i18n';
import { SouvenirMap } from './souvenirs';
import { searchPlaces, placeName } from './places';
import { NotifBell, ProfileViewers, PersonPress, LikersSheet } from './profile';
import { PeopleSearch } from './social';
import { Segmented, MorphButton } from './fx';
import { Avatar, AuraChip, ScreenTitle, PostCard, Halo, Glass, GlassButton, ULTIMATE_GOLD, UltimateBadge, ProfileBanner, StyledName } from './components';
const useThemed = themedStyles((t) => makeStyles(t));

const PAD = 18;

// ════════════════════════ FEED ════════════════════════
// « Pour toi » : les exploits de tout le monde, les Aura Farmers Ultimes à la une.
// « Amis » : seulement tes amis et toi.
const FEATURED_FOR = 3 * 24 * 3600 * 1000; // un exploit reste à la une 3 jours

export function FeedScreen({ top, hideBrand = false }) {
  const { st, glow } = useThemed();
  const { posts, people, friendIds, myAura, like, refresh, refreshing, deletePost, isAdmin, report, keepPost } = useStore();
  const [mode, setMode] = useState('foryou'); // foryou | friends
  const [who, setWho] = useState(null); // filtre : les exploits d'une seule personne
  const [searchOpen, setSearchOpen] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  const list = useMemo(() => {
    if (who) return posts.filter((p) => p.user === who).map((p) => ({ post: p }));
    if (mode === 'friends') {
      const circle = new Set([ME_ID, ...friendIds]);
      return posts.filter((p) => circle.has(p.user)).map((p) => ({ post: p }));
    }
    const now = Date.now();
    // à la une : les Aura Farmers Ultimes (3 jours) et les exploits boostés (24 h, payé)
    const isFeatured = (p) => p.boostedUntil > now || (people[p.user]?.ultimate && now - p.date < FEATURED_FOR);
    // admin : les posts signalés en premier, pour les vérifier
    const toReview = isAdmin ? posts.filter((p) => p.flagged).map((p) => ({ post: p })) : [];
    const rest = isAdmin ? posts.filter((p) => !p.flagged) : posts;
    return [...toReview, ...rest.filter(isFeatured).map((p) => ({ post: p, featured: true })), ...rest.filter((p) => !isFeatured(p)).map((p) => ({ post: p }))];
  }, [posts, people, friendIds, mode, who, isAdmin]);
  const whoName = who === ME_ID ? t('toi') : people[who]?.name;

  const header = (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        {hideBrand ? <ScreenTitle>{t('Feed')}</ScreenTitle> : (
          <View>
            <Text style={[st.wordmark, glow(16)]}>aurafarm</Text>
            <Text style={st.sub}>{t('farm ton lore.')}</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => setSearchOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Rechercher des membres')}>
            <Glass radius={999} interactive style={st.iconBtn}>
              <Icon name="magnify" size={21} color="#fff" />
            </Glass>
          </Pressable>
          <NotifBell />
          {/* sur le site, on ne peut pas tirer le fil vers le bas : un bouton à la place */}
          {Platform.OS === 'web' && (
            <Pressable onPress={refresh} disabled={refreshing} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Rafraîchir le fil')}>
              <Glass radius={999} interactive style={st.iconBtn}>
                {refreshing ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="refresh" size={20} color="#fff" />}
              </Glass>
            </Pressable>
          )}
          <AuraChip value={num(myAura)} big />
        </View>
      </View>
      <Stories who={who} setWho={setWho} />
      <Segmented options={[['foryou', t('Pour toi')], ['friends', t('Amis')]]} value={who ? null : mode} onChange={(m) => { setMode(m); setWho(null); }}
        glassProps={{ interactive: true }} style={{ marginTop: 0, marginBottom: 16 }} textStyle={st.segText} textOnStyle={st.segTextOn} />
      {!!who && <Text style={[st.sub, { marginTop: -4, marginBottom: 14 }]}>{t('Les exploits de {name}. Touche encore pour tout revoir.', { name: whoName })}</Text>}
    </View>
  );

  const empty = mode === 'friends' && !who
    ? t('Rien de tes amis pour l’instant. Ajoute des amis dans l’onglet Amis, ou poste ton premier exploit.')
    : t("Pas encore d'exploit ici.");

  return (
    <View style={{ flex: 1 }}>
      <Animated.FlatList
        data={list}
        keyExtractor={(x) => x.post.id}
        contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 130 }}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={[st.sub, { textAlign: 'center', marginTop: 30, paddingHorizontal: 20 }]}>{empty}</Text>}
        renderItem={({ item }) => (
          <PostCard post={item.post} featured={item.featured} onLike={like}
            onDelete={item.post.mine || isAdmin ? deletePost : undefined}
            onReport={!item.post.mine && !isAdmin ? report : undefined}
            onKeep={isAdmin && item.post.flagged ? keepPost : undefined} />
        )}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        extraData={getLang()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" />}
        showsVerticalScrollIndicator={false}
      />
      {/* en-tête en verre qui apparaît quand on descend dans le fil */}
      <Animated.View pointerEvents="none" style={[st.stickyWrap, { paddingTop: top + 8,
        opacity: scrollY.interpolate({ inputRange: [60, 110], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: scrollY.interpolate({ inputRange: [60, 110], outputRange: [-14, 0], extrapolate: 'clamp' }) }] }]}>
        <Glass radius={999} style={st.sticky}>
          <Text style={st.stickyBrand}>{hideBrand ? t('Feed') : 'aurafarm'}</Text>
          <AuraChip value={num(myAura)} />
        </Glass>
      </Animated.View>
      {searchOpen && <PeopleSearch top={top} onClose={() => setSearchOpen(false)} />}
    </View>
  );
}

// toi et tes amis en haut du fil : l'anneau brille selon leur aura, toucher filtre le fil
function Stories({ who, setWho }) {
  const { C, auraAlpha, st } = useThemed();
  const { me, people, friendIds } = useStore();
  const list = [me, ...friendIds.map((id) => people[id]).filter(Boolean).sort((a, b) => b.aura - a.aura)];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD, marginBottom: 16 }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 12 }}>
      {list.map((u) => {
        const on = who === u.id;
        const k = auraIntensity(u.aura);
        return (
          <Pressable key={u.id} onPress={() => setWho(on ? null : u.id)} style={{ alignItems: 'center', width: 66 }} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={t('Exploits de {name}', { name: u.name })}>
            <View style={[st.storyRing, { borderColor: u.ultimate ? ULTIMATE_GOLD : on ? C.auraHot : auraAlpha(0.25 + 0.75 * k), shadowColor: u.ultimate ? ULTIMATE_GOLD : C.aura, shadowOpacity: on ? 1 : k, shadowRadius: 4 + 12 * k }]}>
              <Avatar person={u} size={52} halo={false} />
            </View>
            <Text numberOfLines={1} style={{ color: on ? C.aura : C.text, fontSize: 11, fontWeight: '600', marginTop: 6 }}>{u.id === ME_ID ? t('Toi') : u.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ════════════════════════ CLASSEMENT ════════════════════════
export function RankScreen({ top }) {
  const { C, auraAlpha, st } = useThemed();
  const { me, people, friendIds, world } = useStore();
  const [mode, setMode] = useState('potes');
  const list = (mode === 'potes' ? [me, ...friendIds.map((id) => people[id]).filter(Boolean)] : world).slice().sort((a, b) => b.aura - a.aura).slice(0, 100);
  const podium = list.slice(0, 3);
  const rest = list.slice(3);
  const order = [podium[1], podium[0], podium[2]];
  const heights = [96, 128, 76];

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      <ScreenTitle>{t('Classement')}</ScreenTitle>
      <Segmented options={[['potes', t('Amis')], ['monde', t('Monde')]]} value={mode} onChange={setMode}
        glassProps={{ interactive: true }} style={{ marginTop: 16 }} textStyle={st.segText} textOnStyle={st.segTextOn} />

      {list.length < 2 && <Text style={[st.sub, { textAlign: 'center', marginTop: 30 }]}>{t('Ajoute des amis pour voir qui a le plus d’aura.')}</Text>}

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginTop: 56, gap: 10 }}>
        {order.map((u, i) => {
          if (!u) return <View key={i} style={{ flex: 1 }} />;
          const first = i === 1;
          return (
            <View key={u.id} style={{ alignItems: 'center', flex: 1 }}>
              <PersonPress id={u.id} style={{ alignItems: 'center', alignSelf: 'stretch' }}>
                <Avatar person={u} size={first ? 62 : 48} />
                <Text style={[st.podName, u.id === ME_ID && { color: C.aura }]} numberOfLines={1}>{u.name}</Text>
              </PersonPress>
              <Text style={st.podAura}>✦ {num(u.aura)}</Text>
              <Glass radius={20} tint={first ? auraAlpha(0.14) : undefined} style={[st.podBlock, { height: heights[i] }]}>
                <Text style={[st.podRank, first && { color: C.aura }]}>{[2, 1, 3][i]}</Text>
              </Glass>
            </View>
          );
        })}
      </View>

      <View style={{ marginTop: 18 }}>
        {rest.map((u, i) => (
          <Glass key={u.id} radius={22} tint={u.id === ME_ID ? auraAlpha(0.14) : undefined} style={st.rankRow}>
            <Text style={st.rankNum}>{i + 4}</Text>
            <PersonPress id={u.id} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
              <Avatar person={u} size={34} halo={false} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[st.rowName, u.id === ME_ID && { color: C.aura }]}>{u.name}</Text>
                <Text style={st.rowSub}>{t(titleFor(u.aura).name)}</Text>
              </View>
            </PersonPress>
            <Text style={st.rowAura}>✦ {num(u.aura)}</Text>
          </Glass>
        ))}
      </View>
    </ScrollView>
  );
}

// ════════════════════════ BADGES / BARÈME ════════════════════════
export function BadgesScreen({ top, myPosts }) {
  const { C, st } = useThemed();
  const done = new Set(myPosts.map((p) => p.cat));
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      <ScreenTitle>{t('Badges')}</ScreenTitle>
      <Text style={[st.sub, { marginBottom: 22 }]}>{t("{done} sur {total} exploits débloqués. Plus l'exploit est fou, plus son halo est grand.", { done: done.size, total: CATEGORIES.length })}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: '-1%' }}>
        {CATEGORIES.map((c) => {
          const on = done.has(c.id);
          return (
            <Glass key={c.id} radius={24} style={st.badge}>
              <View style={{ height: 76, justifyContent: 'center' }}>
                {on ? (
                  <Halo size={52} intensity={exploitIntensity(c.base) * 0.6}>
                    <Icon name={c.icon} size={30} color={c.base > 0 ? C.auraHot : C.dim} />
                  </Halo>
                ) : (
                  <View style={st.badgeLocked}><Icon name="lock-outline" size={22} color={C.dim} /></View>
                )}
              </View>
              <Text style={[st.badgeName, !on && { color: C.sub }]} numberOfLines={2}>{t(c.label)}</Text>
              <Text style={[st.badgePts, (!on || c.base === 0) && { color: C.dim }]}>{c.base === 0 ? '0 aura 💀' : t('{n} pts', { n: c.base })}</Text>
            </Glass>
          );
        })}
      </View>
    </ScrollView>
  );
}

// ════════════════════════ LORE (profil) ════════════════════════
export function LoreScreen({ top, onOpenShop, onLang, onTutorial }) {
  const { C, auraAlpha, glow, st } = useThemed();
  const { me, people, friendIds, posts, setPhoto, signOut, myCounts } = useStore();
  const myAura = me.aura;
  const myPosts = useMemo(() => posts.filter((p) => p.user === ME_ID), [posts]);
  const tt0 = titleFor(myAura);
  const n = nextTitle(myAura);
  const progress = n ? (myAura - tt0.min) / (n.min - tt0.min) : 1;
  const totalLikes = myPosts.reduce((s, p) => s + p.likes, 0);
  const rank = [...friendIds.map((id) => people[id]?.aura || 0), myAura].sort((a, b) => b - a).indexOf(myAura) + 1;
  const photo = me.photo;
  const [photoMenu, setPhotoMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [likersOf, setLikersOf] = useState(null); // post dont on regarde qui l'a liké
  const [uploading, setUploading] = useState(false);
  const savePhoto = async (uri) => {
    setUploading(true);
    try { await setPhoto(uri); } catch (e) { Alert.alert(t('Photo non enregistrée'), e.message); } finally { setUploading(false); }
  };

  // la photo de profil peut venir de la galerie (contrairement aux exploits, qui doivent être pris dans l'appli)
  const pickPhoto = async (source) => {
    setPhotoMenu(false);
    const opts = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return Alert.alert(t('Accès à la caméra refusé'), t('Autorise la caméra dans les réglages pour prendre ta photo de profil.'));
    }
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets?.length) savePhoto(res.assets[0].uri);
  };

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
      {/* bannière achetée en boutique, derrière le haut du profil */}
      {!!me.banner && <ProfileBanner id={me.banner} height={top + 190} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />}
      <Pressable onPress={onOpenShop} style={[st.shopBtnWrap, { top: top + 8 }]} hitSlop={8} accessibilityRole="button">
        <Glass radius={999} interactive style={st.shopBtn}>
          <Icon name="storefront-outline" size={18} color={C.text} />
          <Text style={{ color: C.text, fontWeight: '600', marginLeft: 6 }}>{t('Boutique')}</Text>
        </Glass>
      </Pressable>
      <View style={{ paddingTop: top + 64, paddingHorizontal: PAD, alignItems: 'center' }}>
        <Pressable onPress={() => setPhotoMenu(!photoMenu)} accessibilityRole="button" accessibilityLabel={t('Changer ta photo de profil')}>
          <Avatar size={104} breathe me />
          <View style={[st.photoBadge, me.ultimate && { right: undefined, left: 2 }]}>{uploading ? <ActivityIndicator size="small" color={C.bg} /> : <Icon name="camera" size={15} color={C.bg} />}</View>
        </Pressable>
        {photoMenu && (
          <Glass radius={22} style={st.photoMenu}>
            <Pressable onPress={() => pickPhoto('library')} style={st.photoMenuItem}><Icon name="image-outline" size={18} color={C.text} /><Text style={st.photoMenuText}>{t('Choisir dans la galerie')}</Text></Pressable>
            <Pressable onPress={() => pickPhoto('camera')} style={st.photoMenuItem}><Icon name="camera-outline" size={18} color={C.text} /><Text style={st.photoMenuText}>{t('Prendre une photo')}</Text></Pressable>
            {!!photo && <Pressable onPress={() => { savePhoto(null); setPhotoMenu(false); }} style={st.photoMenuItem}><Icon name="close-circle-outline" size={18} color={C.sub} /><Text style={[st.photoMenuText, { color: C.sub }]}>{t('Retirer la photo')}</Text></Pressable>}
          </Glass>
        )}
        <StyledName person={me} style={st.loreName}>{me.name}</StyledName>
        <Text style={st.rowSub}>{me.handle}</Text>
        {!!me.bio && <Text style={st.bio}>{me.bio}</Text>}
        <Pressable onPress={() => { setPhotoMenu(false); setEditing(true); }} hitSlop={6} accessibilityRole="button" style={{ marginTop: 12 }}>
          <Glass radius={999} interactive style={st.editBtn}>
            <Icon name="pencil-outline" size={16} color={C.text} />
            <Text style={{ color: C.text, fontWeight: '600', marginLeft: 6 }}>{t('Modifier le profil')}</Text>
          </Glass>
        </Pressable>
        {editing && <EditProfile onClose={() => setEditing(false)} onPickPhoto={pickPhoto} onRemovePhoto={() => savePhoto(null)} uploading={uploading} />}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Glass radius={999} tint={auraAlpha(0.16)} style={[st.titlePill, { marginTop: 0 }]}>
            <Text style={{ color: C.aura, fontWeight: '700' }}>{t(tt0.name)}</Text>
          </Glass>
          {me.admin && (
            <Glass radius={999} tint={auraAlpha(0.16)} style={[st.titlePill, { marginTop: 0, flexDirection: 'row', alignItems: 'center' }]}>
              <Icon name="shield-crown-outline" size={14} color={C.aura} />
              <Text style={{ color: C.aura, fontWeight: '800', marginLeft: 6 }}>{t('Admin')}</Text>
            </Glass>
          )}
          {me.ultimate && (
            <Glass radius={999} tint="rgba(255,214,107,0.16)" style={[st.titlePill, { marginTop: 0, flexDirection: 'row', alignItems: 'center' }]}>
              <Icon name="crown" size={14} color={ULTIMATE_GOLD} />
              <Text style={{ color: ULTIMATE_GOLD, fontWeight: '800', marginLeft: 6 }}>{t('Aura Farmer Ultime')}</Text>
            </Glass>
          )}
        </View>

        <Text style={[st.bigAura, glow(22)]}>✦ {num(myAura)}</Text>
        <Text style={st.sub}>{t('aura totale')}</Text>

        <View style={{ width: '100%', marginTop: 18 }}>
          <View style={st.barBg}>
            <View style={[st.barFill, { width: `${Math.max(3, progress * 100)}%` }]} />
          </View>
          <Text style={[st.rowSub, { marginTop: 8, textAlign: 'center' }]}>
            {n ? t('Encore {n} aura pour devenir {title}', { n: num(n.min - myAura), title: t(n.name) }) : t('Rang maximum atteint')}
          </Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: PAD }}>
        <Glass radius={26} style={[st.stats, { flexDirection: 'column', alignItems: 'stretch' }]}>
          <View style={{ flexDirection: 'row' }}>
            <Stat v={myCounts.following} k={t('Abonnements')} />
            <Stat v={myCounts.followers} k={t('Abonnés')} />
            <Stat v={totalLikes} k={t('J’aime')} />
          </View>
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.14)', marginVertical: 12 }} />
          <View style={{ flexDirection: 'row' }}>
            <Stat v={myPosts.length} k={t('Exploits')} />
            <Stat v={`#${rank}`} k={t('Chez tes amis')} />
          </View>
        </Glass>

        {likersOf && <LikersSheet post={likersOf} onClose={() => setLikersOf(null)} />}
        <Text style={st.section}>{t('Vues de profil')}</Text>
        <ProfileViewers />

        <Text style={st.section}>{t('Carte des souvenirs')}</Text>
        <SouvenirMap posts={myPosts} />

        <Text style={st.section}>{t('Historique')}</Text>
        {myPosts.length === 0 && <Text style={st.sub}>{t('Ton historique commence avec ton premier exploit. Touche + pour le poster.')}</Text>}
        {groupByMonth(myPosts).map(([month, items]) => (
          <View key={month}>
            <Text style={st.month}>{month}</Text>
            {items.map((p, i) => {
              const c = catById(p.cat);
              const a = computeAura(p);
              const { day, mon } = dayParts(p.date);
              return (
                <View key={p.id} style={{ flexDirection: 'row' }}>
                  <View style={st.tlDate}>
                    <Text style={st.tlDay}>{day}</Text>
                    <Text style={st.tlMon}>{mon}</Text>
                    {i < items.length - 1 && <View style={st.tlLine} />}
                  </View>
                  <Pressable onPress={() => setLikersOf(p)} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={t('Voir qui a liké « {title} »', { title: p.title })}>
                  <Glass radius={22} style={st.tlCard}>
                    {p.photo && <Image source={{ uri: p.photo }} style={st.tlImg} />}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <Text style={[st.rowName, { flex: 1, marginRight: 8 }]}>{p.title || t(c.label)}</Text>
                      <Text style={st.rowAura}>+{a.total} ✦</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                      <Icon name="map-marker-outline" size={13} color={C.sub} />
                      <Text style={[st.rowSub, { marginLeft: 3 }]}>{p.place}</Text>
                    </View>
                    {!!p.caption && <Text style={{ color: C.sub, marginTop: 6, lineHeight: 20 }}>{p.caption}</Text>}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                      <Icon name="heart" size={14} color={C.aura} />
                      <Text style={[st.rowSub, { marginLeft: 5, color: C.text, fontWeight: '600' }]}>{t('{n} likes · voir qui', { n: num(p.likes) })}</Text>
                    </View>
                  </Glass>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}

        <Text style={st.section}>{t('Paliers')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TITLES.map((tt) => {
            const reached = myAura >= tt.min;
            return (
              <Glass key={tt.name} radius={999} tint={reached ? auraAlpha(0.14) : undefined} style={st.tierPill}>
                <Text style={{ color: reached ? C.aura : C.dim, fontWeight: '600', fontSize: 12 }}>{t(tt.name)} <Text style={{ opacity: 0.7 }}>{num(tt.min)}</Text></Text>
              </Glass>
            );
          })}
        </View>

        <InstallGuide />

        <Text style={st.section}>{t('Langue')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {LANGS.map((l) => {
            const on = getLang() === l.id;
            return (
              <Pressable key={l.id} onPress={() => onLang(l.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                <Glass radius={999} interactive tint={on ? auraAlpha(0.2) : undefined} style={st.tierPill}>
                  <Text style={{ color: on ? C.aura : C.text, fontWeight: '600', fontSize: 13 }}>{l.name}</Text>
                </Glass>
              </Pressable>
            );
          })}
        </View>

        {!!onTutorial && (
          <Pressable onPress={onTutorial} style={{ marginTop: 28, alignSelf: 'center', flexDirection: 'row', alignItems: 'center' }} hitSlop={10} accessibilityRole="button">
            <Icon name="help-circle-outline" size={16} color={C.sub} />
            <Text style={{ color: C.sub, fontWeight: '600', marginLeft: 6 }}>{t('Revoir le tuto')}</Text>
          </Pressable>
        )}
        <Pressable onPress={signOut} style={{ marginTop: 18, alignSelf: 'center' }} hitSlop={10} accessibilityRole="button">
          <Glass radius={999} interactive style={[st.tierPill, { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10 }]}>
            <Icon name="logout" size={16} color={C.sub} />
            <Text style={{ color: C.sub, fontWeight: '600', marginLeft: 8 }}>{t('Se déconnecter')}</Text>
          </Glass>
        </Pressable>
      </View>
    </ScrollView>
  );
}

// posts du plus récent au plus ancien, rangés par mois : [['Décembre 2026', [...]], ...]
function groupByMonth(posts) {
  const groups = [];
  [...posts].sort((a, b) => b.date - a.date).forEach((p) => {
    const m = formatMonth(p.date);
    const last = groups[groups.length - 1];
    if (last && last[0] === m) last[1].push(p);
    else groups.push([m, [p]]);
  });
  return groups;
}

function Stat({ v, k }) {
  const { C, st } = useThemed();
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={{ color: C.text, fontSize: 19, fontFamily: FONT.display }}>{typeof v === 'number' ? num(v) : v}</Text>
      <Text style={st.rowSub}>{k}</Text>
    </View>
  );
}

// fenêtre « Modifier le profil » : photo, nom, pseudo, bio
function EditProfile({ onClose, onPickPhoto, onRemovePhoto, uploading }) {
  const { C, st } = useThemed();
  const { me, updateProfile } = useStore();
  const [name, setName] = useState(me.name || '');
  const [username, setUsername] = useState(me.username || '');
  const [bio, setBio] = useState(me.bio || '');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      await updateProfile({ name, username, bio });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
    } catch (e) { setErr(e.message); setSaving(false); }
  };
  const field = (label, child, extra) => (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={st.fieldLabel}>{label}</Text>
        {extra}
      </View>
      <Glass radius={16}>{child}</Glass>
    </View>
  );
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.modalBack}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Fermer')} />
        <Glass radius={28} style={st.modalCard}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={{ color: C.text, fontSize: 26, fontFamily: FONT.display, letterSpacing: 0.7, textTransform: 'uppercase' }}>{t('Modifier le profil')}</Text>

            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18 }}>
              <View>
                <Avatar size={64} me halo={false} />
                {uploading && <View style={st.avatarBusy}><ActivityIndicator color="#fff" /></View>}
              </View>
              <View style={{ flex: 1, marginLeft: 14, gap: 8 }}>
                <Pressable onPress={() => onPickPhoto('library')} disabled={uploading} accessibilityRole="button" style={st.photoLink}>
                  <Icon name="image-outline" size={17} color={C.aura} />
                  <Text style={{ color: C.aura, fontWeight: '700', marginLeft: 6 }}>{me.photo ? t('Changer la photo') : t('Ajouter une photo')}</Text>
                </Pressable>
                <Pressable onPress={() => onPickPhoto('camera')} disabled={uploading} accessibilityRole="button" style={st.photoLink}>
                  <Icon name="camera-outline" size={17} color={C.text} />
                  <Text style={{ color: C.text, fontWeight: '600', marginLeft: 6 }}>{t('Prendre une photo')}</Text>
                </Pressable>
                {!!me.photo && (
                  <Pressable onPress={onRemovePhoto} disabled={uploading} accessibilityRole="button" style={st.photoLink}>
                    <Icon name="trash-can-outline" size={17} color={C.sub} />
                    <Text style={{ color: C.sub, fontWeight: '600', marginLeft: 6 }}>{t('Supprimer la photo')}</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {field(t('Nom'), <TextInput value={name} onChangeText={setName} maxLength={30} style={st.fieldInput} placeholder={t('Ton nom')} placeholderTextColor="rgba(238,236,231,0.42)" />)}
            {field(t('Pseudo'), (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[st.fieldInput, { paddingRight: 0, color: C.sub }]}>@</Text>
                <TextInput value={username} onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9._]/g, ''))} maxLength={20}
                  autoCapitalize="none" autoCorrect={false} style={[st.fieldInput, { flex: 1, paddingLeft: 2 }]} />
              </View>
            ), <Text style={st.rowSub}>{t('3 à 20 : a-z, 0-9, . _')}</Text>)}
            {field(t('Bio'), (
              <TextInput value={bio} onChangeText={setBio} maxLength={160} multiline placeholder={t('Quelques mots sur toi, tes sports, tes objectifs…')}
                placeholderTextColor="rgba(238,236,231,0.42)" style={[st.fieldInput, { minHeight: 84, textAlignVertical: 'top' }]} />
            ), (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {!!bio && <Pressable onPress={() => setBio('')} hitSlop={8} accessibilityRole="button"><Text style={{ color: C.sub, fontWeight: '600', fontSize: 12 }}>{t('Supprimer la bio')}</Text></Pressable>}
                <Text style={st.rowSub}>{bio.length}/160</Text>
              </View>
            ))}

            {!!err && <Text style={{ color: C.danger, marginTop: 14, fontWeight: '600' }}>{err}</Text>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <GlassButton label={t('Annuler')} ghost onPress={onClose} style={{ flex: 1 }} />
              <GlassButton label={saving ? t('Enregistrement…') : t('Enregistrer')} onPress={saving ? undefined : save} loading={saving} style={{ flex: 1 }} />
            </View>
          </ScrollView>
        </Glass>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ════════════════════════ NOUVEAU POST ════════════════════════
const MAX_PHOTOS = 3;
export function PostScreen({ top, onPublish, onPublished, onCancel }) {
  const { C, auraAlpha, glow, st } = useThemed();
  const [title, setTitle] = useState(''); // « Qu'est-ce que t'as fait ? », écrit librement
  const [manualCat, setManualCat] = useState(null); // type choisi à la main si la détection se trompe
  const [picking, setPicking] = useState(false);
  const [photos, setPhotos] = useState([]); // 1 à 3 photos, la première fait la couverture
  const photo = photos[0] || null;
  const room = MAX_PHOTOS - photos.length;
  // lieu : { status: 'loading' | 'ok' | 'error', place, coords, source: 'gps' | 'photo' | 'manual' }
  const [loc, setLoc] = useState(null);
  const [choosingPlace, setChoosingPlace] = useState(false);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState(null);
  // 3 posts par 24 h : combien il en reste (null tant qu'on ne sait pas)
  const { postQuota, buy, boughtItems } = useStore();
  const boughtCount = boughtItems?.length || 0; // un post en plus vient d'arriver : on recompte
  const [quota, setQuota] = useState(null);
  const [buying, setBuying] = useState(false);
  // limite atteinte : on achète un post en plus (la page part chez Stripe, on revient ici après)
  const buyExtra = async () => {
    setErr(null);
    setBuying(true);
    try { await buy(EXTRA_POST.id); } catch (e) { setErr(e.message); setBuying(false); }
  };
  useEffect(() => {
    postQuota().then(setQuota).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boughtCount]);

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert(t('Accès à la caméra refusé'), t('Autorise la caméra dans les réglages, ou choisis une photo dans ta galerie.'));
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [4, 3] });
    if (!res.canceled && res.assets?.length) {
      const first = !photos.length;
      setPhotos((p) => [...p, res.assets[0].uri].slice(0, MAX_PHOTOS));
      if (first && loc?.source !== 'manual') checkLocation(); // le lieu se vérifie avec la première photo
    }
  };

  // photo de la galerie : on garde l'endroit où elle a été prise si elle l'a enregistré,
  // sinon on vérifie la position actuelle comme pour une photo prise sur le moment
  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, exif: true, allowsMultipleSelection: room > 1, selectionLimit: room, orderedSelection: true });
    if (res.canceled || !res.assets?.length) return;
    const first = !photos.length;
    setPhotos((p) => [...p, ...res.assets.map((x) => x.uri)].slice(0, MAX_PHOTOS));
    const a = res.assets[0];
    if (!first || loc?.source === 'manual') return; // le lieu vient de la première photo, sauf s'il est choisi à la main
    const gps = exifGps(a.exif);
    if (!gps) return checkLocation();
    setLoc({ status: 'loading' });
    const place = await cityOf(gps.lat, gps.lng);
    setLoc({ status: 'ok', place, coords: gps, source: 'photo' });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const checkLocation = async () => {
    setLoc({ status: 'loading' });
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('denied');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const place = await cityOf(pos.coords.latitude, pos.coords.longitude);
      setLoc({ status: 'ok', place, coords: { lat: pos.coords.latitude, lng: pos.coords.longitude }, source: 'gps' });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      // GPS refusé ou introuvable : on peut toujours choisir le lieu à la main
      setLoc({ status: 'error', msg: e.message === 'denied' ? t('Localisation refusée') : t('Position introuvable') });
    }
  };

  const choosePlace = (p) => {
    setLoc({ status: 'ok', place: p.place, coords: p.coords, source: 'manual' });
    setChoosingPlace(false);
    Haptics.selectionAsync().catch(() => {});
  };

  const cat = title.trim() ? manualCat || guessCategory(title) : null; // le barème vient du texte, sauf correction à la main
  const ready = title.trim().length > 0 && photos.length > 0 && loc?.status === 'ok';
  const base = cat ? catById(cat).base : 0;

  const publish = async () => {
    if (!ready || sending) return;
    setSending(true);
    setErr(null);
    try {
      await onPublish({ cat, title: title.trim(), photos, place: loc.place, coords: loc.coords, verified: loc.source !== 'manual' && !!loc.coords, caption: caption.trim() });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // le bouton redevient vert « Publié » un instant avant de revenir au fil
      setSent(true);
      setTimeout(onPublished, 900);
    } catch (e) {
      setErr(e.message);
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 160 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <ScreenTitle size={28}>{t('Nouvel exploit')}</ScreenTitle>
          <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Annuler')}>
            <Glass radius={999} interactive style={st.iconBtn}><Icon name="close" size={22} color={C.text} /></Glass>
          </Pressable>
        </View>

        {!!quota && (
          <View style={[st.detected, { marginTop: 6 }]}>
            <Icon name={quota.left > 0 || quota.credits > 0 ? 'timer-sand' : 'timer-off-outline'} size={16} color={quota.left > 0 || quota.credits > 0 ? C.aura : C.sub} />
            <Text style={[st.rowSub, { marginLeft: 6, flex: 1 }]}>
              {quota.left > 0
                ? t(quota.left === 1 ? 'Encore 1 exploit possible sur 24 h (3 max).' : 'Encore {n} exploits possibles sur 24 h (3 max).', { n: quota.left })
                : quota.credits > 0
                  ? t(quota.credits === 1 ? 'Tes 3 exploits du jour sont postés, mais tu as 1 post en plus.' : 'Tes 3 exploits du jour sont postés, mais tu as {n} posts en plus.', { n: quota.credits })
                  : t('Tu as posté tes 3 exploits des dernières 24 h. Prochain post à {time}.', { time: new Date(quota.nextAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}
            </Text>
          </View>
        )}
        {!!quota && quota.left <= 0 && !quota.credits && (
          Platform.OS === 'web'
            ? <GlassButton style={{ marginTop: 10 }} label={buying ? t('Ouverture du paiement…') : t('Poster quand même · {price}', { price: formatPrice(EXTRA_POST.price) })} onPress={buying ? undefined : buyExtra} loading={buying} />
            : <Text style={[st.rowSub, { marginTop: 8 }]}>{t('Un post en plus ({price}) s’achète sur aura-farm.club.', { price: formatPrice(EXTRA_POST.price) })}</Text>
        )}
        <Step n={1} label={t("Qu'est-ce que t'as fait ?")} done={title.trim().length > 0} />
        <Glass radius={22}>
          <TextInput value={title} onChangeText={setTitle} placeholder={t('Ex : wheeling sur 200 m, combat gagné par KO, track day sur circuit…')} placeholderTextColor="rgba(238,236,231,0.42)" style={[st.input, st.titleInput]} maxLength={80} multiline />
        </Glass>
        {!!cat && (
          <View style={st.detected}>
            <Icon name={catById(cat).icon} size={16} color={base > 0 ? C.aura : C.dim} />
            <Text style={[st.rowSub, { marginLeft: 6, flex: 1 }]}>
              {cat === 'autre' ? t('Exploit perso, {n} pts de base', { n: base }) : t(manualCat ? 'Choisi : {cat}, {n} pts de base' : 'Reconnu : {cat}, {n} pts de base', { cat: t(catById(cat).label).toLowerCase(), n: base })}
            </Text>
            <Pressable onPress={() => setPicking(!picking)} hitSlop={8} accessibilityRole="button">
              <Text style={{ color: C.aura, fontWeight: '700', fontSize: 12 }}>{picking ? t('Fermer') : t('Pas ça ? Changer')}</Text>
            </Pressable>
          </View>
        )}
        {!!cat && picking && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {CATEGORIES.map((c) => {
              const on = cat === c.id;
              return (
                <Pressable key={c.id} onPress={() => { setManualCat(c.id); setPicking(false); }} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Glass radius={999} interactive tint={on ? auraAlpha(0.22) : undefined} style={st.catPill}>
                    <Icon name={c.icon} size={16} color={on ? C.aura : C.sub} />
                    <Text style={[st.catText, on && { color: C.aura }]}>{t(c.label)}</Text>
                    <Text style={[st.catText, { opacity: 0.7 }]}>{c.base}</Text>
                  </Glass>
                </Pressable>
              );
            })}
          </View>
        )}

        <Step n={2} label={t('La preuve en photo')} done={!!photo} />
        {photo ? (
          <View>
            <Image source={{ uri: photo }} style={st.photo} />
            {/* les miniatures : la première est la couverture, la croix retire une photo */}
            <View style={st.thumbRow}>
              {photos.map((u, i) => (
                <View key={u + i} style={st.thumb}>
                  <Image source={{ uri: u }} style={StyleSheet.absoluteFill} />
                  {i === 0 && photos.length > 1 && <View style={st.coverTag}><Text style={st.coverText}>{t('Couverture')}</Text></View>}
                  <Pressable onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} hitSlop={8} style={st.thumbX} accessibilityRole="button" accessibilityLabel={t('Retirer cette photo')}>
                    <Icon name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
              {room > 0 && (
                <>
                  <Pressable onPress={pickFromGallery} accessibilityRole="button" accessibilityLabel={t('Ajouter depuis la galerie')}>
                    <Glass radius={16} interactive style={st.thumbAdd}><Icon name="image-plus" size={22} color={C.text} /></Glass>
                  </Pressable>
                  <Pressable onPress={takePhoto} accessibilityRole="button" accessibilityLabel={t('Prendre une autre photo')}>
                    <Glass radius={16} interactive style={st.thumbAdd}><Icon name="camera-plus-outline" size={22} color={C.text} /></Glass>
                  </Pressable>
                </>
              )}
            </View>
            <Text style={[st.rowSub, { marginTop: 8 }]}>{t('{n} sur {max} photos. Elles défileront dans ton post.', { n: photos.length, max: MAX_PHOTOS })}</Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Pressable onPress={takePhoto} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={t('Prendre la photo')}>
              <Glass radius={28} interactive style={st.photoEmpty}>
                <View style={st.camBtn}><Icon name="camera-outline" size={30} color={C.bg} /></View>
                <Text style={{ color: C.text, fontWeight: '700', marginTop: 12 }}>{t('Prendre la photo')}</Text>
              </Glass>
            </Pressable>
            <Pressable onPress={pickFromGallery} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={t('Choisir dans la galerie')}>
              <Glass radius={28} interactive style={st.photoEmpty}>
                <View style={[st.camBtn, { backgroundColor: 'rgba(255,255,255,0.16)' }]}><Icon name="image-multiple-outline" size={28} color={C.text} /></View>
                <Text style={{ color: C.text, fontWeight: '700', marginTop: 12 }}>{t('Galerie')}</Text>
                <Text style={[st.rowSub, { marginTop: 2 }]}>{t('jusqu’à 3 photos')}</Text>
              </Glass>
            </Pressable>
          </View>
        )}

        <Step n={3} label={t('Ta description')} done={caption.trim().length > 0} />
        <Glass radius={20}>
          <TextInput value={caption} onChangeText={setCaption} placeholder={t("Écris ce que tu veux : ce que t'as fait, comment, ce que t'as ressenti…")} placeholderTextColor="rgba(238,236,231,0.42)" style={[st.input, { minHeight: 120 }]} multiline maxLength={500} />
        </Glass>
        <Text style={[st.rowSub, { textAlign: 'right', marginTop: 6 }]}>{caption.length}/500</Text>

        <Step n={4} label={t('Le lieu')} done={loc?.status === 'ok'} />
        {choosingPlace ? (
          <PlacePicker onPick={choosePlace} onUseGps={() => { setChoosingPlace(false); checkLocation(); }} onCancel={() => setChoosingPlace(false)} />
        ) : (
          <Glass radius={20} style={st.locBox}>
            {!loc && <Text style={st.rowSub}>{t('Se vérifie automatiquement après la photo.')}</Text>}
            {loc?.status === 'loading' && <View style={{ flexDirection: 'row', alignItems: 'center' }}><ActivityIndicator color={C.aura} /><Text style={[st.rowSub, { marginLeft: 10 }]}>{t('Localisation en cours…')}</Text></View>}
            {loc?.status === 'ok' && (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon name={loc.source === 'manual' ? 'map-marker-outline' : 'map-marker-check-outline'} size={22} color={C.aura} />
                <View style={{ marginLeft: 8, flexShrink: 1 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }}>{loc.place}</Text>
                  <Text style={st.rowSub}>{loc.source === 'photo' ? t('Lieu enregistré dans la photo') : loc.source === 'manual' ? t('Lieu choisi à la main') : t('Position vérifiée')}</Text>
                </View>
              </View>
            )}
            {loc?.status === 'error' && (
              <Pressable onPress={checkLocation} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon name="map-marker-alert-outline" size={22} color={C.danger} />
                <Text style={{ color: C.danger, fontWeight: '700', marginLeft: 8, flexShrink: 1 }}>{t('{msg}. Touche pour réessayer.', { msg: loc.msg })}</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setChoosingPlace(true)} hitSlop={8} accessibilityRole="button" style={{ marginTop: 12, alignSelf: 'flex-start' }}>
              <Text style={{ color: C.aura, fontWeight: '700' }}>{loc?.status === 'ok' ? t('Changer le lieu') : t('Choisir le lieu moi-même')}</Text>
            </Pressable>
          </Glass>
        )}

        <Glass radius={28} style={st.preview}>
          <View style={{ height: 150, alignItems: 'center', justifyContent: 'center' }}>
            <Halo size={84} intensity={exploitIntensity(base)}>
              <Text style={[{ color: base > 0 ? C.auraHot : C.dim, fontSize: 30, fontWeight: '800' }, base > 0 && glow(12)]}>+{base}</Text>
            </Halo>
          </View>
          <Text style={{ color: C.text, fontWeight: '700' }}>{cat ? t('Aura de base garantie') : t('Décris ton exploit pour voir son aura')}</Text>
          <Text style={[st.rowSub, { marginTop: 2 }]}>{t("jusqu'à ×3 selon les likes")}</Text>
        </Glass>

        <Text style={[st.rowSub, { marginTop: 16, textAlign: 'center', lineHeight: 18 }]}>{t("Un exploit illégal ou qui met des vies en danger ne rapporte pas d'aura.")}</Text>
        {!!err && <Text style={{ color: C.danger, textAlign: 'center', marginTop: 10, fontWeight: '600' }}>{err}</Text>}
        <MorphButton label={t('Farmer mon aura')} sendingLabel={t('Envoi…')} doneLabel={t('Publié')} state={sent ? 'done' : sending ? 'sending' : 'idle'} onPress={publish} disabled={!ready} style={{ marginTop: 10 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// nom de la ville pour une position : le GPS du téléphone d'abord, sinon OpenStreetMap
async function cityOf(lat, lng) {
  if (Platform.OS !== 'web') {
    try {
      const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      const name = g && (g.city || g.subregion || g.region);
      if (name) return name;
    } catch {}
  }
  return (await placeName(lat, lng)) || `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
}

// recherche d'un lieu à la main : une ville, une salle, un spot…
function PlacePicker({ onPick, onUseGps, onCancel }) {
  const { C, st } = useThemed();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null); // null tant qu'on n'a pas cherché
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const search = async () => {
    if (q.trim().length < 2 || busy) return;
    setBusy(true);
    setFailed(false);
    try { setResults(await searchPlaces(q)); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <Glass radius={20} style={st.locBox}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={search} returnKeyType="search" autoFocus
          placeholder={t('Une ville, un spot, une salle…')} placeholderTextColor="rgba(238,236,231,0.42)"
          style={[st.input, { flex: 1, paddingHorizontal: 0, paddingVertical: 8 }]} accessibilityLabel={t('Chercher un lieu')} />
        <Pressable onPress={search} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Chercher')} style={{ marginLeft: 8 }}>
          {busy ? <ActivityIndicator color={C.aura} /> : <Icon name="magnify" size={24} color={q.trim().length >= 2 ? C.aura : C.dim} />}
        </Pressable>
      </View>
      {failed && <Text style={[st.rowSub, { marginTop: 10 }]}>{t('La recherche a échoué. Vérifie ta connexion et réessaie.')}</Text>}
      {results && !results.length && <Text style={[st.rowSub, { marginTop: 10 }]}>{t('Aucun lieu trouvé. Essaie avec le nom de la ville.')}</Text>}
      {results?.map((r) => (
        <Pressable key={r.id} onPress={() => onPick(r)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.12)' }}>
          <Icon name="map-marker-outline" size={20} color={C.sub} />
          <Text style={{ color: C.text, marginLeft: 8, flexShrink: 1 }} numberOfLines={2}>{r.place}</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
        <Pressable onPress={onUseGps} hitSlop={8} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="crosshairs-gps" size={16} color={C.aura} />
          <Text style={{ color: C.aura, fontWeight: '700', marginLeft: 6 }}>{t('Utiliser ma position')}</Text>
        </Pressable>
        <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button">
          <Text style={{ color: C.sub, fontWeight: '600' }}>{t('Annuler')}</Text>
        </Pressable>
      </View>
      <Text style={[st.rowSub, { marginTop: 10, fontSize: 11 }]}>{t('Recherche : © les contributeurs OpenStreetMap')}</Text>
    </Glass>
  );
}

function Step({ n, label, done }) {
  const { C, st } = useThemed();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 26, marginBottom: 10 }}>
      <View style={[st.stepNum, done && { backgroundColor: C.aura, borderColor: C.aura }]}>
        {done ? <Icon name="check" size={14} color={C.bg} /> : <Text style={{ color: C.sub, fontWeight: '700', fontSize: 12 }}>{n}</Text>}
      </View>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: 16, marginLeft: 10 }}>{label}</Text>
    </View>
  );
}

// ════════════════════════ BOUTIQUE ════════════════════════
const FX_LABEL = { sparkle: 'Scintille', flicker: 'Vacille', pulse: 'Respire', orbit: 'Éclats en orbite', shift: 'Change de couleur' };
const fxLabel = (fx) => t(FX_LABEL[fx]);

// Sur le site, les objets payants s'achètent avec Stripe (fonction serveur « checkout »).
// Dans l'appli mobile, Apple et Google imposent leurs propres paiements : en attendant,
// on y affiche « Bientôt disponible » (les achats faits sur le site s'y retrouvent quand même).
const CAN_BUY = Platform.OS === 'web';
const itemKey = (kind, id) => (kind === 'pack' ? 'pack' : kind === 'ultimate' ? 'ultimate' : `${kind}:${id}`);
// cadres, pseudos, bannières : la liste et ce qui est équipé sur le profil
const COSMETICS = { frame: { list: FRAMES, field: 'frame' }, name: { list: NAME_STYLES, field: 'nameStyle' }, banner: { list: BANNERS, field: 'banner' } };
const SHELVES = [['theme', 'Auras'], ['decor', 'Décors'], ['frame', 'Cadres'], ['name', 'Pseudo'], ['banner', 'Bannières'], ['boost', 'Boost']];
const hoursLeft = (until) => Math.max(1, Math.ceil((until - Date.now()) / 3600000));

export function ShopScreen({ top, bottom, themeId, decorId, ownedThemes, ownedDecors, onEquip, onBack }) {
  const { C, st } = useThemed();
  const { me, myAura, posts, packOwned: packBought, purchaseReturn, clearPurchaseReturn, ownedFrames, ownedNames, ownedBanners } = useStore();
  const [shelf, setShelf] = useState('theme'); // theme | decor | frame | name | banner | boost
  const [sel, setSel] = useState({ kind: 'theme', id: themeId });
  const owned = { frame: ownedFrames, name: ownedNames, banner: ownedBanners };
  const myPosts = useMemo(() => posts.filter((p) => p.mine), [posts]);
  const boostPost = sel.kind === 'boost' ? myPosts.find((p) => p.id === sel.id) : null;
  const cosmetic = COSMETICS[sel.kind];

  const packOwned = packBought || (ownedThemes.length >= THEMES.length && ownedDecors.length >= DECORS.length);
  const item = sel.kind === 'ultimate' ? ULTIMATE : sel.kind === 'pack' ? PACK : sel.kind === 'decor' ? decorById(sel.id)
    : sel.kind === 'boost' ? BOOST : cosmetic ? cosmetic.list.find((x) => x.id === sel.id) || cosmetic.list[0] : themeById(sel.id);
  const isOwned = sel.kind === 'ultimate' ? me.ultimate : sel.kind === 'pack' ? packOwned : sel.kind === 'decor' ? ownedDecors.includes(sel.id)
    : sel.kind === 'boost' ? false : cosmetic ? owned[sel.kind].includes(sel.id) : ownedThemes.includes(sel.id);
  const equipped = sel.kind === 'ultimate' ? me.ultimate : sel.kind === 'pack' ? packOwned && themeId === 'aurore' && decorId === 'aurore' : sel.kind === 'decor' ? decorId === sel.id
    : sel.kind === 'boost' ? !!boostPost && boostPost.boostedUntil > Date.now()
      : cosmetic ? (me[cosmetic.field] || null) === sel.id : themeId === sel.id;

  const pick = (kind, id) => {
    setSel({ kind, id });
    Haptics.selectionAsync().catch(() => {});
  };
  const openShelf = (k) => {
    setShelf(k);
    if (k === 'boost') { if (myPosts[0]) pick('boost', myPosts[0].id); else setSel({ kind: 'boost', id: null }); }
    else pick(k, k === 'decor' ? decorId : COSMETICS[k] ? me[COSMETICS[k].field] || null : themeId);
  };

  // l'aperçu : l'aura choisie (ou celle équipée) sur le décor choisi (ou celui équipé)
  const previewTheme = sel.kind === 'theme' ? themeById(sel.id) : sel.kind === 'pack' ? themeById('aurore') : themeById(themeId);
  const previewScene = sel.kind === 'decor' ? sel.id : sel.kind === 'pack' ? 'aurore' : decorId;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 240 }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={onBack} hitSlop={10} style={{ alignSelf: 'flex-start', marginBottom: 12 }} accessibilityRole="button" accessibilityLabel={t('Retour')}>
          <Glass radius={999} interactive style={st.backBtn}>
            <Icon name="chevron-left" size={22} color={C.text} />
            <Text style={{ color: C.text, fontWeight: '600' }}>{t('Retour')}</Text>
          </Glass>
        </Pressable>
        <ScreenTitle>{t('Boutique')}</ScreenTitle>
        {purchaseReturn && <PurchaseNotice kind={purchaseReturn} onClose={clearPurchaseReturn} />}
        <Text style={st.sub}>{t('Auras, décors, cadres, pseudos et bannières : ce que tu équipes, tout le monde le voit.')}</Text>

        {cosmetic || sel.kind === 'boost' ? (
          <CosmeticPreview person={{ ...me, ...(cosmetic ? { [cosmetic.field]: sel.id } : {}) }} post={boostPost} kind={sel.kind} />
        ) : (
          <ThemeContext.Provider value={previewTheme}>
            <ShopPreview myAura={myAura} scene={previewScene} item={item} kind={sel.kind} />
          </ThemeContext.Provider>
        )}

        <UltimateCard on={sel.kind === 'ultimate'} owned={me.ultimate} onPress={() => pick('ultimate', ULTIMATE.id)} />

        <Pressable onPress={() => pick('pack', PACK.id)} accessibilityRole="radio" accessibilityState={{ selected: sel.kind === 'pack' }}>
          <Glass radius={26} interactive tint={sel.kind === 'pack' ? 'rgba(255,255,255,0.12)' : undefined} style={st.packCard}>
            <View style={st.packThumb}>
              <ThemeContext.Provider value={themeById('aurore')}>
                <AuraBackdrop scene="aurore" />
              </ThemeContext.Provider>
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={st.rowName}>{t(PACK.name)}</Text>
              <Text style={[st.rowSub, { marginTop: 2, lineHeight: 17 }]}>{t(PACK.desc)}</Text>
            </View>
            <Text style={{ color: packOwned ? C.sub : C.text, fontWeight: '800', marginLeft: 8 }}>{packOwned ? t('Possédé') : formatPrice(PACK.price)}</Text>
          </Glass>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 18, marginBottom: 14, marginHorizontal: -PAD }} contentContainerStyle={{ paddingHorizontal: PAD, gap: 8 }}>
          {SHELVES.map(([k, label]) => (
            <Pressable key={k} onPress={() => openShelf(k)} accessibilityRole="tab" accessibilityState={{ selected: shelf === k }}>
              <Glass radius={999} interactive tint={shelf === k ? 'rgba(255,255,255,0.18)' : undefined} style={st.shelfChip}>
                <Text style={shelf === k ? st.segTextOn : st.segText}>{t(label)}</Text>
              </Glass>
            </Pressable>
          ))}
        </ScrollView>

        {!!COSMETICS[shelf] && COSMETICS[shelf].list.map((x) => {
          const on = sel.kind === shelf && sel.id === x.id;
          return (
            <Pressable key={String(x.id)} onPress={() => pick(shelf, x.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ marginBottom: 8 }}>
              <Glass radius={24} interactive tint={on ? 'rgba(255,255,255,0.12)' : undefined} style={st.themeRow}>
                <CosmeticThumb kind={shelf} id={x.id} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={st.rowName}>{t(x.name)}</Text>
                  <Text style={[st.rowSub, { marginTop: 2, lineHeight: 17 }]}>{t(x.desc)}</Text>
                </View>
                <ItemState mine={owned[shelf].includes(x.id)} equipped={(me[COSMETICS[shelf].field] || null) === x.id} price={x.price} />
              </Glass>
            </Pressable>
          );
        })}

        {shelf === 'boost' && (
          <>
            <Text style={[st.rowSub, { marginBottom: 10, lineHeight: 17 }]}>{t(BOOST.desc)}</Text>
            {myPosts.length === 0 && <Text style={st.sub}>{t('Poste un exploit pour pouvoir le booster.')}</Text>}
            {myPosts.map((p) => {
              const on = sel.kind === 'boost' && sel.id === p.id;
              const live = p.boostedUntil > Date.now();
              return (
                <Pressable key={p.id} onPress={() => pick('boost', p.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ marginBottom: 8 }}>
                  <Glass radius={22} interactive tint={on ? 'rgba(255,255,255,0.12)' : undefined} style={st.themeRow}>
                    {p.photo ? <Image source={{ uri: p.photo }} style={st.boostThumb} /> : <View style={[st.boostThumb, { alignItems: 'center', justifyContent: 'center' }]}><Icon name={catById(p.cat).icon} size={22} color={C.aura} /></View>}
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <Text style={st.rowName} numberOfLines={1}>{p.title || t(catById(p.cat).label)}</Text>
                      <Text style={st.rowSub}>{live ? t('À la une encore {n} h', { n: hoursLeft(p.boostedUntil) }) : t('{n} likes', { n: num(p.likes) })}</Text>
                    </View>
                    {live ? <Icon name="crown" size={20} color={ULTIMATE_GOLD} /> : <Text style={{ color: C.text, fontWeight: '700' }}>{formatPrice(BOOST.price)}</Text>}
                  </Glass>
                </Pressable>
              );
            })}
          </>
        )}

        {shelf === 'theme' && THEMES.map((th) => {
          const on = sel.kind === 'theme' && sel.id === th.id;
          const mine = ownedThemes.includes(th.id);
          return (
            <Pressable key={th.id} onPress={() => pick('theme', th.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ marginBottom: 8 }}>
              <Glass radius={24} interactive tint={on ? 'rgba(255,255,255,0.12)' : undefined} style={st.themeRow}>
                <ThemeContext.Provider value={th}>
                  <Swatch />
                </ThemeContext.Provider>
                <View style={{ flex: 1, marginLeft: 18 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={st.rowName}>{t(th.name)}</Text>
                    {th.fx !== 'none' && <View style={st.fxTag}><Text style={st.fxText}>{fxLabel(th.fx)}</Text></View>}
                  </View>
                  <Text style={[st.rowSub, { marginTop: 2, lineHeight: 17 }]}>{t(th.desc)}</Text>
                </View>
                <ItemState mine={mine} equipped={themeId === th.id} price={th.price} />
              </Glass>
            </Pressable>
          );
        })}

        {shelf === 'decor' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            {DECORS.map((d) => {
              const on = sel.kind === 'decor' && sel.id === d.id;
              const mine = ownedDecors.includes(d.id);
              return (
                <Pressable key={d.id} onPress={() => pick('decor', d.id)} style={{ width: '48.5%', marginBottom: 12 }} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Glass radius={24} interactive tint={on ? 'rgba(255,255,255,0.12)' : undefined} style={{ padding: 6 }}>
                    <View style={st.decorThumb}><AuraBackdrop scene={d.id} /></View>
                    <View style={{ padding: 8 }}>
                      <Text style={st.rowName} numberOfLines={1}>{t(d.name)}</Text>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <Text style={st.rowSub}>{t('Animé')}</Text>
                        <ItemState mine={mine} equipped={decorId === d.id} price={d.price} />
                      </View>
                    </View>
                  </Glass>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={[st.rowSub, { marginTop: 14, textAlign: 'center' }]}>
          {CAN_BUY ? t('Paiement sécurisé par Stripe. Tes achats te suivent sur tous tes appareils.') : t('Les achats ouvrent bientôt. En attendant, tu peux tout essayer en aperçu.')}
        </Text>
      </ScrollView>

      <ThemeContext.Provider value={previewTheme}>
        {!(sel.kind === 'boost' && !boostPost) && (
          <ShopFooter bottom={bottom} item={item} kind={sel.kind} itemId={itemKey(sel.kind, sel.id)} isOwned={isOwned} equipped={equipped}
            boostedUntil={boostPost?.boostedUntil} onEquip={() => onEquip(sel.kind, sel.id)} />
        )}
      </ThemeContext.Provider>
    </View>
  );
}

// aperçu d'un cadre, d'un pseudo ou d'une bannière : ta fiche telle que les autres la verront
function CosmeticPreview({ person, post, kind }) {
  const { C, st } = useThemed();
  if (kind === 'boost') {
    return (
      <Glass radius={28} style={[st.cosPreview, { alignItems: 'center' }]}>
        <View style={st.boostPreviewTag}><Icon name="crown" size={14} color={ULTIMATE_GOLD} /><Text style={{ color: ULTIMATE_GOLD, fontWeight: '800', marginLeft: 6, fontSize: 12 }}>{t('À la une')}</Text></View>
        {post?.photo ? <Image source={{ uri: post.photo }} style={st.boostPreviewImg} /> : <View style={[st.boostPreviewImg, { alignItems: 'center', justifyContent: 'center' }]}><Icon name="rocket-launch-outline" size={40} color={C.aura} /></View>}
        <Text style={[st.rowName, { marginTop: 10 }]} numberOfLines={1}>{post ? post.title || t(catById(post.cat).label) : t(BOOST.name)}</Text>
        <Text style={[st.rowSub, { marginTop: 2 }]}>{t('Tout en haut de « Pour toi » pour tout le monde')}</Text>
      </Glass>
    );
  }
  return (
    <Glass radius={28} style={[st.cosPreview, { overflow: 'hidden', paddingTop: 0 }]}>
      <ProfileBanner id={person.banner} height={120} style={{ position: 'absolute', top: 0, left: 0, right: 0 }} />
      <View style={{ alignItems: 'center', paddingTop: person.banner ? 54 : 22 }}>
        <Avatar person={person} size={76} halo={false} />
        <StyledName person={person} style={[st.loreName, { marginTop: 14 }]}>{person.name}</StyledName>
        <Text style={st.rowSub}>{person.handle}</Text>
      </View>
    </Glass>
  );
}

// la petite image à gauche de chaque cadre, pseudo ou bannière
function CosmeticThumb({ kind, id }) {
  const { C, st } = useThemed();
  const { me } = useStore();
  if (kind === 'frame') return <View style={st.cosThumb}><Avatar person={{ ...me, frame: id, ultimate: false }} size={40} halo={false} /></View>;
  if (kind === 'name') return <View style={st.cosThumb}><StyledName id={id} style={{ color: C.text, fontSize: 20, fontFamily: FONT.display }}>Aa</StyledName></View>;
  return (
    <View style={[st.cosThumb, { overflow: 'hidden', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' }]}>
      {id ? <ProfileBanner id={id} height={52} fade={false} style={StyleSheet.absoluteFill} /> : <Icon name="image-off-outline" size={20} color={C.sub} />}
    </View>
  );
}

// la carte dorée en haut de la boutique
function UltimateCard({ on, owned, onPress }) {
  const { C, st } = useThemed();
  const { me } = useStore();
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ marginBottom: 12 }}>
      <Glass radius={26} interactive tint={on ? 'rgba(255,214,107,0.16)' : 'rgba(255,214,107,0.07)'} style={[st.packCard, { borderColor: 'rgba(255,214,107,0.5)', borderWidth: 1 }]}>
        <View style={[st.packThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,214,107,0.1)' }]}>
          <View><Avatar person={{ ...me, ultimate: false }} size={48} halo={false} /><UltimateBadge size={48} /></View>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={[st.rowName, { color: ULTIMATE_GOLD }]}>{t(ULTIMATE.name)}</Text>
          <Text style={[st.rowSub, { marginTop: 2, lineHeight: 17 }]}>{t(ULTIMATE.desc)}</Text>
        </View>
        <Text style={{ color: owned ? C.sub : ULTIMATE_GOLD, fontWeight: '800', marginLeft: 8 }}>{owned ? t('Possédé') : formatPrice(ULTIMATE.price)}</Text>
      </Glass>
    </Pressable>
  );
}

function ItemState({ mine, equipped, price }) {
  const { C } = useThemed();
  if (equipped) return <Icon name="check-circle" size={20} color={C.text} accessibilityLabel={t('Équipé')} />;
  return <Text style={{ color: mine ? C.sub : C.text, fontWeight: '700' }}>{mine ? t('Possédé') : formatPrice(price)}</Text>;
}

// message au retour de la page de paiement Stripe
function PurchaseNotice({ kind, onClose }) {
  const { C, st } = useThemed();
  const ok = kind === 'ok';
  return (
    <Glass radius={20} tint={ok ? 'rgba(134,239,192,0.14)' : undefined} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, marginTop: 12 }}>
      <Icon name={ok ? 'check-decagram' : 'close-circle-outline'} size={22} color={ok ? '#86EFC0' : C.sub} />
      <Text style={[st.rowSub, { flex: 1, marginLeft: 10, color: C.text, lineHeight: 19 }]}>
        {ok ? t('Merci pour ton achat ! Il se débloque dans quelques secondes, tu peux ensuite l’équiper.') : t('Paiement annulé. Tu n’as pas été débité.')}
      </Text>
      <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
        <Icon name="close" size={20} color={C.sub} />
      </Pressable>
    </Glass>
  );
}

// l'aperçu en direct : le décor animé, et ton halo avec l'aura choisie par-dessus
function ShopPreview({ myAura, scene, item, kind }) {
  const { C, glow, st, name, fx } = useThemed();
  const { me } = useStore();
  const caption = kind === 'ultimate' ? t('Ta couronne d’Aura Farmer Ultime') : kind === 'decor' ? t('Décor {name}', { name: t(item.name) }) : kind === 'pack' ? t('Tout ce que contient le pack') : t('Aura {name}', { name: t(name) }) + (fx !== 'none' ? `, ${fxLabel(fx).toLowerCase()}` : '');
  const person = kind === 'ultimate' ? { ...me, ultimate: true } : me;
  return (
    <View style={st.previewHero}>
      <AuraBackdrop scene={scene} />
      <Halo size={88} intensity={0.85} breathe>
        <Avatar person={person} size={88} halo={false} />
      </Halo>
      <Text style={[{ color: C.auraHot, fontSize: 26, fontFamily: FONT.heavy, marginTop: 84 }, glow(18)]}>✦ {num(myAura)}</Text>
      <Glass radius={999} blur={false} style={{ paddingHorizontal: 14, paddingVertical: 6, marginTop: 8, backgroundColor: 'rgba(0,0,0,0.35)' }}>
        <Text style={{ color: C.text, fontWeight: '600', fontSize: 13 }}>{caption}</Text>
      </Glass>
    </View>
  );
}

function Swatch() {
  const { C } = useThemed();
  return (
    <Halo size={26} intensity={0.55}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.aura }} />
    </Halo>
  );
}

// panneau de verre flottant en bas de la boutique
function ShopFooter({ bottom, item, kind, itemId, isOwned, equipped, onEquip, boostedUntil }) {
  const { C, st } = useThemed();
  const { buy } = useStore();
  const [paying, setPaying] = useState(false);
  const [err, setErr] = useState(null);
  useEffect(() => { setErr(null); setPaying(false); }, [itemId]);
  const onBuy = async () => {
    setErr(null);
    setPaying(true);
    try { await buy(itemId); } // la page part chez Stripe
    catch (e) { setErr(e.message); setPaying(false); }
  };
  const equippedLabel = {
    ultimate: t('Tu es Aura Farmer Ultime'), pack: t('Aurore boréale équipée'), decor: t('Décor équipé'), frame: t('Cadre équipé'),
    name: t('Pseudo équipé'), banner: t('Bannière équipée'), boost: boostedUntil ? t('À la une encore {n} h', { n: hoursLeft(boostedUntil) }) : '',
  }[kind] || t('Aura équipée');
  const itemName = t(item.name);
  return (
    <View style={[st.shopFooterWrap, { bottom: Math.max(bottom, 14) }]}>
      <Glass radius={32} style={st.shopFooter}>
        {equipped
          ? <GlassButton label={equippedLabel} ghost />
          : isOwned
            ? <GlassButton label={kind === 'pack' ? t('Équiper l’Aurore boréale (aura + décor)') : item.price ? t('Équiper {item}', { item: itemName }) : t('Choisir « {item} »', { item: itemName })} onPress={onEquip} />
            : CAN_BUY
              ? <GlassButton label={paying ? t('Ouverture du paiement…') : kind === 'boost' ? t('Booster 24 h · {price}', { price: formatPrice(item.price) }) : t('Acheter · {price}', { price: formatPrice(item.price) })} onPress={paying ? undefined : onBuy} loading={paying} />
              : <GlassButton label={t('Bientôt disponible · {price}', { price: formatPrice(item.price) })} ghost disabled />}
        {err && <Text style={{ color: C.text, textAlign: 'center', marginTop: 10, fontSize: 13 }}>{err}</Text>}
      </Glass>
    </View>
  );
}

const makeStyles = ({ C, auraAlpha, glow }) => StyleSheet.create({
  shelfChip: { paddingHorizontal: 16, paddingVertical: 9 },
  cosPreview: { marginTop: 16, padding: 18, paddingBottom: 22, minHeight: 200 },
  cosThumb: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  boostThumb: { width: 52, height: 52, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' },
  boostPreviewTag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,214,107,0.14)', marginBottom: 12 },
  boostPreviewImg: { width: 150, height: 150, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 2, borderColor: 'rgba(255,214,107,0.6)' },
  wordmark: { color: C.auraHot, fontSize: 26, fontFamily: FONT.heavy, letterSpacing: -0.6 },
  stickyWrap: { position: 'absolute', top: 0, left: PAD, right: PAD },
  sticky: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: 6, paddingVertical: 6 },
  stickyBrand: { color: C.auraHot, fontFamily: FONT.heavy, fontSize: 16 },
  storyRing: { padding: 3, borderRadius: 40, borderWidth: 2 },
  sub: { color: C.sub, fontWeight: '500', marginTop: 4, lineHeight: 20 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  backBtn: { height: 40, flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 14 },
  segment: { flexDirection: 'row', padding: 4, marginTop: 16 },
  seg: { flex: 1, borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  segOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  segTextOn: { color: C.text, fontWeight: '700' },
  segText: { color: C.sub, fontWeight: '600' },
  podName: { color: C.text, fontWeight: '700', marginTop: 10 },
  podAura: { color: C.sub, fontWeight: '600', fontSize: 12, marginBottom: 8 },
  podBlock: { width: '100%', alignItems: 'center', paddingTop: 10 },
  podRank: { color: C.sub, fontSize: 30, fontFamily: FONT.display },
  rankRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8 },
  rankNum: { color: C.sub, fontWeight: '700', width: 28, fontSize: 15 },
  rowName: { color: C.text, fontWeight: '700', fontSize: 15 },
  rowSub: { color: C.sub, fontWeight: '500', fontSize: 12 },
  rowAura: { color: C.aura, fontWeight: '700' },
  badge: { width: '31.33%', marginHorizontal: '1%', paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', marginBottom: 10 },
  badgeLocked: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  badgeName: { color: C.text, fontWeight: '700', fontSize: 12, textAlign: 'center', marginTop: 6, minHeight: 30 },
  badgePts: { color: C.aura, fontWeight: '600', fontSize: 11, marginTop: 2 },
  photoBadge: { position: 'absolute', right: 2, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: C.aura, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(0,0,0,0.5)' },
  photoMenu: { marginTop: 14, padding: 6, alignSelf: 'stretch' },
  photoMenuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 12, borderRadius: 16 },
  photoMenuText: { color: C.text, fontWeight: '600', marginLeft: 10 },
  shopBtnWrap: { position: 'absolute', right: PAD, zIndex: 2 },
  shopBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9 },
  loreName: { color: C.text, fontSize: 34, lineHeight: 40, fontFamily: FONT.display, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 40 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  thumb: { width: 72, height: 72, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  thumbX: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  coverTag: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', paddingVertical: 2 },
  coverText: { color: '#fff', fontSize: 10, fontWeight: '700', textAlign: 'center' },
  thumbAdd: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  bio: { color: C.text, opacity: 0.85, textAlign: 'center', lineHeight: 20, marginTop: 10, maxWidth: 340 },
  editBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 9 },
  modalBack: { flex: 1, backgroundColor: 'rgba(3,5,15,0.72)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  modalCard: { width: '100%', maxWidth: 440, maxHeight: '90%', padding: 22 },
  fieldLabel: { color: C.text, fontWeight: '700', fontSize: 13 },
  fieldInput: { color: C.text, fontSize: 15, paddingHorizontal: 14, paddingVertical: 12 },
  photoLink: { flexDirection: 'row', alignItems: 'center' },
  avatarBusy: { ...StyleSheet.absoluteFillObject, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  titlePill: { paddingHorizontal: 16, paddingVertical: 6, marginTop: 12 },
  bigAura: { color: C.auraHot, fontSize: 40, fontFamily: FONT.heavy, marginTop: 18 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: C.aura },
  stats: { flexDirection: 'row', paddingVertical: 18, marginTop: 24 },
  section: { color: C.text, fontFamily: FONT.display, fontSize: 22, letterSpacing: 0.8, textTransform: 'uppercase', marginTop: 32, marginBottom: 14 },
  month: { color: C.sub, fontWeight: '700', fontSize: 13, marginBottom: 10, marginTop: 4 },
  tlDate: { width: 44, alignItems: 'center', paddingTop: 12 },
  tlDay: { color: C.text, fontWeight: '800', fontSize: 18, lineHeight: 20 },
  tlMon: { color: C.sub, fontWeight: '600', fontSize: 11, marginBottom: 6 },
  tlDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: 'rgba(255,255,255,0.1)' },
  tlLine: { width: 1, flex: 1, backgroundColor: 'rgba(255,255,255,0.14)', marginVertical: 4 },
  tlCard: { flex: 1, padding: 14, marginLeft: 8, marginBottom: 14 },
  tlImg: { height: 120, borderRadius: 14, marginBottom: 10 },
  tierPill: { paddingHorizontal: 12, paddingVertical: 7 },
  catPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, paddingVertical: 10 },
  catText: { color: C.sub, fontWeight: '600', fontSize: 13 },
  titleInput: { minHeight: 0, fontSize: 18, fontWeight: '700' },
  detected: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginLeft: 4 },
  photo: { height: 240, borderRadius: 28 },
  photoEmpty: { height: 180, alignItems: 'center', justifyContent: 'center' },
  camBtn: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: C.text },
  locBox: { padding: 16 },
  input: { position: 'relative', padding: 16, color: C.text, fontSize: 15, minHeight: 84, textAlignVertical: 'top' },
  preview: { paddingBottom: 18, marginTop: 26, alignItems: 'center' },
  stepNum: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  previewHero: { alignItems: 'center', paddingTop: 96, paddingBottom: 22, marginVertical: 18, borderRadius: 32, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  packCard: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  packThumb: { width: 76, height: 76, borderRadius: 18, overflow: 'hidden' },
  decorThumb: { height: 120, borderRadius: 18, overflow: 'hidden' },
  fxTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  fxText: { color: C.text, fontSize: 10, fontWeight: '700' },
  themeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 14 },
  shopFooterWrap: { position: 'absolute', left: 12, right: 12 },
  shopFooter: { padding: 12 },
});

// position GPS enregistrée dans une photo (iOS : bloc {GPS} ; Android : champs GPSLatitude… en degrés ou en fractions)
function exifGps(ex) {
  if (!ex) return null;
  const g = ex['{GPS}'] || ex.GPS || ex;
  const toNum = (v) => {
    if (v == null) return NaN;
    if (typeof v === 'number') return v;
    if (Array.isArray(v)) return toNum(v[0]) + toNum(v[1] ?? 0) / 60 + toNum(v[2] ?? 0) / 3600;
    const str = String(v);
    if (str.includes(',')) return toNum(str.split(','));
    if (str.includes('/')) { const [a, b] = str.split('/').map(Number); return b ? a / b : NaN; }
    return Number(str);
  };
  let lat = toNum(g.Latitude ?? g.GPSLatitude);
  let lng = toNum(g.Longitude ?? g.GPSLongitude);
  const latRef = String(g.LatitudeRef ?? g.GPSLatitudeRef ?? '').toUpperCase();
  const lngRef = String(g.LongitudeRef ?? g.GPSLongitudeRef ?? '').toUpperCase();
  if (latRef === 'S' && lat > 0) lat = -lat;
  if (lngRef === 'W' && lng > 0) lng = -lng;
  if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return { lat, lng };
}
