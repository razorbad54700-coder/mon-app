# Journal des modifications

## 0.21.0 — Sécurité (lot 1)
Audit complet du serveur et de l'appli ; 12 failles corrigées. Détail :
- **Mot de passe fondateur sorti du code** (le dépôt GitHub est public). Il vit désormais dans `data/fondateur.json` (créé par `node outils/hash-fondateur.js`, saisie masquée) ou dans les variables `FOUNDER_SALT` / `FOUNDER_HASH`. Un compte déjà existant continue de marcher sans rien faire. **Change ton mot de passe fondateur** : l'ancienne empreinte est restée visible dans l'historique du dépôt.
- **Essais de mot de passe** : 5 échecs sur un compte depuis la même adresse = bloqué 15 min ; 15 échecs sur un compte depuis n'importe où = pause de 5 min. Les pseudos inexistants comptent pareil et prennent le même temps (impossible de deviner qui est inscrit).
- **Adresse réelle du visiteur** : un en-tête falsifié ne permet plus de contourner les limites (dernier élément de `X-Forwarded-For` derrière un tunnel local ; `proxyHops` pour un hébergeur).
- **Mots de passe** : calcul en arrière-plan (le serveur ne se fige plus), 8 caractères minimum, mots de passe trop courants refusés.
- **Changer son mot de passe** (Réglages > Sécurité) : enfin possible ; les autres appareils sont déconnectés.
- **Connexion temps réel** : ticket à usage unique de 30 s au lieu du jeton dans l'adresse (les anciennes applis marchent encore ; `refuserJetonDansAdresse: true` dans `config.json` pour l'interdire).
- **Fichiers envoyés** : le vrai contenu est vérifié (image, clip, message vocal), plus seulement l'étiquette.
- **Aperçus de liens** : l'adresse est vérifiée au moment exact de la connexion (plus de détournement par DNS).
- **En-têtes de sécurité** + politique de contenu de l'appli web (seuls nos scripts s'exécutent), HSTS en https.
- **Limites** : par adresse (1500/min) et par compte (1200/min), 8 connexions temps réel par compte, nettoyage régulier de la mémoire.
- **Solidité** : une erreur imprévue est notée sans éteindre le serveur ; délai de lecture des en-têtes ; `keepAlive` adapté aux relais (moins d'erreurs 502 sur Render).
- **Appli PC** : les liens externes ne s'ouvrent qu'en http(s), la fenêtre ne peut plus être détournée vers un autre site.
- **Journal des actions du fondateur** (Mode Dieu > Aperçu) et **panneau de santé** : mémoire, disque, état de la sauvegarde GitHub, alertes (disque presque plein, sauvegarde en panne, jeton qui expire).
- **Compression gzip** des pages et des réponses (l'appli web passe de 800 Ko à 254 Ko).
- `config.json` écrit de façon sûre (fichier temporaire puis renommage).

## 0.20.1 — Hébergement gratuit sans carte (Render)
- **Serveur** : nouveau lanceur `serveur/outils/render.js` + `Dockerfile` pour les hébergeurs dont le disque est effacé à chaque redémarrage. Il télécharge l'appli web, restaure les données depuis une **sauvegarde automatique dans un dépôt GitHub privé** (toutes les 5 minutes et à l'arrêt, 3 copies gardées), prépare la configuration, et se réveille lui-même toutes les 10 minutes pour ne pas s'endormir.
- Sécurité : si la sauvegarde existe mais ne peut pas être relue (jeton expiré, GitHub en panne), le serveur **refuse de démarrer** plutôt que d'écraser tes données avec une base vide.
- `/api/health` indique l'état de la sauvegarde (`sauvegarde.ok`).
- Aucun changement pour ceux qui lancent le serveur sur leur PC.

## 0.20.0 — Nouveau logo et écran de lancement
- **Nouveau logo** : une bulle de discussion néon (rose, violet, menthe) avec une onde sonore. Remplace le « M » violet : onglet, .exe, .apk, appli web installable, écrans de connexion et d'inscription (l'onde y bouge doucement).
- **Écran de lancement animé** : la bulle se dessine, l'onde monte, le nom apparaît. Une fois par session ; jamais avec « réduire les animations » ou en mode léger.
- **Thème « Cosmique »** (facultatif, Réglages > Apparence) : violet profond, rose et menthe, ciel étoilé sur la connexion. Le thème par défaut reste OLED.
- Polices DM Sans et Poppins embarquées (utilisées par le thème Cosmique).
- Fenêtre « Quoi de neuf ? » mise à jour.

