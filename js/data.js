/* =========================================================
   Site config, providers, games catalogue
   ========================================================= */
window.SITE = {
  name: 'FKZI DROP',          // <- casino name
  tagline: 'CASINO',
  startBalanceUSD: 1000,      // welcome demo balance
  uahRate: 41.5,              // 1 USD = 41.5 UAH (demo rate)
  // owners in order of importance; story + contributions are shown on the "About us" page
  owners: [
    { en: 'Nikita Viderskyi', uk: 'Нікіта Відерський', role: 'owner_main', share: 50,
      story: {
        en: 'The founder and the eye of FKZI DROP. Nikita designed the whole look of the casino: the black-and-gold premium style, the neon game cards, the lobby layout and the slot machines themselves. His rule was simple — the site must look like a real top-tier casino from the very first second, only without real money.',
        uk: 'Засновник і «око» FKZI DROP. Нікіта придумав увесь вигляд казино: преміальний чорно-золотий стиль, неонові картки ігор, розташування лобі та самі ігрові автомати. Його правило було простим — сайт має виглядати як справжнє топове казино з першої секунди, тільки без справжніх грошей.'
      },
      deeds: {
        en: ['Created the design of the whole casino', 'Black-and-gold premium style and the logo', 'Leads the team and makes the final decisions', 'Launched the welcome bonus of $1,000'],
        uk: ['Створив дизайн усього казино', 'Преміальний чорно-золотий стиль і логотип', 'Керує командою та ухвалює фінальні рішення', 'Запустив вітальний бонус $1 000']
      } },
    { en: 'Oleksii Vavilov', uk: 'Олексій Вавілов', role: 'owner_co', share: 30,
      story: {
        en: 'The author of the name. When the team argued for hours about what to call the casino, Oleksii said just two words — "FKZI DROP" — and everyone agreed at once. After that he took on the technical side: the slot engine, smooth reels and the math that makes every slot pay back about 94.5%, just like in a real casino.',
        uk: 'Автор назви. Коли команда годинами сперечалася, як назвати казино, Олексій сказав лише два слова — «FKZI DROP» — і всі одразу погодилися. Після цього він узявся за технічну частину: рушій слотів, плавні барабани та математику, завдяки якій кожен слот повертає близько 94,5%, як у справжньому казино.'
      },
      deeds: {
        en: ['Came up with the name FKZI DROP', 'Wrote the slot engine and the RTP math', 'Built Mines, Dice and Crash', 'Accounts, wallet and bet history'],
        uk: ['Придумав назву FKZI DROP', 'Написав рушій слотів і математику RTP', 'Створив Mines, Dice та Crash', 'Акаунти, гаманець та історія ставок']
      } },
    { en: 'Nikita Hei', uk: 'Нікіта Гей', role: 'owner_partner', share: 20,
      story: {
        en: 'The main enthusiast and the engine of the team. Nikita Hei believed in FKZI DROP before there was even a single line of code. He tested every slot for thousands of spins, found bugs, brought new ideas every day and kept everyone motivated when it got hard. Bonuses, promo codes and the fortune wheel were born from his "what if we also add…".',
        uk: 'Головний ентузіаст і двигун команди. Нікіта Гей повірив у FKZI DROP ще тоді, коли не було жодного рядка коду. Він тестував кожен слот тисячами спінів, знаходив баги, щодня приносив нові ідеї та підтримував команду, коли ставало важко. Бонуси, промокоди та колесо фортуни народилися з його «а давайте ще додамо…».'
      },
      deeds: {
        en: ['Tested every game for thousands of spins', 'Invented bonuses, promo codes and the wheel', 'Keeps the team motivated and full of ideas', 'The first and most loyal player of FKZI DROP'],
        uk: ['Протестував кожну гру тисячами спінів', 'Придумав бонуси, промокоди та колесо', 'Мотивує команду й генерує ідеї', 'Перший і найвідданіший гравець FKZI DROP']
      } }
  ],
  promoCodes: {
    WELCOME: 100,
    FKZI2026: 250,
    LUCKY7: 77,
    INFORMATIKA: 500,
    'FIDI MIDI': 676,
	NIKITOS: 777
  }
};

window.PROVIDERS = [
  { id: 'aurum', name: 'FKZI Originals', color: '#f5c542' },
  { id: 'neonbyte', name: 'NeonByte Studios', color: '#c04bff' },
  { id: 'goldenreel', name: 'Golden Reel', color: '#ffb02e' },
  { id: 'pharaoh', name: 'Pharaoh Labs', color: '#e8a54b' },
  { id: 'frostline', name: 'Frostline Games', color: '#4bc8ff' },
  { id: 'luckyfox', name: 'Lucky Fox', color: '#ff7a3d' },
  { id: 'redcastle', name: 'Red Castle Gaming', color: '#ff4b6b' }
];

