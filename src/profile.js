import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, Modal, ScrollView, Image, StyleSheet, useWindowDimensions, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themedStyles, FONT, ThemeContext, themeById, THEMES } from './theme';
import { useStore, ME_ID } from './store';
import { t, num } from './i18n';
import { titleFor, timeAgo, computeAura, catById } from './data';
import { Avatar, Glass, GlassButton, ULTIMATE_GOLD, nameStyle, ProfileBanner, StyledName } from './components';

// Fiche profil d'un membre (s'ouvre en touchant son nom ou sa photo) et fenêtre des notifications.

// ─── Fiche profil ──────────────────────────────────────────────────────
// Ouvrir le profil de quelqu'un l'ajoute à ses « Vues de profil » (voir store.openProfile).
// la fiche s'affiche à la couleur du thème de la personne
export function ProfileSheet() {
  const { profileId, people } = useStore();
  const theme = profileId ? people[profileId]?.theme : null;
  return (
    <ThemeContext.Provider value={themeById(theme || 'or')}>
      <ProfileSheetInner />
    </ThemeContext.Provider>
  );
}

function ProfileSheetInner() {
  const { C, st } = useThemed();
  const { profileId, closeProfile, people, posts, friendIds, incoming, outgoing, requestFriend, acceptFriend, myCounts, profileCounts } = useStore();
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [counts, setCounts] = useState(null);
  const [zoom, setZoom] = useState(false);
  const [viewing, setViewing] = useState(null); // post ouvert en plein écran
  const isMe = profileId === ME_ID;
  const relation = friendIds.includes(profileId) ? 'friend'
    : incoming.some((p) => p.id === profileId) ? 'incoming'
      : outgoing.some((p) => p.id === profileId) ? 'outgoing' : 'none';
  useEffect(() => { setErr(null); setBusy(false); setZoom(false); setViewing(null); setCounts(null); }, [profileId]);
  // nombres d'abonnés et d'abonnements, relus quand la relation change (ajout, acceptation)
  useEffect(() => {
    if (!profileId || isMe) return;
    let alive = true;
    profileCounts(profileId).then((c) => alive && setCounts(c)).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, relation]);
  const person = profileId ? people[profileId] : null;
  const theirPosts = useMemo(() => posts.filter((p) => p.user === profileId), [posts, profileId]);
  if (!person) return null;
  const shown = isMe ? myCounts : counts;
  const likes = theirPosts.reduce((s, p) => s + p.likes, 0);
  const cell = (Math.min(width - 36, 440) - 44 - 8 * 2) / 3; // grille de 3 photos

  const act = async (fn) => {
    setBusy(true);
    setErr(null);
    try { await fn(profileId); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={closeProfile}>
      <View style={st.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeProfile} accessibilityLabel={t('Fermer')} />
        <Glass radius={28} style={st.card}>
          <Pressable onPress={closeProfile} hitSlop={10} style={st.close} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
            <Icon name="close" size={22} color={C.sub} />
          </Pressable>
          {!!person.banner && <ProfileBanner id={person.banner} height={160} style={st.banner} />}
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingTop: person.banner ? 50 : 0 }}>
            <Pressable onPress={person.photo ? () => setZoom(true) : undefined} disabled={!person.photo} accessibilityRole="imagebutton" accessibilityLabel={t('Agrandir la photo de profil')}>
              <Avatar person={person} size={92} />
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
              <StyledName person={person} style={st.name}>{person.name}</StyledName>
              {person.ultimate && <Icon name="crown" size={18} color={ULTIMATE_GOLD} style={{ marginLeft: 6 }} />}
            </View>
            <Text style={st.sub}>{person.handle}</Text>
            <View style={st.pill}><Text style={{ color: C.aura, fontWeight: '700' }}>{t(titleFor(person.aura).name)} · ✦ {num(person.aura)}</Text></View>
            {person.theme && person.theme !== 'or' && (
              <Text style={[st.sub, { color: C.aura, marginTop: 6 }]}>✦ {t(THEMES.find((x) => x.id === person.theme)?.name || '')}</Text>
            )}
            {!!person.bio && <Text style={st.bio}>{person.bio}</Text>}

            <View style={st.stats}>
              <Stat v={shown ? num(shown.following) : '–'} k={t('Abonnements')} />
              <Stat v={shown ? num(shown.followers) : '–'} k={t('Abonnés')} />
              <Stat v={num(likes)} k={t('J’aime')} />
            </View>

            {!isMe && (
              <View style={{ alignSelf: 'stretch', marginTop: 16 }}>
                {relation === 'none' && <GlassButton label={t('Ajouter')} onPress={busy ? undefined : () => act(requestFriend)} loading={busy} />}
                {relation === 'incoming' && <GlassButton label={t('Accepter')} onPress={busy ? undefined : () => act(acceptFriend)} loading={busy} />}
                {relation === 'outgoing' && <GlassButton label={t('Demandé')} ghost />}
                {relation === 'friend' && <GlassButton label={t('Ami')} ghost />}
                {!!err && <Text style={[st.sub, { marginTop: 8, textAlign: 'center' }]}>{err}</Text>}
              </View>
            )}

            <Text style={st.section}>{t('Exploits')} · {num(theirPosts.length)}</Text>
            {theirPosts.length === 0 && <Text style={st.sub}>{t('Pas encore d\'exploit ici.')}</Text>}
            <View style={st.grid}>
              {theirPosts.map((p) => (
                <Pressable key={p.id} onPress={() => setViewing(p.id)} style={[st.cell, { width: cell, height: cell }]} accessibilityRole="imagebutton" accessibilityLabel={p.title || t(catById(p.cat).label)}>
                  {p.photo ? <Image source={{ uri: p.photo }} style={StyleSheet.absoluteFill} /> : null}
                  <View style={st.cellAura}><Text style={st.cellAuraText}>+{computeAura(p).total}</Text></View>
                  {p.photos?.length > 1 && <Icon name="checkbox-multiple-blank" size={14} color="#fff" style={st.cellMulti} />}
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </Glass>
      </View>
      {zoom && <PhotoZoom uri={person.photo} onClose={() => setZoom(false)} />}
      {!!viewing && <PostViewer postId={viewing} onClose={() => setViewing(null)} />}
    </Modal>
  );
}

// photo de profil en grand, par-dessus la fiche ; un tap n'importe où referme
export function PhotoZoom({ uri, onClose }) {
  const { width, height } = useWindowDimensions();
  const side = Math.min(width - 32, height - 160, 560);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
        <Image source={{ uri }} resizeMode="cover" style={{ width: side, height: side, borderRadius: side / 2 }} />
        <View style={{ position: 'absolute', top: 24, right: 20 }}><Icon name="close" size={28} color="#fff" /></View>
      </Pressable>
    </Modal>
  );
}

function Stat({ v, k }) {
  const { C, st } = useThemed();
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Text style={{ color: C.text, fontSize: 17, fontFamily: FONT.display }}>{v}</Text>
      <Text style={st.sub}>{k}</Text>
    </View>
  );
}

