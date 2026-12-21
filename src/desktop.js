import React from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useTheme, FONT } from './theme';
import { CATEGORIES, titleFor, nextTitle } from './data';
import { Glass, GlassButton, Avatar, CountDot, TABS, ULTIMATE_GOLD } from './components';
import { PersonPress } from './profile';
import { SouvenirMap } from './souvenirs';
import { useStore, ME_ID } from './store';
import { t, num } from './i18n';

// Panneaux affichés de chaque côté du fil sur PC et grande tablette.

const NAV = [...TABS, { id: 'shop', icon: 'storefront-outline', iconOn: 'storefront', label: 'Boutique' }];

function PanelTitle({ children }) {
  const { C } = useTheme();
  return <Text style={{ color: C.text, fontFamily: FONT.display, fontSize: 17, letterSpacing: 0.7, textTransform: 'uppercase', marginBottom: 12 }}>{children}</Text>;
}

export function LeftPanel({ top, tab, setTab }) {
  const { C, glow } = useTheme();
  const { me, incoming } = useStore();
  const myAura = me.aura;
  const tt = titleFor(myAura);
  const n = nextTitle(myAura);
  const progress = n ? (myAura - tt.min) / (n.min - tt.min) : 1;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: top + 18, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
      <Text style={[{ color: C.auraHot, fontSize: 26, fontFamily: FONT.heavy, letterSpacing: -0.6 }, glow(16)]}>aurafarm</Text>
      <Text style={{ color: C.sub, fontWeight: '500', marginTop: 2, marginBottom: 22 }}>{t('farm ton lore.')}</Text>

      <Glass radius={26} style={{ padding: 6 }}>
        {NAV.map((item) => {
          const on = tab === item.id;
          return (
            <Pressable key={item.id} onPress={() => setTab(item.id)} style={[s.navItem, on && s.navOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Icon name={on ? item.iconOn : item.icon} size={22} color={on ? C.aura : C.text} />
              <Text style={{ color: on ? C.aura : C.text, fontWeight: on ? '700' : '600', fontSize: 15, marginLeft: 12, flex: 1 }}>{t(item.label)}</Text>
              {item.id === 'friends' && <CountDot n={incoming.length} style={{ position: 'relative' }} />}
            </Pressable>
          );
        })}
      </Glass>

      <GlassButton label={t('Nouvel exploit')} onPress={() => setTab('post')} style={{ marginTop: 14 }} />

      <Glass radius={26} style={{ padding: 16, marginTop: 18, alignItems: 'center' }}>
        <View style={{ marginVertical: 14 }}>
          <Avatar size={56} me />
        </View>
        <Text style={{ color: C.text, fontWeight: '800', fontSize: 17, marginTop: 6 }}>{me.name}</Text>
        <Text style={{ color: C.aura, fontWeight: '700', marginTop: 2 }}>{t(tt.name)}, ✦ {num(myAura)}</Text>
        <View style={s.barBg}>
          <View style={[s.barFill, { width: `${Math.max(3, progress * 100)}%`, backgroundColor: C.aura }]} />
        </View>
        <Text style={{ color: C.sub, fontSize: 12, marginTop: 6, textAlign: 'center' }}>
          {n ? t('Encore {n} aura pour devenir {title}', { n: num(n.min - myAura), title: t(n.name) }) : t('Rang maximum atteint')}
        </Text>
      </Glass>
    </ScrollView>
  );
}

export function RightPanel({ top, setTab }) {
  const { C, auraAlpha } = useTheme();
  const { me, people, friendIds, posts, suggestions } = useStore();
  const myPosts = posts.filter((p) => p.user === ME_ID);
  const top5 = [me, ...friendIds.map((id) => people[id]).filter(Boolean)].sort((a, b) => b.aura - a.aura).slice(0, 5);
  const bareme = [...CATEGORIES].sort((a, b) => b.base - a.base).slice(0, 6);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: top + 18, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
      <Glass radius={26} style={{ padding: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <PanelTitle>{t('Top amis')}</PanelTitle>
          <Pressable onPress={() => setTab('rank')} hitSlop={8}><Text style={{ color: C.sub, fontWeight: '600', fontSize: 12 }}>{t('Tout voir')}</Text></Pressable>
        </View>
        {top5.map((u, i) => (
          <View key={u.id} style={[s.rankRow, u.id === ME_ID && { backgroundColor: auraAlpha(0.12) }]}>
            <Text style={{ color: i === 0 ? C.aura : C.sub, fontWeight: '800', width: 20 }}>{i + 1}</Text>
            <PersonPress id={u.id} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
              <Avatar person={u} size={30} halo={false} />
              <Text style={{ color: u.id === ME_ID ? C.aura : C.text, fontWeight: '700', flex: 1, marginLeft: 10 }} numberOfLines={1}>{u.name}</Text>
            </PersonPress>
            <Text style={{ color: C.aura, fontWeight: '700', fontSize: 13 }}>✦ {num(u.aura)}</Text>
          </View>
        ))}
      </Glass>

      {suggestions.length > 0 && (
        <Glass radius={26} style={{ padding: 16, marginTop: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <PanelTitle>{t('Suggestions')}</PanelTitle>
            <Pressable onPress={() => setTab('friends')} hitSlop={8}><Text style={{ color: C.sub, fontWeight: '600', fontSize: 12 }}>{t('Tout voir')}</Text></Pressable>
          </View>
          {suggestions.slice(0, 4).map((u) => (
            <PersonPress key={u.id} id={u.id} style={s.rankRow}>
              <Avatar person={u} size={30} halo={false} />
              <Text style={{ color: C.text, fontWeight: '700', flex: 1, marginLeft: 10 }} numberOfLines={1}>{u.name}</Text>
              {u.ultimate && <Icon name="crown" size={15} color={ULTIMATE_GOLD} />}
            </PersonPress>
          ))}
        </Glass>
      )}

      <View style={{ marginTop: 18 }}>
        <PanelTitle>{t('Tes souvenirs')}</PanelTitle>
        <SouvenirMap posts={myPosts} />
      </View>

      <Glass radius={26} style={{ padding: 16, marginTop: 18 }}>
        <PanelTitle>{t('Ce qui rapporte le plus')}</PanelTitle>
        {bareme.map((c) => (
          <View key={c.id} style={s.baremeRow}>
            <Icon name={c.icon} size={18} color={C.aura} />
            <Text style={{ color: C.text, fontWeight: '600', flex: 1, marginLeft: 10 }}>{t(c.label)}</Text>
            <Text style={{ color: C.sub, fontWeight: '700', fontSize: 13 }}>{t('{n} pts', { n: c.base })}</Text>
          </View>
        ))}
        <Text style={{ color: C.sub, fontSize: 12, marginTop: 8, lineHeight: 17 }}>{t("Écris ton exploit librement : l'appli reconnaît le type et applique le barème.")}</Text>
      </Glass>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  navItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 20 },
  navOn: { backgroundColor: 'rgba(255,255,255,0.14)' },
  barBg: { width: '100%', height: 8, borderRadius: 4, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 4 },
  rankRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingHorizontal: 8, borderRadius: 14, marginHorizontal: -8 },
  baremeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
});
