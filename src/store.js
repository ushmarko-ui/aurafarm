import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ONLINE, supabase, uploadPhoto } from './supabase';
import { AppState, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { t } from './i18n';
import { catById, computeAura, likeWeight } from './data';
import { THEMES, DECORS, FRAMES, NAME_STYLES, BANNERS } from './theme';
import { photoHash } from './phash';

// Toute l'appli lit ses données ici : useStore(). Elles viennent de Supabase.
// Sans configuration (.env.local), App.js affiche un écran d'erreur au lieu de l'appli.
export { ONLINE };
export const StoreContext = createContext(null);
export const useStore = () => useContext(StoreContext);
export const useBackend = useOnlineStore;

// Dans les écrans, ton propre id est toujours 'me'.
export const ME_ID = 'me';

// relation avec quelqu'un : 'friend', 'incoming' (il t'a demandé), 'outgoing' (tu as demandé) ou 'none'
function relationOf(id, friendIds, incoming, outgoing) {
  if (friendIds.includes(id)) return 'friend';
  if (incoming.some((p) => p.id === id)) return 'incoming';
  if (outgoing.some((p) => p.id === id)) return 'outgoing';
  return 'none';
}

// traduit les erreurs de Supabase en phrases claires
export const frError = (e) => t(rawError(e));
function rawError(e) {
  const m = (e && (e.message || String(e))) || '';
  if (/invalid login credentials/i.test(m)) return 'Email ou mot de passe incorrect.';
  if (/email not confirmed/i.test(m)) return "Ton email n'est pas encore confirmé. Ouvre le lien reçu par email, puis reconnecte-toi.";
  if (/already registered|already been registered/i.test(m)) return 'Un compte existe déjà avec cet email. Connecte-toi.';
  if (/password|weak/i.test(m) && /(at least|short|characters|contain|weak)/i.test(m)) return 'Mot de passe trop faible : 12 caractères minimum, avec une minuscule, une majuscule, un chiffre et un symbole.';
  // le service d'emails gratuit de Supabase n'envoie que quelques emails par heure pour tout le site
  if (/email rate limit|over_email_send_rate_limit/i.test(m)) return 'Trop d’emails de confirmation envoyés cette heure-ci. Réessaie dans un moment, ou utilise « Continuer avec Google ».';
  if (/only request this after/i.test(m)) return 'Attends quelques secondes avant de redemander un email.';
  if (/rate limit|too many/i.test(m)) return "Trop de tentatives d'affilée. Réessaie dans quelques minutes.";
  if (/invalid.*email|email.*invalid/i.test(m)) return "Cette adresse email n'est pas valide.";
  if (/network|fetch/i.test(m)) return 'Pas de connexion au serveur. Vérifie ton internet.';
  if (/database error saving new user/i.test(m)) return 'Ce pseudo vient d’être pris. Choisis-en un autre.';
  return m || 'Une erreur est survenue.';
}

// suggestions d'amis : les Aura Farmers Ultimes d'abord, puis les plus grosses auras
function suggest(world, friendIds, incoming, outgoing) {
  const taken = new Set([ME_ID, ...friendIds, ...incoming.map((p) => p.id), ...outgoing.map((p) => p.id)]);
  return world.filter((p) => !taken.has(p.id))
    .sort((a, b) => (b.ultimate ? 1 : 0) - (a.ultimate ? 1 : 0) || b.aura - a.aura)
    .slice(0, 8);
}

// supprime des photos du stockage à partir de leurs liens publics
function removePhotos(urls) {
  const marker = '/object/public/photos/';
  const paths = urls.filter((u) => u && u.includes(marker)).map((u) => decodeURIComponent(u.slice(u.indexOf(marker) + marker.length)));
  return paths.length ? supabase.storage.from('photos').remove(paths) : Promise.resolve();
}

// l'objet en cours de paiement chez Stripe
export const PENDING_BUY_KEY = 'aurafarm.achatEnCours';

// limite atteinte : dans combien de temps on pourra reposter
const limitMsg = (nextAt) => {
  const ms = Math.max(0, (nextAt || Date.now()) - Date.now());
  const h = Math.floor(ms / 3600000), m = Math.ceil((ms % 3600000) / 60000);
  const wait = h > 0 ? t('{h} h {m} min', { h, m }) : t('{m} min', { m: Math.max(1, m) });
  return t('Tu as déjà posté 3 exploits ces dernières 24 h. Prochain post possible dans {wait}.', { wait });
};
const DUPLICATE_MSG = 'Cette photo a déjà été postée sur AuraFarm. Poste ta propre photo de ton exploit.';

export const USERNAME_RE = /^[a-z0-9._]{3,20}$/;

// Règle des mots de passe à l'inscription (à régler pareil dans Supabase, voir README) :
// 12 caractères minimum, avec des lettres, au moins un chiffre et au moins un symbole.
export const PASSWORD_RULES = [
  { id: 'length', label: '12 caractères minimum', ok: (p) => p.length >= 12 },
  { id: 'lower', label: 'Une minuscule', ok: (p) => /\p{Ll}/u.test(p) },
  { id: 'upper', label: 'Une majuscule', ok: (p) => /\p{Lu}/u.test(p) },
  { id: 'digit', label: 'Au moins un chiffre', ok: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'Au moins un symbole (! ? . @ # …)', ok: (p) => /[!@#$%^&*()_+\-=[\]{};':"\\|<>?,./`~]/.test(p) }, // les symboles acceptés par Supabase
];
export const passwordOk = (p) => PASSWORD_RULES.every((r) => r.ok(p));

// ════════════════════════ EN LIGNE (Supabase) ════════════════════════
function useOnlineStore() {
  const [status, setStatus] = useState('loading'); // loading | signedOut | ready
  const [uid, setUid] = useState(null);
  const [data, setData] = useState({ profiles: [], posts: [], likes: [], friendships: [], purchases: [], reports: [], profileViews: [], comments: [] });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const uidRef = useRef(null);

  const load = useCallback(async () => {
    const [pr0, po, li, fr, pu, re, pv, cm] = await Promise.all([
      supabase.from('profiles').select('id, username, name, avatar_url, bio, theme, frame, name_style, banner, is_ultimate, is_admin'),
      supabase.from('posts').select('*').order('created_at', { ascending: false }).limit(1000),
      supabase.from('likes').select('post_id, user_id, created_at'),
      supabase.from('friendships').select('requester, addressee, status'),
      supabase.from('purchases').select('item'),
      supabase.from('reports').select('post_id, user_id, reason'),
      supabase.from('profile_views').select('viewer, viewed_at').order('viewed_at', { ascending: false }).limit(100),
      supabase.from('comments').select('id, post_id, user_id, body, created_at').order('created_at', { ascending: true }).limit(5000),
    ]);
    // base pas encore mise à jour (colonne bio ou theme absente) : on charge les profils sans elles
    const pr = pr0.error && /bio|theme|frame|name_style|banner/.test(pr0.error.message)
      ? await supabase.from('profiles').select('id, username, name, avatar_url, is_ultimate, is_admin')
      : pr0;
    // (colonne « reason » pas encore créée : on relit les signalements sans elle)
    const reports = re.error && /reason/.test(re.error.message) ? await supabase.from('reports').select('post_id, user_id') : re;
    const err = pr.error || po.error || li.error || fr.error;
    if (err) throw err;
    // (si la table des achats n'existe pas encore, la boutique reste simplement vide)
    setData({ profiles: pr.data, posts: po.data, likes: li.data, friendships: fr.data, purchases: pu.error ? [] : pu.data, reports: reports.error ? [] : reports.data, profileViews: pv.error ? [] : pv.data, comments: cm.error ? [] : cm.data });
  }, []);

  const refresh = useCallback(async () => {
    if (!uidRef.current) return;
    setRefreshing(true);
    try { await load(); setError(null); } catch (e) { setError(frError(e)); } finally { setRefreshing(false); }
  }, [load]);

  // session : au démarrage, puis à chaque connexion / déconnexion
  useEffect(() => {
    let alive = true;
    const onSession = async (session) => {
      const id = session?.user?.id || null;
      if (id === uidRef.current && id) return; // simple rafraîchissement du jeton
      uidRef.current = id;
      setUid(id);
      if (!id) { setStatus('signedOut'); setData({ profiles: [], posts: [], likes: [], friendships: [], purchases: [], reports: [], profileViews: [], comments: [] }); return; }
      setStatus('loading');
      try { await load(); setError(null); } catch (e) { setError(frError(e)); }
      if (alive) setStatus('ready');
    };
    supabase.auth.getSession().then(({ data: d }) => onSession(d.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // pas d'appel à Supabase directement dans ce callback (recommandation de supabase-js)
      setTimeout(() => onSession(session), 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load]);

  // ─── le fil se tient à jour tout seul ───
  // nouveau post, like ou demande d'ami : Supabase prévient l'appli (temps réel), on recharge.
  // En plus : au retour sur l'appli (ou l'onglet), et toutes les 45 s tant qu'elle est ouverte.
  useEffect(() => {
    if (status !== 'ready') return undefined;
    let pending = null;
    const tick = () => {
      if (pending || !uidRef.current) return;
      pending = setTimeout(() => { pending = null; load().catch(() => {}); }, 600); // regroupe les rafales
    };
    const visible = () => Platform.OS !== 'web' || document.visibilityState === 'visible';
    const timer = setInterval(() => { if (visible()) tick(); }, 45000);
    const channel = supabase.channel('fil')
      // posts : seulement les nouveaux et les supprimés (le compteur de vues change sans arrêt)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, tick)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'posts' }, tick)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'likes' }, tick)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, tick)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profile_views' }, tick)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, tick)
      .subscribe();
    let stop;
    if (Platform.OS === 'web') {
      const onVis = () => { if (visible()) tick(); };
      document.addEventListener('visibilitychange', onVis);
      stop = () => document.removeEventListener('visibilitychange', onVis);
    } else {
      const sub = AppState.addEventListener('change', (st) => { if (st === 'active') tick(); });
      stop = () => sub.remove();
    }
    return () => { clearInterval(timer); clearTimeout(pending); supabase.removeChannel(channel); stop(); };
  }, [status, load]);

  // ─── tout ce qui se calcule à partir des données brutes ───
  const derived = useMemo(() => {
    const mapId = (id) => (id === uid ? ME_ID : id);
    // poids d'un like : basé sur l'aura « de base » du likeur (sans les likes, pour ne pas tourner en rond)
    const baseAura = {};
    for (const p of data.posts) baseAura[p.user_id] = (baseAura[p.user_id] || 0) + (catById(p.cat)?.base || 0);
    const byPost = {};
    for (const l of data.likes) (byPost[l.post_id] = byPost[l.post_id] || []).push(l.user_id);
    const commentCount = {};
    for (const c of data.comments) commentCount[c.post_id] = (commentCount[c.post_id] || 0) + 1;

    const iAmAdmin = !!data.profiles.find((pr) => pr.id === uid)?.is_admin;
    const myReports = new Set(data.reports.filter((r) => r.user_id === uid).map((r) => r.post_id));
    const reportCount = {};
    const offTopic = {}; // signalements « rien à voir avec l'aura »
    for (const r of data.reports) {
      reportCount[r.post_id] = (reportCount[r.post_id] || 0) + 1;
      if (r.reason === 'hors_sujet') offTopic[r.post_id] = (offTopic[r.post_id] || 0) + 1;
    }

    // un post signalé n'est plus visible que par son auteur et par l'admin
    const posts = data.posts.filter((p) => !p.flagged || p.user_id === uid || iAmAdmin).map((p) => {
      const likers = byPost[p.id] || [];
      const likes = likers.length;
      return {
        id: p.id, user: mapId(p.user_id), cat: p.cat, title: p.title, caption: p.caption, place: p.place,
        coords: p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null,
        verified: p.lat != null && p.loc_verified !== false,
        flagged: !!p.flagged, reportedByMe: myReports.has(p.id), reports: reportCount[p.id] || 0, offTopicReports: offTopic[p.id] || 0,
        photo: p.photo_url, photos: p.photos?.length ? p.photos : (p.photo_url ? [p.photo_url] : []),
        mine: p.user_id === uid, date: new Date(p.created_at).getTime(),
        boostedUntil: p.boosted_until ? new Date(p.boosted_until).getTime() : 0,
        likes, weightedLikes: likers.reduce((s, u) => s + likeWeight(baseAura[u] || 0), 0),
        liked: likers.includes(uid),
        likerIds: likers.map(mapId), // pour la liste « qui a liké »
        comments: commentCount[p.id] || 0,
      };
    });

    const auraOf = {};
    for (const p of posts) auraOf[p.user] = (auraOf[p.user] || 0) + computeAura(p).total;

    const people = {};
    for (const pr of data.profiles) {
      const id = mapId(pr.id);
      people[id] = { id, name: pr.name, username: pr.username, handle: '@' + pr.username, photo: pr.avatar_url, bio: pr.bio || '', theme: pr.theme || 'or', frame: pr.frame || null, nameStyle: pr.name_style || null, banner: pr.banner || null, ultimate: !!pr.is_ultimate, admin: !!pr.is_admin, aura: auraOf[id] || 0 };
    }
    const me = people[ME_ID] || { id: ME_ID, name: 'Toi', handle: '', photo: null, aura: auraOf[ME_ID] || 0 };

    const friendIds = [];
    const incoming = [];
    const outgoing = [];
    for (const f of data.friendships) {
      const other = mapId(f.requester === uid ? f.addressee : f.requester);
      if (!people[other]) continue;
      if (f.status === 'accepted') friendIds.push(other);
      else if (f.addressee === uid) incoming.push(people[other]);
      else outgoing.push(people[other]);
    }
    const world = Object.values(people);

    // boutique : les objets gratuits, ceux achetés, et tout si le Pack Légende est acheté
    const bought = new Set(data.purchases.map((p) => p.item));
    const pack = bought.has('pack');
    const ownedThemes = THEMES.filter((th) => !th.price || pack || bought.has('theme:' + th.id)).map((th) => th.id);
    const ownedDecors = DECORS.filter((d) => !d.price || pack || bought.has('decor:' + d.id)).map((d) => d.id);
    // cadres, pseudos, bannières : l'option « aucun » (id null) est toujours possédée
    const ownedFrames = FRAMES.filter((f) => !f.price || bought.has('frame:' + f.id)).map((f) => f.id);
    const ownedNames = NAME_STYLES.filter((n) => !n.price || bought.has('name:' + n.id)).map((n) => n.id);
    const ownedBanners = BANNERS.filter((b) => !b.price || bought.has('banner:' + b.id)).map((b) => b.id);

    // notifications : qui a liké tes posts (les plus récents d'abord)
    const myPostById = {};
    for (const p of posts) if (p.mine) myPostById[p.id] = p;
    const notifications = data.likes
      .filter((l) => myPostById[l.post_id] && l.user_id !== uid && people[l.user_id])
      .map((l) => ({ id: l.post_id + l.user_id, kind: 'like', person: people[l.user_id], post: myPostById[l.post_id], at: l.created_at ? new Date(l.created_at).getTime() : 0 }))
      .concat(data.comments
        .filter((c) => myPostById[c.post_id] && c.user_id !== uid && people[c.user_id])
        .map((c) => ({ id: 'c' + c.id, kind: 'comment', text: c.body, person: people[c.user_id], post: myPostById[c.post_id], at: new Date(c.created_at).getTime() })))
      .sort((a, b) => b.at - a.at)
      .slice(0, 80);
    // vues de profil : qui a regardé ton profil (dernière visite de chacun)
    const profileViewers = data.profileViews
      .filter((v) => people[v.viewer])
      .map((v) => ({ person: people[v.viewer], at: new Date(v.viewed_at).getTime() }));

    return { notifications, profileViewers, posts, people, me, friendIds, incoming, outgoing, world, suggestions: suggest(world, friendIds, incoming, outgoing), ownedThemes, ownedDecors, ownedFrames, ownedNames, ownedBanners, packOwned: pack, boughtItems: data.purchases.map((p) => p.item) };
  }, [data, uid]);

  // ─── actions ───
  const signIn = async (email, password) => {
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e) throw new Error(frError(e));
  };

  const signUp = async ({ email, password, username, name }) => {
    const u = username.trim().toLowerCase();
    if (!USERNAME_RE.test(u)) throw new Error(t('Pseudo : 3 à 20 caractères, lettres minuscules, chiffres, point ou tiret bas.'));
    const { data: free, error: e1 } = await supabase.rpc('username_available', { u });
    if (e1) throw new Error(frError(e1));
    if (!free) throw new Error(t('Ce pseudo est déjà pris. Choisis-en un autre.'));
    if (!passwordOk(password)) throw new Error(t('Mot de passe trop faible : 12 caractères minimum, avec une minuscule, une majuscule, un chiffre et un symbole.'));
    const { data: d, error: e2 } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: u, name: name.trim() || u } } });
    if (e2) throw new Error(frError(e2));
    return { needsConfirm: !d.session };
  };

  // Connexion avec Google (crée le compte au premier passage).
  // Site : la page part chez Google et revient connectée.
  // Téléphone : Google s'ouvre dans le navigateur de l'appli, puis revient sur aurafarm://auth-callback.
  const signInWithGoogle = async () => {
    if (Platform.OS === 'web') {
      const { error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
      if (e) throw new Error(frError(e));
      return;
    }
    const redirectTo = Linking.createURL('auth-callback');
    const { data: d, error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
    if (e) throw new Error(frError(e));
    const res = await WebBrowser.openAuthSessionAsync(d.url, redirectTo);
    if (res.type !== 'success') return; // fenêtre fermée : on ne fait rien
    // les jetons reviennent après # (ou ?code= selon la configuration)
    const params = {};
    for (const part of [res.url.split('#')[1], res.url.split('?')[1]?.split('#')[0]]) {
      if (part) for (const kv of part.split('&')) {
        const [k, v = ''] = kv.split('=');
        if (k) params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
      }
    }
    if (params.error) throw new Error(params.error_description || params.error);
    if (params.code) {
      const { error: e2 } = await supabase.auth.exchangeCodeForSession(params.code);
      if (e2) throw new Error(frError(e2));
    } else if (params.access_token && params.refresh_token) {
      const { error: e2 } = await supabase.auth.setSession({ access_token: params.access_token, refresh_token: params.refresh_token });
      if (e2) throw new Error(frError(e2));
    } else throw new Error(t('La connexion avec Google n’a pas abouti. Réessaie.'));
  };

  // Achat (site seulement) : le serveur crée une page de paiement Stripe, on y part.
  // Au retour, l'adresse contient ?achat=ok ou ?achat=annule (voir purchaseReturn plus bas).
  // item : 'theme:jade', 'decor:ocean', 'pack' ou 'ultimate'
  const buy = async (item) => {
    if (Platform.OS !== 'web') throw new Error(t('Les achats ne sont pas encore disponibles dans l’appli.'));
    const { data: d, error: e } = await supabase.functions.invoke('checkout', { body: { item, returnUrl: window.location.origin + window.location.pathname } });
    if (e) {
      let msg = '';
      try { msg = (await e.context.json()).error; } catch { /* réponse illisible */ }
      throw new Error(msg ? t(msg) : t('Le paiement n’a pas pu démarrer. Réessaie.'));
    }
    // retenu pour l'équiper tout seul au retour, dès que Stripe a confirmé le paiement (voir App.js)
    try { window.localStorage.setItem(PENDING_BUY_KEY, item); } catch { /* stockage indisponible */ }
    window.location.assign(d.url);
  };

  const resendConfirm = async (email) => {
    const { error: e } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    if (e) throw new Error(frError(e));
  };

  const signOut = () => supabase.auth.signOut();

  // verified : position GPS ou lieu enregistré dans la photo (false si choisi à la main)
  // photos : 1 à 3 photos (uri locales), dans l'ordre du carrousel
  const publish = async ({ cat, title, photos, place, coords, verified, caption }) => {
    // une des photos déjà postée sur AuraFarm ? (vérifié avant l'envoi, puis de nouveau par la base)
    // 3 posts par 24 h (vérifié aussi par la base)
    const q = await postQuota();
    if (q && q.left <= 0 && !q.credits) throw new Error(limitMsg(q.nextAt));
    const hashes = await Promise.all(photos.map((uri) => photoHash(uri)));
    for (const h of hashes.filter(Boolean)) {
      const { data: seen } = await supabase.rpc('photo_seen', { h });
      if (seen) throw new Error(t(DUPLICATE_MSG));
    }
    const urls = [];
    try {
      for (const uri of photos) urls.push(await uploadPhoto(uid, uri, 'exploit'));
    } catch (err) {
      removePhotos(urls); // envoi interrompu : pas de photos orphelines
      throw err;
    }
    const row = {
      cat, title, caption, place, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
      photo_url: urls[0], photos: urls, loc_verified: !!verified, phash: hashes[0], phashes: hashes.filter(Boolean),
    };
    let { error: e } = await supabase.from('posts').insert(row);
    if (e && /loc_verified|phash|photos/.test(e.message)) {
      // base pas encore mise à jour (colonnes absentes) : on publie quand même, avec la première photo
      for (const k of ['loc_verified', 'phash', 'phashes', 'photos']) delete row[k];
      ({ error: e } = await supabase.from('posts').insert(row));
    }
    if (e) {
      removePhotos(urls);
      if (/LIMITE_POSTS/.test(e.message)) throw new Error(limitMsg((await postQuota())?.nextAt));
      throw new Error(/PHOTO_DEJA_POSTEE/.test(e.message) ? t(DUPLICATE_MSG) : frError(e));
    }
    await load();
  };

  // posts qu'il me reste sur les 24 dernières heures, et posts en plus achetés (null si la base n'a pas encore la limite)
  const postQuota = async () => {
    const { data: q, error: e } = await supabase.rpc('post_quota');
    const r = Array.isArray(q) ? q[0] : q;
    if (e || !r) return null;
    return { left: r.posts_left, nextAt: r.next_at ? new Date(r.next_at).getTime() : null, credits: r.credits || 0 };
  };

  // supprimer un post : le sien, ou n'importe lequel pour un admin (modération).
  // La photo est effacée du stockage avec.
  const deletePost = async (postId) => {
    const post = data.posts.find((p) => p.id === postId);
    if (!post) return;
    await removePhotos(post.photos?.length ? post.photos : [post.photo_url]);
    const { error: e } = await supabase.from('posts').delete().eq('id', postId);
    if (e) throw new Error(frError(e));
    setData((d) => ({ ...d, posts: d.posts.filter((p) => p.id !== postId), likes: d.likes.filter((l) => l.post_id !== postId) }));
  };

  // fiche profil ouverte (null : aucune). Ouvrir le profil de quelqu'un l'ajoute à ses « Vues de profil ».
  const [profileId, setProfileId] = useState(null);
  const openProfile = useCallback((id) => {
    setProfileId(id);
    if (id && id !== ME_ID) supabase.rpc('view_profile', { target: id }).then(() => {}, () => {});
  }, []);
  const closeProfile = useCallback(() => setProfileId(null), []);

  // abonnés (amis + demandes reçues) et abonnements (amis + demandes envoyées), comme sur TikTok.
  // Les miens se calculent ici ; ceux des autres viennent du serveur, qui seul voit leurs relations.
  const myCounts = { followers: derived.friendIds.length + derived.incoming.length, following: derived.friendIds.length + derived.outgoing.length };
  const profileCounts = async (id) => {
    if (id === ME_ID) return myCounts;
    const { data: rows, error: e } = await supabase.rpc('profile_counts', { target: id });
    if (e || !rows?.[0]) return null;
    return rows[0];
  };

  // « C'est fake » : un signalement par personne et par post
  // reason : 'fake' (faux exploit) ou 'hors_sujet' (rien à voir avec l'aura)
  const report = async (postId, reason = 'fake') => {
    let { error: e } = await supabase.from('reports').insert({ post_id: postId, reason });
    if (e && /reason/.test(e.message)) ({ error: e } = await supabase.from('reports').insert({ post_id: postId }));
    if (e && !/duplicate|unique/i.test(e.message)) throw new Error(frError(e));
    await load();
  };
  // admin : garder un post signalé (il ne peut plus être signalé ensuite)
  const keepPost = async (postId) => {
    const { error: e } = await supabase.rpc('keep_post', { p: postId });
    if (e) throw new Error(frError(e));
    await load();
  };

  // thème équipé, enregistré sur le profil pour que tout le monde le voie (la base vérifie l'achat)
  const setTheme = async (theme) => {
    setData((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === uid ? { ...p, theme } : p)) }));
    await supabase.from('profiles').update({ theme }).eq('id', uid);
  };

  // cadre, pseudo stylé ou bannière équipé (null : aucun). La base vérifie l'achat.
  const COLUMN = { frame: 'frame', name: 'name_style', banner: 'banner' };
  const equipCosmetic = async (kind, id) => {
    const col = COLUMN[kind];
    if (!col) return;
    setData((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === uid ? { ...p, [col]: id } : p)) }));
    const { error: e } = await supabase.from('profiles').update({ [col]: id }).eq('id', uid);
    if (e) { setError(frError(e)); load().catch(() => {}); }
  };

  // commentaires d'un post, du plus ancien au plus récent
  const commentsOf = useCallback((postId) => {
    const postOwner = data.posts.find((p) => p.id === postId)?.user_id;
    const iAmAdmin = !!data.profiles.find((pr) => pr.id === uid)?.is_admin;
    return data.comments.filter((c) => c.post_id === postId).map((c) => ({
      id: c.id, body: c.body, at: new Date(c.created_at).getTime(), user: c.user_id === uid ? ME_ID : c.user_id,
      person: derived.people[c.user_id === uid ? ME_ID : c.user_id],
      mine: c.user_id === uid, canDelete: c.user_id === uid || postOwner === uid || iAmAdmin,
    })).filter((c) => c.person);
  }, [data, uid, derived.people]);

  const addComment = async (postId, text) => {
    const body = text.trim().slice(0, 500);
    if (!body) return;
    const { data: row, error: e } = await supabase.from('comments').insert({ post_id: postId, body }).select('id, post_id, user_id, body, created_at').single();
    if (e) throw new Error(/relation|does not exist|schema cache/i.test(e.message) ? t('Les commentaires ne sont pas encore activés sur le serveur.') : frError(e));
    setData((d) => (d.comments.some((c) => c.id === row.id) ? d : { ...d, comments: [...d.comments, row] }));
  };

  const deleteComment = async (id) => {
    const { error: e } = await supabase.from('comments').delete().eq('id', id);
    if (e) throw new Error(frError(e));
    setData((d) => ({ ...d, comments: d.comments.filter((c) => c.id !== id) }));
  };

  // like optimiste : le cœur change tout de suite, la base suit
  const like = async (postId) => {
    const liked = data.likes.some((l) => l.post_id === postId && l.user_id === uid);
    setData((d) => ({ ...d, likes: liked ? d.likes.filter((l) => !(l.post_id === postId && l.user_id === uid)) : [...d.likes, { post_id: postId, user_id: uid }] }));
    const { error: e } = liked
      ? await supabase.from('likes').delete().eq('post_id', postId).eq('user_id', uid)
      : await supabase.from('likes').insert({ post_id: postId });
    if (e) { setError(frError(e)); load().catch(() => {}); }
  };

  const setPhoto = async (uri) => {
    const avatar_url = uri ? await uploadPhoto(uid, uri, 'avatar') : null;
    const { error: e } = await supabase.from('profiles').update({ avatar_url }).eq('id', uid);
    if (e) throw new Error(frError(e));
    setData((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === uid ? { ...p, avatar_url } : p)) }));
  };

  // modifier son profil : nom, pseudo, bio (vide = supprimée)
  const updateProfile = async ({ name, username, bio }) => {
    const mine = data.profiles.find((p) => p.id === uid) || {};
    const changes = {};
    const n = name.trim();
    if (!n) throw new Error(t('Ton nom ne peut pas être vide.'));
    if (n.length > 30) throw new Error(t('Ton nom : 30 caractères maximum.'));
    if (n !== mine.name) changes.name = n;
    const u = username.trim().replace(/^@/, '').toLowerCase();
    if (u !== mine.username) {
      if (!USERNAME_RE.test(u)) throw new Error(t('Pseudo : 3 à 20 caractères, lettres minuscules, chiffres, point ou tiret bas.'));
      const { data: free, error: e1 } = await supabase.rpc('username_available', { u });
      if (e1) throw new Error(frError(e1));
      if (!free) throw new Error(t('Ce pseudo est déjà pris. Choisis-en un autre.'));
      changes.username = u;
    }
    const b = bio.trim().replace(/\n{3,}/g, '\n\n');
    if (b.length > 160) throw new Error(t('Ta bio : 160 caractères maximum.'));
    if ((b || null) !== (mine.bio || null)) changes.bio = b || null;
    if (!Object.keys(changes).length) return;
    const { error: e } = await supabase.from('profiles').update(changes).eq('id', uid);
    if (e) {
      if (/duplicate|unique/i.test(e.message)) throw new Error(t('Ce pseudo est déjà pris. Choisis-en un autre.'));
      if (/bio/.test(e.message)) throw new Error(t('La bio n’est pas encore activée sur le serveur.'));
      throw new Error(frError(e));
    }
    setData((d) => ({ ...d, profiles: d.profiles.map((p) => (p.id === uid ? { ...p, ...changes } : p)) }));
  };

  const search = async (q) => {
    // seulement lettres, chiffres, espaces, point, tiret bas : sinon la recherche casserait le filtre
    const clean = q.trim().replace(/^@/, '').replace(/[^\p{L}\p{N} ._]/gu, '').slice(0, 30);
    if (clean.length < 2) return [];
    const { data: rows, error: e } = await supabase.from('profiles').select('id').or(`username.ilike.%${clean}%,name.ilike.%${clean}%`).neq('id', uid).limit(20);
    if (e) throw new Error(frError(e));
    return rows.map((r) => derived.people[r.id]).filter(Boolean)
      .map((p) => ({ ...p, relation: relationOf(p.id, derived.friendIds, derived.incoming, derived.outgoing) }));
  };

  const requestFriend = async (id) => {
    const { error: e } = await supabase.from('friendships').insert({ addressee: id });
    if (e) throw new Error(/duplicate|unique/i.test(e.message) ? t('Une demande existe déjà entre vous deux.') : frError(e));
    await load();
  };
  const acceptFriend = async (id) => {
    const { error: e } = await supabase.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', uid);
    if (e) throw new Error(frError(e));
    await load();
  };
  // refuser, annuler une demande ou retirer un ami : la relation est supprimée
  const removeFriend = async (id) => {
    const { error: e } = await supabase.from('friendships').delete().or(`and(requester.eq.${uid},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${uid})`);
    if (e) throw new Error(frError(e));
    await load();
  };

  // QR code : un code secret valable 10 minutes
  const newFriendCode = async () => {
    const { data: code, error: e } = await supabase.rpc('new_friend_code');
    if (e) throw new Error(frError(e));
    return code;
  };
  // renvoie le nouvel ami
  const redeemFriendCode = async (code) => {
    const { data: owner, error: e } = await supabase.rpc('redeem_friend_code', { c: code });
    if (e) {
      if (/expir/i.test(e.message)) throw new Error('QR_EXPIRED');
      if (/propre/i.test(e.message)) throw new Error('QR_SELF');
      throw new Error(frError(e));
    }
    await load();
    const { data: pr } = await supabase.from('profiles').select('name').eq('id', owner).single();
    return { id: owner, name: pr?.name || '' };
  };
  const addByUsername = async (username) => {
    const u = username.trim().replace(/^@/, '').toLowerCase();
    const { data: pr, error: e } = await supabase.from('profiles').select('id, name').eq('username', u).maybeSingle();
    if (e) throw new Error(frError(e));
    if (!pr) throw new Error('USER_NOT_FOUND');
    if (pr.id === uid) throw new Error('QR_SELF');
    await requestFriend(pr.id);
    return pr;
  };
  // retour de la page de paiement Stripe : 'ok', 'annule' ou null
  const [purchaseReturn, setPurchaseReturn] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const v = new URLSearchParams(window.location.search).get('achat');
    if (!v) return null;
    window.history.replaceState(null, '', window.location.pathname); // l'adresse redevient propre
    return v === 'ok' ? 'ok' : 'annule';
  });
  // Stripe prévient le serveur quelques secondes après le paiement : on recharge jusqu'à voir l'achat
  const boughtCount = data.purchases.length;
  const startCount = useRef(null);
  useEffect(() => {
    if (purchaseReturn !== 'ok' || status !== 'ready') return;
    if (startCount.current === null) startCount.current = boughtCount;
    if (boughtCount > startCount.current) return;
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      load().catch(() => {});
      if (n >= 10) clearInterval(timer);
    }, 2000);
    return () => clearInterval(timer);
  }, [purchaseReturn, status, boughtCount, load]);
  const clearPurchaseReturn = () => setPurchaseReturn(null);

  return {
    status, error, refreshing, ...derived, purchaseReturn, clearPurchaseReturn, buy, myAura: derived.me.aura, isAdmin: !!derived.me.admin,
    report, keepPost, updateProfile, profileId, openProfile, closeProfile, myCounts, profileCounts, commentsOf, addComment, deleteComment, setTheme, equipCosmetic, postQuota,
    refresh, signIn, signUp, signInWithGoogle, resendConfirm, signOut, publish, deletePost, like, setPhoto, search, requestFriend, acceptFriend, removeFriend,
    newFriendCode, redeemFriendCode, addByUsername,
  };
}
