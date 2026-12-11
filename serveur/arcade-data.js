'use strict'
// Données des jeux de la salle de jeux : questions, pays, mots.

// [catégorie] -> [question, bonne réponse, ...3 mauvaises réponses]
const CULTURE = {
  'Sciences': [
    ['Quelle planète est la plus proche du Soleil ?', 'Mercure', 'Vénus', 'Mars', 'Jupiter'],
    ['Quel est le symbole chimique de l’or ?', 'Au', 'Ag', 'Or', 'Go'],
    ['Combien d’os compte le corps humain adulte ?', '206', '150', '312', '98'],
    ['Quelle est la vitesse approximative de la lumière ?', '300 000 km/s', '30 000 km/s', '3 000 000 km/s', '150 000 km/s'],
    ['Quel gaz les plantes absorbent-elles pour la photosynthèse ?', 'Le dioxyde de carbone', 'L’oxygène', 'L’azote', 'L’hélium'],
    ['Quelle est la formule de l’eau ?', 'H2O', 'CO2', 'O2', 'H2O2'],
    ['Quel organe pompe le sang dans le corps ?', 'Le cœur', 'Le foie', 'Les poumons', 'Le rein'],
    ['Quelle planète est surnommée la planète rouge ?', 'Mars', 'Vénus', 'Saturne', 'Mercure'],
    ['À quelle température l’eau bout-elle (pression normale) ?', '100 °C', '90 °C', '120 °C', '80 °C'],
    ['Quel est le plus grand organe du corps humain ?', 'La peau', 'Le foie', 'L’intestin', 'Le cerveau'],
  ],
  'Histoire': [
    ['En quelle année a eu lieu la prise de la Bastille ?', '1789', '1492', '1815', '1914'],
    ['Qui était le premier empereur des Français ?', 'Napoléon Ier', 'Louis XIV', 'Charlemagne', 'Clovis'],
    ['Quelle civilisation a construit les pyramides de Gizeh ?', 'Les Égyptiens', 'Les Romains', 'Les Mayas', 'Les Grecs'],
    ['En quelle année a débuté la Première Guerre mondiale ?', '1914', '1918', '1939', '1905'],
    ['Qui a découvert l’Amérique en 1492 ?', 'Christophe Colomb', 'Magellan', 'Vasco de Gama', 'Marco Polo'],
    ['Quel mur est tombé en 1989 ?', 'Le mur de Berlin', 'La Grande Muraille', 'Le mur d’Hadrien', 'Le mur des Lamentations'],
    ['Qui était surnommé le Roi-Soleil ?', 'Louis XIV', 'Louis XVI', 'Henri IV', 'François Ier'],
    ['Dans quelle ville a été signé le traité de 1919 mettant fin à la Grande Guerre ?', 'Versailles', 'Paris', 'Vienne', 'Londres'],
    ['Quelle reine d’Égypte est célèbre pour sa rencontre avec Jules César ?', 'Cléopâtre', 'Néfertiti', 'Hatchepsout', 'Isis'],
    ['Quel peuple a bâti Machu Picchu ?', 'Les Incas', 'Les Aztèques', 'Les Mayas', 'Les Olmèques'],
  ],
  'Géographie': [
    ['Quelle est la capitale de l’Australie ?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
    ['Quel est le plus long fleuve de France ?', 'La Loire', 'La Seine', 'Le Rhône', 'La Garonne'],
    ['Quel est le plus grand océan ?', 'Le Pacifique', 'L’Atlantique', 'L’Indien', 'L’Arctique'],
    ['Quel pays a la plus grande superficie ?', 'La Russie', 'Le Canada', 'La Chine', 'Les États-Unis'],
    ['Dans quel pays se trouve le mont Fuji ?', 'Le Japon', 'La Chine', 'La Corée du Sud', 'Les Philippines'],
    ['Quel est le plus haut sommet du monde ?', 'L’Everest', 'Le K2', 'Le mont Blanc', 'Le Kilimandjaro'],
    ['Quelle mer sépare l’Europe de l’Afrique à l’ouest de la Méditerranée ?', 'Le détroit de Gibraltar', 'Le canal de Suez', 'Le Bosphore', 'Le détroit de Magellan'],
    ['Quel désert est le plus grand désert chaud ?', 'Le Sahara', 'Le Gobi', 'Le Kalahari', 'L’Atacama'],
    ['Combien de continents compte-t-on classiquement ?', '7', '5', '6', '8'],
    ['Quelle ville est surnommée la Grosse Pomme ?', 'New York', 'Los Angeles', 'Chicago', 'Boston'],
  ],
  'Cinéma & séries': [
    ['Qui réalise le film « Titanic » (1997) ?', 'James Cameron', 'Steven Spielberg', 'Ridley Scott', 'Christopher Nolan'],
    ['Dans « Le Seigneur des anneaux », comment s’appelle le porteur de l’anneau ?', 'Frodon', 'Bilbon', 'Gandalf', 'Sam'],
    ['Quel est le nom du sorcier à lunettes créé par J.K. Rowling ?', 'Harry Potter', 'Percy Jackson', 'Merlin', 'Dumbledore'],
    ['Dans quelle série trouve-t-on le Trône de fer ?', 'Game of Thrones', 'Vikings', 'The Witcher', 'Rome'],
    ['Quel studio a créé « Toy Story » ?', 'Pixar', 'DreamWorks', 'Illumination', 'Ghibli'],
    ['Quel acteur joue Jack Sparrow ?', 'Johnny Depp', 'Orlando Bloom', 'Brad Pitt', 'Tom Cruise'],
    ['Dans « Star Wars », qui est le père de Luke ?', 'Dark Vador', 'Obi-Wan', 'Yoda', 'Han Solo'],
    ['Quel film d’animation met en scène le lion Simba ?', 'Le Roi lion', 'Madagascar', 'Bambi', 'Tarzan'],
    ['Quelle série met en scène le chimiste Walter White ?', 'Breaking Bad', 'Dexter', 'Narcos', 'Ozark'],
    ['Qui est le héros de « The Matrix » ?', 'Neo', 'Morpheus', 'Trinity', 'Smith'],
  ],
  'Musique': [
    ['Combien de cordes a une guitare classique ?', '6', '4', '5', '8'],
    ['Quel groupe a chanté « Bohemian Rhapsody » ?', 'Queen', 'The Beatles', 'Pink Floyd', 'Led Zeppelin'],
    ['Quel instrument a 88 touches ?', 'Le piano', 'L’orgue', 'L’accordéon', 'Le clavecin'],
    ['Qui est surnommé le « Roi de la pop » ?', 'Michael Jackson', 'Elvis Presley', 'Prince', 'Justin Timberlake'],
    ['De quel pays vient le groupe ABBA ?', 'La Suède', 'La Norvège', 'Le Danemark', 'La Finlande'],
    ['Quel compositeur a écrit « La Flûte enchantée » ?', 'Mozart', 'Beethoven', 'Bach', 'Vivaldi'],
    ['Quelle est la première note de la gamme de do majeur ?', 'Do', 'Ré', 'Sol', 'La'],
    ['Quel duo français a sorti « Around the World » ?', 'Daft Punk', 'Justice', 'Air', 'Phoenix'],
    ['Quel instrument joue-t-on avec un archet ?', 'Le violon', 'La harpe', 'La flûte', 'Le banjo'],
    ['Quel chanteur est connu pour « Alors on danse » ?', 'Stromae', 'Maître Gims', 'Soprano', 'Booba'],
  ],
  'Jeux vidéo': [
    ['Comment s’appelle le plombier moustachu de Nintendo ?', 'Mario', 'Luigi', 'Wario', 'Yoshi'],
    ['Dans Minecraft, quel mob explose près du joueur ?', 'Le creeper', 'Le zombie', 'L’enderman', 'Le squelette'],
    ['Quel jeu met en scène la ville de Los Santos ?', 'GTA V', 'Watch Dogs', 'Saints Row', 'Mafia'],
    ['Quel est le héros de la série « The Legend of Zelda » ?', 'Link', 'Zelda', 'Ganon', 'Epona'],
    ['Quel studio a créé Fortnite ?', 'Epic Games', 'Valve', 'Riot Games', 'Ubisoft'],
    ['Dans Pokémon, quel type est fort contre l’eau ?', 'Plante', 'Feu', 'Roche', 'Vol'],
    ['Quel jeu consiste à construire avec des blocs et survivre la nuit ?', 'Minecraft', 'Roblox', 'Terraria seulement', 'Among Us'],
    ['Comment s’appelle le hérisson bleu de Sega ?', 'Sonic', 'Tails', 'Knuckles', 'Shadow'],
    ['Quel jeu de Valve se joue en équipes terroristes contre antiterroristes ?', 'Counter-Strike', 'Half-Life', 'Left 4 Dead', 'Portal'],
    ['Quelle console est sortie en 2017 avec des Joy-Con ?', 'La Nintendo Switch', 'La PS4', 'La Xbox One', 'La Wii U'],
  ],
  'Sport': [
    ['Combien de joueurs composent une équipe de football sur le terrain ?', '11', '9', '10', '12'],
    ['Dans quel sport marque-t-on un « ace » ?', 'Le tennis', 'Le golf', 'Le rugby', 'Le basket'],
    ['Quel pays a remporté la Coupe du monde de football 2018 ?', 'La France', 'La Croatie', 'Le Brésil', 'L’Allemagne'],
    ['Combien de points vaut un panier derrière la ligne à 3 points au basket ?', '3', '2', '4', '1'],
    ['Quelle est la distance d’un marathon ?', '42,195 km', '21,097 km', '50 km', '36 km'],
    ['Quel sport pratique-t-on au Tour de France ?', 'Le cyclisme', 'La course à pied', 'L’aviron', 'Le triathlon'],
    ['Dans quelle ville ont eu lieu les Jeux olympiques de 2024 ?', 'Paris', 'Tokyo', 'Londres', 'Los Angeles'],
    ['Quel sport utilise un volant (ou « moineau ») ?', 'Le badminton', 'Le squash', 'Le tennis de table', 'Le padel'],
    ['Combien de joueurs dans une équipe de volley-ball sur le terrain ?', '6', '5', '7', '8'],
    ['Quel pays est célèbre pour le sumo ?', 'Le Japon', 'La Corée', 'La Chine', 'La Mongolie'],
  ],
  'Nature': [
    ['Quel est le plus grand animal terrestre ?', 'L’éléphant d’Afrique', 'La girafe', 'Le rhinocéros', 'L’hippopotame'],
    ['Combien de pattes a une araignée ?', '8', '6', '10', '4'],
    ['Quel animal est le plus rapide sur terre ?', 'Le guépard', 'Le lion', 'Le cheval', 'L’antilope'],
    ['Quel mammifère peut voler ?', 'La chauve-souris', 'L’écureuil volant seulement', 'Le colibri', 'Le pingouin'],
    ['Comment s’appelle un bébé kangourou ?', 'Un joey', 'Un cub', 'Un kit', 'Un pup'],
    ['Quel arbre produit des glands ?', 'Le chêne', 'Le hêtre', 'Le pin', 'Le bouleau'],
    ['Quel animal marin a huit bras ?', 'La pieuvre', 'Le calamar', 'L’étoile de mer', 'La méduse'],
    ['Quelle est la couleur du sang de la pieuvre ?', 'Bleue', 'Rouge', 'Verte', 'Transparente'],
    ['Quel oiseau ne vole pas et vit en Antarctique ?', 'Le manchot', 'Le kiwi', 'L’autruche', 'Le dodo'],
    ['Quel insecte produit du miel ?', 'L’abeille', 'La guêpe', 'Le bourdon seulement', 'La fourmi'],
  ],
  'Culture générale': [
    ['Combien y a-t-il de jours dans une année bissextile ?', '366', '365', '364', '367'],
    ['Quelle est la langue la plus parlée au monde (locuteurs natifs) ?', 'Le mandarin', 'L’anglais', 'L’espagnol', 'L’hindi'],
    ['Qui a peint la Joconde ?', 'Léonard de Vinci', 'Michel-Ange', 'Raphaël', 'Botticelli'],
    ['Quel est le plus petit nombre premier ?', '2', '1', '3', '0'],
    ['Combien y a-t-il de couleurs dans un arc-en-ciel ?', '7', '6', '8', '5'],
    ['Quelle monnaie est utilisée au Japon ?', 'Le yen', 'Le won', 'Le yuan', 'Le dollar'],
    ['Quel écrivain a créé Sherlock Holmes ?', 'Arthur Conan Doyle', 'Agatha Christie', 'Edgar Poe', 'Jules Verne'],
    ['Quelle est la capitale de l’Italie ?', 'Rome', 'Milan', 'Naples', 'Venise'],
    ['Combien de minutes dans une journée ?', '1 440', '1 200', '1 600', '2 400'],
    ['Quel fruit est traditionnellement associé à Newton ?', 'La pomme', 'La poire', 'L’orange', 'La banane'],
  ],
}

// [affirmation, vrai ?]
const VRAI_FAUX = [
  ['Les chauves-souris sont aveugles.', false], ['Un cheval peut dormir debout.', true], ['La Grande Muraille de Chine est visible à l’œil nu depuis la Lune.', false],
  ['Le miel ne périme presque jamais.', true], ['Les humains n’utilisent que 10 % de leur cerveau.', false], ['Les tomates sont botaniquement des fruits.', true],
  ['L’eau chaude gèle plus vite que l’eau froide dans certaines conditions.', true], ['Les poissons rouges ont une mémoire de 3 secondes.', false], ['Paris est située sur la Loire.', false],
  ['Le cœur d’une crevette est situé dans sa tête.', true], ['Un jour sur Vénus dure plus longtemps qu’une année sur Vénus.', true], ['Les autruches enfoncent leur tête dans le sable.', false],
  ['La foudre ne frappe jamais deux fois au même endroit.', false], ['L’Everest est la montagne la plus éloignée du centre de la Terre.', false], ['Les bananes sont des baies, au sens botanique.', true],
  ['Un nuage peut peser plusieurs centaines de tonnes.', true], ['Le Soleil est une planète.', false], ['Les requins sont des mammifères.', false],
  ['La pieuvre a trois cœurs.', true], ['Le verre est un liquide qui coule très lentement.', false], ['Il y a plus d’étoiles dans l’univers que de grains de sable sur Terre (estimation courante).', true],
  ['Le Canada possède plus de lacs que tous les autres pays réunis.', true], ['Les dauphins sont des poissons.', false], ['Napoléon était très petit pour son époque.', false],
  ['Le cerveau humain ressent la douleur.', false], ['La Lune s’éloigne lentement de la Terre.', true], ['L’or est plus léger que l’argent.', false],
  ['Les vaches ont quatre estomacs (quatre compartiments).', true], ['Le français est parlé sur cinq continents.', true], ['Le chiffre zéro a été inventé par les Romains.', false],
  ['Les papillons goûtent avec leurs pattes.', true], ['Le Nil est en Asie.', false], ['Le plus petit os du corps humain se trouve dans l’oreille.', true],
  ['Les ours polaires ont la peau noire.', true], ['Un jour terrestre dure exactement 24 heures.', false], ['Les escargots ont des dents.', true],
  ['Tokyo est la capitale de la Chine.', false], ['L’araignée est un insecte.', false], ['Les hippopotames sont herbivores.', true], ['Le Mont-Blanc est le plus haut sommet des Alpes.', true],
]

// [emoji(s), réponse, ...mauvaises réponses]
const EMOJIS = [
  ['🍕', 'Pizza', 'Tarte', 'Pain', 'Crêpe'], ['🚀', 'Fusée', 'Avion', 'Ballon', 'Satellite'], ['🐘', 'Éléphant', 'Rhinocéros', 'Hippopotame', 'Mammouth'],
  ['🌋', 'Volcan', 'Montagne', 'Geyser', 'Cratère'], ['🎸', 'Guitare', 'Violon', 'Banjo', 'Harpe'], ['🦄', 'Licorne', 'Cheval', 'Pégase', 'Dragon'],
  ['🍔', 'Hamburger', 'Sandwich', 'Kebab', 'Tacos'], ['⚽', 'Football', 'Rugby', 'Basket', 'Handball'], ['🌈', 'Arc-en-ciel', 'Aurore', 'Orage', 'Prisme'],
  ['🧊', 'Glaçon', 'Diamant', 'Verre', 'Cristal'], ['🕷️', 'Araignée', 'Scorpion', 'Fourmi', 'Mouche'], ['🏰', 'Château', 'Église', 'Palais', 'Fort'],
  ['🎃', 'Citrouille', 'Orange', 'Melon', 'Potiron géant'], ['🌵', 'Cactus', 'Aloès', 'Palmier', 'Bambou'], ['🦈', 'Requin', 'Dauphin', 'Baleine', 'Orque'],
  ['🎹', 'Piano', 'Orgue', 'Accordéon', 'Synthé'], ['🍣', 'Sushi', 'Sashimi', 'Maki', 'Tempura'], ['🛸', 'Soucoupe volante', 'Drone', 'Satellite', 'Ballon'],
  ['🐙', 'Pieuvre', 'Calamar', 'Méduse', 'Crabe'], ['🗽', 'Statue de la Liberté', 'Tour Eiffel', 'Big Ben', 'Colisée'], ['🍄', 'Champignon', 'Parapluie', 'Arbre', 'Lampe'],
  ['⌚', 'Montre', 'Horloge', 'Bracelet', 'Boussole'], ['🔥', 'Feu', 'Soleil', 'Lave', 'Bougie'], ['🐝', 'Abeille', 'Guêpe', 'Mouche', 'Bourdon'],
  ['🥐', 'Croissant', 'Brioche', 'Baguette', 'Chausson'], ['🎮', 'Manette', 'Joystick', 'Console', 'Clavier'], ['🌙', 'Lune', 'Croissant', 'Nuit', 'Étoile'],
  ['🐧', 'Manchot', 'Pingouin', 'Canard', 'Mouette'], ['🚲', 'Vélo', 'Moto', 'Trottinette', 'Tricycle'], ['🍇', 'Raisin', 'Cerise', 'Myrtille', 'Prune'],
  ['🏔️', 'Montagne', 'Volcan', 'Colline', 'Iceberg'], ['📚', 'Livres', 'Dictionnaire', 'Cahiers', 'Bibliothèque'], ['🥶', 'Froid', 'Peur', 'Surprise', 'Dégoût'],
  ['🧙', 'Magicien', 'Roi', 'Prêtre', 'Voleur'], ['🦖', 'Dinosaure', 'Dragon', 'Crocodile', 'Lézard'], ['🛌', 'Dormir', 'Rêver', 'Se reposer', 'Ronfler'],
  ['👻', 'Fantôme', 'Esprit', 'Zombie', 'Vampire'], ['🍿', 'Pop-corn', 'Chips', 'Cacahuètes', 'Maïs'], ['🚑', 'Ambulance', 'Pompier', 'Police', 'Taxi'],
  ['🪐', 'Saturne', 'Jupiter', 'Uranus', 'Neptune'], ['🎂', 'Gâteau', 'Tarte', 'Muffin', 'Brioche'], ['🐢', 'Tortue', 'Escargot', 'Crocodile', 'Lézard'],
  ['⛄', 'Bonhomme de neige', 'Fantôme', 'Pingouin', 'Sorcier'], ['🥷', 'Ninja', 'Samouraï', 'Voleur', 'Assassin'], ['🌊', 'Vague', 'Tsunami', 'Rivière', 'Tempête'],
  ['🧲', 'Aimant', 'Fer à cheval', 'Pile', 'Boussole'], ['🔭', 'Télescope', 'Jumelles', 'Microscope', 'Longue-vue'], ['🎯', 'Cible', 'Fléchette', 'Objectif', 'Bullseye'],
  ['🍫', 'Chocolat', 'Caramel', 'Nougat', 'Café'], ['🐺', 'Loup', 'Chien', 'Renard', 'Coyote'], ['💎', 'Diamant', 'Cristal', 'Émeraude', 'Rubis'],
]

// [code ISO, nom, capitale, région]
const PAYS = [
  ['FR', 'France', 'Paris', 'Europe'], ['DE', 'Allemagne', 'Berlin', 'Europe'], ['ES', 'Espagne', 'Madrid', 'Europe'], ['IT', 'Italie', 'Rome', 'Europe'],
  ['PT', 'Portugal', 'Lisbonne', 'Europe'], ['BE', 'Belgique', 'Bruxelles', 'Europe'], ['NL', 'Pays-Bas', 'Amsterdam', 'Europe'], ['CH', 'Suisse', 'Berne', 'Europe'],
  ['AT', 'Autriche', 'Vienne', 'Europe'], ['SE', 'Suède', 'Stockholm', 'Europe'], ['NO', 'Norvège', 'Oslo', 'Europe'], ['DK', 'Danemark', 'Copenhague', 'Europe'],
  ['FI', 'Finlande', 'Helsinki', 'Europe'], ['IE', 'Irlande', 'Dublin', 'Europe'], ['GB', 'Royaume-Uni', 'Londres', 'Europe'], ['PL', 'Pologne', 'Varsovie', 'Europe'],
  ['GR', 'Grèce', 'Athènes', 'Europe'], ['HU', 'Hongrie', 'Budapest', 'Europe'], ['CZ', 'Tchéquie', 'Prague', 'Europe'], ['RO', 'Roumanie', 'Bucarest', 'Europe'],
  ['UA', 'Ukraine', 'Kiev', 'Europe'], ['HR', 'Croatie', 'Zagreb', 'Europe'], ['IS', 'Islande', 'Reykjavik', 'Europe'],
  ['MA', 'Maroc', 'Rabat', 'Afrique'], ['DZ', 'Algérie', 'Alger', 'Afrique'], ['TN', 'Tunisie', 'Tunis', 'Afrique'], ['EG', 'Égypte', 'Le Caire', 'Afrique'],
  ['SN', 'Sénégal', 'Dakar', 'Afrique'], ['CI', 'Côte d’Ivoire', 'Yamoussoukro', 'Afrique'], ['NG', 'Nigeria', 'Abuja', 'Afrique'], ['KE', 'Kenya', 'Nairobi', 'Afrique'],
  ['ZA', 'Afrique du Sud', 'Pretoria', 'Afrique'], ['ET', 'Éthiopie', 'Addis-Abeba', 'Afrique'], ['GH', 'Ghana', 'Accra', 'Afrique'], ['CM', 'Cameroun', 'Yaoundé', 'Afrique'],
  ['MG', 'Madagascar', 'Antananarivo', 'Afrique'], ['CD', 'RD Congo', 'Kinshasa', 'Afrique'],
  ['CN', 'Chine', 'Pékin', 'Asie'], ['JP', 'Japon', 'Tokyo', 'Asie'], ['KR', 'Corée du Sud', 'Séoul', 'Asie'], ['IN', 'Inde', 'New Delhi', 'Asie'],
  ['TH', 'Thaïlande', 'Bangkok', 'Asie'], ['VN', 'Viêt Nam', 'Hanoï', 'Asie'], ['ID', 'Indonésie', 'Jakarta', 'Asie'], ['PH', 'Philippines', 'Manille', 'Asie'],
  ['TR', 'Turquie', 'Ankara', 'Asie'], ['SA', 'Arabie saoudite', 'Riyad', 'Asie'], ['IR', 'Iran', 'Téhéran', 'Asie'], ['PK', 'Pakistan', 'Islamabad', 'Asie'],
  ['MY', 'Malaisie', 'Kuala Lumpur', 'Asie'], ['LB', 'Liban', 'Beyrouth', 'Asie'], ['KZ', 'Kazakhstan', 'Astana', 'Asie'], ['NP', 'Népal', 'Katmandou', 'Asie'],
  ['US', 'États-Unis', 'Washington', 'Amériques'], ['CA', 'Canada', 'Ottawa', 'Amériques'], ['MX', 'Mexique', 'Mexico', 'Amériques'], ['BR', 'Brésil', 'Brasilia', 'Amériques'],
  ['AR', 'Argentine', 'Buenos Aires', 'Amériques'], ['CL', 'Chili', 'Santiago', 'Amériques'], ['CO', 'Colombie', 'Bogota', 'Amériques'], ['PE', 'Pérou', 'Lima', 'Amériques'],
  ['CU', 'Cuba', 'La Havane', 'Amériques'], ['VE', 'Venezuela', 'Caracas', 'Amériques'], ['UY', 'Uruguay', 'Montevideo', 'Amériques'], ['JM', 'Jamaïque', 'Kingston', 'Amériques'],
  ['AU', 'Australie', 'Canberra', 'Océanie'], ['NZ', 'Nouvelle-Zélande', 'Wellington', 'Océanie'], ['FJ', 'Fidji', 'Suva', 'Océanie'], ['PG', 'Papouasie-Nouvelle-Guinée', 'Port Moresby', 'Océanie'],
]

// Thèmes du pendu
const PENDU = {
  'Animaux': ['GIRAFE', 'CROCODILE', 'ECUREUIL', 'PINGOUIN', 'HIPPOPOTAME', 'KANGOUROU', 'PAPILLON', 'ESCARGOT', 'DAUPHIN', 'RHINOCEROS', 'CHAMEAU', 'FLAMANT', 'HERISSON', 'LIBELLULE', 'TORTUE', 'PERROQUET', 'CASTOR', 'LEOPARD', 'MOUETTE', 'CALAMAR'],
  'Pays': ['FRANCE', 'ALLEMAGNE', 'PORTUGAL', 'BRESIL', 'ARGENTINE', 'JAPON', 'AUSTRALIE', 'CANADA', 'MAROC', 'SENEGAL', 'ISLANDE', 'NORVEGE', 'TURQUIE', 'MEXIQUE', 'THAILANDE', 'IRLANDE', 'COLOMBIE', 'MADAGASCAR', 'EGYPTE', 'SUISSE'],
  'Métiers': ['BOULANGER', 'PLOMBIER', 'ELECTRICIEN', 'INFIRMIER', 'POMPIER', 'ARCHITECTE', 'JOURNALISTE', 'PHOTOGRAPHE', 'MENUISIER', 'PILOTE', 'CUISINIER', 'DENTISTE', 'AVOCAT', 'JARDINIER', 'COIFFEUR', 'ASTRONAUTE', 'FACTEUR', 'MAGICIEN', 'DETECTIVE', 'SCULPTEUR'],
  'Nourriture': ['CROISSANT', 'SPAGHETTI', 'CHOCOLAT', 'FRAMBOISE', 'HAMBURGER', 'RATATOUILLE', 'MILKSHAKE', 'BAGUETTE', 'CAMEMBERT', 'ARTICHAUT', 'PAMPLEMOUSSE', 'CLEMENTINE', 'FONDUE', 'MACARON', 'TIRAMISU', 'GUACAMOLE', 'BROCOLI', 'PANCAKE', 'RACLETTE', 'CHAMPIGNON'],
  'Jeux vidéo': ['MINECRAFT', 'FORTNITE', 'POKEMON', 'ZELDA', 'TETRIS', 'ROBLOX', 'OVERWATCH', 'SKYRIM', 'FIFA', 'PACMAN', 'SONIC', 'DOOM', 'TERRARIA', 'CELESTE', 'HALO', 'DIABLO', 'PORTAL', 'RAYMAN', 'STARDEW', 'VALORANT'],
  'Sports': ['FOOTBALL', 'BASKETBALL', 'NATATION', 'ESCRIME', 'BADMINTON', 'VOLLEYBALL', 'GYMNASTIQUE', 'EQUITATION', 'HANDBALL', 'PATINAGE', 'ESCALADE', 'CYCLISME', 'SURF', 'HALTEROPHILIE', 'TRIATHLON', 'PETANQUE', 'BOXE', 'AVIRON', 'SNOWBOARD', 'MARATHON'],
}

// Mots pour les anagrammes (faciles → difficiles)
const ANAGRAMMES = {
  facile: ['CHAT', 'CHIEN', 'PLAGE', 'TABLE', 'LIVRE', 'MAISON', 'JARDIN', 'POMME', 'SOLEIL', 'NUAGE', 'FLEUR', 'ROUTE', 'ECOLE', 'VOITURE', 'BATEAU', 'LUNE', 'ARBRE', 'CLEF', 'PAIN', 'TRAIN'],
  moyen: ['MONTAGNE', 'ORDINATEUR', 'CHOCOLAT', 'BIBLIOTHEQUE', 'ELEPHANT', 'PAPILLON', 'AVENTURE', 'HORLOGE', 'GUITARE', 'TELEPHONE', 'PARAPLUIE', 'CHAMPION', 'MUSICIEN', 'LUMIERE', 'TRESOR', 'VOYAGEUR', 'DRAGON', 'COULEUR', 'PLANETE', 'CHATEAU'],
  difficile: ['EXTRAORDINAIRE', 'MYSTERIEUX', 'ARCHIPEL', 'PHILOSOPHE', 'ASTRONOMIE', 'RHINOCEROS', 'ENCYCLOPEDIE', 'HELICOPTERE', 'LABYRINTHE', 'CHRYSANTHEME', 'ELECTRICITE', 'SYMPHONIE', 'PARALLELEPIPEDE', 'METAMORPHOSE', 'ACROBATIE'],
}

// Phrases pour la course de frappe
const PHRASES = [
  'Le renard brun saute par-dessus le chien paresseux.', 'Qui court deux lièvres à la fois n’en prend aucun.', 'Les petits ruisseaux font les grandes rivières.',
  'Demain, dès l’aube, je partirai pour la montagne.', 'Un bon café le matin vaut mieux que mille promesses.', 'La nuit porte conseil, mais le café aussi.',
  'Aujourd’hui il fait beau, allons jouer dehors avec nos amis.', 'Il faut battre le fer quand il est chaud.', 'Petit à petit, l’oiseau fait son nid.',
  'Mon voisin joue de la guitare tous les soirs après dîner.', 'Les bons comptes font les bons amis, dit-on souvent.', 'Un voyage de mille lieues commence par un pas.',
  'Cette application de messagerie permet de discuter en direct.', 'Quand le chat n’est pas là, les souris dansent.', 'Rien ne sert de courir, il faut partir à point.',
  'Vingt fois sur le métier remettez votre ouvrage.', 'Le vent se lève, il faut tenter de vivre.', 'Aide-toi, le ciel t’aidera, répète la sagesse populaire.',
]

module.exports = { CULTURE, VRAI_FAUX, EMOJIS, PAYS, PENDU, ANAGRAMMES, PHRASES }
