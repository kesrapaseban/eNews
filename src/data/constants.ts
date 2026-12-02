import type {
  AppSettings,
  CallLogItem,
  CamouflageHeadline,
  ChatThread,
  DirectoryUser,
  FeatureKey,
  FeatureMatrix,
  NewsArticle,
  NewsThemeKey,
  StoryItem,
  TierConfig,
  UserProfile,
  VaultThemeKey,
} from '../types';

export const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: 'n1',
    category: 'Ekonomi',
    title: 'Bank Indonesia Pertahankan Suku Bunga Acuan di Tengah Stabilitas Rupiah',
    summary:
      'Rapat Dewan Gubernur memutuskan mempertahankan BI-Rate untuk menjaga inflasi tetap terkendali sepanjang kuartal akhir.',
    time: '12 menit lalu',
    author: 'Redaksi Ekonomi',
    gradient: 'from-blue-900 via-indigo-900 to-slate-900',
    emoji: '📈',
    body: [
      'JAKARTA — Bank Indonesia (BI) resmi memutuskan untuk mempertahankan suku bunga acuan demi menjaga stabilitas nilai tukar rupiah dan mengendalikan inflasi nasional agar tetap berada dalam sasaran target tahunan.',
      'Gubernur BI menyampaikan bahwa pertumbuhan ekonomi domestik menunjukkan ketahanan yang solid, ditopang oleh konsumsi rumah tangga serta peningkatan aktivitas ekspor manufaktur dan hilirisasi.',
      'Pelaku pasar merespons positif keputusan tersebut dengan penguatan Indeks Harga Saham Gabungan (IHSG) sebesar 0,68 persen pada sesi perdagangan siang di Bursa Efek Indonesia.',
    ],
  },
  {
    id: 'n2',
    category: 'Teknologi',
    title: 'Pengembangan Infrastruktur Jaringan 5G di Kawasan Industri Dipercepat',
    summary:
      'Kementerian terkait bersama operator seluler memperluas cakupan jaringan berkecepatan tinggi guna mendorong efisiensi logistik.',
    time: '38 menit lalu',
    author: 'Dimas Arya',
    gradient: 'from-cyan-800 via-teal-900 to-slate-900',
    emoji: '📡',
    body: [
      'JAKARTA — Perluasan jaringan telekomunikasi generasi kelima (5G) kini mulai difokuskan pada koridor industri strategis dan pelabuhan utama di Jawa serta Sumatra.',
      'Penerapan konektivitas latensi rendah diharapkan mampu mendukung sistem otomasi gudang, pemantauan rantai pasok secara real-time, serta keamanan data perusahaan berbasis komputasi awan.',
      'Para penyedia layanan menargetkan peningkatan kapasitas hingga 40 persen sebelum pertengahan tahun depan.',
    ],
  },
  {
    id: 'n3',
    category: 'Nasional',
    title: 'BMKG Rilis Peringatan Dini Cuaca Wilayah Jabodetabek Sore Hingga Malam Hari',
    summary:
      'Masyarakat diimbau menyiapkan perlengkapan hujan seiring potensi angin kencang berdurasi singkat di sejumlah titik.',
    time: '1 jam lalu',
    author: 'Rina Kusuma',
    gradient: 'from-slate-700 via-slate-800 to-slate-950',
    emoji: '🌧️',
    body: [
      'JAKARTA — Badan Meteorologi, Klimatologi, dan Geofisika (BMKG) memprakirakan potensi hujan dengan intensitas sedang hingga lebat di sebagian besar wilayah Jakarta Selatan, Depok, dan Bogor pada sore hari.',
      'Pengendara sepeda motor dan pengguna transportasi umum disarankan memantau informasi rute secara berkala guna menghindari genangan air di titik rawan kemacetan.',
    ],
  },
  {
    id: 'n4',
    category: 'Olahraga',
    title: 'Timnas Indonesia Gelar Pemusatan Latihan Intensif Jelang Laga Internasional',
    summary:
      'Pelatih menekankan transisi cepat dan penyelesaian akhir dalam sesi latihan tertutup yang digelar pagi ini.',
    time: '2 jam lalu',
    author: 'Bagus Prakoso',
    gradient: 'from-red-800 via-rose-900 to-slate-950',
    emoji: '⚽',
    body: [
      'JAKARTA — Skuad Garuda mulai mematangkan strategi permainan melalui sesi latihan taktik intensif. Seluruh pemain yang berkarier di dalam maupun luar negeri dilaporkan berada dalam kondisi bugar.',
      'Pelatih kepala menegaskan pentingnya menjaga fokus sepanjang 90 menit serta memaksimalkan skema bola mati sebagai senjata tambahan.',
    ],
  },
  {
    id: 'n5',
    category: 'Gaya Hidup',
    title: 'Tren Wisata Kereta Api Jarak Menengah Meningkat Pesat Menjelang Libur Akhir Tahun',
    summary:
      'Kenyamanan jadwal tepat waktu dan pemandangan alam menjadi alasan utama wisatawan memilih moda transportasi rel.',
    time: '3 jam lalu',
    author: 'Siti Rahma',
    gradient: 'from-amber-700 via-orange-900 to-slate-900',
    emoji: '🚆',
    body: [
      'BANDUNG — Pemesanan tiket kereta api rute Jakarta–Bandung, Yogyakarta, dan Malang mencatat lonjakan signifikan dibanding periode yang sama tahun lalu.',
      'Inovasi rangkaian kereta panoramik serta kemudahan pemesanan digital dinilai sukses menarik minat pelancong muda dan keluarga.',
    ],
  },
];

