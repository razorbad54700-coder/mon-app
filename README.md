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

## 👑 Compte Fondateur (MP4_MC)

Un compte spécial est **codé en dur** dans `serveur/server.js` (constante `FOUNDER`) et **recréé à chaque démarrage** : il est donc toujours là, même si `data.json` est supprimé ou restauré d'une vieille sauvegarde.

- Connexion : pseudo `MP4_MC` + ton mot de passe (seul le *hash* est dans le code, jamais le mot de passe).
- **Toutes les permissions sur tous les serveurs** (réglages, rôles, salons, bannir, etc.), ignore automod, mode lent, pauses, verrouillage, limite de membres, bannissements.
- **Intouchable** : personne ne peut le bannir, l'exclure ou le mettre en pause.
- **Boutique gratuite**, pièces infinies, tous les objets + objets exclusifs (cadre/pseudo/bannière dorés animés, titres Fondateur / VIP / Ami du Fondateur).
- **Panneau fondateur** (menu de ton profil en bas à gauche → « 👑 Panneau fondateur ») : stats, donner pièces/objets/badges à n'importe qui, retirer, changer un mot de passe, désactiver un compte, entrer/verrouiller/supprimer n'importe quel serveur, annonce à tous.
- **Annonce « LE FONDATEUR ARRIVE »** : animation plein écran vue par tous les membres quand tu ouvres un serveur (1 fois / 5 min max par serveur), et accueil royal quand tu te connectes.
- Changer le mot de passe du fondateur : `node serveur/outils/hash-fondateur.js "NouveauMotDePasse"`, puis colle `salt` et `hash` dans `FOUNDER` (server.js) et redémarre le serveur.