// ─── Notifications ─────────────────────────────────────────────────────
// Qui a liké quel post. Les nouvelles (depuis la dernière ouverture) sont comptées sur la cloche.
const SEEN_KEY = 'aurafarm.notifsVues';

export function useNotifications() {
  const { notifications } = useStore();
  const [seenAt, setSeenAt] = useState(null);
  useEffect(() => {
    AsyncStorage.getItem(SEEN_KEY).then((v) => setSeenAt(Number(v) || 0)).catch(() => setSeenAt(0));
  }, []);
  const unread = seenAt === null ? 0 : notifications.filter((n) => n.at > seenAt).length;
  const markRead = () => {
    const now = Date.now();
    setSeenAt(now);
    AsyncStorage.setItem(SEEN_KEY, String(now)).catch(() => {});
  };
  return { notifications, unread, seenAt: seenAt || 0, markRead };
}

// la cloche du fil, avec le nombre de nouvelles notifications
export function NotifBell() {
  const { st } = useThemed();
  const { notifications, unread, seenAt, markRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [lastSeen, setLastSeen] = useState(0);
  const show = () => { setLastSeen(seenAt); setOpen(true); markRead(); };
  return (
    <>
      <Pressable onPress={show} hitSlop={8} accessibilityRole="button" accessibilityLabel={unread ? t('Notifications, {n} nouvelles', { n: unread }) : t('Notifications')}>
        <Glass radius={999} interactive style={st.bell}>
          <Icon name={unread ? 'bell-ring-outline' : 'bell-outline'} size={20} color="#fff" />
          {unread > 0 && <View style={st.badge}><Text style={st.badgeText}>{unread > 9 ? '9+' : unread}</Text></View>}
        </Glass>
      </Pressable>
      {open && <NotifSheet items={notifications} lastSeen={lastSeen} onClose={() => setOpen(false)} />}
    </>
  );
}

function NotifSheet({ items, lastSeen, onClose }) {
  const { C, st } = useThemed();
  const { openProfile } = useStore();
  const [commentsOf, setCommentsOf] = useState(null);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Fermer')} />
        <Glass radius={28} style={st.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <Text style={st.name}>{t('Notifications')}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
              <Icon name="close" size={22} color={C.sub} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {items.length === 0 && <Text style={[st.sub, { textAlign: 'center', marginVertical: 30 }]}>{t('Rien pour l’instant. Quand quelqu’un likera un de tes exploits, tu le verras ici.')}</Text>}
            {items.map((n) => (
              <Pressable key={n.id} onPress={() => (n.kind === 'comment' ? setCommentsOf(n.post.id) : (onClose(), openProfile(n.person.id)))} style={[st.notif, n.at > lastSeen && st.notifNew]} accessibilityRole="button">
                <Avatar person={n.person} size={40} halo={false} />
                <View style={{ flex: 1, marginLeft: 12, marginRight: 10 }}>
                  <Text style={{ color: C.text, lineHeight: 20 }} numberOfLines={3}>
                    <Text style={{ fontWeight: '800' }}>{n.person.name}</Text> {n.kind === 'comment' ? t('a commenté ton exploit') : t('a liké ton exploit')} <Text style={{ fontWeight: '700' }}>« {n.post.title} »</Text>
                    {n.kind === 'comment' && <Text style={{ color: C.sub }}>{'\n'}{n.text}</Text>}
                  </Text>
                  {!!n.at && <Text style={[st.sub, { marginTop: 2 }]}>{timeAgo(n.at)}</Text>}
                </View>
                {n.post.photo && <Image source={{ uri: n.post.photo }} style={st.notifImg} />}
              </Pressable>
            ))}
          </ScrollView>
        </Glass>
      </View>
      {!!commentsOf && <CommentsSheet postId={commentsOf} onClose={() => setCommentsOf(null)} />}
    </Modal>
  );
}

// ─── Qui a liké ce post ────────────────────────────────────────────────
// ─── Commentaires ──────────────────────────────────────────────────────
// Fenêtre du bas : la liste des commentaires d'un post et le champ pour écrire.
// L'auteur d'un commentaire, l'auteur du post et l'admin peuvent le supprimer (deux appuis).
export function CommentsSheet({ postId, onClose }) {
  const { C, st } = useThemed();
  const { commentsOf, addComment, deleteComment, openProfile, posts } = useStore();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const scroll = React.useRef(null);
  const list = commentsOf(postId);
  const post = posts.find((p) => p.id === postId);

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setErr(null);
    try {
      await addComment(postId, text);
      setText('');
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) { setErr(e.message); } finally { setSending(false); }
  };
  const remove = async (id) => {
    if (confirmId !== id) { setConfirmId(id); return; }
    setConfirmId(null);
    try { await deleteComment(id); } catch (e) { setErr(e.message); }
  };

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Fermer')} />
        <Glass radius={26} style={st.commentSheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <Text style={[st.section, { marginTop: 0, flex: 1, marginBottom: 0 }]}>{t('Commentaires')} · {num(list.length)}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
              <Icon name="close" size={22} color={C.sub} />
            </Pressable>
          </View>
          {!!post?.title && <Text style={[st.sub, { marginBottom: 8 }]} numberOfLines={1}>« {post.title} »</Text>}
          <ScrollView ref={scroll} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
            {list.length === 0 && <Text style={[st.sub, { textAlign: 'center', marginVertical: 24 }]}>{t('Pas encore de commentaire. Lance la discussion !')}</Text>}
            {list.map((c) => (
              <View key={c.id} style={st.comment}>
                <Pressable onPress={() => openProfile(c.user)} accessibilityRole="button" accessibilityLabel={t('Voir le profil de {name}', { name: c.person.name })}>
                  <Avatar person={c.person} size={34} halo={false} />
                </Pressable>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: C.text, lineHeight: 20 }}>
                    <Text style={[{ fontWeight: '800' }, nameStyle(c.person)]} onPress={() => openProfile(c.user)}>{c.person.name}</Text>
                    <Text style={st.sub}>  {timeAgo(c.at)}</Text>
                  </Text>
                  <Text style={{ color: C.text, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{c.body}</Text>
                </View>
                {c.canDelete && (
                  <Pressable onPress={() => remove(c.id)} hitSlop={10} style={{ marginLeft: 8, paddingTop: 2 }} accessibilityRole="button" accessibilityLabel={t('Supprimer le commentaire')}>
                    {confirmId === c.id
                      ? <Text style={{ color: C.danger, fontWeight: '700', fontSize: 12 }}>{t('Supprimer ?')}</Text>
                      : <Icon name="trash-can-outline" size={17} color={C.sub} />}
                  </Pressable>
                )}
              </View>
            ))}
          </ScrollView>
          {!!err && <Text style={{ color: C.danger, marginTop: 6 }}>{err}</Text>}
          <View style={st.commentBar}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('Ajouter un commentaire…')}
              placeholderTextColor="rgba(238,236,231,0.42)"
              maxLength={500}
              returnKeyType="send"
              style={st.commentInput}
              onSubmitEditing={send}
              blurOnSubmit={false}
              accessibilityLabel={t('Ajouter un commentaire…')}
            />
            <Pressable onPress={send} disabled={!text.trim() || sending} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Publier le commentaire')}
              style={[st.commentSend, { backgroundColor: text.trim() ? C.aura : 'rgba(255,255,255,0.12)' }]}>
              {sending ? <ActivityIndicator size="small" color="#111" /> : <Icon name="arrow-up" size={20} color={text.trim() ? '#111' : C.sub} />}
            </Pressable>
          </View>
        </Glass>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ─── Post en plein écran ───────────────────────────────────────────────
// S'ouvre en touchant la photo d'un post (fil, fiche profil). Photos qui défilent, auteur, like.
export function PostViewer({ postId, onClose }) {
  const { C } = useThemed();
  const { posts, people, like, openProfile } = useStore();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [likers, setLikers] = useState(false);
  const [comments, setComments] = useState(false);
  const post = posts.find((p) => p.id === postId);
  if (!post) return null;
  const author = people[post.user] || { name: '?', handle: '', aura: 0 };
  const photos = post.photos?.length ? post.photos : post.photo ? [post.photo] : [];
  const cat = catById(post.cat);
  const goProfile = () => { onClose(); openProfile(post.user); };

  return (
    <Modal animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {photos.length ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32}
            onScroll={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {photos.map((u) => <Image key={u} source={{ uri: u }} resizeMode="contain" style={{ width, height }} />)}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={cat.icon} size={96} color={C.aura} />
          </View>
        )}

        <View style={pv.top}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Fermer')} style={pv.round}>
            <Icon name="close" size={24} color="#fff" />
          </Pressable>
          {photos.length > 1 && <View style={pv.count}><Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{index + 1}/{photos.length}</Text></View>}
        </View>

        <View style={pv.bottom}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={goProfile} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }} accessibilityRole="button" accessibilityLabel={t('Voir le profil de {name}', { name: author.name })}>
              <Avatar person={author} size={38} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }} numberOfLines={1}>{author.name}</Text>
                <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 12 }} numberOfLines={1}>{author.handle}, {timeAgo(post.date)}</Text>
              </View>
            </Pressable>
            <Text style={{ color: C.aura, fontWeight: '800', marginLeft: 8 }}>+{computeAura(post).total} ✦</Text>
          </View>
          <Text style={{ color: '#fff', fontSize: 26, lineHeight: 30, fontFamily: FONT.display, letterSpacing: 0.7, textTransform: 'uppercase', marginTop: 12 }}>{post.title || t(cat.label)}</Text>
          {!!post.caption && <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 15, lineHeight: 21, marginTop: 6 }}>{post.caption}</Text>}
          {!!post.place && (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
              <Icon name={post.verified ? 'map-marker-check' : 'map-marker-outline'} size={14} color="rgba(255,255,255,0.7)" />
              <Text style={{ color: 'rgba(255,255,255,0.7)', marginLeft: 4, flexShrink: 1 }} numberOfLines={1}>{post.place}</Text>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
            <Pressable onPress={() => like(post.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Liker')} accessibilityState={{ selected: !!post.liked }}>
              <Icon name={post.liked ? 'heart' : 'heart-outline'} size={28} color={post.liked ? '#ff4d6d' : '#fff'} />
            </Pressable>
            <Pressable onPress={() => setLikers(true)} hitSlop={8} style={{ marginLeft: 10 }} accessibilityRole="button">
              <Text style={{ color: '#fff', fontWeight: '700' }}>{t('{n} likes · voir qui', { n: num(post.likes) })}</Text>
            </Pressable>
            <Pressable onPress={() => setComments(true)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' }} accessibilityRole="button" accessibilityLabel={t('Commentaires')}>
              <Icon name="comment-outline" size={24} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '700', marginLeft: 6 }}>{num(post.comments || 0)}</Text>
            </Pressable>
          </View>
        </View>
      </View>
      {likers && <LikersSheet post={post} onClose={() => setLikers(false)} />}
      {comments && <CommentsSheet postId={post.id} onClose={() => setComments(false)} />}
    </Modal>
  );
}
const pv = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 44, paddingHorizontal: 16 },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  count: { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingBottom: 34, backgroundColor: 'rgba(0,0,0,0.62)' },
});