export const ALL_NEWS_CATEGORIES = ['Nasional', 'Ekonomi', 'Teknologi', 'Olahraga', 'Gaya Hidup'];

export const CAMOUFLAGE_HEADLINES: CamouflageHeadline[] = [
  { cat: 'BREAKING NEWS', title: 'IHSG Menguat Tipis 0,72% di Sesi Perdagangan Siang Ini', articleId: 'n1' },
  { cat: 'INFO CUACA', title: 'BMKG: Potensi Hujan Ringan di Jakarta Pusat Pukul 16.00 WIB', articleId: 'n3' },
  { cat: 'TEKNOLOGI', title: 'Pembaruan Keamanan Perangkat Android & iOS Resmi Dirilis Hari Ini', articleId: 'n2' },
  { cat: 'OLAHRAGA', title: 'Jadwal Terbaru Pertandingan Internasional Akhir Pekan Ini', articleId: 'n4' },
  { cat: 'GAYA HIDUP', title: '5 Rekomendasi Kedai Kopi Tenang untuk Bekerja di Pusat Kota', articleId: 'n5' },
];

export const CAMOUFLAGE_HEADLINES_BY_STYLE: Record<string, CamouflageHeadline[]> = {
  economy: [
    { cat: 'EKONOMI', title: 'IHSG Menguat Tipis 0,72% di Sesi Perdagangan Siang Ini', articleId: 'n1' },
    { cat: 'FINANSIAL', title: 'Rupiah Bergerak Stabil di Kisaran Pembukaan Pasar Asia', articleId: 'n1' },
  ],
  weather: [
    { cat: 'INFO CUACA', title: 'BMKG: Potensi Hujan Ringan di Jakarta Pusat Pukul 16.00 WIB', articleId: 'n3' },
    { cat: 'PERINGATAN', title: 'Prakiraan Cuaca Jabodetabek Berawan Hingga Malam Hari', articleId: 'n3' },
  ],
  tech: [
    { cat: 'TEKNOLOGI', title: 'Pembaruan Keamanan Perangkat Android & iOS Resmi Dirilis Hari Ini', articleId: 'n2' },
    { cat: 'DIGITAL', title: 'Perluasan Jaringan 5G di Kawasan Industri Capai Target Baru', articleId: 'n2' },
  ],
  traffic: [
    { cat: 'LALU LINTAS', title: 'Arus Tol Dalam Kota Terpantau Ramai Lancar Menjelang Sore', articleId: 'n5' },
    { cat: 'TRANSPORTASI', title: 'Jadwal Keberangkatan Kereta Jarak Menengah Berjalan Normal', articleId: 'n5' },
  ],
};

