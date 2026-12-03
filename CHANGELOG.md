# Journal des modifications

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
