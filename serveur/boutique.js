// Boutique « massive » : le catalogue (plus de 550 objets) est généré ici, à partir de familles de styles
// (néon, flux, glitch, orbite…) combinées à des palettes de couleurs. Le serveur envoie aussi la feuille de
// style correspondante (/api/cosmetics.css) : les applis n'ont donc rien à dupliquer.
'use strict'
const crypto = require('crypto')

// ---------- Palettes : [clé, nom, couleur 1, couleur 2, couleur 3 (reflet)] ----------
const PALETTES = [
  ['cyan', 'Cyan', '#00e5ff', '#2979ff', '#d6fbff'],
  ['magenta', 'Magenta', '#ff2bd6', '#7c4dff', '#ffd0f7'],
  ['lime', 'Lime', '#b6ff00', '#00e676', '#f6ffd1'],
  ['or', 'Or', '#ffd54a', '#ff9100', '#fff7d6'],
  ['rubis', 'Rubis', '#ff1744', '#ff6e40', '#ffd0d8'],
  ['saphir', 'Saphir', '#2979ff', '#00b0ff', '#d4e6ff'],
  ['emeraude', 'Émeraude', '#00e676', '#00bfa5', '#d0ffe9'],
  ['amethyste', 'Améthyste', '#b388ff', '#7c4dff', '#efe5ff'],
  ['crepuscule', 'Crépuscule', '#ff8a65', '#ff4081', '#ffe1d6'],
  ['glace', 'Glace', '#bfeaff', '#4fc3f7', '#ffffff'],
  ['toxique', 'Toxique', '#c6ff00', '#00e5ff', '#f3ffc2'],
  ['rose', 'Rose', '#ff80ab', '#f50057', '#ffdbe7'],
  ['aqua', 'Aqua', '#64ffda', '#18ffff', '#e0fff8'],
  ['lave', 'Lave', '#ff5722', '#ffc107', '#ffe1d3'],
  ['minuit', 'Minuit', '#5c6bff', '#8c9eff', '#e3e7ff'],
  ['argent', 'Argent', '#e9eef5', '#8f9bb0', '#ffffff'],
  ['sang', 'Sang', '#c62828', '#ff1744', '#ffc4c4'],
  ['menthe', 'Menthe', '#a7ffeb', '#69f0ae', '#effffb'],
  ['peche', 'Pêche', '#ffab91', '#ffcc80', '#fff2ea'],
  ['violet', 'Violet', '#aa00ff', '#d500f9', '#f6d0ff'],
  ['ocean', 'Océan', '#00acc1', '#0277bd', '#c9f3fa'],
  ['foret', 'Forêt', '#2e9e46', '#8bd96b', '#d9f5cf'],
  ['bonbon', 'Bonbon', '#ff4081', '#40c4ff', '#ffe3f0'],
  ['galaxie', 'Galaxie', '#7c4dff', '#ff4081', '#40c4ff'],
  ['aurore', 'Aurore', '#00e676', '#00b0ff', '#d500f9'],
]
const PAL = Object.fromEntries(PALETTES.map((p) => [p[0], { key: p[0], name: p[1], c1: p[2], c2: p[3], c3: p[4] }]))

// Raretés : servent de filtre et de couleur d'étiquette
const rarityOf = (price) => (price >= 1200 ? 'legendary' : price >= 600 ? 'epic' : price >= 350 ? 'rare' : 'common')

// ---------- Fabrique de règles CSS ----------
const RESET_SOLID = 'background:none !important;-webkit-background-clip:border-box !important;background-clip:border-box !important;-webkit-text-fill-color:currentColor !important;'
const gradText = (img, size, anim) =>
  `background-image:${img} !important;background-size:${size} !important;background-repeat:repeat !important;-webkit-background-clip:text !important;background-clip:text !important;color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;${anim ? `animation:${anim} !important;` : ''}`