export const EMOJIS = [
  '😀', '😂', '🥰', '😍', '😎', '🤔', '🤫', '🤯',
  '😭', '😡', '🥺', '🥳', '👍', '👎', '🙏', '🔥',
  '❤️', '💔', '💯', '✨', '🎉', '👀', '🕵️', '🔒',
  '📍', '📷', '🎤', '⚡', '☕', '🚀', '✅', '❌',
];

export const ANIMATED_GIFS = [
  { id: 'gif_party', label: 'Pesta!', bg: 'from-fuchsia-600 to-purple-700', icon: '🎉', anim: 'anim-bounce', sub: 'WOOHOO!' },
  { id: 'gif_love', label: 'Cinta', bg: 'from-rose-500 to-pink-600', icon: '❤️', anim: 'anim-heart', sub: 'LOVE U' },
  { id: 'gif_laugh', label: 'Ngakak', bg: 'from-amber-500 to-orange-600', icon: '😂', anim: 'anim-laugh', sub: 'HAHAHA' },
  { id: 'gif_secret', label: 'Rahasia', bg: 'from-emerald-600 to-teal-800', icon: '🤫', anim: 'anim-float', sub: 'STTT...' },
  { id: 'gif_fire', label: 'Keren', bg: 'from-orange-600 to-red-700', icon: '🔥', anim: 'anim-bounce', sub: 'ON FIRE!' },
  { id: 'gif_radar', label: 'Otw', bg: 'from-sky-500 to-blue-700', icon: '🚀', anim: 'anim-float', sub: 'OTW BOS!' },
];

export const GLOBAL_DIRECTORY_USERS: DirectoryUser[] = [
  { id: 'u_salsa', name: 'Salsa Ramadhani', username: 'salsa_dev', phone: '0812-8841-2210', bio: 'Product Designer • Jakarta', color: 'bg-pink-600', online: true, verified: true },
  { id: 'u_bagas', name: 'Bagas Kurniawan', username: 'bagas_k', phone: '0813-7721-9045', bio: 'Enkripsi adalah hak privasi 🔒', color: 'bg-indigo-600', online: true, verified: false },
  { id: 'u_nadia', name: 'Nadia Rahmawati', username: 'nadia.r', phone: '0856-9120-3381', bio: 'Tersedia untuk diskusi proyek', color: 'bg-teal-600', online: false, verified: true },
  { id: 'u_farhan', name: 'Farhan Hidayat', username: 'farhan_id', phone: '0811-4520-7761', bio: 'Security Analyst • Bandung', color: 'bg-amber-600', online: true, verified: true },
  { id: 'u_clara', name: 'Clara Wijaya', username: 'clara_w', phone: '0878-3019-5540', bio: 'Sedang meeting, chat aja dulu', color: 'bg-rose-600', online: false, verified: false },
  { id: 'u_hendra', name: 'Dr. Hendra Saputra', username: 'dr_hendra', phone: '0819-6610-4422', bio: 'Konsultasi privat terenkripsi', color: 'bg-sky-600', online: true, verified: true },
];

export const NEWS_THEMES: Record<
  NewsThemeKey,
  { label: string; primary: string; hover: string; soft: string; border: string; softText: string; swatch: string }
> = {
  red: { label: 'Merah', primary: '#b91c1c', hover: '#991b1b', soft: '#fef2f2', border: '#fecaca', softText: '#7f1d1d', swatch: '#b91c1c' },
  navy: { label: 'Biru', primary: '#1d4ed8', hover: '#1e40af', soft: '#eff6ff', border: '#bfdbfe', softText: '#1e3a8a', swatch: '#1d4ed8' },
  emerald: { label: 'Hijau', primary: '#047857', hover: '#065f46', soft: '#ecfdf5', border: '#a7f3d0', softText: '#064e3b', swatch: '#047857' },
  slate: { label: 'Hitam', primary: '#1e293b', hover: '#0f172a', soft: '#f1f5f9', border: '#cbd5e1', softText: '#0f172a', swatch: '#1e293b' },
  purple: { label: 'Ungu', primary: '#7e22ce', hover: '#6b21a8', soft: '#faf5ff', border: '#e9d5ff', softText: '#581c87', swatch: '#7e22ce' },
};