/* model:
   lines   -> 10 symbols: 4 low, 4 high, wild, scatter
   cluster -> 9 symbols: 4 low, 4 high, scatter
   classic -> 7 symbols: low ... top
*/
window.GAMES = [
  // ---------- 5x3 video slots ----------
  // cover shows 💉 (left) 🌿 (center) 💊 (right): symbols[5], [7], [6]
  { id: 'og-strong', name: 'OG STRONG', provider: 'redcastle', model: 'lines',
    symbols: ['🚬', '💨', '🍄', '💵', '🧪', '💉', '💊', '🌿', '🔥', '💰'],
    colors: ['#04210f', '#2fcf5b'], tags: ['popular', 'new', 'bonusbuy'], vol: 'high' },
  { id: 'pharaoh-fortune', name: "Pharaoh's Fortune", provider: 'pharaoh', model: 'lines',
    symbols: ['🦗', '🐍', '🦂', '🐫', '🏺', '👁️', '🔺', '👑', '🧿', '🌞'],
    colors: ['#3a2306', '#c98a1a'], tags: ['popular', 'bonusbuy'], vol: 'high' },
  { id: 'neon-nights', name: 'Neon Nights', provider: 'neonbyte', model: 'lines',
    symbols: ['🎵', '🎧', '💿', '🕹️', '🍸', '🏎️', '💜', '🌃', '⚡', '🎰'],
    colors: ['#1a0533', '#b01cff'], tags: ['popular', 'new', 'bonusbuy'], vol: 'medium' },
  { id: 'wild-wolf', name: 'Wild Wolf Peak', provider: 'frostline', model: 'lines',
    symbols: ['🌲', '❄️', '🍄', '🦉', '🦌', '🦅', '🐻', '🐺', '🌕', '🏔️'],
    colors: ['#06223a', '#2f8fd6'], tags: ['popular'], vol: 'high' },
  { id: 'dragon-hoard', name: "Dragon's Hoard", provider: 'redcastle', model: 'lines',
    symbols: ['🗡️', '🛡️', '📜', '🧪', '🥚', '🔥', '💰', '🐉', '🌋', '🔮'],
    colors: ['#3a0610', '#e0303e'], tags: ['popular', 'bonusbuy'], vol: 'high' },
  { id: 'ocean-treasure', name: 'Ocean Treasure', provider: 'luckyfox', model: 'lines',
    symbols: ['🐚', '🐠', '🦀', '⚓', '🐢', '🐙', '🦈', '🧜', '🔱', '🗝️'],
    colors: ['#02283a', '#16b3c9'], tags: ['new'], vol: 'medium' },
  { id: 'space-cats', name: 'Space Cats', provider: 'neonbyte', model: 'lines',
    symbols: ['🌙', '⭐', '☄️', '🛸', '🪐', '👽', '🚀', '🐱', '🌌', '🛰️'],
    colors: ['#0c0a2e', '#5b4bff'], tags: ['new', 'bonusbuy'], vol: 'medium' },
  { id: 'viking-raid', name: 'Viking Raid', provider: 'frostline', model: 'lines',
    symbols: ['🍖', '🍺', '🐟', '🛶', '🪓', '🛡️', '⚔️', '🧔', '⚡', '🐲'],
    colors: ['#1b2733', '#7d9bb5'], tags: [], vol: 'high' },
  { id: 'samurai-spirit', name: 'Samurai Spirit', provider: 'redcastle', model: 'lines',
    symbols: ['🍵', '🎐', '🎋', '🏮', '🌸', '⛩️', '🏯', '🗡️', '🐉', '🎎'],
    colors: ['#2e0716', '#ff4f7b'], tags: ['new'], vol: 'medium' },
  { id: 'gold-rush', name: 'Gold Rush Express', provider: 'goldenreel', model: 'lines',
    symbols: ['🧭', '🔦', '🧨', '🐴', '⛏️', '🚂', '💰', '🤠', '⭐', '🏜️'],
    colors: ['#2b1a05', '#e8a43a'], tags: ['bonusbuy'], vol: 'high' },
  { id: 'jungle-king', name: 'Jungle King', provider: 'luckyfox', model: 'lines',
    symbols: ['🍌', '🥥', '🦜', '🐍', '🐊', '🦍', '🐯', '🦁', '🌴', '🗿'],
    colors: ['#06240d', '#2fbf5a'], tags: [], vol: 'medium' },

  { id: 'puppy-palace', name: 'Puppy Palace', provider: 'luckyfox', model: 'lines',
    symbols: ['🎾', '🥩', '🧸', '🧶', '🦴', '🐩', '🐕', '🐶', '🏠', '🐾'],
    colors: ['#2a1405', '#ff9a3d'], tags: ['popular', 'new', 'bonusbuy'], vol: 'high' },
  { id: 'labyrinth-bull', name: 'Labyrinth Bull', provider: 'pharaoh', model: 'lines',
    symbols: ['🏺', '🍇', '🕯️', '🗝️', '🛡️', '🗡️', '🏛️', '🐂', '🌀', '⚱️'],
    colors: ['#2e0606', '#c9542a'], tags: ['popular', 'new', 'bonusbuy'], vol: 'high' },

  // ---------- 6x5 cluster / tumble slots ----------
  { id: 'sugar-storm', name: 'Sugar Storm', provider: 'luckyfox', model: 'cluster',
    symbols: ['🍬', '🍫', '🍩', '🧁', '🍰', '🍦', '🍭', '🍓', '🎂'],
    colors: ['#3a0631', '#ff5cc8'], tags: ['popular', 'bonusbuy'], vol: 'high' },
  { id: 'fruit-fiesta', name: 'Fruit Fiesta', provider: 'goldenreel', model: 'cluster',
    symbols: ['🍇', '🍊', '🍋', '🍏', '🍉', '🍑', '🍒', '🍍', '🌈'],
    colors: ['#2e0a3a', '#ff8a1f'], tags: ['popular', 'bonusbuy'], vol: 'high' },
  { id: 'gem-cascade', name: 'Gem Cascade', provider: 'neonbyte', model: 'cluster',
    symbols: ['🔹', '🔸', '🟢', '🟣', '💍', '👑', '🔮', '💎', '✨'],
    colors: ['#04173a', '#2fd0ff'], tags: ['new', 'bonusbuy'], vol: 'high' },
  { id: 'storm-gods', name: 'Storm of Gods', provider: 'pharaoh', model: 'cluster',
    symbols: ['🍷', '⏳', '💍', '🏺', '🦅', '🏛️', '⚱️', '👑', '⚡'],
    colors: ['#0d1440', '#7b6bff'], tags: ['popular', 'bonusbuy'], vol: 'high' },
  { id: 'cosmic-clusters', name: 'Cosmic Clusters', provider: 'aurum', model: 'cluster',
    symbols: ['🔴', '🔵', '🟡', '🟢', '🪐', '🌍', '☄️', '🌟', '🌀'],
    colors: ['#0a0322', '#ff3dbb'], tags: ['new'], vol: 'medium' },

  // ---------- 3x3 classics ----------
  { id: 'hot-sevens', name: 'Hot Sevens', provider: 'goldenreel', model: 'classic',
    symbols: ['🍒', '🍋', '🍊', '🍉', '🔔', '⭐', '7️⃣'],
    colors: ['#3a0606', '#ff4b2b'], tags: ['popular'], vol: 'low' },
  { id: 'diamond-classic', name: 'Diamond Classic', provider: 'aurum', model: 'classic',
    symbols: ['🍒', '🍋', '🍇', '🔔', '🍀', '💰', '💎'],
    colors: ['#042a2e', '#1fe0c4'], tags: [], vol: 'low' },
  { id: 'lucky-bells', name: 'Lucky Bells', provider: 'redcastle', model: 'classic',
    symbols: ['🍒', '🍑', '🍐', '🍀', '🔔', '🎲', '👑'],
    colors: ['#2b2205', '#ffd43b'], tags: ['new'], vol: 'low' },

  // ---------- Originals ----------
  { id: 'mines', name: 'Mines', provider: 'aurum', model: 'mines', icon: '💣',
    colors: ['#06241a', '#21d07a'], tags: ['popular', 'original'] },
  { id: 'dice', name: 'Dice', provider: 'aurum', model: 'dice', icon: '🎲',
    colors: ['#0a1a3a', '#3d8bff'], tags: ['original'] },
  { id: 'crash', name: 'Crash', provider: 'aurum', model: 'crash', icon: '🚀',
    colors: ['#2a0a2e', '#ff4bd8'], tags: ['popular', 'new', 'original'] }
];

window.BONUS_BUY_PRICE = { lines: 93, cluster: 125 }; // x bet, priced from simulated bonus value (~94% return)
window.RTP = { lines: 94.5, cluster: 94.5, classic: 94.6, mines: 99, dice: 99, crash: 99 };

window.VIP_LEVELS = [
  { id: 'bronze', min: 0, color: '#cd7f32', rakeback: 0.005 },
  { id: 'silver', min: 1000, color: '#c0c7d1', rakeback: 0.0075 },
  { id: 'gold', min: 5000, color: '#f5c542', rakeback: 0.01 },
  { id: 'platinum', min: 25000, color: '#7fe3ff', rakeback: 0.0125 },
  { id: 'diamond', min: 100000, color: '#b98bff', rakeback: 0.015 }
];
