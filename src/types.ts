export interface FlashcardQuestion {
  id: string;
  question: string;
  imageUrl?: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  optionImages?: {
    A?: string;
    B?: string;
    C?: string;
    D?: string;
  };
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
}

export interface UserAnswerResult {
  questionId: string;
  questionNumber: number;
  questionText: string;
  selectedOption: 'A' | 'B' | 'C' | 'D' | null;
  correctOption: 'A' | 'B' | 'C' | 'D';
  selectedText: string;
  correctText: string;
  isCorrect: boolean;
  isTimedOut: boolean;
  timeSpent: number; // in seconds
}

export type ThemeId =
  | 'cyber-purple'
  | 'aurora-frost'
  | 'sakura-glass'
  | 'midnight-sapphire'
  | 'amethyst-prism'
  | 'jade-horizon'
  | 'volcanic-ember'
  | 'tokyo-cyberpunk'
  | 'emerald-matrix'
  | 'ocean-abyss'
  | 'solar-flare'
  | 'synth-vaporwave'
  | 'carbon-stealth'
  // 6 Exclusive Owner / VIP Themes:
  | 'obsidian-gold'
  | 'cyber-neon-cyan'
  | 'deep-purple-glow'
  | 'crimson-blood'
  | 'celestial-pearl'
  | 'phantom-emerald'
  // Exclusive GOD Elemental Page Themes:
  | 'god-infernal'
  | 'god-azure'
  | 'god-emerald'
  | 'god-solar'
  | 'god-void'
  | 'god-frost'
  | 'god-phantom';

export type GodStyleId =
  | 'inferno-red'
  | 'celestial-blue'
  | 'emerald-venom'
  | 'solar-gold'
  | 'abyss-violet'
  | 'frost-cyan'
  | 'sakura-phantom';

export type GodDisplayRole = 'god' | 'owner' | 'vip';

export interface QuizSettings {
  themeId: ThemeId;
  noTimer?: boolean;         // Mode kuis santai tanpa batas waktu
  readQuestionTimer: number; // default: 3 seconds (waktu membaca soal sebelum opsi muncul)
  questionTimer: number;     // default: 5 seconds (waktu memilih opsi setelah opsi muncul)
  answerTimer: number;       // default: 3 seconds (waktu kartu menampilkan kunci jawaban)
  soundEnabled: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  bgImageUrl: string | null;
  bgBlur: number;            // in px, e.g. 8
  bgOpacity: number;         // 0 to 100
}

export interface SavedQuiz {
  id: string;
  title: string;
  fileName: string;
  uploadedAt: string;
  questionsCount: number;
  questions: FlashcardQuestion[];
}

export type QuizState = 'setup' | 'playing' | 'results';
export type CardPhase = 'reading' | 'answering' | 'revealed' | 'transitioning';
export type CardSide = 'front' | 'back';

export interface SecurityConfig {
  isProtectionEnabled: boolean;
  passwordHash: string;
  passwordHint: string;
  createdAt: number;
  lastChangedAt: number;
}

export type OwnerThemeId =
  | 'royal-gold'
  | 'cyberpunk-void'
  | 'galactic-cosmos'
  | 'inferno-lava'
  | 'aurora-glass'
  | 'sakura-crystal'
  | 'emerald-glass'
  | 'frosted-obsidian'
  | 'default';

export type OwnerNameEffect =
  | 'default'
  | 'gold-glow'
  | 'cyberpunk-rgb'
  | 'fire-lava'
  | 'holographic'
  | 'diamond-ice'
  | 'amethyst-void'
  | 'emerald-matrix'
  | 'ocean-abyss'
  | 'sunset-flare'
  | 'ruby-rose'
  | 'purple-galaxy'
  | 'neon-mint'
  | 'ice-blue'
  | 'electric-violet'
  | 'prism-glass'
  | 'sakura-blossom'
  | 'aurora-borealis'
  | 'cyber-lime'
  | 'solar-eclipse'
  | 'nebula-dream'
  | 'frost-platinum'
  | 'crimson-inferno'
  | 'sovereign-gold'
  | 'celestial-aegis'
  | 'imperial-amethyst'
  | 'royal-emerald';