export const VAULT_THEMES: Record<
  VaultThemeKey,
  {
    name: string;
    desc: string;
    preview: [string, string, string];
    bg: string;
    surface: string;
    surface2: string;
    border: string;
    bubbleMe: string;
    bubbleThem: string;
    accent: string;
    accentText: string;
    text: string;
    muted: string;
    wallDot: string;
  }
> = {
  emeraldDark: {
    name: 'Emerald Stealth', desc: 'Gelap & klasik', preview: ['#0b141a', '#005c4b', '#10b981'],
    bg: '#0b141a', surface: '#111b21', surface2: '#1f2c34', border: '#1e293b',
    bubbleMe: '#005c4b', bubbleThem: '#202c33', accent: '#10b981', accentText: '#022c22', text: '#f1f5f9', muted: '#94a3b8', wallDot: 'rgba(16,185,129,0.09)',
  },
  oceanMidnight: {
    name: 'Ocean Midnight', desc: 'Biru laut malam', preview: ['#071222', '#0369a1', '#38bdf8'],
    bg: '#071222', surface: '#0c1c33', surface2: '#162c4a', border: '#1e3a5f',
    bubbleMe: '#0369a1', bubbleThem: '#162c4a', accent: '#38bdf8', accentText: '#082f49', text: '#f0f9ff', muted: '#93c5fd', wallDot: 'rgba(56,189,248,0.1)',
  },
  royalAmethyst: {
    name: 'Royal Amethyst', desc: 'Ungu elegan', preview: ['#120b1f', '#6d28d9', '#c084fc'],
    bg: '#120b1f', surface: '#1a112b', surface2: '#271a40', border: '#3b2660',
    bubbleMe: '#6d28d9', bubbleThem: '#271a40', accent: '#c084fc', accentText: '#2e1065', text: '#faf5ff', muted: '#c4b5fd', wallDot: 'rgba(192,132,252,0.1)',
  },
  roseNoir: {
    name: 'Rose Noir', desc: 'Mawar gelap', preview: ['#190b12', '#be123c', '#fb7185'],
    bg: '#190b12', surface: '#24111a', surface2: '#361a27', border: '#4c1d31',
    bubbleMe: '#be123c', bubbleThem: '#361a27', accent: '#fb7185', accentText: '#4c0519', text: '#fff1f2', muted: '#fda4af', wallDot: 'rgba(251,113,133,0.1)',
  },
  amberCarbon: {
    name: 'Amber Carbon', desc: 'Emas & karbon', preview: ['#121212', '#b45309', '#fbbf24'],
    bg: '#121212', surface: '#1c1c1c', surface2: '#292929', border: '#383838',
    bubbleMe: '#b45309', bubbleThem: '#292929', accent: '#fbbf24', accentText: '#451a03', text: '#fefce8', muted: '#d6d3d1', wallDot: 'rgba(251,191,36,0.09)',
  },
  cleanLight: {
    name: 'Clean Light', desc: 'Terang minimalis', preview: ['#f1f5f9', '#0f766e', '#0d9488'],
    bg: '#eef2f6', surface: '#ffffff', surface2: '#f1f5f9', border: '#e2e8f0',
    bubbleMe: '#0f766e', bubbleThem: '#ffffff', accent: '#0d9488', accentText: '#ffffff', text: '#0f172a', muted: '#64748b', wallDot: 'rgba(15,118,110,0.12)',
  },
};

export const AVATAR_COLORS = [
  'bg-emerald-600',
  'bg-red-700',
  'bg-blue-600',
  'bg-purple-600',
  'bg-amber-600',
  'bg-pink-600',
  'bg-slate-700',
];

export const STORY_GRADIENTS = [
  'from-emerald-600 via-teal-700 to-slate-900',
  'from-indigo-600 via-purple-700 to-slate-900',
  'from-rose-600 via-pink-700 to-slate-900',
  'from-amber-600 via-orange-700 to-slate-900',
];