// ---------- 1. EFFETS DE PSEUDO (et styles d'écriture) ----------
// css : règles appliquées à l'élément du pseudo ; extra : règles supplémentaires déjà complètes (::after…)
const NAME_STYLES = [
  { key: 'neon', label: 'Néon', emoji: '💡', price: 250,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-weight:800 !important;text-shadow:0 0 3px var(--c3),0 0 8px var(--c1),0 0 18px var(--c1),0 0 34px var(--c2) !important;` },
  { key: 'flicker', label: 'Néon grésillant', emoji: '⚡', price: 380,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-weight:800 !important;text-shadow:0 0 3px var(--c3),0 0 8px var(--c1),0 0 20px var(--c1),0 0 38px var(--c2) !important;animation:czFlick 3.4s linear infinite !important;` },
  { key: 'grad', label: 'Dégradé', emoji: '🎨', price: 200,
    css: () => gradText('linear-gradient(90deg,var(--c1),var(--c2))', '100% 100%', '') },
  { key: 'flow', label: 'Flux', emoji: '🌊', price: 320,
    css: () => gradText('linear-gradient(90deg,var(--c1),var(--c2),var(--c3),var(--c1))', '300% 100%', 'czSlide3 5s linear infinite') },
  { key: 'shimmer', label: 'Éclat', emoji: '✨', price: 360,
    css: () => gradText('linear-gradient(110deg,var(--c1) 0%,var(--c1) 38%,var(--c3) 50%,var(--c1) 62%,var(--c1) 100%)', '260% 100%', 'czSheen 2.6s ease-in-out infinite') + 'filter:drop-shadow(0 0 5px var(--c2));' },
  { key: 'breath', label: 'Souffle', emoji: '💓', price: 300,
    css: () => `${RESET_SOLID}color:var(--c1) !important;font-weight:800 !important;animation:czBreath 2.4s ease-in-out infinite !important;` },
  { key: 'glitch', label: 'Glitch', emoji: '📺', price: 480,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-weight:800 !important;position:relative;animation:czGlitch 1.8s steps(1,end) infinite !important;` },
  { key: 'fire', label: 'Flammes', emoji: '🔥', price: 520,
    css: () => gradText('linear-gradient(0deg,var(--c1) 0%,var(--c2) 55%,var(--c3) 100%)', '100% 220%', 'czFireBg 1.6s ease-in-out infinite') + 'filter:drop-shadow(0 -1px 5px var(--c1));' },
  { key: 'frost', label: 'Givre', emoji: '❄️', price: 420,
    css: () => gradText('linear-gradient(115deg,var(--c3) 0%,var(--c2) 30%,var(--c3) 50%,var(--c1) 75%,var(--c3) 100%)', '240% 100%', 'czSheen 4s ease-in-out infinite') + 'filter:drop-shadow(0 0 4px var(--c2));' },
  { key: 'outline', label: 'Contour', emoji: '⭕', price: 300,
    css: () => `${RESET_SOLID}color:transparent !important;-webkit-text-fill-color:transparent !important;-webkit-text-stroke:1px var(--c1) !important;font-weight:800 !important;filter:drop-shadow(0 0 5px var(--c1));` },
  { key: 'retro', label: 'Rétro 3D', emoji: '🕹️', price: 340,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-weight:900 !important;letter-spacing:.5px !important;text-shadow:1px 1px 0 var(--c1),2px 2px 0 var(--c1),3px 3px 0 var(--c2),4px 4px 0 var(--c2),5px 5px 6px #0009 !important;` },
  { key: 'bob', label: 'Flottant', emoji: '🎈', price: 460,
    css: () => gradText('linear-gradient(90deg,var(--c1),var(--c2),var(--c1))', '200% 100%', 'czSlide2 4s linear infinite, czBob 2.2s ease-in-out infinite') + 'position:relative;' },
  { key: 'holo', label: 'Hologramme', emoji: '🔮', price: 1300,
    css: () => gradText('linear-gradient(100deg,var(--c1),var(--c3),var(--c2),var(--c3),var(--c1))', '300% 100%', 'czSlide3 2.4s linear infinite, czHue 7s linear infinite') + 'filter:drop-shadow(0 0 6px var(--c1));' },
  { key: 'volt', label: 'Électrique', emoji: '🌩️', price: 1250,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-weight:800 !important;position:relative;animation:czVolt 1.1s steps(1,end) infinite !important;` },
  { key: 'royal', label: 'Royal', emoji: '👑', price: 1500, font: 'italic 800 1.05em Georgia,"Palatino Linotype",serif',
    css: () => gradText('linear-gradient(100deg,var(--c1),var(--c3),var(--c2),var(--c1))', '300% 100%', 'czSlide3 6s linear infinite') + 'font-family:Georgia,"Palatino Linotype","Book Antiqua",serif !important;font-style:italic !important;font-weight:800 !important;letter-spacing:.6px !important;filter:drop-shadow(0 0 4px var(--c2));' },
  { key: 'cyber', label: 'Cyber', emoji: '🤖', price: 460,
    css: () => `${RESET_SOLID}color:var(--c1) !important;font-family:ui-monospace,Consolas,Menlo,monospace !important;font-weight:800 !important;text-transform:uppercase !important;letter-spacing:2px !important;text-shadow:0 0 6px var(--c1),0 0 14px var(--c2) !important;border-bottom:1px solid var(--c2);` },
  { key: 'bubble', label: 'Bulle', emoji: '🫧', price: 360,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-family:"Trebuchet MS","Arial Rounded MT Bold",sans-serif !important;font-weight:900 !important;-webkit-text-stroke:3px var(--c2) !important;paint-order:stroke fill !important;text-shadow:0 2px 0 var(--c1) !important;` },
  { key: 'chrome', label: 'Chromé', emoji: '🪞', price: 520,
    css: () => gradText('linear-gradient(180deg,var(--c3) 0%,var(--c1) 42%,#11131a 52%,var(--c2) 62%,var(--c3) 100%)', '100% 100%', '') + 'font-weight:900 !important;filter:drop-shadow(0 1px 1px #000a);' },
  { key: 'script', label: 'Calligraphie', emoji: '🖋️', price: 400,
    css: () => gradText('linear-gradient(90deg,var(--c1),var(--c2))', '100% 100%', '') + 'font-family:"Segoe Script","Brush Script MT","Bradley Hand",cursive !important;font-weight:700 !important;font-size:1.1em !important;' },
  { key: 'gothic', label: 'Gothique', emoji: '🦇', price: 450,
    css: () => `${RESET_SOLID}color:var(--c3) !important;font-family:"Old English Text MT","UnifrakturCook",Papyrus,fantasy,serif !important;font-weight:700 !important;letter-spacing:1px !important;text-shadow:0 0 8px var(--c1),0 0 18px var(--c2) !important;` },
  { key: 'marquee', label: 'Affiche', emoji: '🎬', price: 380,
    css: () => gradText('linear-gradient(90deg,var(--c1),var(--c2))', '100% 100%', '') + 'font-family:Impact,"Arial Black",sans-serif !important;font-weight:400 !important;text-transform:uppercase !important;letter-spacing:1.5px !important;' },
  { key: 'typewriter', label: 'Machine', emoji: '⌨️', price: 330,
    css: () => `${RESET_SOLID}color:var(--c1) !important;font-family:"Courier New",Courier,monospace !important;font-weight:700 !important;letter-spacing:1px !important;text-shadow:0 0 6px var(--c2) !important;`,
    extra: (S) => `${S}::after{content:"▍";margin-left:1px;color:var(--c3);-webkit-text-fill-color:var(--c3);animation:czBlink 1s steps(1,end) infinite;}` },
]