export function LikersSheet({ post, onClose }) {
  const { C, st } = useThemed();
  const { people, openProfile } = useStore();
  const likers = (post.likerIds || []).map((id) => people[id]).filter(Boolean).sort((a, b) => b.aura - a.aura);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Fermer')} />
        <Glass radius={28} style={st.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={st.name}>{t('Likes')} · {num(likers.length)}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
              <Icon name="close" size={22} color={C.sub} />
            </Pressable>
          </View>
          <Text style={[st.sub, { marginTop: 4, marginBottom: 12 }]} numberOfLines={1}>« {post.title} »</Text>
          <ScrollView showsVerticalScrollIndicator={false}>
            {likers.length === 0 && <Text style={[st.sub, { textAlign: 'center', marginVertical: 24 }]}>{t('Personne n’a encore liké cet exploit.')}</Text>}
            {likers.map((p) => (
              <Pressable key={p.id} onPress={() => { onClose(); openProfile(p.id); }} style={st.viewer} accessibilityRole="button">
                <Avatar person={p} size={38} halo={false} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: C.text, fontWeight: '700' }} numberOfLines={1}>{p.id === ME_ID ? t('Toi') : p.name}</Text>
                  <Text style={st.sub} numberOfLines={1}>{p.handle}, {t(titleFor(p.aura).name)}</Text>
                </View>
                <Text style={{ color: C.aura, fontWeight: '700', fontSize: 13 }}>✦ {num(p.aura)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Glass>
      </View>
    </Modal>
  );
}

// ─── Vues de profil (dans le Lore) ─────────────────────────────────────
export function ProfileViewers() {
  const { C, st } = useThemed();
  const { profileViewers, openProfile } = useStore();
  const [all, setAll] = useState(false);
  const list = all ? profileViewers : profileViewers.slice(0, 5);
  return (
    <Glass radius={24} style={{ padding: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: profileViewers.length ? 6 : 0 }}>
        <Icon name="eye-outline" size={18} color={C.aura} />
        <Text style={{ color: C.text, fontWeight: '700', marginLeft: 8, flex: 1 }}>
          {profileViewers.length ? t('{n} personnes ont vu ton profil', { n: profileViewers.length }) : t('Personne n’a encore vu ton profil')}
        </Text>
      </View>
      {list.map((v) => (
        <Pressable key={v.person.id} onPress={() => openProfile(v.person.id)} style={st.viewer} accessibilityRole="button">
          <Avatar person={v.person} size={34} halo={false} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ color: C.text, fontWeight: '700' }} numberOfLines={1}>{v.person.name}</Text>
            <Text style={st.sub} numberOfLines={1}>{v.person.handle}</Text>
          </View>
          <Text style={st.sub}>{timeAgo(v.at)}</Text>
        </Pressable>
      ))}
      {profileViewers.length > 5 && (
        <Pressable onPress={() => setAll(!all)} hitSlop={8} style={{ marginTop: 8, alignSelf: 'center' }} accessibilityRole="button">
          <Text style={{ color: C.aura, fontWeight: '700' }}>{all ? t('Voir moins') : t('Tout voir')}</Text>
        </Pressable>
      )}
    </Glass>
  );
}

