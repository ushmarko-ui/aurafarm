import React from 'react';
import { Platform, Text, View } from 'react-native';
import { useTheme } from './theme';
import { t } from './i18n';

// Liens vers les pages légales, affichés seulement sur le site web
// (les applis iPhone et Android n'en ont pas besoin dans leur interface).
export function LegalLinks({ style, align = 'center' }) {
  const { C } = useTheme();
  if (Platform.OS !== 'web') return null;
  const link = { color: C.sub, fontSize: 12, fontWeight: '500', textDecorationLine: 'underline' };
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: align === 'center' ? 'center' : 'flex-start', gap: 14 }, style]}>
      <Text href="/mentions-legales.html" style={link}>{t('Mentions légales')}</Text>
      <Text href="/confidentialite.html" style={link}>{t('Politique de confidentialité')}</Text>
    </View>
  );
}