// ---------- 2. CADRES D'AVATAR (animations fluides) ----------
// Les cadres dessinent sur l'image (box-shadow) et/ou sur ::before / ::after de l'avatar (anneaux qui tournent).
const RING_MASK = (px) => `-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - ${px}px),#000 calc(100% - ${px - 1}px));mask:radial-gradient(farthest-side,transparent calc(100% - ${px}px),#000 calc(100% - ${px - 1}px));`
const FRAME_STYLES = [
  { key: 'ring', label: 'Anneau', emoji: '⭕', price: 200,
    img: () => 'box-shadow:0 0 0 3px var(--c1),0 0 12px 1px var(--c1) !important;' },
  { key: 'duo', label: 'Double anneau', emoji: '🔵', price: 260,
    img: () => 'box-shadow:0 0 0 2px var(--c1),0 0 0 5px var(--c2),0 0 14px 4px var(--c2) !important;' },
  { key: 'breathe', label: 'Respiration', emoji: '🫁', price: 320,
    img: () => 'animation:czRingB 2.6s ease-in-out infinite !important;' },
  { key: 'spin', label: 'Anneau tournant', emoji: '🌀', price: 460,
    img: () => '', before: () => `inset:-5px;background:conic-gradient(var(--c1),var(--c2),var(--c3),var(--c1));${RING_MASK(4)}animation:czRot 3s linear infinite;` },
  { key: 'dash', label: 'Pointillés', emoji: '⚙️', price: 400,
    img: () => 'box-shadow:0 0 0 2px #0008 !important;', before: () => `inset:-6px;background:repeating-conic-gradient(var(--c1) 0 11deg,transparent 11deg 22deg);${RING_MASK(3)}animation:czRot 9s linear infinite;` },
  { key: 'orbit', label: 'Orbite', emoji: '🪐', price: 1200,
    img: () => 'box-shadow:0 0 0 2px var(--c2),0 0 12px var(--c2) !important;', before: () => 'inset:-7px;background:radial-gradient(circle at 50% 3px,var(--c3) 0 2.4px,var(--c1) 3px,transparent 7px);animation:czRot 2.4s linear infinite;' },
  { key: 'aura', label: 'Aura', emoji: '🌟', price: 520,
    img: () => 'animation:czAura 3.2s ease-in-out infinite !important;' },
  { key: 'electric', label: 'Électrique', emoji: '⚡', price: 520,
    img: () => 'animation:czJit .9s steps(1,end) infinite !important;' },
  { key: 'prism', label: 'Prisme', emoji: '🔺', price: 1300,
    img: () => '', before: () => `inset:-6px;background:conic-gradient(var(--c1),var(--c2),var(--c3),var(--c2),var(--c1));${RING_MASK(5)}animation:czRot 6s linear infinite,czHue 4s linear infinite;filter:drop-shadow(0 0 5px var(--c1));` },
  { key: 'wave', label: 'Onde de choc', emoji: '📡', price: 620,
    img: () => 'box-shadow:0 0 0 3px var(--c1) !important;', after: () => 'inset:-3px;border:2px solid var(--c2);animation:czWave 2.2s ease-out infinite;' },
]