export type OwnerNameAnimation =
  | 'none'
  | 'shimmer'
  | 'neon-glow'
  | 'pulse-wave'
  | 'flame-flicker'
  | 'glitch'
  | 'aurora-flow'
  | 'cosmic-sparkle'
  | 'electric-spark'
  | 'rainbow-cycle'
  | 'floating-levitate'
  | 'heartbeat-pulse'
  | 'neon-breathe'
  | 'crystal-prism'
  | 'liquid-glass'
  | 'cyber-scan'
  | 'meteor-glow'
  | 'wave-glide'
  | 'frost-shimmer'
  | 'solar-flare-pulse'
  | 'sovereign-float'
  | 'royal-aurora'
  | 'starlight-drift';

// User Profile
export interface UserProfile {
  username: string;
  displayName: string;
  avatar: string; // emoji or icon code e.g. "🐱", "🚀", "⚡"
  bio?: string;
  isProfilePublic?: boolean;
  profileViews?: number;
  profileLikes?: number;
  likedBy?: string[];
  createdAt: string;
  totalScore: number;
  tryoutMatches: number;
  tryoutAvgAccuracy: number;
  pvpMatches: number;
  pvpWins: number;
  isGod?: boolean;
  isOwner?: boolean;
  isVip?: boolean;
  activeBadgeId?: string;
  ownerThemeId?: OwnerThemeId;
  ownerNameEffect?: OwnerNameEffect;
  ownerNameAnimation?: OwnerNameAnimation;
  godBorderStyle?: GodStyleId;
  godTitleStyle?: GodStyleId;
  godNameStyle?: GodStyleId;
  godDisplayRole?: GodDisplayRole;
}

// Individual History: Tryout vs PvP
export interface TryoutHistoryItem {
  id: string;
  username: string;
  quizTitle: string;
  score: number;
  accuracy: number; // percentage e.g. 85.5
  correctCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  date: string;
}

export interface PvPHistoryItem {
  id: string;
  username: string;
  roomCode: string;
  roomName: string;
  quizTitle: string;
  score: number;
  rank: number; // e.g. 1
  totalPlayers: number; // e.g. 4 -> "Rank 1 dari 4 pemain"
  opponents: string[]; // List of other players' usernames
  correctCount: number;
  totalQuestions: number;
  date: string;
}

// PvP Multiplayer Room
export interface PvPRoomPlayer {
  username: string;
  avatar: string;
  isHost: boolean;
  isReady: boolean;
  score: number;
  currentQuestionIndex: number;
  hasFinished: boolean;
  rank?: number;
  correctCount?: number;
  timeSpentSeconds?: number;
  isGod?: boolean;
  isOwner?: boolean;
  isVip?: boolean;
  activeBadgeId?: string;
  ownerThemeId?: OwnerThemeId;
  ownerNameEffect?: OwnerNameEffect;
  ownerNameAnimation?: OwnerNameAnimation;
  godBorderStyle?: GodStyleId;
  godTitleStyle?: GodStyleId;
  godNameStyle?: GodStyleId;
  godDisplayRole?: GodDisplayRole;
}

export interface PvPRoom {
  code: string;
  name: string;
  hostUsername: string;
  status: 'waiting' | 'in_game' | 'finished';
  questions: FlashcardQuestion[];
  quizTitle: string;
  noTimer?: boolean; // Mode PvP santai tanpa waktu
  readQuestionTimer?: number; // in seconds (waktu baca soal)
  questionTimer: number; // in seconds (waktu menjawab)
  answerTimer?: number; // in seconds (waktu tinjau kunci jawaban)
  players: PvPRoomPlayer[];
  createdAt: number;
}

export interface CustomBadgeItem {
  id: string;
  filename: string;
  name: string;
  url: string;
  createdAt: number;
  sizeBytes: number;
  sizeFormatted: string;
}

// Global Leaderboard / Public Profile Directory Entry
export interface LeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  avatar: string;
  bio?: string;
  isProfilePublic?: boolean;
  profileViews?: number;
  profileLikes?: number;
  likedBy?: string[];
  totalScore: number;
  pvpMatches: number;
  pvpWins: number;
  tryoutMatches: number;
  tryoutAvgAccuracy: number;
  lastActive: string;
  isGod?: boolean;
  isOwner?: boolean;
  isVip?: boolean;
  activeBadgeId?: string;
  ownerThemeId?: OwnerThemeId;
  ownerNameEffect?: OwnerNameEffect;
  ownerNameAnimation?: OwnerNameAnimation;
  godBorderStyle?: GodStyleId;
  godTitleStyle?: GodStyleId;
  godNameStyle?: GodStyleId;
  godDisplayRole?: GodDisplayRole;
}
