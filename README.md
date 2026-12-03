# MonApp — Phase 7

- **Appli** (React + Vite) : `.exe` Windows (Electron) et `.apk` Android (Capacitor), compilés par GitHub Actions.
- **Serveur** (dossier `serveur/`) : Node.js sans dépendances, à lancer sur ton PC (comme un serveur Minecraft).

## Nouveautés Phase 7
- **Collection de jeux** sur ton profil (statut, plateforme, heures, note, favoris, visible ou privée) + badge Gamer.
- **Connexion avec Google** (facultative) : voir `serveur/LISEZMOI.txt`. Marche seulement via localhost ou une adresse https.

## Nouveautés Phase 6
- **Pièces 🪙** : récompense quotidienne (50, jusqu'à 100 avec une série), quêtes du jour (3 par jour), bonus de badges.
- **Quêtes** : messages, réactions, images, clips, vocal à plusieurs (pas en sourdine), partage d'écran. Tout est compté par le serveur.
- **Badges** : 8 badges automatiques, visibles sur le profil.
- **Boutique** : cadres d'avatar, effets de bannière, effets de pseudo (animés) et titres. Page « 🪙 Boutique » depuis ta carte en bas à gauche.

## Nouveautés Phase 5
- **Rôles** illimités (50) avec couleur, hiérarchie (↑/↓) et 20 permissions ; permissions de base « @everyone » ; propriétaire / administrateur.
- **Paramètres du serveur** (⚙) : nom, icône, description, code d'invitation, transfert de propriété, salons (sujet, mode lent, lecture seule), bannis, soundboard.
- **Mode Communauté** : règlement à accepter, message d'accueil, serveur public visible dans « Découvrir ».
- **Pseudos libres** : n'importe quels caractères (emojis, accents, symboles…), sauf invisibles/de contrôle. Surnoms par serveur.
- **Profil** : bannière, pronoms, lieu, statut personnalisé, 5 liens + réglages d'apparence, audio/vidéo, qualité du partage d'écran.
- **Vocal** : partage d'écran (jusqu'à 1080p120, ordinateur), soundboard, clips (60 s max, envoyés dans un salon texte).

## Lancer le serveur
Voir `serveur/LISEZMOI.txt`. Mise à jour : remplace seulement les fichiers, **jamais** le dossier `serveur/data`.

## Compiler l'appli
Onglet **Actions** de GitHub → **Build Windows (.exe)** / **Build Android (.apk)** → **Run workflow**.

## Limites connues
- 120 images/s dépend du PC et du débit montant (chaque spectateur reçoit son flux).
- Partage d'écran impossible depuis le téléphone (on peut regarder). Les clips sont manuels (démarrer/arrêter).
- Réseau très restrictif : ajoute un serveur TURN dans `serveur/data/config.json` : `"turn": { "urls": "turn:...", "username": "...", "credential": "..." }`

## Phase 7+ (mise à jour)
- Nouveau design façon Discord (colonne de serveurs avec bouton Accueil, menu du serveur, catégories de salons, panneau utilisateur en bas avec micro / casque / réglages, statut en popover).
- Sélecteur d'emojis (≈1650 emojis + drapeaux, recherche FR/EN, récents, teintes de peau) et de GIFs (Giphy, clé facultative dans `config.json`).
- Profil : pseudo en dégradé 2–3 couleurs (animé possible), 12 polices, décorations, fond de carte, dégradé de bannière, couleur de bio, contour, slogan.
- Serveur : réglages avancés (filtres, anti-spam, limites, rétention, invitation à durée/usage limités, rôle automatique, bienvenue, salons privés, catégories, journal).
- Partage d'écran : capture plus robuste + messages d'erreur précis.

## Phase 8
- Amis (demandes, acceptation, blocage), messages privés (réponses, modification, réactions, GIF, images), non-lus.
- Dans les salons : répondre à un message, modifier ses messages, épingler (permission « gérer les messages »), mentions `@pseudo` avec liste de suggestions, `@everyone` pour les modérateurs, recherche dans le serveur.
- Notifications : badge @ sur les salons, alerte sonore, notification du système (réglable dans Réglages > Apparence).

## Phase 9 — Modération
- Nouvelle permission « Modérer les membres » : pause (timeout) de 5 min à 28 jours, avertissements, notes privées, historique.
- Automod : limite de mentions, de majuscules, de répétitions, liens d'invitation ; action = refuser / avertir / mettre en pause ; sanction automatique après N avertissements (pause, exclusion ou bannissement).
- Signalements : bouton « Signaler » sur chaque message, file d'attente pour les modérateurs (supprimer, résolu, rejeter).
- Verrouillage du serveur (anti-raid), âge minimum du compte, bannissements temporaires, suppression en masse des derniers messages d'un salon, journal enrichi.