// ---------- 3. EFFETS DE BANNIÈRE (dynamiques) ----------
const mix = (v, p, base = 'transparent') => `color-mix(in srgb,var(${v}) ${p}%,${base})`
// img : image(s) de fond ; size : taille ; color : couleur de fond ; anim : animation ; filter : animation de luminosité…
// NB : jamais de `background` raccourci en !important, sinon l'animation de background-position serait ignorée.
const BANNER_STYLES = [
  { key: 'flow', label: 'Flux', emoji: '🌊', price: 300,
    img: 'linear-gradient(100deg,var(--c1),var(--c2),var(--c3),var(--c1))', size: '300% 100%', anim: 'czSlide3 9s linear infinite' },
  { key: 'aurora', label: 'Aurore', emoji: '🌌', price: 460, color: '#060914', size: '220% 220%', anim: 'czDrift 11s ease-in-out infinite alternate',
    img: `radial-gradient(60% 90% at 20% 30%,${mix('--c1', 75)},transparent 62%),radial-gradient(55% 80% at 80% 40%,${mix('--c2', 75)},transparent 62%),radial-gradient(70% 90% at 50% 110%,${mix('--c3', 60)},transparent 62%)` },
  { key: 'stars', label: 'Ciel étoilé', emoji: '✨', price: 400, size: '160px 110px,160px 110px,160px 110px,160px 110px,160px 110px,160px 110px,160px 110px,160px 110px,100% 100%', anim: 'czStars 14s linear infinite',
    img: `radial-gradient(1.6px 1.6px at 20px 30px,#fff,transparent),radial-gradient(1px 1px at 70px 72px,#fff,transparent),radial-gradient(2.2px 2.2px at 130px 26px,var(--c3),transparent),radial-gradient(1.2px 1.2px at 104px 92px,#fff,transparent),radial-gradient(1.4px 1.4px at 46px 100px,var(--c3),transparent),radial-gradient(1px 1px at 148px 64px,#fff,transparent),radial-gradient(1.8px 1.8px at 88px 14px,#fff,transparent),radial-gradient(1px 1px at 12px 78px,var(--c3),transparent),linear-gradient(160deg,${mix('--c1', 38, '#05060f')},#05060f 85%)` },
  { key: 'stripes', label: 'Rayures', emoji: '🚧', price: 300, color: mix('--c2', 32, '#080a12'), size: '44px 44px', anim: 'czBarber 3s linear infinite',
    img: `linear-gradient(45deg,${mix('--c1', 45, '#080a12')} 25%,transparent 25%,transparent 50%,${mix('--c1', 45, '#080a12')} 50%,${mix('--c1', 45, '#080a12')} 75%,transparent 75%)` },
  { key: 'mesh', label: 'Maillage', emoji: '🕸️', price: 1200, color: '#0a0c18', size: '150% 150%', anim: 'czMesh 9s ease-in-out infinite alternate',
    img: 'radial-gradient(circle at 20% 30%,var(--c1),transparent 45%),radial-gradient(circle at 80% 20%,var(--c2),transparent 45%),radial-gradient(circle at 55% 95%,var(--c3),transparent 50%)' },
  { key: 'pulse', label: 'Pulsation', emoji: '💗', price: 360, size: '100% 100%', anim: 'czBright 3.2s ease-in-out infinite',
    img: 'radial-gradient(circle at 50% 50%,var(--c3) 0,var(--c1) 22%,var(--c2) 52%,#05060f 100%)' },
  { key: 'grid', label: 'Grille néon', emoji: '🔳', price: 460, size: '26px 26px,26px 26px,100% 100%', anim: 'czGrid 2.6s linear infinite',
    img: `linear-gradient(${mix('--c1', 70)} 1px,transparent 1px),linear-gradient(90deg,${mix('--c1', 70)} 1px,transparent 1px),linear-gradient(180deg,#05060f,${mix('--c2', 42, '#05060f')})` },
  { key: 'glitter', label: 'Paillettes', emoji: '🎇', price: 520, size: '140px 120px,140px 120px,140px 120px,140px 120px,100% 100%', anim: 'czGlitter 7s linear infinite',
    img: 'radial-gradient(2px 2px at 22px 28px,#fff,transparent),radial-gradient(1.5px 1.5px at 78px 60px,var(--c3),transparent),radial-gradient(2px 2px at 120px 20px,#fff,transparent),radial-gradient(1.5px 1.5px at 52px 96px,var(--c3),transparent),linear-gradient(120deg,var(--c1),var(--c2))' },
  { key: 'ripple', label: 'Ondulations', emoji: '🌀', price: 1200, size: '180% 180%', anim: 'czRipple 6s ease-in-out infinite alternate',
    img: `repeating-radial-gradient(circle at 30% 140%,${mix('--c1', 55, '#06070e')} 0 12px,${mix('--c2', 55, '#06070e')} 12px 24px)` },
]
const bannerRule = (f) =>
  `background-image:${f.img} !important;background-size:${f.size} !important;background-repeat:repeat !important;` +
  (f.color ? `background-color:${f.color} !important;` : '') + `animation:${f.anim};`