// Local inline SVG data URI (no external fragile placeholder domains)
export const ENCRYPTED_SAMPLE_PHOTO_SVG =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="420" viewBox="0 0 600 420">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="50%" stop-color="#064e3b"/>
          <stop offset="100%" stop-color="#020617"/>
        </linearGradient>
      </defs>
      <rect width="600" height="420" fill="url(#g)"/>
      <circle cx="300" cy="175" r="56" fill="#10b981" fill-opacity="0.16" stroke="#10b981" stroke-width="3"/>
      <rect x="278" y="168" width="44" height="34" rx="8" fill="#10b981"/>
      <path d="M286 168 v-10 a14 14 0 0 1 28 0 v10" fill="none" stroke="#10b981" stroke-width="5"/>
      <text x="300" y="275" text-anchor="middle" fill="#ecfdf5" font-family="sans-serif" font-size="24" font-weight="700">Foto Terenkripsi E2EE</text>
      <text x="300" y="305" text-anchor="middle" fill="#6ee7b7" font-family="monospace" font-size="14">AES-256 • SHADOWCHAT VAULT</text>
    </svg>`
  );

export const IDLE_LOCK_OPTIONS: { value: number; label: string; shortLabel: string }[] = [
  { value: 0, label: 'Matikan', shortLabel: 'Mati' },
  { value: 5, label: '5 Detik (Sangat Aman)', shortLabel: '5 dtk' },
  { value: 10, label: '10 Detik', shortLabel: '10 dtk' },
  { value: 15, label: '15 Detik', shortLabel: '15 dtk' },
  { value: 30, label: '30 Detik', shortLabel: '30 dtk' },
  { value: 60, label: '1 Menit', shortLabel: '1 mnt' },
  { value: 120, label: '2 Menit', shortLabel: '2 mnt' },
  { value: 300, label: '5 Menit', shortLabel: '5 mnt' },
  { value: 600, label: '10 Menit', shortLabel: '10 mnt' },
  { value: 900, label: '15 Menit', shortLabel: '15 mnt' },
];

export function formatIdleLockLabel(seconds: number): string {
  if (!seconds || seconds <= 0) return 'Mati';
  if (seconds < 60) return `${seconds} detik`;
  const mins = Math.round(seconds / 60);
  return `${mins} menit`;
}

export function getDefaultSettings(): AppSettings {
  return {
    portalName: 'MetroBerita',
    colorMode: 'dark',
    notifStyle: 'mixed',
    activeCategories: ['Nasional', 'Ekonomi', 'Teknologi', 'Olahraga', 'Gaya Hidup'],
    showMicrodot: true,
    gestures: {
      tripleTap: true,
      longPress: true,
      searchPin: true,
      doubleDate: true,
    },
    newsTheme: 'navy',
    vaultTheme: 'emeraldDark',
    wallpaper: 'dots',
    decoyEnabled: true,
    decoyPin: '0000',
    biometricEnabled: true,
    autoLockOnBlur: true,
    idleLockSeconds: 0,
  };
}

export function getDefaultChats(): ChatThread[] {
  const now = Date.now();
  return [
    {
      id: 'c1',
      name: 'Raka Pratama',
      username: 'raka_p',
      avatar: 'R',
      color: 'bg-emerald-600',
      online: true,
      isGroup: false,
      pinned: true,
      muted: false,
      archived: false,
      unread: 1,
      disappearSeconds: 0,
      messages: [
        {
          id: 'm1',
          sender: 'them',
          senderName: 'Raka Pratama',
          type: 'text',
          content:
            'Halo! Ruang chat kamuflase sudah aktif sepenuhnya dengan sinkronisasi WebSocket real-time. Semua notifikasi pesan baru bakal muncul sebagai berita.',
          timestamp: now - 1000 * 60 * 14,
          status: 'read',
          starred: true,
          reactions: ['🔥'],
        },
        {
          id: 'm2',
          sender: 'them',
          senderName: 'Raka Pratama',
          type: 'text',
          content: 'Kode akses ruang pertemuan malam ini: DELTA-774. Jangan simpan di catatan biasa.',
          timestamp: now - 1000 * 60 * 5,
          status: 'read',
          onceView: true,
          onceOpened: false,
          reactions: [],
        },
      ],
    },
    {
      id: 'c2',
      name: 'Dina Kartika',
      username: 'dina_k',
      avatar: 'D',
      color: 'bg-purple-600',
      online: true,
      isGroup: false,
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [
        {
          id: 'm3',
          sender: 'them',
          senderName: 'Dina Kartika',
          type: 'location',
          content: 'Jakarta Pusat, DKI Jakarta',
          meta: { lat: -6.1944, lng: 106.8229, duration: '1 jam', liveActive: true },
          timestamp: now - 1000 * 60 * 42,
          status: 'read',
          reactions: [],
        },
        {
          id: 'm4',
          sender: 'me',
          senderName: 'Andi Wijaya',
          type: 'text',
          content: 'Oke Din, aku sudah lihat posisi live kamu. 10 menit lagi sampai!',
          timestamp: now - 1000 * 60 * 39,
          status: 'read',
          reactions: ['👍'],
        },
        {
          id: 'm4_img',
          sender: 'them',
          senderName: 'Dina Kartika',
          type: 'image',
          content: ENCRYPTED_SAMPLE_PHOTO_SVG,
          caption: 'Denah lokasi pertemuan malam ini 🔒',
          timestamp: now - 1000 * 60 * 31,
          status: 'read',
          reactions: [],
        },
      ],
    },
    {
      id: 'c3',
      name: 'Tim Proyek Khusus',
      username: 'tim_khusus',
      avatar: 'T',
      color: 'bg-sky-600',
      online: true,
      isGroup: true,
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [
        {
          id: 'm5',
          sender: 'them',
          senderName: 'Tim Proyek Khusus',
          type: 'voice',
          content: null,
          meta: { duration: '0:08' },
          timestamp: now - 1000 * 60 * 120,
          status: 'read',
          reactions: [],
        },
        {
          id: 'm5_doc',
          sender: 'them',
          senderName: 'Tim Proyek Khusus',
          type: 'document',
          content: 'Brief_Operasional_Q4.pdf',
          meta: { fileName: 'Brief_Operasional_Q4.pdf', fileSize: '428 KB' },
          timestamp: now - 1000 * 60 * 80,
          status: 'read',
          reactions: [],
        },
        {
          id: 'm6',
          sender: 'them',
          senderName: 'Tim Proyek Khusus',
          type: 'poll',
          content: 'Pilih jadwal koordinasi malam ini:',
          meta: {
            options: [
              { label: 'Pukul 19.30 WIB', votes: 2, voters: ['raka_p', 'dina_k'], myVote: false },
              { label: 'Pukul 21.00 WIB', votes: 1, voters: ['bagas_k'], myVote: false },
            ],
          },
          timestamp: now - 1000 * 60 * 50,
          status: 'read',
          reactions: [],
        },
      ],
    },
  ];
}

export function getDefaultDecoyChats(): ChatThread[] {
  const now = Date.now();
  return [
    {
      id: 'decoy_1',
      name: 'Grup Warga RT 04',
      username: 'warga_rt04',
      avatar: 'W',
      color: 'bg-slate-600',
      online: false,
      isGroup: true,
      pinned: true,
      muted: true,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [
        {
          id: 'dm1',
          sender: 'them',
          type: 'text',
          content: 'Bapak/Ibu, besok Minggu pagi ada kerja bakti bersih-bersih lingkungan jam 07.00 WIB ya.',
          timestamp: now - 1000 * 60 * 180,
          status: 'read',
          reactions: [],
        },
        {
          id: 'dm2',
          sender: 'me',
          type: 'text',
          content: 'Siap Pak RT, terima kasih infonya.',
          timestamp: now - 1000 * 60 * 150,
          status: 'read',
          reactions: ['👍'],
        },
      ],
    },
    {
      id: 'decoy_2',
      name: 'Kurir Paket Express',
      username: 'kurir_paket',
      avatar: 'K',
      color: 'bg-amber-600',
      online: false,
      isGroup: false,
      pinned: false,
      muted: false,
      archived: false,
      unread: 0,
      disappearSeconds: 0,
      messages: [
        {
          id: 'dm3',
          sender: 'them',
          type: 'text',
          content: 'Permisi kak, paket sudah dititipkan di pos satpam depan ya. Terima kasih.',
          timestamp: now - 1000 * 60 * 95,
          status: 'read',
          reactions: [],
        },
      ],
    },
  ];
}

export function getDefaultStories(): StoryItem[] {
  return [
    {
      id: 'st1',
      name: 'Raka Pratama',
      avatar: 'R',
      color: 'bg-emerald-600',
      time: '15 mnt lalu',
      text: 'Sedang dalam perjalanan ke lokasi rapat. Semua dokumen aman di ruang terenkripsi 🔒',
      bg: STORY_GRADIENTS[0],
      viewed: false,
    },
    {
      id: 'st2',
      name: 'Dina Kartika',
      avatar: 'D',
      color: 'bg-purple-600',
      time: '1 jam lalu',
      text: 'Ngopi dulu sebelum lanjut koordinasi proyek malam ini ☕✨',
      bg: STORY_GRADIENTS[1],
      viewed: false,
    },
  ];
}

export function getDefaultCallLogs(): CallLogItem[] {
  const now = Date.now();
  return [
    { id: 'cl1', chatId: 'c1', name: 'Raka Pratama', avatar: 'R', color: 'bg-emerald-600', type: 'video', direction: 'incoming', missed: false, duration: '04:18', timestamp: now - 1000 * 60 * 35 },
    { id: 'cl2', chatId: 'c2', name: 'Dina Kartika', avatar: 'D', color: 'bg-purple-600', type: 'voice', direction: 'missed', missed: true, duration: 'Tak terjawab', timestamp: now - 1000 * 60 * 110 },
    { id: 'cl3', chatId: 'c3', name: 'Tim Proyek Khusus', avatar: 'T', color: 'bg-sky-600', type: 'voice', direction: 'outgoing', missed: false, duration: '12:05', timestamp: now - 1000 * 60 * 260 },
    { id: 'cl4', chatId: 'c1', name: 'Raka Pratama', avatar: 'R', color: 'bg-emerald-600', type: 'voice', direction: 'outgoing', missed: false, duration: '01:42', timestamp: now - 1000 * 60 * 60 * 19 },
  ];
}

export function getDefaultDecoyCallLogs(): CallLogItem[] {
  const now = Date.now();
  return [
    { id: 'dcl1', chatId: 'decoy_2', name: 'Kurir Paket Express', avatar: 'K', color: 'bg-amber-600', type: 'voice', direction: 'incoming', missed: false, duration: '00:46', timestamp: now - 1000 * 60 * 98 },
  ];
}

export const FEATURE_DEFINITIONS: {
  key: FeatureKey;
  label: string;
  desc: string;
  icon: string;
}[] = [
  {
    key: 'onceView',
    label: 'Pesan & Foto Sekali Lihat',
    desc: 'Hancur permanen otomatis setelah dibuka 1 kali',
    icon: '①',
  },
  {
    key: 'disappearing',
    label: 'Pesan Sementara (15d / 60d)',
    desc: 'Pesan terhapus otomatis sesuai timer',
    icon: '⏱️',
  },
  {
    key: 'videoCall',
    label: 'Video Call & Samarkan Panggilan',
    desc: 'Panggilan video E2EE & mode latar berita LIVE',
    icon: '📹',
  },
  {
    key: 'liveLocation',
    label: 'Lokasi GPS Real-Time',
    desc: 'Berbagi koordinat radar live dengan durasi',
    icon: '📍',
  },
  {
    key: 'polls',
    label: 'Polling Interaktif',
    desc: 'Buat & hitung suara polling secara real-time',
    icon: '📊',
  },
  {
    key: 'decoyMode',
    label: 'Mode Decoy (PIN Pengalih)',
    desc: 'Buka ruang chat palsu dengan PIN darurat',
    icon: '🎭',
  },
  {
    key: 'privacyBlur',
    label: 'Mode Anti-Intip (Privacy Blur)',
    desc: 'Buramkan layar percakapan secara instan',
    icon: '🛡️',
  },
  {
    key: 'customThemes',
    label: 'Kustom Tema & Nama Portal',
    desc: 'Ganti 6 tema Vault, 5 palet & nama portal bebas',
    icon: '🎨',
  },
  {
    key: 'backupExport',
    label: 'Ekspor Backup JSON',
    desc: 'Unduh arsip riwayat obrolan terenkripsi',
    icon: '💾',
  },
  {
    key: 'unlimitedChats',
    label: 'Obrolan Tanpa Batas',
    desc: 'Tambah kontak & grup tanpa batas kuota uji coba',
    icon: '♾️',
  },
];

export function formatRupiah(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function createFeatureMatrix(defaultVal: boolean): FeatureMatrix {
  return {
    onceView: defaultVal,
    disappearing: defaultVal,
    videoCall: defaultVal,
    liveLocation: defaultVal,
    polls: defaultVal,
    decoyMode: defaultVal,
    privacyBlur: defaultVal,
    customThemes: defaultVal,
    backupExport: defaultVal,
    unlimitedChats: defaultVal,
  };
}

export function getDefaultTierConfig(): TierConfig {
  const allTrue = createFeatureMatrix(true);
  const weeklyFeatures: FeatureMatrix = {
    onceView: true,
    disappearing: true,
    videoCall: true,
    liveLocation: true,
    polls: true,
    decoyMode: false,
    privacyBlur: true,
    customThemes: true,
    backupExport: false,
    unlimitedChats: true,
  };

  return {
    trialDays: 7,
    trialMaxChats: 10,
    monthlyPriceLabel: 'Rp 49.000',
    yearlyPriceLabel: 'Rp 399.000',
    maintenanceNotice: '',
    trialFeatures: { ...allTrue },
    paidFeatures: { ...allTrue },
    plans: [
      {
        id: 'pkg_weekly',
        name: 'Pro Mingguan',
        durationDays: 7,
        price: 19000,
        priceLabel: 'Rp 19.000',
        badge: 'HEMAT CEPAT',
        description: 'Cocok untuk akses privasi jangka pendek selama 7 hari penuh.',
        active: true,
        features: { ...weeklyFeatures },
      },
      {
        id: 'pkg_monthly',
        name: 'Pro Bulanan',
        durationDays: 30,
        price: 49000,
        priceLabel: 'Rp 49.000',
        badge: 'POPULER',
        description: 'Semua fitur keamanan, Mode Decoy, Video Call & Backup aktif 30 hari.',
        active: true,
        features: { ...allTrue },
      },
      {
        id: 'pkg_quarterly',
        name: 'Pro 3 Bulan',
        durationDays: 90,
        price: 129000,
        priceLabel: 'Rp 129.000',
        badge: 'HEMAT 12%',
        description: 'Perlindungan privasi lengkap non-stop selama 90 hari.',
        active: true,
        features: { ...allTrue },
      },
      {
        id: 'pkg_yearly',
        name: 'Pro Tahunan',
        durationDays: 365,
        price: 399000,
        priceLabel: 'Rp 399.000',
        badge: 'HEMAT 32%',
        description: 'Nilai terbaik! Akses penuh seluruh fitur privasi selama 1 tahun penuh.',
        active: true,
        features: { ...allTrue },
      },
    ],
  };
}

export function getRemainingDays(expiryTs?: number | null): number {
  if (!expiryTs) return 0;
  const diff = expiryTs - Date.now();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function isTrialExpired(user?: UserProfile | null): boolean {
  if (!user || user.isAdmin || user.plan === 'paid') return false;
  if (!user.trialEndsAt) return false;
  return Date.now() > user.trialEndsAt;
}

export function hasFeatureAccess(
  user: UserProfile | null | undefined,
  feature: FeatureKey,
  tierConfig: TierConfig
): boolean {
  if (!user) return false;
  if (user.isAdmin) return true;
  if (user.featureOverrides && typeof user.featureOverrides[feature] === 'boolean') {
    return !!user.featureOverrides[feature];
  }
  if (user.plan === 'paid') {
    if (user.paidUntil && Date.now() > user.paidUntil) {
      return false;
    }
    if (user.activePlanId && Array.isArray(tierConfig.plans)) {
      const matched = tierConfig.plans.find((p) => p.id === user.activePlanId);
      if (matched) {
        return !!matched.features[feature];
      }
    }
    return !!tierConfig.paidFeatures[feature];
  }
  if (isTrialExpired(user)) {
    return false;
  }
  return !!tierConfig.trialFeatures[feature];
}

