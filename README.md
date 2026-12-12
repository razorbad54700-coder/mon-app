# MonApp

Messagerie et vocal communautaires pour Windows, Android et navigateur. Serveurs, salons textuels et vocaux, partage d'écran, rôles, modération, boutique cosmétique et progression par niveaux.

Le projet comprend deux parties indépendantes :

| Partie | Technologies | Rôle |
|---|---|---|
| **Application** (`src/`, `electron/`) | React 18, TypeScript, Vite, Electron, Capacitor | Interface Windows (`.exe`), Android (`.apk`) et web |
| **Serveur** (`serveur/`) | Node.js 18+, aucune dépendance | API, temps réel (SSE), signalisation WebRTC, stockage JSON |

## Fonctionnalités

**Communication**
- Salons textuels : réponses, modifications, épingles, mentions, réactions, fils de discussion, sondages, messages programmés, rappels, messages vocaux, aperçus de liens, traduction, brouillons, commandes `/`.
- Messages privés, amis, blocage, notifications système et sonores.
- Vocal WebRTC : coupure micro / casque, caméra, partage d'écran jusqu'à 1080p120, soundboard, clips des dernières secondes, volume par personne, push-to-talk, porte de bruit, mesure de latence en direct, overlay en jeu.

**Communauté**
- Rôles hiérarchisés (20 permissions), salons privés, catégories, mode Communauté, événements, boosts de serveur.
- Modération : pauses, avertissements, notes, signalements, filtre automatique, verrouillage anti-raid, journal d'audit.
- Webhooks, XP et niveaux avec rôles par palier, classements.
- Appli web : décompresser `MonApp-Web.zip` dans `serveur/web`, les amis ouvrent l'adresse du serveur dans leur navigateur.
- Salle de jeux en direct dans chaque salon : 40 jeux et plus de 118 variantes (plateau, échecs, cartes, poker, loup-garou, quiz, mots, dessin, undercover, défis d'adresse 2D et jeux 3D) avec classements et classement général du serveur.
- Thèmes sombre, graphite, contraste, clair et personnalisé ; anti-bruit renforcé dans le vocal ; notifications sur le téléphone (Android) ; mise à jour automatique de l'appli Windows ; connexion avec Google.

**Personnalisation**
- Profil : bannière, pseudo en dégradé animé, polices, cadres d'avatar, titres, effets de profil, jeux, liens.
- Boutique (plus de 600 objets), boutique du jour, objets de saison, cadeaux, échanges, quêtes quotidiennes et badges.
- Thèmes OLED, Nuit, Graphite et Contraste élevé ; option « Réduire les animations ».

**Confort**
- Recherche rapide `Ctrl+K`, navigation `Alt+↑/↓`, comptes multiples.

## Démarrage rapide

1. **Serveur** : installer Node.js (LTS), puis lancer `serveur/lancer-serveur.bat`. Le code d'inscription s'affiche dans la fenêtre. Détails dans [`serveur/LISEZMOI.txt`](serveur/LISEZMOI.txt).
2. **Application** : onglet **Actions** du dépôt GitHub → **Build Windows (.exe)** ou **Build Android (.apk)** → *Run workflow*.
3. À l'écran de connexion, saisir l'adresse du serveur, ou la fixer une fois pour toutes (voir ci-dessous).

## Configuration

Le serveur lit `serveur/data/config.json` :

| Clé | Rôle |
|---|---|
| `codeInscription` | Code demandé à la création d'un compte |
| `adressePublique`, `tunnelToken` | Adresse permanente (tunnel Cloudflare nommé) |
| `googleClientId` | Connexion avec Google |
| `giphyKey` | Recherche de GIFs |
| `turn` | Serveur TURN pour les réseaux restrictifs |
| `githubRepo` | Bandeau « Nouvelle version disponible » |
| `sauvegardeHeures`, `sauvegardesGardees`, `quotaMo` | Sauvegardes automatiques et quota de fichiers |

**Adresse et code préconfigurés** : renseigner `DEFAULT_SERVER` et `DEFAULT_SIGNUP_CODE` dans `src/lib/defaults.ts` masque les champs correspondants dans l'application. Ces valeurs sont lisibles par quiconque possède l'application.

## Architecture

```
src/
  pages/        écrans (accueil, profil, boutique, classements, administration)
  components/   vue de salon, salon vocal, fiches, fenêtres, menus
  lib/          api, voix (WebRTC), porte de bruit, cosmétiques, comptes, préférences
  *.css         index → ui → anim → oled → polish → arcade (ordre de chargement)
electron/       processus principal, préchargement, overlay en jeu
serveur/
  server.js     API, SSE, voix, comptes, serveurs, messages
  extras.js     sauvegardes, page d'état, quotas, fonctions étendues
  boutique.js   catalogue et feuille de style des cosmétiques
  arcade.js     salle de jeux : moteurs de parties, sessions, scores
  arcade-data.js  questions, mots, drapeaux et phrases des jeux
  arcade2.js      échecs, cartes à couleurs, poker, loup-garou
  chess.js        règles des échecs
  push.js         notifications sur le téléphone (Firebase)
  outils/       restauration, adresse fixe, hachage du compte administrateur
```

## Développement

```
npm install
npm run dev        # interface dans le navigateur
npm run build      # production
```

Le serveur se lance seul : `node serveur/server.js` (variables `PORT` et `DATA_DIR`).

## Limites connues

- 120 images/s dépend du PC émetteur et de son débit montant : chaque spectateur reçoit son propre flux (maillage WebRTC, pas de SFU).
- Le partage d'écran se lance depuis un ordinateur ; le téléphone peut regarder.
- Pas de chiffrement de bout en bout, pas de paiement par carte, pas de thème clair.
- Le cadre jaune lors d'un partage d'écran est dessiné par Windows (réglage « Bordures de capture d'écran »).

Le journal des modifications est dans [`CHANGELOG.md`](CHANGELOG.md).