// ---------- 4. TITRES (texte + rareté) ----------
const TITLES = {
  common: ['Débutant', 'Nouveau', 'Curieux', 'Passant', 'Voyageur', 'Apprenti', 'Rookie', 'Pixel', 'Joueur', 'Matinal', 'Café addict', 'Pizza lover', 'Chill', 'Zen', 'Sympa', 'Bavard', 'Lecteur', 'Rêveur', 'Casque vissé', 'Fan de combos', 'Roi du canapé', 'AFK', 'Noob assumé', 'Lag humain', 'Mode éco', 'Collectionneur', 'Fouineur', 'Nuit blanche', 'Marmotte', 'Speedrunner du dimanche'],
  rare: ['Aventurier', 'Stratège', 'Tacticien', 'Sniper', 'Rusé', 'Intrépide', 'Chasseur', 'Éclaireur', 'Alchimiste', 'Mage', 'Gardien', 'Ranger', 'Pilote', 'Hacker', 'Détective', 'Maître du clutch', 'Cerveau', 'Support de choc', 'Tryhardeur', 'Noctambule', 'Vétéran', 'Aigle', 'Loup solitaire', 'Samouraï', 'Ninja', 'Viking', 'Pirate', 'Robot', 'Champion', 'Pro Player'],
  epic: ['Légende vivante', 'Seigneur de guerre', 'Archimage', 'Dompteur de dragons', 'Maître des ombres', 'Faucheur', 'Phénix', 'Titan', 'Berserker', 'Oracle', 'Chevalier noir', 'Roi du clutch', 'Reine du clutch', 'Empereur', 'Impératrice', 'Assassin', 'Paladin', 'Nécromancien', 'Gladiateur', 'Sentinelle', 'Prédateur', 'Tempête', 'Invocateur', 'Cyber-samouraï', 'Boss final', 'Gardien du temps', 'Chasseur de primes', 'Maître du jeu'],
  legendary: ['Immortel', 'Élu des dieux', 'Dieu du vocal', 'Souverain', 'Divinité', 'Astre', 'Mythe', 'Archange', 'Roi des rois', 'Conquérant', 'Ascendant', 'Transcendant', 'Infini', 'Éternel', 'Alpha', 'Oméga', 'Étoile filante', 'Supernova', 'Maître des mondes', 'Légende absolue', 'Premier de tous', 'Flamme sacrée'],
  mythic: ['Dieu du serveur', 'Créateur de mondes', 'L’Unique', 'Roi du chaos', 'Reine du chaos', 'Seigneur du vide', 'Gardien de l’infini', 'Dernier de son nom', 'Au-delà du réel', 'Main du Fondateur'],
}
const TITLE_PRICE = { common: 150, rare: 400, epic: 900, legendary: 2500, mythic: 6000 }
const TITLE_EMOJI = {
  common: ['🔹', '🌱', '☕', '🎮', '💤', '🍕'],
  rare: ['🗡️', '🏹', '🧪', '🎯', '🦅', '🥷'],
  epic: ['🔥', '🐉', '🌑', '⚔️', '🛡️', '🌪️'],
  legendary: ['🌟', '☄️', '🔱', '🪽', '💫'],
  mythic: ['👁️', '🌌', '🕳️', '♾️'],
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

// ---------- 4. EFFETS DE PROFIL (particules sur la carte de profil) ----------
// Calque `.pfx` posé par-dessus la carte : uniquement du CSS (aucune image).
const PROFILE_FX = [
  { key: 'etincelles', label: 'Étincelles', emoji: '✨', price: 450,
    css: () => `background-image:radial-gradient(circle at 12% 22%,var(--c3) 0 1.5px,transparent 3px),radial-gradient(circle at 78% 14%,var(--c1) 0 2px,transparent 3.5px),radial-gradient(circle at 44% 62%,var(--c3) 0 1.5px,transparent 3px),radial-gradient(circle at 90% 70%,var(--c2) 0 2px,transparent 3.5px),radial-gradient(circle at 26% 86%,var(--c1) 0 1.5px,transparent 3px),radial-gradient(circle at 62% 38%,var(--c2) 0 1.5px,transparent 3px);animation:pfxTwinkle 2.2s ease-in-out infinite alternate;` },
  { key: 'neige', label: 'Neige', emoji: '❄️', price: 500,
    css: () => `background-image:radial-gradient(circle,var(--c3) 0 2px,transparent 3px),radial-gradient(circle,var(--c1) 0 1.5px,transparent 2.5px),radial-gradient(circle,var(--c3) 0 1px,transparent 2px);background-size:90px 90px,140px 140px,60px 60px;background-position:0 0,40px 20px,10px 30px;animation:pfxFall 9s linear infinite;` },
  { key: 'coeurs', label: 'Cœurs flottants', emoji: '💗', price: 600,
    css: () => ``, extra: (S) => `${S}::before,${S}::after{content:"♥  ♥   ♥  ♥";position:absolute;left:4%;right:4%;bottom:-24px;font-size:17px;letter-spacing:12px;white-space:nowrap;color:var(--c1);opacity:0;animation:pfxRise 5.5s ease-in infinite}${S}::after{content:"♥   ♥  ♥";left:14%;font-size:12px;color:var(--c2);animation-delay:2.6s;animation-duration:6.5s}` },
  { key: 'lucioles', label: 'Lucioles', emoji: '🪲', price: 650,
    css: () => `background-image:radial-gradient(circle,var(--c3) 0 1.5px,var(--c1) 3px,transparent 7px),radial-gradient(circle,var(--c3) 0 1px,var(--c2) 2.5px,transparent 6px);background-size:110px 110px,170px 170px;background-position:0 0,50px 40px;animation:pfxDrift 7s ease-in-out infinite alternate;` },
  { key: 'pluie', label: 'Pluie', emoji: '🌧️', price: 400,
    css: () => `background-image:radial-gradient(ellipse 1.2px 9px at 30% 40%,var(--c1),transparent),radial-gradient(ellipse 1px 7px at 70% 60%,var(--c3),transparent);background-size:46px 58px,71px 83px;animation:pfxRain .7s linear infinite;` },
  { key: 'confettis', label: 'Confettis', emoji: '🎊', price: 700,
    css: () => `background-image:radial-gradient(circle,var(--c1) 0 2.5px,transparent 3.5px),radial-gradient(circle,var(--c2) 0 2px,transparent 3px),radial-gradient(circle,var(--c3) 0 2.5px,transparent 3.5px);background-size:80px 80px,110px 110px,130px 130px;background-position:0 0,35px 15px,60px 50px;animation:pfxFall 6s linear infinite;` },
  { key: 'bulles', label: 'Bulles', emoji: '🫧', price: 550,
    css: () => `background-image:radial-gradient(circle,transparent 5px,var(--c3) 5.5px 6.5px,transparent 7px),radial-gradient(circle,transparent 3px,var(--c1) 3.5px 4.5px,transparent 5px);background-size:100px 100px,70px 70px;background-position:0 0,30px 25px;animation:pfxBubbles 8s linear infinite;` },
  { key: 'eclairs', label: 'Éclairs', emoji: '⚡', price: 900,
    css: () => `background:radial-gradient(circle at 30% 0%,var(--c3),transparent 55%),radial-gradient(circle at 85% 10%,var(--c1),transparent 50%);opacity:0;animation:pfxFlash 5s linear infinite;` },
  { key: 'aurore', label: 'Aurore', emoji: '🌌', price: 1100,
    css: () => `background-image:linear-gradient(115deg,transparent 5%,var(--c1) 30%,var(--c2) 55%,transparent 80%);background-size:300% 100%;opacity:.35;mix-blend-mode:screen;animation:pfxAurora 9s ease-in-out infinite alternate;` },
]
const PFX_KEYFRAMES = `
@keyframes pfxTwinkle{from{opacity:.25}to{opacity:1}}
@keyframes pfxFall{from{background-position:0 0,40px 20px,10px 30px}to{background-position:20px 90px,60px 160px,25px 90px}}
@keyframes pfxRain{from{background-position:0 0,20px 0}to{background-position:-6px 58px,14px 83px}}
@keyframes pfxBubbles{from{background-position:0 100px,30px 95px}to{background-position:14px 0,20px 25px}}
@keyframes pfxRise{0%{transform:translateY(0);opacity:0}15%{opacity:.9}100%{transform:translateY(-150px);opacity:0}}
@keyframes pfxDrift{from{background-position:0 0,50px 40px;opacity:.5}to{background-position:30px -25px,10px 70px;opacity:1}}
@keyframes pfxFlash{0%,86%,100%{opacity:0}88%{opacity:.85}90%{opacity:.1}92%{opacity:.95}96%{opacity:0}}
@keyframes pfxAurora{from{background-position:0 0}to{background-position:100% 0}}
`

// ---------- 5. OBJETS DE SAISON (achetables seulement pendant la fenêtre, conservés ensuite) ----------
const SEASON_PALETTES = [
  ['citrouille', 'Citrouille', '#ff7a00', '#7c3aed', '#ffe0b3'], ['spectre', 'Spectre', '#9be15d', '#6b21a8', '#eaffd0'],
  ['noel', 'Noël', '#e53935', '#2e7d32', '#fff3c4'], ['neige', 'Neige', '#d8efff', '#7fc4f5', '#ffffff'],
  ['cupidon', 'Cupidon', '#ff4d8d', '#ff8fb7', '#ffe3ee'], ['passion', 'Passion', '#d50032', '#ff5c8a', '#ffd1dc'],
  ['sakura', 'Sakura', '#ffb7d5', '#f06292', '#fff0f6'], ['prairie', 'Prairie', '#8bc34a', '#fdd835', '#f4ffd9'],
  ['soleil', 'Soleil', '#ffca28', '#ff7043', '#fff8d6'], ['lagon', 'Lagon', '#00e5ff', '#1de9b6', '#dffffa'],
]
for (const x of SEASON_PALETTES) PAL[x[0]] = { key: x[0], name: x[1], c1: x[2], c2: x[3], c3: x[4] }
// from / to = [mois, jour] ; une saison peut enjamber le Nouvel An
const SEASONS = [
  { key: 'halloween', label: 'Halloween', emoji: '🎃', from: [10, 15], to: [11, 2], pals: ['citrouille', 'spectre'], titles: ['Chasseur de citrouilles', 'Esprit frappeur'] },
  { key: 'noel', label: 'Noël', emoji: '🎄', from: [12, 1], to: [1, 6], pals: ['noel', 'neige'], titles: ['Lutin farceur', 'Père Noël en chef'] },
  { key: 'valentin', label: 'Saint-Valentin', emoji: '💘', from: [2, 7], to: [2, 15], pals: ['cupidon', 'passion'], titles: ['Cœur à prendre', 'Roméo des salons'] },
  { key: 'printemps', label: 'Printemps', emoji: '🌸', from: [3, 20], to: [4, 20], pals: ['sakura', 'prairie'], titles: ['Fleur de cerisier', 'Jardinier du chat'] },
  { key: 'ete', label: 'Été', emoji: '☀️', from: [6, 21], to: [9, 1], pals: ['soleil', 'lagon'], titles: ['Roi de la plage', 'Sauveteur de salon'] },
]
const seasonRange = (sea, now = new Date()) => {
  const y = now.getFullYear()
  const mk = (yy) => ({ a: new Date(yy, sea.from[0] - 1, sea.from[1]), b: new Date(yy, sea.to[0] - 1, sea.to[1] + 1) })
  let r = mk(y)
  if (sea.to[0] < sea.from[0]) { // enjambe le Nouvel An
    r = now.getMonth() + 1 <= sea.to[0] ? { a: new Date(y - 1, sea.from[0] - 1, sea.from[1]), b: new Date(y, sea.to[0] - 1, sea.to[1] + 1) } : { a: new Date(y, sea.from[0] - 1, sea.from[1]), b: new Date(y + 1, sea.to[0] - 1, sea.to[1] + 1) }
  }
  return r
}
const seasonActive = (key, now = new Date()) => {
  const sea = SEASONS.find((x) => x.key === key)
  if (!sea) return false
  const r = seasonRange(sea, now)
  return now >= r.a && now < r.b
}
function buildSeasonal() {
  const items = []
  SEASONS.forEach((sea, si) => {
    sea.pals.forEach((pal, pi) => {
      const p = PAL[pal]
      const mk = (slot, prefix, fam, idx) => {
        const price = Math.round((fam.price * 1.25) / 10) * 10
        items.push({ id: `${prefix}_${fam.key}_${pal}`, slot, name: `${fam.label} ${p.name}`, emoji: fam.emoji, price, fam: fam.key, famLabel: fam.label, rarity: rarityOf(price), gen: true, pal, season: sea.key })
      }
      for (let k = 0; k < 2; k++) mk('name_fx', 'nx', NAME_STYLES[(si * 3 + pi * 2 + k) % NAME_STYLES.length])
      for (let k = 0; k < 2; k++) mk('frame', 'fr', FRAME_STYLES[(si * 3 + pi * 2 + k + 1) % FRAME_STYLES.length])
      mk('banner_fx', 'bn', BANNER_STYLES[(si * 2 + pi) % BANNER_STYLES.length])
      mk('profile_fx', 'pf', PROFILE_FX[(si * 2 + pi + 1) % PROFILE_FX.length])
    })
    sea.titles.forEach((t) => items.push({ id: 'tt_' + slug(t), slot: 'title', name: `Titre « ${t} »`, emoji: sea.emoji, price: 800, value: t, fam: 'epic', famLabel: 'epic', rarity: 'epic', gen: true, season: sea.key }))
  })
  return items
}

// ---------- Génération du catalogue ----------
// n palettes « bien réparties » pour la famille i
const palsFor = (i, n) => {
  const out = []
  for (let j = 0; j < n; j++) out.push(PALETTES[(i * 7 + j * 3 + Math.floor((j * 3) / PALETTES.length)) % PALETTES.length][0])
  return [...new Set(out)].length === n ? out : PALETTES.slice(0, n).map((p) => p[0])
}

function buildCatalog() {
  const items = []
  const add = (slot, prefix, fam, pal, famIdx, price) => {
    const p = PAL[pal]
    items.push({
      id: `${prefix}_${fam.key}_${pal}`, slot, name: `${fam.label} ${p.name}`, emoji: fam.emoji, price: price ?? fam.price,
      fam: fam.key, famLabel: fam.label, rarity: rarityOf(price ?? fam.price), gen: true, pal,
    })
  }
  NAME_STYLES.forEach((f, i) => palsFor(i, 9).forEach((p) => add('name_fx', 'nx', f, p, i)))
  FRAME_STYLES.forEach((f, i) => palsFor(i + 3, 14).forEach((p) => add('frame', 'fr', f, p, i)))
  BANNER_STYLES.forEach((f, i) => palsFor(i + 5, 12).forEach((p) => add('banner_fx', 'bn', f, p, i)))
  PROFILE_FX.forEach((f, i) => palsFor(i + 2, 4).forEach((p) => add('profile_fx', 'pf', f, p, i)))
  for (const [rar, list] of Object.entries(TITLES)) {
    list.forEach((t, i) => {
      const emo = TITLE_EMOJI[rar]
      items.push({ id: 'tt_' + slug(t), slot: 'title', name: `Titre « ${t} »`, emoji: emo[i % emo.length], price: TITLE_PRICE[rar], value: t, fam: rar, famLabel: rar, rarity: rar, gen: true })
    })
  }
  return [...items, ...buildSeasonal()]
}

// ---------- Feuille de style ----------
const KEYFRAMES = `
@keyframes czSlide2{from{background-position:0 0}to{background-position:200% 0}}
@keyframes czSlide3{from{background-position:0 0}to{background-position:150% 0}}
@keyframes czSheen{from{background-position:150% 0}to{background-position:-50% 0}}
@keyframes czHue{from{filter:hue-rotate(0deg) drop-shadow(0 0 6px var(--c1))}to{filter:hue-rotate(360deg) drop-shadow(0 0 6px var(--c1))}}
@keyframes czBob{0%,100%{top:0}50%{top:-2px}}
@keyframes czBlink{50%{opacity:0}}
@keyframes czBreath{0%,100%{text-shadow:0 0 3px var(--c1),0 0 8px var(--c1)}50%{text-shadow:0 0 6px var(--c3),0 0 18px var(--c1),0 0 40px var(--c2)}}
@keyframes czFlick{0%,18%,22%,24%,52%,56%,100%{opacity:1}20%,23%,54%{opacity:.55}}
@keyframes czGlitch{0%,100%{text-shadow:2px 0 var(--c1),-2px 0 var(--c2);left:0}20%{text-shadow:-2px 0 var(--c1),2px 0 var(--c2);left:1px}40%{text-shadow:0 0 var(--c1),0 0 var(--c2);left:0}60%{text-shadow:3px 1px var(--c1),-3px -1px var(--c2);left:-1px}80%{text-shadow:-1px 0 var(--c1),1px 0 var(--c2);left:0}}
@keyframes czVolt{0%,100%{text-shadow:0 0 4px var(--c1),0 0 12px var(--c1);left:0}12%{text-shadow:0 0 2px var(--c3),0 0 26px var(--c2),0 0 44px var(--c1);left:1px}30%{text-shadow:0 0 6px var(--c2);left:0}55%{text-shadow:0 0 3px var(--c3),0 0 30px var(--c1),0 0 56px var(--c2);left:-1px}70%{text-shadow:0 0 5px var(--c1);left:0}}
@keyframes czFireBg{0%,100%{background-position:0 0}50%{background-position:0 70%}}
@keyframes czRot{to{transform:rotate(360deg)}}
@keyframes czRingB{0%,100%{box-shadow:0 0 0 3px var(--c1),0 0 5px var(--c1)}50%{box-shadow:0 0 0 3px var(--c1),0 0 22px 4px var(--c2)}}
@keyframes czAura{0%,100%{box-shadow:0 0 0 2px var(--c1),0 0 14px 2px var(--c2)}50%{box-shadow:0 0 0 3px var(--c3),0 0 30px 7px var(--c2)}}
@keyframes czJit{0%{box-shadow:0 0 0 3px var(--c1),0 0 10px var(--c1)}25%{box-shadow:0 0 0 2px var(--c2),0 0 18px 3px var(--c2)}50%{box-shadow:0 0 0 4px var(--c3),0 0 8px var(--c1)}75%{box-shadow:0 0 0 2px var(--c1),0 0 22px 4px var(--c3)}}
@keyframes czWave{0%{transform:scale(1);opacity:.95}100%{transform:scale(1.55);opacity:0}}
@keyframes czDrift{from{background-position:0% 0%}to{background-position:100% 100%}}
@keyframes czStars{from{background-position:0 0,0 0,0 0,0 0,0 0,0 0,0 0,0 0,0 0}to{background-position:160px 110px,-160px 110px,160px -110px,-160px -110px,160px 0,0 110px,-160px 0,0 -110px,0 0}}
@keyframes czBarber{from{background-position:0 0}to{background-position:44px 0}}
@keyframes czMesh{from{background-position:0% 0%}to{background-position:100% 100%}}
@keyframes czBright{0%,100%{filter:brightness(.9) saturate(1)}50%{filter:brightness(1.35) saturate(1.35)}}
@keyframes czGrid{from{background-position:0 0,0 0,0 0}to{background-position:26px 26px,26px 26px,0 0}}
@keyframes czGlitter{from{background-position:0 0,0 0,0 0,0 0,0 0}to{background-position:0 -120px,-140px -120px,140px -120px,0 -120px,0 0}}
@keyframes czRipple{from{background-position:0% 100%}to{background-position:100% 0%}}
@media (prefers-reduced-motion:reduce){[class*=" nx_"],[class*=" bn_"],[class*=" fr_"],[class*=" fr_"] img,[class*=" fr_"] .ph,[class*=" fr_"]::before,[class*=" fr_"]::after{animation:none !important}}
html[data-motion="reduced"] [class*=" nx_"],html[data-motion="reduced"] [class*=" bn_"],html[data-motion="reduced"] [class*=" fr_"],html[data-motion="reduced"] [class*=" fr_"] img,html[data-motion="reduced"] [class*=" fr_"] .ph,html[data-motion="reduced"] [class*=" fr_"]::before,html[data-motion="reduced"] [class*=" fr_"]::after{animation:none !important}
`

const TITLE_CSS = `
.title-tag[data-r="common"]{background:#ffffff14;color:#cdd3e0}
.title-tag[data-r="rare"]{background:#2979ff30;color:#9cc4ff;box-shadow:0 0 0 1px #2979ff66 inset}
.title-tag[data-r="epic"]{background:linear-gradient(90deg,#7c4dff44,#d500f944);color:#e5d1ff;box-shadow:0 0 0 1px #b388ff88 inset,0 0 8px #7c4dff66}
.title-tag[data-r="legendary"]{background:linear-gradient(110deg,#ff910044,#ffd54a44,#ff910044) 0 0/250% 100%;color:#fff1c2;box-shadow:0 0 0 1px #ffd54aaa inset,0 0 10px #ffb30088;animation:czSlide2 4s linear infinite}
.title-tag[data-r="mythic"]{background:linear-gradient(110deg,#ff1744aa,#7c4dffaa,#00e5ffaa,#ff1744aa) 0 0/300% 100%;color:#fff;text-shadow:0 0 6px #000a;box-shadow:0 0 0 1px #fff8 inset,0 0 14px #b388ffaa;animation:czSlide3 3s linear infinite}
@media (prefers-reduced-motion:reduce){.title-tag{animation:none !important}}
html[data-motion="reduced"] .title-tag{animation:none !important}
`

function buildCss(items) {
  const out = ['/* MonApp — cosmétiques générés par le serveur */', KEYFRAMES]
  // Base commune des cadres : l'image passe au-dessus des anneaux dessinés en ::before / ::after
  out.push('.avatar[class*=" fr_"]{isolation:isolate}')
  out.push('.avatar[class*=" fr_"] img,.avatar[class*=" fr_"] .ph{position:relative;z-index:1}')
  out.push('.avatar[class*=" fr_"] .dot{z-index:2}')
  out.push('.avatar[class*=" fr_"]::before,.avatar[class*=" fr_"]::after{content:"";position:absolute;border-radius:50%;pointer-events:none;z-index:0}')
  for (const f of NAME_STYLES) {
    const S = `[class*="nx_${f.key}_"]`
    out.push(`.fx${S}{${f.css()}}`)
    if (f.extra) out.push(f.extra(`.fx${S}`))
  }
  for (const f of FRAME_STYLES) {
    const S = `.avatar[class*=" fr_${f.key}_"]`
    const img = f.img()
    if (img) out.push(`${S} img,${S} .ph{${img}}`)
    if (f.before) out.push(`${S}::before{${f.before()}}`)
    if (f.after) out.push(`${S}::after{${f.after()}}`)
  }
  for (const f of BANNER_STYLES) out.push(`[class*=" bn_${f.key}_"]{${bannerRule(f)}}`)
  out.push(PFX_KEYFRAMES)
  out.push('.pfx{position:absolute;inset:0;pointer-events:none;overflow:hidden;border-radius:inherit;z-index:1}')
  for (const f of PROFILE_FX) {
    const S = `.pfx[class*=" pf_${f.key}_"]`
    if (f.css()) out.push(`${S}{${f.css()}}`)
    if (f.extra) out.push(f.extra(S))
  }
  out.push('@media (prefers-reduced-motion:reduce){.pfx,.pfx::before,.pfx::after{animation:none !important}}')
  // Variables de couleur de chaque objet généré
  for (const it of items) {
    if (!it.gen || !it.pal) continue
    const p = PAL[it.pal]
    out.push(`.${it.id}{--c1:${p.c1};--c2:${p.c2};--c3:${p.c3}}`)
  }
  // Étiquettes des titres selon la rareté (data-r = common | rare | epic | legendary | mythic)
  out.push(TITLE_CSS)
  return out.join('\n')
}

function cssWithEtag(items) {
  const css = buildCss(items)
  const etag = '"' + crypto.createHash('sha1').update(css).digest('hex').slice(0, 16) + '"'
  return { css, etag }
}

module.exports = { PALETTES, SEASON_PALETTES, SEASONS, seasonRange, seasonActive, PROFILE_FX, NAME_STYLES, FRAME_STYLES, BANNER_STYLES, TITLES, buildCatalog, buildCss, cssWithEtag, rarityOf }