// toucher une personne ouvre sa fiche profil
export function PersonPress({ id, children, style }) {
  const { openProfile } = useStore();
  if (!id) return children;
  return (
    <Pressable onPress={() => openProfile(id)} style={style} accessibilityRole="button">
      {children}
    </Pressable>
  );
}

const useThemed = themedStyles(({ C }) => StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(3,5,15,0.72)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  card: { width: '100%', maxWidth: 440, maxHeight: '88%', padding: 22, overflow: 'hidden' },
  banner: { position: 'absolute', top: 0, left: 0, right: 0 },
  close: { position: 'absolute', top: 14, right: 14, zIndex: 2 },
  name: { color: C.text, fontSize: 28, lineHeight: 34, fontFamily: FONT.display, letterSpacing: 0.6, textTransform: 'uppercase' },
  sub: { color: C.sub, fontSize: 13 },
  pill: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)' },
  bio: { color: C.text, opacity: 0.85, textAlign: 'center', lineHeight: 20, marginTop: 12 },
  stats: { flexDirection: 'row', alignSelf: 'stretch', marginTop: 18 },
  section: { color: C.text, fontWeight: '800', fontSize: 15, alignSelf: 'flex-start', marginTop: 22, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start' },
  cell: { borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  cellAura: { position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  cellAuraText: { color: C.aura, fontSize: 11, fontWeight: '800' },
  cellMulti: { position: 'absolute', top: 6, right: 6 },
  bell: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E5484D', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  notif: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 16, marginBottom: 4 },
  notifNew: { backgroundColor: 'rgba(255,255,255,0.07)' },
  notifImg: { width: 46, height: 46, borderRadius: 10 },
  commentSheet: { width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '82%', padding: 18, paddingBottom: 26, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  comment: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 9 },
  commentBar: { flexDirection: 'row', alignItems: 'center', marginTop: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)', paddingLeft: 14, paddingRight: 5, paddingVertical: 5 },
  commentInput: { flex: 1, color: C.text, fontSize: 15, paddingVertical: 8, marginRight: 8 },
  commentSend: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  viewer: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
}));
