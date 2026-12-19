// Adresse de base du site web : vide pour un site à la racine (Netlify, ton domaine),
// « /aurafarm » pour GitHub Pages (ushmarko-ui.github.io/aurafarm). Réglée par EXPO_BASE_URL au moment de l'export.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL || '' },
});
