import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, TextInput, StyleSheet, ActivityIndicator, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { MaterialCommunityIcons as Icon, Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode/lib/core/qrcode';
import { themedStyles, FONT } from './theme';
import { titleFor } from './data';
import { useStore, PASSWORD_RULES, passwordOk, normalizePhone } from './store';
import { t, num } from './i18n';
import { Avatar, Glass, GlassButton, ScreenTitle, ULTIMATE_GOLD } from './components';
import { LegalLinks } from './legal';
const useThemed = themedStyles((th) => makeStyles(th));

const PAD = 18;
const QR_PREFIX = 'aurafarm://ami/';
const QR_LIFETIME = 10 * 60; // secondes, comme dans la base

const errorText = (e) => ({
  QR_EXPIRED: t("Ce QR code a expiré. Demande à ton ami d'en afficher un nouveau."),
  QR_SELF: t("C'est ton propre QR code."),
  USER_NOT_FOUND: t('Personne avec ce pseudo.'),
}[e.message] || e.message);

// ════════════════════════ AMIS ════════════════════════
export function FriendsScreen({ top }) {
  const { C, st } = useThemed();
  const store = useStore();
  const { people, friendIds, incoming, outgoing, suggestions } = store;
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(null); // id de la personne en cours
  const [toast, setToast] = useState(null);
  const [showQR, setShowQR] = useState(false);
  const [scan, setScan] = useState(false);
  const toastTimer = useRef(null);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const say = (text, bad = false) => {
    setToast({ text, bad });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  };

  // recherche pendant qu'on tape (pseudo ou nom)
  useEffect(() => {
    const query = q.trim();
    if (query.replace(/^@/, '').length < 2) { setResults(null); return; }
    setSearching(true);
    let alive = true;
    const id = setTimeout(() => {
      store.search(query).then((r) => alive && setResults(r)).catch((e) => alive && say(errorText(e), true)).finally(() => alive && setSearching(false));
    }, 300);
    return () => { alive = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, friendIds.length, incoming.length, outgoing.length]);

  const act = async (fn, person, msg) => {
    setBusy(person.id);
    try { await fn(person.id); if (msg) say(msg); Haptics.selectionAsync().catch(() => {}); }
    catch (e) { say(errorText(e), true); }
    finally { setBusy(null); }
  };
  const add = (p) => act(store.requestFriend, p, t('Demande envoyée à {name}.', { name: p.name }));
  const accept = (p) => act(store.acceptFriend, p, t('Toi et {name} êtes amis.', { name: p.name }));
  const remove = (p) => act(store.removeFriend, p);

  const onScanned = async (code) => {
    const friend = await store.redeemFriendCode(code);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    say(t('Toi et {name} êtes amis.', { name: friend.name }));
  };

  const friends = useMemo(() => friendIds.map((id) => people[id]).filter(Boolean).sort((a, b) => b.aura - a.aura), [friendIds, people]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: top + 8, paddingBottom: 140 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenTitle>{t('Amis')}</ScreenTitle>
        <Text style={st.sub}>{t('Ajoute tes amis pour voir leurs exploits dans ton fil Amis.')}</Text>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
          <BigAction icon="qrcode" label={t('Mon QR code')} hint={t('Ton ami le scanne')} onPress={() => setShowQR(true)} />
          <BigAction icon="qrcode-scan" label={t('Scanner')} hint={t("Le QR code d'un ami")} onPress={() => setScan(true)} />
        </View>

        <Glass radius={22} style={[st.searchBox, { marginTop: 14 }]}>
          <Icon name="magnify" size={20} color={C.sub} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('Ajouter par pseudo ou par nom')}
            placeholderTextColor="rgba(238,236,231,0.42)"
            autoCapitalize="none"
            autoCorrect={false}
            style={st.searchInput}
            accessibilityLabel={t('Ajouter par pseudo ou par nom')}
          />
          {searching ? <ActivityIndicator color={C.sub} /> : !!q && (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Effacer')}><Icon name="close-circle" size={18} color={C.sub} /></Pressable>
          )}
        </Glass>

        {results ? (
          <Section title={t('Résultats')}>
            {results.length === 0 && <Text style={st.sub}>{t('Personne trouvée. Vérifie le pseudo, ou scanne son QR code.')}</Text>}
            {results.map((p) => (
              <PersonRow key={p.id} person={p}>
                <RelationButton relation={p.relation} busy={busy === p.id} onAdd={() => add(p)} onAccept={() => accept(p)} onCancel={() => remove(p)} />
              </PersonRow>
            ))}
          </Section>
        ) : (
          <>
            {incoming.length > 0 && (
              <Section title={t('Demandes reçues')} count={incoming.length}>
                {incoming.map((p) => (
                  <PersonRow key={p.id} person={p}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <SmallButton label={t('Refuser')} ghost busy={busy === p.id} onPress={() => remove(p)} />
                      <SmallButton label={t('Accepter')} busy={busy === p.id} onPress={() => accept(p)} />
                    </View>
                  </PersonRow>
                ))}
              </Section>
            )}

            {suggestions.length > 0 && (
              <Section title={t('Suggestions')}>
                {suggestions.map((p) => (
                  <PersonRow key={p.id} person={p}>
                    <SmallButton label={t('Ajouter')} icon="account-plus-outline" busy={busy === p.id} onPress={() => add(p)} />
                  </PersonRow>
                ))}
              </Section>
            )}

            <Section title={t('Tes amis')} count={friends.length}>
              {friends.length === 0 && <Text style={st.sub}>{t('Pas encore d’amis. Montre ton QR code ou cherche un pseudo.')}</Text>}
              {friends.map((p) => (
                <PersonRow key={p.id} person={p}>
                  <ConfirmRemove busy={busy === p.id} onConfirm={() => remove(p)} />
                </PersonRow>
              ))}
            </Section>

            {outgoing.length > 0 && (
              <Section title={t('Demandes envoyées')} count={outgoing.length}>
                {outgoing.map((p) => (
                  <PersonRow key={p.id} person={p}>
                    <SmallButton label={t('Annuler')} ghost busy={busy === p.id} onPress={() => remove(p)} />
                  </PersonRow>
                ))}
              </Section>
            )}
          </>
        )}
      </ScrollView>

      {toast && (
        <View pointerEvents="none" style={[st.toastWrap, { top: top + 8 }]}>
          <Glass radius={999} style={st.toast}>
            <Icon name={toast.bad ? 'alert-circle-outline' : 'check-circle-outline'} size={18} color={toast.bad ? C.danger : C.aura} />
            <Text style={{ color: C.text, fontWeight: '600', marginLeft: 8, flexShrink: 1 }}>{toast.text}</Text>
          </Glass>
        </View>
      )}

      {showQR && <MyQRModal onClose={() => setShowQR(false)} />}
      {scan && <ScannerModal onClose={() => setScan(false)} onCode={onScanned} />}
    </View>
  );
}

function BigAction({ icon, label, hint, onPress }) {
  const { C, auraAlpha, st } = useThemed();
  return (
    <Pressable onPress={onPress} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={label}>
      <Glass radius={24} interactive tint={auraAlpha(0.1)} style={st.bigAction}>
        <View style={st.bigIcon}><Icon name={icon} size={26} color={C.bg} /></View>
        <Text style={{ color: C.text, fontFamily: FONT.display, fontSize: 13, marginTop: 10 }}>{label}</Text>
        <Text style={[st.rowSub, { marginTop: 2 }]}>{hint}</Text>
      </Glass>
    </Pressable>
  );
}

function Section({ title, count, children }) {
  const { C, st } = useThemed();
  return (
    <View style={{ marginTop: 26 }}>
      <Text style={st.section}>{title}{count != null && <Text style={{ color: C.sub }}>  {count}</Text>}</Text>
      {children}
    </View>
  );
}

function PersonRow({ person, children }) {
  const { C, st } = useThemed();
  return (
    <Glass radius={22} style={st.row}>
      <Avatar person={person} size={42} halo={false} />
      <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={st.rowName} numberOfLines={1}>{person.name}</Text>
          {person.ultimate && <Icon name="crown" size={14} color={ULTIMATE_GOLD} style={{ marginLeft: 5 }} />}
        </View>
        <Text style={st.rowSub} numberOfLines={1}>{person.handle}, {t(titleFor(person.aura).name)}, ✦ {num(person.aura)}</Text>
      </View>
      {children}
    </Glass>
  );
}

function SmallButton({ label, icon, ghost, busy, onPress }) {
  const { C, st } = useThemed();
  return (
    <Pressable onPress={onPress} disabled={busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <View style={[st.small, ghost ? st.smallGhost : { backgroundColor: C.aura }]}>
        {busy ? <ActivityIndicator size="small" color={ghost ? C.text : C.bg} /> : (
          <>
            {icon && <Icon name={icon} size={15} color={ghost ? C.text : C.bg} style={{ marginRight: 5 }} />}
            <Text style={{ color: ghost ? C.text : C.bg, fontWeight: '700', fontSize: 13 }}>{label}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

function RelationButton({ relation, busy, onAdd, onAccept, onCancel }) {
  const { C } = useThemed();
  if (relation === 'friend') return <Text style={{ color: C.aura, fontWeight: '700', fontSize: 13 }}>{t('Ami')}</Text>;
  if (relation === 'incoming') return <SmallButton label={t('Accepter')} busy={busy} onPress={onAccept} />;
  if (relation === 'outgoing') return <SmallButton label={t('Demandé')} ghost busy={busy} onPress={onCancel} />;
  return <SmallButton label={t('Ajouter')} icon="account-plus-outline" busy={busy} onPress={onAdd} />;
}

// retirer un ami : deux appuis, pour ne pas le faire par erreur
function ConfirmRemove({ busy, onConfirm }) {
  const { C } = useThemed();
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const id = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(id); }, [armed]);
  if (armed) return <SmallButton label={t('Retirer ?')} ghost busy={busy} onPress={onConfirm} />;
  return (
    <Pressable onPress={() => setArmed(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Retirer cet ami')}>
      <Icon name="account-remove-outline" size={20} color={C.dim} />
    </Pressable>
  );
}

// ─── QR code ───────────────────────────────────────────────────────────
function QR({ value, size }) {
  const { path, n } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
    const m = qr.modules;
    let d = '';
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { path: d, n: m.size };
  }, [value]);
  // noir sur blanc avec une marge : c'est ce que les caméras lisent le mieux
  return (
    <Svg width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`}>
      <Rect x={-3} y={-3} width={n + 6} height={n + 6} fill="#FFFFFF" />
      <Path d={path} fill="#0B0B14" />
    </Svg>
  );
}

function MyQRModal({ onClose }) {
  const { C, st } = useThemed();
  const { me, newFriendCode } = useStore();
  const [code, setCode] = useState(null);
  const [left, setLeft] = useState(QR_LIFETIME);
  const [err, setErr] = useState(null);
  const make = useRef(newFriendCode);
  make.current = newFriendCode;

  // nouveau code à l'ouverture, puis juste avant qu'il expire
  useEffect(() => {
    let alive = true;
    make.current().then((c) => { if (alive) { setCode(c); setLeft(QR_LIFETIME); } }).catch((e) => alive && setErr(e.message));
    const tick = setInterval(() => setLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => { alive = false; clearInterval(tick); };
  }, []);
  useEffect(() => {
    if (left === 15) make.current().then((c) => { setCode(c); setLeft(QR_LIFETIME); }).catch(() => {});
  }, [left]);

  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, '0');
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={st.backdrop} onPress={onClose} accessibilityLabel={t('Fermer')}>
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 360 }}>
          <Glass radius={32} tint="rgba(20,22,40,0.8)" style={{ padding: 22, alignItems: 'center' }}>
            <Avatar me size={56} halo={false} />
            <Text style={{ color: C.text, fontFamily: FONT.display, fontSize: 18, marginTop: 10 }}>{me.name}</Text>
            <Text style={st.rowSub}>{me.handle}</Text>
            <View style={st.qrFrame}>
              {code ? <QR value={QR_PREFIX + code} size={230} /> : err ? <Text style={{ color: C.danger, textAlign: 'center' }}>{err}</Text> : <ActivityIndicator color={C.aura} />}
            </View>
            <Text style={{ color: C.text, fontWeight: '700', textAlign: 'center' }}>{t('Ton ami scanne ce code dans AuraFarm, onglet Amis.')}</Text>
            <Text style={[st.rowSub, { marginTop: 6, textAlign: 'center' }]}>{t('Vous devenez amis tout de suite. Le code change toutes les 10 minutes ({time}).', { time: `${mm}:${ss}` })}</Text>
            <GlassButton label={t('Fermer')} ghost onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 18 }} />
          </Glass>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ScannerModal({ onClose, onCode }) {
  const { C, st } = useThemed();
  const [perm, requestPerm] = useCameraPermissions();
  const [msg, setMsg] = useState(null);
  const [working, setWorking] = useState(false);
  const lock = useRef(false);

  const handle = async (data) => {
    if (lock.current) return;
    lock.current = true;
    const m = typeof data === 'string' && data.startsWith(QR_PREFIX) ? data.slice(QR_PREFIX.length) : null;
    if (!m) {
      setMsg(t("Ce n'est pas un QR code AuraFarm."));
      setTimeout(() => { lock.current = false; setMsg(null); }, 1800);
      return;
    }
    setWorking(true);
    try {
      await onCode(m);
      onClose();
    } catch (e) {
      setMsg(errorText(e));
      setWorking(false);
      setTimeout(() => { lock.current = false; }, 2500);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {perm?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => handle(r.data)} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', padding: 30 }]}>
            {perm && (
              <>
                <Icon name="camera-outline" size={40} color={C.text} />
                <Text style={{ color: C.text, fontWeight: '700', fontSize: 16, textAlign: 'center', marginTop: 12 }}>{t("Autorise la caméra pour scanner le QR code d'un ami.")}</Text>
                {perm.canAskAgain
                  ? <GlassButton label={t('Autoriser la caméra')} onPress={requestPerm} style={{ alignSelf: 'stretch', marginTop: 18 }} />
                  : <Text style={[st.rowSub, { textAlign: 'center', marginTop: 10 }]}>{t('Active la caméra pour AuraFarm dans les réglages du téléphone.')}</Text>}
              </>
            )}
          </View>
        )}

        {/* viseur */}
        {perm?.granted && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <View style={[st.viewfinder, { borderColor: C.aura }]} />
          </View>
        )}

        <View style={st.scanBar}>
          <Glass radius={24} tint="rgba(0,0,0,0.45)" style={{ padding: 16 }}>
            {working ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={C.aura} /><Text style={{ color: C.text, marginLeft: 10, fontWeight: '600' }}>{t('Ajout en cours…')}</Text></View>
            ) : (
              <Text style={{ color: msg ? C.danger : C.text, fontWeight: '700', textAlign: 'center' }}>{msg || t('Vise le QR code de ton ami.')}</Text>
            )}
            <GlassButton label={t('Fermer')} ghost onPress={onClose} style={{ marginTop: 10 }} />
          </Glass>
        </View>
      </View>
    </Modal>
  );
}

// ════════════════════════ CONNEXION ════════════════════════
export function AuthScreen({ top }) {
  const { C, glow, auraAlpha, st } = useThemed();
  const store = useStore();
  const [mode, setMode] = useState('signin'); // signin | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [sent, setSent] = useState(false); // email de confirmation envoyé
  const [info, setInfo] = useState(null);
  const [providerBusy, setProviderBusy] = useState(null); // google | apple | discord
  const [method, setMethod] = useState('email'); // email | phone
  const [phone, setPhone] = useState('');
  const [phoneSent, setPhoneSent] = useState(null); // numéro normalisé auquel le code a été envoyé
  const [code, setCode] = useState('');

  const profileOk = mode === 'signin' || username.trim().length >= 3;
  const valid = method === 'email'
    ? /\S+@\S+\.\S+/.test(email) && (mode === 'signin' ? password.length > 0 : passwordOk(password) && profileOk)
    : phoneSent ? /^\d{6}$/.test(code.trim()) : !!normalizePhone(phone) && profileOk;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true); setErr(null); setInfo(null);
    try {
      if (method === 'phone') {
        if (phoneSent) await store.verifyPhoneCode(phoneSent, code);
        else setPhoneSent(await store.sendPhoneCode(phone, mode === 'signup' ? { username, name } : null));
      } else if (mode === 'signin') await store.signIn(email, password);
      else {
        const r = await store.signUp({ email, password, username, name });
        if (r.needsConfirm) setSent(true);
      }
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const withProvider = async (provider) => {
    setErr(null);
    setProviderBusy(provider);
    try { await store.signInWithProvider(provider); } catch (e) { setErr(e.message); }
    setProviderBusy(null);
  };

  const resendSms = async () => {
    setErr(null); setInfo(null);
    try { await store.sendPhoneCode(phoneSent, null); setInfo(t('Nouveau code envoyé.')); } catch (e) { setErr(e.message); }
  };

  const resend = async () => {
    try { await store.resendConfirm(email); setInfo(t('Email renvoyé.')); } catch (e) { setErr(e.message); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: PAD, paddingTop: top + 30, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={[{ color: C.auraHot, fontSize: 40, fontFamily: FONT.heavy, letterSpacing: -1, textAlign: 'center' }, glow(22)]}>aurafarm</Text>
        <Text style={[st.sub, { textAlign: 'center', fontSize: 16 }]}>{t('farm ton lore.')}</Text>

        {sent ? (
          <Glass radius={30} style={{ padding: 22, marginTop: 34, alignItems: 'center' }}>
            <Icon name="email-check-outline" size={40} color={C.aura} />
            <Text style={{ color: C.text, fontFamily: FONT.display, fontSize: 17, marginTop: 12, textAlign: 'center' }}>{t('Vérifie tes emails')}</Text>
            <Text style={[st.sub, { textAlign: 'center' }]}>{t('On a envoyé un lien à {email}. Ouvre-le pour activer ton compte, puis reviens te connecter.', { email: email.trim() })}</Text>
            {!!info && <Text style={{ color: C.aura, marginTop: 10, fontWeight: '600' }}>{info}</Text>}
            {!!err && <Text style={{ color: C.danger, marginTop: 10, fontWeight: '600', textAlign: 'center' }}>{err}</Text>}
            <GlassButton label={t("J'ai confirmé, me connecter")} onPress={() => { setSent(false); setMode('signin'); setErr(null); }} style={{ alignSelf: 'stretch', marginTop: 18 }} />
            <Pressable onPress={resend} style={{ marginTop: 14 }} hitSlop={8}><Text style={{ color: C.sub, fontWeight: '600' }}>{t("Renvoyer l'email")}</Text></Pressable>
          </Glass>
        ) : (
          <Glass radius={30} style={{ padding: 18, marginTop: 34 }}>
            <Glass radius={999} blur={false} style={st.segment}>
              {[['signin', t('Se connecter')], ['signup', t('Créer un compte')]].map(([m, label]) => (
                <Pressable key={m} onPress={() => { setMode(m); setErr(null); }} style={[st.seg, mode === m && st.segOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}>
                  <Text style={{ color: mode === m ? C.text : C.sub, fontWeight: mode === m ? '700' : '600' }}>{label}</Text>
                </Pressable>
              ))}
            </Glass>

            <GoogleButton busy={providerBusy === 'google'} onPress={() => withProvider('google')} label={mode === 'signin' ? t('Continuer avec Google') : t('Créer un compte avec Google')} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <ProviderButton label="Apple" icon="logo-apple" bg="#000000" fg="#FFFFFF" busy={providerBusy === 'apple'} onPress={() => withProvider('apple')} />
              <ProviderButton label="Discord" icon="logo-discord" bg="#5865F2" fg="#FFFFFF" busy={providerBusy === 'discord'} onPress={() => withProvider('discord')} />
            </View>
            <View style={st.orRow}>
              <View style={st.orLine} />
              <Text style={st.orText}>{t('ou avec')}</Text>
              <View style={st.orLine} />
            </View>

            <Glass radius={999} blur={false} style={st.segment}>
              {[['email', t('Email'), 'email-outline'], ['phone', t('Téléphone'), 'cellphone']].map(([m, label, icon]) => (
                <Pressable key={m} onPress={() => { setMethod(m); setErr(null); setInfo(null); }} style={[st.seg, method === m && st.segOn, { flexDirection: 'row', justifyContent: 'center' }]} accessibilityRole="tab" accessibilityState={{ selected: method === m }}>
                  <Icon name={icon} size={15} color={method === m ? C.text : C.sub} />
                  <Text style={{ color: method === m ? C.text : C.sub, fontWeight: method === m ? '700' : '600', marginLeft: 6 }}>{label}</Text>
                </Pressable>
              ))}
            </Glass>

            {method === 'phone' ? (
              phoneSent ? (
                <>
                  <Text style={[st.sub, { marginTop: 14, textAlign: 'center' }]}>{t('Code envoyé par SMS au {phone}.', { phone: phoneSent })}</Text>
                  <Field label={t('Code reçu')} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" placeholder="123456" maxLength={6} onSubmitEditing={submit} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}>
                    <Pressable onPress={() => { setPhoneSent(null); setCode(''); setErr(null); setInfo(null); }} hitSlop={8}><Text style={{ color: C.sub, fontWeight: '600' }}>{t('Changer de numéro')}</Text></Pressable>
                    <Pressable onPress={resendSms} hitSlop={8}><Text style={{ color: C.sub, fontWeight: '600' }}>{t('Renvoyer le code')}</Text></Pressable>
                  </View>
                  {!!info && <Text style={{ color: C.aura, marginTop: 10, fontWeight: '600', textAlign: 'center' }}>{info}</Text>}
                </>
              ) : (
                <>
                  <Field label={t('Numéro de téléphone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="06 12 34 56 78" hint={t('Hors de France, commence par l’indicatif : +32, +41, +1…')} onSubmitEditing={submit} />
                  {mode === 'signup' && (
                    <>
                      <Field label={t('Pseudo')} value={username} onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9._]/g, ''))} placeholder="ex : kai.wingsuit" maxLength={20} hint={t('Tes amis te trouvent avec. Lettres, chiffres, point, tiret bas.')} />
                      <Field label={t('Prénom ou surnom')} value={name} onChangeText={setName} autoCapitalize="words" placeholder="Kai" maxLength={30} />
                    </>
                  )}
                </>
              )
            ) : (<>
            <Field label={t('Email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" placeholder="toi@exemple.com" />
            <Field label={t('Mot de passe')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} textContentType={mode === 'signin' ? 'password' : 'newPassword'} placeholder={mode === 'signin' ? '' : t('12 caractères, majuscule, chiffre, symbole')} onSubmitEditing={submit} />
            {mode === 'signup' && <PasswordChecklist password={password} />}
            {mode === 'signup' && (
              <>
                <Field label={t('Pseudo')} value={username} onChangeText={(v) => setUsername(v.toLowerCase().replace(/[^a-z0-9._]/g, ''))} placeholder="ex : kai.wingsuit" maxLength={20} hint={t('Tes amis te trouvent avec. Lettres, chiffres, point, tiret bas.')} />
                <Field label={t('Prénom ou surnom')} value={name} onChangeText={setName} autoCapitalize="words" placeholder="Kai" maxLength={30} />
              </>
            )}
            </>)}

            {!!err && <Text style={{ color: C.danger, marginTop: 14, fontWeight: '600', textAlign: 'center' }}>{err}</Text>}
            <GlassButton label={method === 'phone' ? (phoneSent ? t('Valider le code') : t('Recevoir le code par SMS')) : mode === 'signin' ? t('Se connecter') : t('Créer mon compte')} loading={busy} disabled={!valid || busy} onPress={submit} style={{ marginTop: 18 }} />
          </Glass>
        )}

        <LegalLinks style={{ marginTop: 26 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// bouton blanc avec le G de Google, comme partout ailleurs : on le reconnaît tout de suite
function GoogleButton({ label, busy, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={label} style={{ marginTop: 16 }}>
      <View style={{ height: 50, borderRadius: 18, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator color="#1F1F1F" /> : (
          <>
            <GoogleG size={20} />
            <Text style={{ color: '#1F1F1F', fontWeight: '700', fontSize: 15, marginLeft: 10 }}>{label}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

// Apple et Discord : boutons aux couleurs de chaque service, côte à côte
function ProviderButton({ label, icon, bg, fg, busy, onPress }) {
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" accessibilityLabel={t('Continuer avec {service}', { service: label })} style={{ flex: 1 }}>
      <View style={{ height: 50, borderRadius: 18, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
        {busy ? <ActivityIndicator color={fg} /> : (
          <>
            <Ionicons name={icon} size={20} color={fg} />
            <Text style={{ color: fg, fontWeight: '700', fontSize: 15, marginLeft: 8 }}>{label}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

function GoogleG({ size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

function Field({ label, hint, ...input }) {
  const { st } = useThemed();
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={st.label}>{label}</Text>
      <Glass radius={18} blur={false} style={{ backgroundColor: 'rgba(0,0,0,0.25)' }}>
        <TextInput autoCapitalize="none" autoCorrect={false} placeholderTextColor="rgba(238,236,231,0.38)" style={st.field} accessibilityLabel={label} {...input} />
      </Glass>
      {!!hint && <Text style={[st.rowSub, { marginTop: 6 }]}>{hint}</Text>}
    </View>
  );
}

const makeStyles = ({ C }) => StyleSheet.create({
  sub: { color: C.sub, fontWeight: '500', marginTop: 4, lineHeight: 20 },
  section: { color: C.text, fontFamily: FONT.display, fontSize: 16, marginBottom: 12 },
  rowName: { color: C.text, fontWeight: '700', fontSize: 15, flexShrink: 1 },
  rowSub: { color: C.sub, fontWeight: '500', fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  searchInput: { position: 'relative', flex: 1, color: C.text, fontSize: 15, paddingVertical: 14, marginLeft: 8 },
  bigAction: { padding: 16, alignItems: 'flex-start' },
  bigIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: C.aura, alignItems: 'center', justifyContent: 'center' },
  small: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 72, height: 34, paddingHorizontal: 12, borderRadius: 999 },
  smallGhost: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  toastWrap: { position: 'absolute', left: PAD, right: PAD, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, maxWidth: 480 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  qrFrame: { width: 250, height: 250, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginVertical: 18, overflow: 'hidden' },
  viewfinder: { width: 250, height: 250, borderRadius: 32, borderWidth: 3 },
  scanBar: { position: 'absolute', left: 16, right: 16, bottom: 40 },
  segment: { flexDirection: 'row', padding: 4, backgroundColor: 'rgba(0,0,0,0.25)' },
  seg: { flex: 1, borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  segOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  orRow: { flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 2 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.22)' },
  orText: { color: C.sub, fontSize: 12, fontWeight: '600', marginHorizontal: 10 },
  label: { color: C.sub, fontWeight: '600', fontSize: 13, marginBottom: 6, marginLeft: 4 },
  field: { position: 'relative', color: C.text, fontSize: 16, paddingHorizontal: 14, paddingVertical: 13 },
});

// La règle du mot de passe, cochée au fur et à mesure qu'on tape (la même règle est imposée par Supabase).
function PasswordChecklist({ password }) {
  const { C } = useThemed();
  return (
    <View style={{ marginTop: 8, gap: 4 }}>
      {PASSWORD_RULES.map((r) => {
        const ok = r.ok(password);
        return (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icon name={ok ? 'check-circle' : 'circle-outline'} size={15} color={ok ? C.aura : 'rgba(255,255,255,0.45)'} />
            <Text style={{ color: ok ? C.text : 'rgba(255,255,255,0.6)', fontSize: 13, marginLeft: 6 }}>{t(r.label)}</Text>
          </View>
        );
      })}
    </View>
  );
}