## Phase 10 — Accès à distance
- `serveur/lancer-serveur-avec-tunnel.bat` : serveur + tunnel https Cloudflare (adresse affichée et sauvegardée dans `data/adresse-publique.txt`).
- Le serveur peut héberger l'appli web (dossier `serveur/web`, zip `MonApp-Web` produit par le build Windows) : les amis l'ouvrent dans un navigateur.
- Les builds publient une Release GitHub ; avec `"githubRepo"` dans `config.json`, les applis affichent « Nouvelle version disponible ».
- Les limites par IP utilisent la vraie adresse du visiteur derrière le tunnel ; l'adresse saisie sans `http(s)://` devient https pour un nom de domaine.

## Phase 11 — Look « pro », salon vocal façon Discord, boosts, événements
- **Nouveau design** (`src/ui.css`) : barre latérale avec cartes flottantes, rail de serveurs avec pastille, menus et fenêtres soignés, animations douces.
- **Écran de bienvenue** (« Bienvenue sur <serveur> » + 5 actions : inviter, icône, premier message, salon vocal, boosts) dans un salon vide.
- **Événements** et **Boosts de serveur** dans la barre latérale. Boosts achetés avec les **pièces de la boutique** (niveaux 1/2/3 : salon vocal plus grand, cadre doré, nom animé). ⚠️ Le paiement **par carte n'est pas branché** (le bouton le dit clairement) : il faudrait un vrai compte de paiement (Stripe…).
- **Jeu en cours** (« Roblox ») affiché sous ton pseudo, dans la liste des membres et dans le vocal : détecté automatiquement dans l'appli PC (Windows), ou à choisir à la main (menu en bas à gauche).
- **Salon vocal** : grille de tuiles (avatars sur fond coloré, tuile « EN DIRECT »), clic sur un stream = agrandi avec vignettes en bas, clic droit sur un stream (arrêter le plein écran, changer de stream, qualité, partager l'audio, fenêtre séparée, plus d'options, signaler un problème), minuteur vert, statut du salon, discussion écrite du vocal (icône message), inviter des gens dans le vocal.
- **Sons de l'interface** (micro/sourdine, partage d'écran, entrées/sorties) synthétisés, réglables dans le profil.
- **Fondateur** : salons **privés** (case « 👑 privé » à la création d'un salon), et il peut **emmener** n'importe quel compte directement dans son vocal (sans demander) ; onglet **Signalements** et **Offrir des boosts** dans le panneau fondateur ; nouvelle animation d'arrivée cinématique (éclairs, onde de choc, couronne, fanfare).

## Phase 12 — Thème OLED, boutique géante, micro-animations, mode Dieu (v0.13.0)
- **Thème OLED + verre dépoli** (`src/oled.css`, chargé en dernier) : fond `#0b0f19`, panneaux `#070910`, flou 16 px + bordure `rgba(255,255,255,.07)` sur panneaux, fenêtres et menus, halo d'ambiance animé derrière le verre, lueur + dégradé fluide animé sur le pseudo Fondateur. Le flou des grands panneaux est dessiné par un pseudo-élément (un `backdrop-filter` direct décalerait les menus `position: fixed`). Désactivé automatiquement si l'animation est réduite.
- **Boutique géante : 586 objets** générés par `serveur/boutique.js` (22 styles de pseudo × 9 couleurs, 10 styles de cadre × 14, 9 bannières × 12, 120 titres en 5 raretés + les anciens objets). Le serveur fabrique aussi la feuille de style (`/api/cosmetics.css`, mise en cache par ETag) ; les applis la chargent au démarrage (`src/lib/cosmetics.ts`). Pour ajouter un style : une entrée dans `NAME_STYLES` / `FRAME_STYLES` / `BANNER_STYLES` → tous les coloris sont créés automatiquement. Page Boutique : onglets, recherche, tri, filtres rareté / style / couleur, essai en direct sur ton profil, pagination.
- **Correctif** : les anciennes bannières animées (aurore, étoiles, fondateur) étaient figées (un `!important` bloquait l'animation) ; corrigé.
- **Micro-animations** (`AnimIcons.tsx`, `anim.css`) : engrenage (demi-tour au survol, tour complet avec rebond au clic), casque (écouteurs qui s'écartent, onde de particules + rouge néon en sourdine), micro (pied qui oscille, croix rouge élastique en muet, ondes qui s'effacent).
- **Jauge de signal à 4 barres** à côté de « Voix connectée » : verte / jaune / rouge selon la latence et les pertes. Info-bulle « Connecté - Latence : 14ms - Paquets perdus : 0% ». Mesure par **WebSocket** vers le serveur (`/ws/ping`, écrit sans dépendance), repli automatique en HTTP ; les pertes incluent aussi les statistiques WebRTC des appels.
- **Mode Dieu (fondateur)** : bouton 👑 doré toujours visible en haut de la colonne des serveurs ; tous les badges (même cachés), toutes les quêtes accomplies, tous les objets gratuits ; panneau admin : recherche d'objets, « tout le catalogue », pièces illimitées, « 👑 Tout donner ».
- **Cinématique du Fondateur** : rejouée à chaque changement de serveur (y compris retour depuis l'Accueil ou clic sur le serveur déjà ouvert). Pour les autres membres, le serveur la diffuse au plus une fois par minute et par serveur.
- **Cadre jaune du partage d'écran** : c'est Windows qui le dessine, pas l'appli. Chromium demande déjà à Windows de ne pas l'afficher ; sur Windows 11 il disparaît si le réglage « Bordures de capture d'écran » est désactivé pour MonApp, ou en partageant l'écran entier. Aucune astuce logicielle (OffscreenCanvas, GPU…) ne peut le retirer. Un rappel est affiché dans la fenêtre de choix du partage.

## 👑 Compte Fondateur (MP4_MC)

Un compte spécial est **codé en dur** dans `serveur/server.js` (constante `FOUNDER`) et **recréé à chaque démarrage** : il est donc toujours là, même si `data.json` est supprimé ou restauré d'une vieille sauvegarde.

- Connexion : pseudo `MP4_MC` + ton mot de passe (seul le *hash* est dans le code, jamais le mot de passe).
- **Toutes les permissions sur tous les serveurs** (réglages, rôles, salons, bannir, etc.), ignore automod, mode lent, pauses, verrouillage, limite de membres, bannissements.
- **Intouchable** : personne ne peut le bannir, l'exclure ou le mettre en pause.
- **Boutique gratuite**, pièces infinies, tous les objets + objets exclusifs (cadre/pseudo/bannière dorés animés, titres Fondateur / VIP / Ami du Fondateur).
- **Panneau fondateur** (menu de ton profil en bas à gauche → « 👑 Panneau fondateur ») : stats, donner pièces/objets/badges à n'importe qui, retirer, changer un mot de passe, désactiver un compte, entrer/verrouiller/supprimer n'importe quel serveur, annonce à tous.
- **Annonce « LE FONDATEUR ARRIVE »** : animation plein écran vue par tous les membres quand tu ouvres un serveur (rejouée à chaque changement de serveur ; diffusée aux autres au plus 1 fois / minute par serveur), et accueil royal quand tu te connectes.
- Changer le mot de passe du fondateur : `node serveur/outils/hash-fondateur.js "NouveauMotDePasse"`, puis colle `salt` et `hash` dans `FOUNDER` (server.js) et redémarre le serveur.


## Phase 12.1 — Porte de bruit (v0.13.1)
Problème : on entendait encore les bruits de fond (clavier, ventilo, télé…) dans le vocal.
- Nouvelle **porte de bruit** côté client (`src/lib/noiseGate.ts`) : le micro est coupé quand tu ne parles pas, et s'ouvre en ~8 ms quand tu parles (délai de 30 ms pour ne pas manger le début des mots, maintien 350 ms pour ne pas couper les fins de mots, filtre anti-grondements < 90 Hz).
- Réglages dans **Profil → Audio / Vidéo** : case « Porte de bruit », curseur de sensibilité (−70 à −20 dB) et bouton **Tester le micro** (barre de niveau + trait blanc du seuil). Réglage pris en compte en direct, même pendant un vocal.
- Le **contrôle automatique du gain** est désormais désactivé par défaut (il remontait le bruit de fond quand tu te taisais).
- Electron : `backgroundThrottling: false` pour que la porte reste fluide même fenêtre réduite.
- Aucun changement serveur.


## Phase 13 — La grosse mise à jour (v0.14.0)
Tout ce qui figurait dans la liste d'idées, sauf ce qui est impossible ici (voir « Limites »).
- **Vocal** : volume par personne (clic droit sur un participant), **push-to-talk** (touche au choix, seulement quand MonApp a le focus), **clips** : enregistrement des 30–60 dernières secondes d'un partage d'écran (`src/lib/recorder.ts`), **ne pas déranger automatique** quand un jeu est détecté (Electron), **overlay en jeu** (fenêtre transparente toujours au-dessus, `electron/overlay.html`), raccourcis globaux Ctrl+Maj+M / D / K.
- **Messages** : fils de discussion (`ThreadPanel`), sondages, messages programmés, rappels, messages vocaux avec forme d'onde, aperçus de liens, brouillons, traduction, messages éphémères par salon, commandes slash, mini-jeux dans le chat.
- **Engagement** : boutique du jour, objets de saison, **effets de profil** (calque `.pfx`, 36 effets), cadeaux, échanges, XP / niveaux avec rôles par palier, **classements** (`/classement`), thèmes (Nuit, Graphite, Contraste élevé).
- **Hébergement** : `serveur/extras.js` (sauvegardes auto + `outils/restaurer.js`, page `/status`, quota de fichiers, anti-spam, redémarrage auto via les `.bat`), onglet « Hébergement » du panneau fondateur.
- **Confort** : **Ctrl+K** (aller à un salon / un ami, Maj+Entrée = chercher dans les messages), **Alt+↑/↓** (salon précédent/suivant), **comptes multiples** (menu du profil : « Passer sur… », « Ajouter un compte »), webhooks pour les bots.
- **Limites assumées** : pas de paiement par carte (Stripe), pas de chiffrement de bout en bout, pas de SFU pour les gros appels, pas de suppression de bruit par IA, pas de thème clair ni de traduction complète de l'interface, pas de mise à jour automatique du serveur. Le push-to-talk ne marche que fenêtre au premier plan ; l'overlay ne s'affiche pas sur un jeu en plein écran « exclusif ». Traduction (MyMemory) et aperçus de liens ont besoin d'internet côté serveur.
- Le code Electron/overlay/clips/messages vocaux n'a pu être vérifié que par syntaxe et typage ici (pas d'exécution réelle) : à tester sur ton PC.

## Phase 13.1 — Adresse et code fixes
- `src/lib/defaults.ts` : `DEFAULT_SERVER` et `DEFAULT_SIGNUP_CODE`. Remplis, ils masquent les champs « Adresse du serveur » / « Code d'inscription » (connexion, inscription, Google) et sont imposés à l'appli.
- Serveur : `adressePublique` et `tunnelToken` dans `data/config.json` (tunnel Cloudflare **nommé** = adresse permanente) ; l'outil `serveur/outils/adresse-fixe.js` les règle. L'adresse est annoncée par `/api/ping` (`publicUrl`). Sans ces réglages, le tunnel gratuit reste temporaire. Voir `serveur/LISEZMOI.txt`.

## Phase 13.2 — Correctifs v0.14.1 (appels, partage d'écran, animations, invitation)
- **Plus de son dans les appels** : la porte de bruit pouvait envoyer du silence si le moteur audio du navigateur restait « suspendu » (lecture automatique bloquée). Elle se relance maintenant toute seule (au démarrage, à chaque changement d'état, au premier clic/touche) et, si elle ne démarre pas, l'appli utilise le micro brut. Son métronome tourne dans un Worker (plus de voix hachée quand la fenêtre est en arrière-plan). Les voix des autres sont relancées au premier clic si le système les a bloquées. Electron : `autoplayPolicy: 'no-user-gesture-required'`.
- **Partage d'écran invisible pour les spectateurs** : le flux d'écran pouvait arriver avant l'annonce du serveur et être rangé avec la voix. Le second flux vidéo reçu est maintenant reconnu comme partage d'écran sans attendre.
- **Animations de profil absentes (compte fondateur)** : les règles `prefers-reduced-motion` (Windows « animations désactivées ») coupaient toutes les animations des cosmétiques. Seul le réglage de l'appli (Profil → Apparence → Réduire les animations) décide désormais ; les anciens serveurs sont aussi neutralisés côté client (`lib/cosmetics.ts`). `serveur/boutique.js` modifié : à recopier.
- **Bouton « Invite tes amis »** : copie fiable (`lib/clipboard.ts`, secours `execCommand`, puis fenêtre de copie manuelle).
- Serveur : seul `boutique.js` (et `server.js` pour le numéro de version) change ; recopie-les puis relance.