## 0.19.1 — correctifs de sécurité et de fiabilité
- **Sécurité (important)** : les aperçus de liens pouvaient être détournés pour lire des adresses internes du serveur en écrivant l'adresse sous une forme IPv6 déguisée (`[::ffff:127.0.0.1]`). Corrigé, avec blocage des passerelles IPv6 vers IPv4. *(serveur : `extras.js`)*
- **Fiabilité** : si le relais d'hébergement répond par une erreur (502/503), l'appli rouvre toute seule la connexion temps réel avec une attente croissante, au lieu de rester muette.
- `.gitignore` : le dossier `serveur/data/` (comptes, messages, clés) et les fichiers `*.key`, `*.db` ne peuvent plus être envoyés par erreur sur GitHub.

## 0.19.0 — premier lot du nouveau design (le reste arrive dans les versions suivantes)
- **Boutique, réglages et classements en pages larges** avec un menu à gauche (en haut sur téléphone). Aperçus de pseudos de la boutique corrigés (plus de nom coupé en « a… »). Classements : podium or / argent / bronze, états « vide » et « chargement » propres.
- **Notifications flottantes** (« Acheté », « +50 pièces ! », erreurs…) à la place des bandeaux fixes de la boutique.
- **Confirmations de l'appli** à la place des pop-ups du navigateur (supprimer, bloquer, exclure, quitter, redémarrer…, 17 endroits).
- **Thèmes** : cartes d'aperçu + 3 nouveaux thèmes (Néon, Forêt, Rose).
- **Chat** : séparateurs de jours (« Aujourd'hui », « Hier », date).
- **Bienvenue compacte sur téléphone**, et fenêtre **« Quoi de neuf ? »** une fois par version.
- Pas dans ce lot : carte de profil au clic, vitrine de badges, écran de montée de niveau, lobby en grille de la salle de jeux, sons d'interface, transitions de pages, historique d'achats.

## 0.18.2
- **Hébergement gratuit sans carte bancaire** : le serveur sait tourner chez alwaysdata (offre gratuite). Nouveau script `installer-alwaysdata.sh` (installation et mise à jour en une commande, sans toucher au dossier `data`). Nouveau réglage `trustProxy` (data/config.json) pour que la limite d'inscriptions compte chaque personne séparément derrière le relais de l'hébergeur ; le serveur écoute aussi l'adresse donnée par l'hébergeur (variable `IP`). *(serveur : `server.js`, `installer-alwaysdata.sh`)*
- Autre hébergeur gratuit sans carte : script `installer-serv00.sh` (Serv00, serveur lancé sur un port réservé, redémarrage automatique par cron).

## 0.18.1
- **Appels privés** : bouton téléphone dans les conversations privées. Sonnerie chez l'autre (fenêtre « X t'appelle… » avec Répondre / Refuser, sonnerie sonore), notification téléphone si Firebase est actif, appel manqué / refusé / terminé noté dans la conversation. Pendant l'appel : micro, casque, caméra, partage d'écran, vidéo YouTube partagée et salle de jeux. *(serveur : `server.js`, `arcade.js`, `social.js`)*
- **Appel actif en arrière-plan** : sur PC, fermer la fenêtre réduit l'appli près de l'horloge (appel et messages continuent ; l'ordinateur ne se met plus en veille pendant un appel ; clic droit sur l'icône > Quitter). Sur Android, un service au premier plan (notification « appel vocal en cours ») garde le micro actif. Dans un navigateur, la fiche « média en cours » est affichée (le système peut quand même couper le micro en arrière-plan, surtout sur iPhone : utiliser l'appli).
- **Hébergement gratuit sans ton PC** : `GUIDE-HEBERGEMENT.txt` et script `installer-vps.sh` (Oracle Cloud Always Free ou n'importe quel Ubuntu/Debian toujours allumé), avec mise à jour en une commande `sudo monapp-maj`.
- Bases du nouveau design 0.19 (notifications flottantes, états vides, confirmations) en préparation.

## 0.18.0
**Important : il faut Node.js 22.13 ou plus récent (Node 24 convient).**
- **Base de données SQLite** à la place des gros fichiers JSON : plus solide en cas de coupure de courant, bien plus rapide avec beaucoup de messages. Au premier démarrage, `data.json` et `messages.json` sont convertis automatiquement (copie dans `sauvegardes`, anciens fichiers renommés en `.ancien`). Sauvegardes automatiques en `.db`, vérifiées. Le serveur refuse de démarrer sur une base abîmée et explique comment restaurer. Option `dbDir` pour mettre la base sur le disque interne. *(serveur : `store.js`)*
- **Sécurité des comptes** : double sécurité par code à 6 chiffres (Google Authenticator et équivalents) avec 10 codes de secours ; liste des appareils connectés avec déconnexion à distance ; sessions qui expirent (60 jours sans activité, 180 jours maximum) et jamais stockées en clair ; avertissement quand une nouvelle connexion apparaît. Profil > Sécurité. *(serveur : `totp.js`, `cle-serveur.key` à ne jamais partager)*
- **Mises à jour de l'.exe vérifiées** : l'empreinte SHA-256 publiée par GitHub est contrôlée avant toute installation ; sans empreinte, le téléchargement reste manuel.
- **Protections** : limite de créations de comptes par adresse et par heure (`signupsParHeure`, 6 par défaut), page des règles `/cgu` (modifiable dans `data/cgu.txt`) liée à l'inscription, page de santé `/api/health` pour une surveillance externe, en-têtes de sécurité sur toutes les réponses.
- **Démarrage automatique du serveur** avec Windows : `installer-demarrage-auto.bat` (et `retirer-demarrage-auto.bat`).
- **Résumé de l'année** (Profil > Mon année) : messages, jours actifs, série record, heure et jour préférés, salons préférés, réactions, message le plus aimé. *(serveur : `social.js`)*
- **Chercher des joueurs** (menu + d'un salon) : annonce avec jeu, places, durée ; les autres rejoignent en un clic.
- **Statut Minecraft** : encart « 3/20 en ligne » dans la colonne du serveur (réglages du serveur > Niveaux & bots).
- **Steam** : « joue à… » automatique (clé Steam à mettre dans `config.json`, compte lié par chaque personne).
- **Défi du jour** dans la salle de jeux : un jeu choisi chaque jour, +40 pièces la première partie. **Série quotidienne tolérante** : un jour manqué est pardonné (série d'au moins 3 jours, une fois par semaine).
- **Regarder une vidéo ensemble** : bouton 📺 dans les salons vocaux, lecture YouTube synchronisée.
- **Mode léger** (Profil > Apparence), **message de bienvenue** pour les nouveaux comptes, **appli web installable** sur téléphone (« Ajouter à l'écran d'accueil »).
- Serveur : nouveaux fichiers `store.js`, `totp.js`, `social.js` à placer à côté de `server.js`.

## 0.17.0
- **Nouveaux jeux** (40 jeux au total) : **échecs** (toutes les règles : roque, prise en passant, promotion, mat, pat, nulle, abandon, proposition de nulle), **Cartes à couleurs** (jeu de 108 cartes dans l'esprit du UNO, avec un graphisme original), **poker Texas hold'em** (jetons, blindes qui montent, tapis, pots séparés, temps limité) et **Loup-garou** (5 à 16 personnes : loups, villageois, voyante, sorcière, chasseur). Classement général du serveur (victoires par jeu). *(serveur : `arcade.js`, `arcade2.js`, `chess.js`)*
- **Thèmes** : thème clair et thème personnalisé (une couleur de base au choix, tout le reste s'accorde). Profil > Apparence.
- **Mise à jour automatique de l'appli Windows** : le nouvel .exe se télécharge seul, propose « Redémarrer maintenant » ou s'installe à la fermeture. Nouvelle question « dépôt GitHub » dans `outils/adresse-fixe.js`.
- **Notifications sur le téléphone** (Android) : messages privés, mentions, réponses, demandes d'ami, même appli fermée. Demande un projet Firebase gratuit (guide dans `LISEZMOI.txt`). *(serveur : `server.js`, `push.js`)*
- **Anti-bruit renforcé** : la porte de bruit s'adapte au bruit de fond, ne regarde que la bande de la voix, ignore les clics de clavier et de souris, et égalise le volume. Options « réglage automatique » et « anti-bruit renforcé ».
- **Connexion Google** : guide pas à pas complet, ID client demandé par `outils/adresse-fixe.js`, état affiché au démarrage du serveur.
- Les fils de discussion et les messages épinglés existaient déjà : rien à changer.
- Serveur : nouveaux fichiers `arcade2.js`, `chess.js`, `push.js` à placer à côté de `server.js`.

## 0.16.0
- **Appli web** : l'appli s'ouvre dans un navigateur à l'adresse du serveur, sans rien installer (le serveur l'affiche dès qu'elle est dans `serveur/web`). Fichier `MonApp-Web.zip` fourni, et nouveau workflow GitHub « Build Web » qui le fabrique à chaque version. *(serveur : `web/`)*

## 0.15.0
- **Salle de jeux** : bouton manette dans les salons vocaux et entrée « Salle de jeux » dans le menu + des salons textuels. Les parties se lancent pour tout le salon, en direct. Le sélecteur de jeux du vocal, qui ne répondait plus, est remplacé.
- **36 jeux, plus de 118 variantes** :
  - Parties à plusieurs : morpion et puissance 4 (8 variantes), Othello, dames, bataille navale, quiz (plus de 20 thèmes : culture, vrai/faux, emojis, drapeaux, capitales, calcul mental, anagrammes), pendu, chaîne de mots, course de frappe, dessin et devine, undercover, memory, mastermind, devine le nombre, pierre-feuille-ciseaux, blackjack (points uniquement).
  - Défis d'adresse en 2D (16) : serpent, 2048, casse-briques, flappy, dino, invaders, tetris, démineur, simon, taupes, réflexes, visée, clics, pong, taquin, lights out.
  - Jeux en 3D (5) : course néon, tour, tunnel, labyrinthe, orbite.
  - Les défis utilisent la même graine pour tout le monde : classement de la partie et meilleurs scores du serveur.
- **Arrivée du fondateur** : animation 3D diffusée à toutes les personnes connectées, déclenchée uniquement par le bouton du compte fondateur (jamais automatiquement, délai de quelques secondes entre deux annonces). *(serveur : `server.js`)*
- Serveur : nouveaux fichiers `arcade.js` et `arcade-data.js`, à placer à côté de `server.js`. *(serveur : `server.js`, `arcade.js`, `arcade-data.js`)*
- Réduction des animations : appliquée aux nouveaux écrans.

## 0.14.4
- Pseudos : tous les caractères des générateurs de « pseudo stylé » sont acceptés (lettres stylées, symboles, décorations, marques combinantes, emojis composés, jonctions de largeur nulle). Longueur portée à 64 caractères (les lettres stylées ne comptent plus double dans le champ de saisie). Restent refusés : caractères de contrôle, instructions de sens d'écriture, noms sans aucun caractère visible. *(serveur : `server.js`)*
- Un pseudo stylé qui, une fois « mis à plat », est identique à un pseudo existant reste refusé (protection contre l'usurpation), avec un message explicite.

## 0.14.3
- Identité visuelle : icône d'application et favicon, métadonnées de la page.
- Documentation réorganisée (README, guide du serveur, journal des modifications).
- Nettoyage du code : commentaires et libellés uniformisés. Client uniquement.

## 0.14.2
- Fiche membre : bannière agrandie, pseudo placé sous l'image, avatar détouré, badges et rôles en pastilles.
- Navigation mobile : onglet actif clairement identifié, barre translucide, prise en compte des zones sûres.
- Réglages du serveur : liste des rôles allégée.
- Overlay en jeu : pastilles retravaillées.
- Interface : suppression des emojis décoratifs dans les messages de confirmation.

## 0.14.1
- Vocal : la porte de bruit ne peut plus transmettre de silence (relance du moteur audio, repli sur le micro brut, métronome hors du fil principal). Lecture audio relancée au premier clic. Electron : lecture automatique autorisée.
- Partage d'écran : le flux d'écran est reconnu même s'il arrive avant l'annonce du serveur.
- Cosmétiques : les animations ne dépendent plus du réglage système « animations désactivées » ; seul le réglage de l'application s'applique. *(serveur : `boutique.js`)*
- Invitation : copie fiable avec solution de repli.

## 0.14.0
- Vocal : volume par personne, push-to-talk, clips, overlay, ne pas déranger automatique.
- Messages : fils, sondages, messages programmés, rappels, messages vocaux, aperçus de liens, traduction, messages éphémères, commandes `/`, mini-jeux.
- Progression : boutique du jour, objets de saison, effets de profil, cadeaux, échanges, XP et niveaux, classements, thèmes.
- Hébergement : sauvegardes automatiques et outil de restauration, page `/status`, quota de fichiers, anti-spam, redémarrage automatique. *(serveur : `server.js`, `extras.js`, `boutique.js`, scripts `.bat`)*
- Confort : `Ctrl+K`, `Alt+↑/↓`, comptes multiples, webhooks.
- Adresse et code d'inscription préconfigurables (`src/lib/defaults.ts`, `outils/adresse-fixe.js`).

## 0.13.1
- Porte de bruit côté client avec réglage de sensibilité et test du micro. Contrôle automatique du gain désactivé par défaut.

## 0.13.0
- Thème OLED et verre dépoli, micro-animations, jauge de signal, catalogue de plus de 580 objets, mode administrateur, cinématique d'arrivée du fondateur.

## 0.12.0
- Écran de bienvenue, événements, boosts de serveur, jeu en cours, salon vocal en tuiles avec agrandissement, sons d'interface, salons privés.

## 0.11.0
- Refonte visuelle, compte fondateur et panneau d'administration.

## 0.10.0
- Accès à distance par tunnel, application web hébergée par le serveur, notification de nouvelle version.

## 0.9.0
- Modération avancée : pauses, avertissements, notes, filtre automatique, signalements, verrouillage anti-raid.

## 0.8.0
- Amis, messages privés, réponses, modification, épingles, mentions, recherche, notifications.

## 0.7.0
- Collection de jeux sur le profil, connexion avec Google, sélecteur d'emojis et GIFs, réglages avancés de serveur.

## 0.6.0
- Pièces, quêtes, badges, boutique de cosmétiques.

## 0.5.0
- Rôles et permissions, mode Communauté, partage d'écran, soundboard, clips.
