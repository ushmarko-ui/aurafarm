# AuraFarm — farm ton lore

**🌐 Site en ligne : [aura-farm.club](https://aura-farm.club)** (aussi sur [aurafarm-c0ef.netlify.app](https://aurafarm-c0ef.netlify.app))
· Code : [github.com/ushmarko-ui/aurafarm](https://github.com/ushmarko-ui/aurafarm)

Hébergé sur **Netlify** (réglages dans [netlify.toml](netlify.toml)) : le site se met à jour tout seul à chaque `git push`, en 1 à 2 minutes.

Appli Expo (SDK 58). Fonctionne sur iPhone, Android et navigateur web.

## Lancer sur ton téléphone

**Sur Windows : double-clique sur `lancer-aurafarm.bat`**, il installe tout et affiche le QR code.

Sinon, à la main :
1. Installe Node.js (version 20 ou plus) si ce n'est pas déjà fait.
2. Dans ce dossier : `npm install`
3. Puis : `npx expo start`
4. Scanne le QR code avec Expo Go (Android) ou l'appareil photo (iPhone).
   Le téléphone et l'ordi doivent être sur le même wifi, sinon : `npx expo start --tunnel`.

## Brancher la base de données (obligatoire)

L'appli a besoin de **Supabase** (gratuit au début) pour les comptes, les posts, les likes et les amis.
Sans ça, elle affiche « Configuration manquante ».

1. Crée un compte sur [supabase.com](https://supabase.com), puis un nouveau projet.
2. Dans le projet : **SQL Editor > New query**. Colle tout le contenu de [supabase/schema.sql](supabase/schema.sql), puis **Run**.
   Ça crée les tables (profils, posts, likes, amis, codes QR), les règles de sécurité et le stockage des photos.
3. Dans **Project Settings > API** (ou le bouton **Connect**), copie l'**URL du projet** et la clé **publishable** (ou **anon**).
   Ne prends jamais la clé `service_role` / `secret`.
4. Copie [.env.example](.env.example) en `.env.local` et colle les deux valeurs dedans.
5. Relance l'appli (`Ctrl+C` puis `npx expo start`).

### Connexion avec Google

1. Sur [console.cloud.google.com](https://console.cloud.google.com), crée un projet, puis dans **Google Auth Platform** :
   configure l'écran de consentement (nom AuraFarm, email de contact).
2. **Clients > Create client > Web application** :
   - *Authorized JavaScript origins* : l'adresse du site (et `http://localhost:8081` pour tester) ;
   - *Authorized redirect URIs* : l'adresse de rappel donnée par Supabase dans **Authentication > Sign In / Providers > Google**
     (du genre `https://xxxxxxxx.supabase.co/auth/v1/callback`).
3. Copie le *Client ID* et le *Client secret* dans Supabase (**Authentication > Sign In / Providers > Google**) et active Google.
4. Dans Supabase, **Authentication > URL Configuration** :
   - *Site URL* : l'adresse du site ;
   - *Redirect URLs* : ajoute l'adresse du site, `aurafarm://**` (applis installées) et `exp://**` (tests avec Expo Go).

Au premier passage avec Google, le compte est créé tout seul : le pseudo vient du début de l'email,
le prénom et la photo du compte Google.

### Règle des mots de passe (pour tout le monde)

L'appli exige 12 caractères minimum, avec une minuscule, une majuscule, un chiffre et un symbole.
Pour que la règle ne puisse pas être contournée, impose-la aussi côté serveur :
**Authentication > Sign In / Providers > Email** (ou **Auth > Policies** selon la version) :
- *Minimum password length* : **12** ;
- *Password requirements* : **Lowercase, uppercase letters, digits and symbols (recommended)**.

### Emails de confirmation (à laisser activés)

Laisse **Authentication > Sign In / Providers > Email > Confirm email** coché : c'est ce qui empêche
quelqu'un de créer un compte avec l'adresse d'un autre (et de se faire passer pour l'admin).
Le serveur d'emails gratuit de Supabase est limité à quelques emails par heure : avant d'ouvrir au public,
branche ton propre service (Resend, Brevo…) dans **Authentication > Emails > SMTP Settings**.

### Compte admin

L'admin peut supprimer n'importe quel post (modération) et a un badge « Admin » sur son profil.
Il est reconnu par son **email**, inscrit dans `schema.sql` (table `admin_emails`) : aucun mot de passe
n'est écrit dans le code ni dans la base.
1. Vérifie l'adresse dans `schema.sql` (ligne `insert into public.admin_emails`), puis relance le script.
2. Crée ton compte dans l'appli avec cette adresse et ton mot de passe, puis clique le lien de confirmation reçu par email.
3. Le statut admin s'active dès que l'email est confirmé.

Pour ajouter un autre admin plus tard, dans **SQL Editor** :
`insert into public.admin_emails values ('autre@exemple.com');` puis la personne confirme son email
(ou relance `schema.sql` si son compte existe déjà).

## Avant d'ouvrir au public

- **Les achats ne sont pas encore ouverts.** La boutique laisse tout essayer en aperçu ; les objets payants
  affichent « Bientôt disponible ». Pour de vrais paiements : Stripe sur le site, et les achats intégrés
  Apple / Google dans les applis des stores, le statut étant donné par le serveur après un paiement confirmé.
- **Ajoute des mentions légales et une politique de confidentialité** (obligatoires en France pour un site public qui collecte des emails et des photos). Les anciennes versions sont dans l'historique git (commit « Retire les pages légales »).
- Les photos sont dans un stockage public : quiconque a le lien d'une photo peut la voir.

## Structure
- `App.js` : écrans, onglets, thème équipé
- `src/store.js` : toutes les données (Supabase) : comptes, posts, likes, amis, QR codes
- `src/supabase.js` : connexion à Supabase et envoi des photos
- `src/social.js` : écran Amis (pseudo, QR code, scanner, demandes, suggestions) et écran de connexion
- `src/screens.js` : Feed (Pour toi / Amis), Classement, Badges, Lore, Nouvel exploit, Boutique
- `src/components.js` : verre, halo, avatar (avec la couronne Ultime), carte de post, barre d'onglets
- `src/i18n.js` + `src/translations.js` : langues (français, anglais, espagnol, allemand, italien, portugais)
- `src/data.js` : barème des exploits, titres, formule d'aura
- `src/theme.js` : auras, décors, objets de la boutique
- `supabase/schema.sql` : la base de données à coller dans Supabase
