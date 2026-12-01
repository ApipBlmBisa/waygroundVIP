import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '25mb' }));

// Static route for custom badges uploaded to public/custom-badges
const CUSTOM_BADGES_DIR = path.join(process.cwd(), 'public', 'custom-badges');
if (!fs.existsSync(CUSTOM_BADGES_DIR)) {
  fs.mkdirSync(CUSTOM_BADGES_DIR, { recursive: true });
}
app.use('/custom-badges', express.static(CUSTOM_BADGES_DIR));

// Static route for GOD-exclusive profile photos uploaded to public/custom-avatars
const CUSTOM_AVATARS_DIR = path.join(process.cwd(), 'public', 'custom-avatars');
if (!fs.existsSync(CUSTOM_AVATARS_DIR)) {
  fs.mkdirSync(CUSTOM_AVATARS_DIR, { recursive: true });
}

// Ensure data directory exists
const DATA_DIR = path.join(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_FILE = path.join(DATA_DIR, 'database.json');

// In-Memory Models
interface UserProfile {
  username: string;
  displayName: string;
  avatar: string;
  avatarDataUrl?: string;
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
  ownerNameEffect?: string;
  ownerNameAnimation?: string;
  ownerThemeId?: string;
  godBorderStyle?: string;
  godTitleStyle?: string;
  godNameStyle?: string;
  godDisplayRole?: string;
}

interface TryoutHistoryItem {
  id: string;
  username: string;
  quizTitle: string;
  score: number;
  accuracy: number;
  correctCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  date: string;
}

interface PvPHistoryItem {
  id: string;
  username: string;
  roomCode: string;
  roomName: string;
  quizTitle: string;
  score: number;
  rank: number;
  totalPlayers: number;
  opponents: string[];
  correctCount: number;
  totalQuestions: number;
  date: string;
}

interface PvPRoomPlayer {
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
  ownerNameEffect?: string;
  ownerNameAnimation?: string;
  ownerThemeId?: string;
  godBorderStyle?: string;
  godTitleStyle?: string;
  godNameStyle?: string;
  godDisplayRole?: string;
}

interface PvPRoom {
  code: string;
  name: string;
  hostUsername: string;
  status: 'waiting' | 'in_game' | 'finished';
  questions: any[];
  quizTitle: string;
  noTimer?: boolean;
  readQuestionTimer: number;
  questionTimer: number;
  answerTimer: number;
  players: PvPRoomPlayer[];
  createdAt: number;
}

// Web Security Config stored in DB (editable exclusively by GOD accounts)
interface WebSecurityConfig {
  password: string;
  isProtected: boolean;
  hint: string;
}

// Database Structure
interface Database {
  users: Record<string, UserProfile>;
  tryoutHistory: TryoutHistoryItem[];
  pvpHistory: PvPHistoryItem[];
  vipPassword?: string;
  webSecurity?: WebSecurityConfig;
}

const DEFAULT_WEB_SECURITY: WebSecurityConfig = {
  password: 'jangan nangis',
  isProtected: true,
  hint: '',
};

// Default Seed Data
const defaultDb: Database = {
  vipPassword: 'VIP123',
  webSecurity: { ...DEFAULT_WEB_SECURITY },
  users: {
    afif: {
      username: 'afif',
      displayName: 'Afif Owner',
      avatar: '♛',
      createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
      totalScore: 0,
      tryoutMatches: 0,
      tryoutAvgAccuracy: 0,
      pvpMatches: 0,
      pvpWins: 0,
      isOwner: true,
      activeBadgeId: '/custom-badges/13_20260924_084100_0012.png',
      ownerNameEffect: 'gold-glow',
      ownerNameAnimation: 'shimmer',
      ownerThemeId: 'royal-gold',
    },
  },
  tryoutHistory: [],
  pvpHistory: [],
};

function loadDatabase(): Database {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed: Database = JSON.parse(content);
      if (!parsed.vipPassword) {
        parsed.vipPassword = 'VIP123';
      }
      if (!parsed.webSecurity) {
        parsed.webSecurity = { ...DEFAULT_WEB_SECURITY };
        saveDatabase(parsed);
      }
      // Clean any residual demo seed accounts from database
      const demoUsers = ['juara_siti', 'budi_speed', 'rina_matematika'];
      let cleaned = false;
      demoUsers.forEach((u) => {
        if (parsed.users && parsed.users[u]) {
          delete parsed.users[u];
          cleaned = true;
        }
      });
      if (parsed.tryoutHistory) {
        parsed.tryoutHistory = parsed.tryoutHistory.filter((h) => !demoUsers.includes(h.username.toLowerCase()));
      }
      if (parsed.pvpHistory) {
        parsed.pvpHistory = parsed.pvpHistory.filter((p) => !demoUsers.includes(p.username.toLowerCase()));
      }
      if (cleaned) {
        saveDatabase(parsed);
      }
      return parsed;
    }
  } catch (err) {
    console.error('Failed to load database file:', err);
  }
  defaultDb.vipPassword = 'VIP123';
  defaultDb.webSecurity = { ...DEFAULT_WEB_SECURITY };
  saveDatabase(defaultDb);
  return defaultDb;
}

function saveDatabase(db: Database) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save database file:', err);
  }
}

const db = loadDatabase();

function sanitizeUserForClient(user: UserProfile): Omit<UserProfile, 'avatarDataUrl'> {
  const { avatarDataUrl: _omit, ...safeUser } = user;
  return safeUser;
}

function decodeDataUrlToBuffer(dataUrl: string): { buffer: Buffer; mime: string; ext: string } | null {
  try {
    const matches = dataUrl.match(/^data:(image\/([a-zA-Z0-9.+_-]+))(?:;[^;,]+)*;base64,([\s\S]+)$/);
    if (!matches) return null;
    const mime = matches[1].toLowerCase();
    const rawSubtype = matches[2].toLowerCase();
    let ext = 'png';
    if (rawSubtype === 'jpeg' || rawSubtype === 'jpg' || rawSubtype === 'pjpeg') ext = 'jpg';
    else if (rawSubtype === 'webp') ext = 'webp';
    else if (rawSubtype === 'gif') ext = 'gif';
    else if (rawSubtype.includes('svg')) ext = 'svg';
    else if (rawSubtype === 'avif') ext = 'avif';
    else if (rawSubtype === 'png' || rawSubtype === 'x-png') ext = 'png';

    const cleanBase64 = matches[3].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (!buffer || buffer.length === 0) return null;
    return { buffer, mime, ext };
  } catch {
    return null;
  }
}

function ensureUserAvatarFileOnDisk(user: UserProfile): boolean {
  try {
    if (user.avatar && user.avatar.startsWith('/custom-avatars/')) {
      const safeName = path.basename(user.avatar);
      const targetPath = path.join(CUSTOM_AVATARS_DIR, safeName);
      if (user.avatarDataUrl) {
        if (!fs.existsSync(targetPath)) {
          const decoded = decodeDataUrlToBuffer(user.avatarDataUrl);
          if (decoded) {
            if (!fs.existsSync(CUSTOM_AVATARS_DIR)) {
              fs.mkdirSync(CUSTOM_AVATARS_DIR, { recursive: true });
            }
            fs.writeFileSync(targetPath, decoded.buffer);
          }
        }
      } else if (fs.existsSync(targetPath)) {
        // Backfill avatarDataUrl for photos uploaded prior to permanent DB backup
        const ext = path.extname(safeName).toLowerCase().replace('.', '');
        const mime =
          ext === 'jpg' || ext === 'jpeg'
            ? 'image/jpeg'
            : ext === 'webp'
            ? 'image/webp'
            : ext === 'gif'
            ? 'image/gif'
            : ext === 'svg'
            ? 'image/svg+xml'
            : 'image/png';
        const buf = fs.readFileSync(targetPath);
        if (buf.length > 0 && buf.length < 3 * 1024 * 1024) {
          user.avatarDataUrl = `data:${mime};base64,${buf.toString('base64')}`;
          return true;
        }
      }
    }
  } catch (e) {
    console.error('Failed to rehydrate GOD avatar file:', e);
  }
  return false;
}

// Rehydrate any saved GOD profile photos on server startup so cross-device logins always display them
let didBackfillAvatars = false;
Object.values(db.users).forEach((u) => {
  if (ensureUserAvatarFileOnDisk(u)) didBackfillAvatars = true;
});
if (didBackfillAvatars) {
  saveDatabase(db);
}

// Self-healing route for GOD profile photos: serves from disk or automatically restores from database.json backup
app.get('/custom-avatars/:filename', (req, res, next) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName) return res.status(404).end();
  const filePath = path.join(CUSTOM_AVATARS_DIR, safeName);
  if (fs.existsSync(filePath)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.sendFile(filePath);
  }
  const owner = Object.values(db.users).find(
    (u) => u.avatar === `/custom-avatars/${safeName}` && typeof u.avatarDataUrl === 'string'
  );
  if (owner?.avatarDataUrl) {
    const decoded = decodeDataUrlToBuffer(owner.avatarDataUrl);
    if (decoded) {
      try {
        if (!fs.existsSync(CUSTOM_AVATARS_DIR)) {
          fs.mkdirSync(CUSTOM_AVATARS_DIR, { recursive: true });
        }
        fs.writeFileSync(filePath, decoded.buffer);
      } catch {
        // ignore disk write error and still serve from memory
      }
      res.setHeader('Content-Type', decoded.mime);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.send(decoded.buffer);
    }
  }
  return next();
});
app.use('/custom-avatars', express.static(CUSTOM_AVATARS_DIR));

function isImageAvatarValue(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  return (
    val.startsWith('data:image/') ||
    val.startsWith('/custom-avatars/') ||
    val.startsWith('/custom-badges/') ||
    val.startsWith('http://') ||
    val.startsWith('https://')
  );
}

function saveBase64AvatarFile(username: string, dataUrl: string): string {
  try {
    const decoded = decodeDataUrlToBuffer(dataUrl);
    if (decoded) {
      const safeUser = String(username || 'god').replace(/[^a-zA-Z0-9_-]/g, '') || 'god';
      const filename = `avatar_${safeUser}_${Date.now()}.${decoded.ext}`;
      if (!fs.existsSync(CUSTOM_AVATARS_DIR)) {
        fs.mkdirSync(CUSTOM_AVATARS_DIR, { recursive: true });
      }
      fs.writeFileSync(path.join(CUSTOM_AVATARS_DIR, filename), decoded.buffer);
      return `/custom-avatars/${filename}`;
    }
  } catch (e) {
    console.error('Failed to save GOD avatar image:', e);
  }
  return dataUrl;
}

// In-Memory PvP Rooms & Client Sockets
const activeRooms = new Map<string, PvPRoom>();
const clientRooms = new Map<WebSocket, { username: string; roomCode: string | null }>();

// Helper to broadcast to all clients in a specific room
function broadcastToRoom(roomCode: string, payload: any) {
  const message = JSON.stringify(payload);
  for (const [client, info] of clientRooms.entries()) {
    if (info.roomCode === roomCode && client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
}

// REST API Endpoints
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Helper to detect secret GOD suffix ("...GOD") and Owner suffix ("...")
function parseSecretTrigger(raw: string): {
  cleanUsername: string;
  isSecretGod: boolean;
  isSecretOwner: boolean;
} {
  const trimmed = String(raw || '').trim();
  const hadDot = trimmed.endsWith('.');
  const withoutTrailingDots = trimmed.replace(/\.+$/, '');
  const hasGodSuffix = /god$/i.test(withoutTrailingDots);
  const cleanUsername = (hasGodSuffix
    ? withoutTrailingDots.replace(/god$/i, '')
    : withoutTrailingDots
  )
    .trim()
    .toLowerCase();

  return {
    cleanUsername,
    isSecretGod: hasGodSuffix,
    isSecretOwner: hasGodSuffix || hadDot,
  };
}

// Check if username is available (Secret GOD / dot trigger detection)
app.get('/api/users/check-username', (req, res) => {
  const raw = String(req.query.username || '').trim();
  const { cleanUsername, isSecretGod, isSecretOwner } = parseSecretTrigger(raw);

  if (!cleanUsername) {
    return res.status(400).json({ available: false, message: 'Username tidak boleh kosong' });
  }
  if (cleanUsername.length < 3 || cleanUsername.length > 20) {
    return res.status(400).json({ available: false, message: 'Panjang username harus 3-20 karakter' });
  }
  if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
    return res.status(400).json({ available: false, message: 'Hanya huruf, angka, dan underscore (_)' });
  }

  const existing = db.users[cleanUsername];
  if (existing) {
    ensureUserAvatarFileOnDisk(existing);
  }
  res.json({
    available: !existing,
    isSecretGod,
    isSecretOwner,
    cleanUsername,
    existingUser: existing
      ? {
          displayName: existing.displayName,
          avatar: existing.avatar,
          isGod: Boolean(existing.isGod),
          isOwner: Boolean(existing.isOwner || existing.isGod),
          godBorderStyle: existing.godBorderStyle,
          godTitleStyle: existing.godTitleStyle,
          godNameStyle: existing.godNameStyle,
        }
      : undefined,
    message: existing
      ? existing.isGod || isSecretGod
        ? 'Akun GOD Terdaftar — Foto & Gaya GOD Tersimpan!'
        : existing.isOwner
        ? '👑 Akun Owner Terdaftar'
        : 'Username sudah digunakan'
      : isSecretGod
      ? 'Mode GOD Terdeteksi! Title GOD & akses tertinggi terbuka'
      : isSecretOwner
      ? '👑 Mode Owner Terdeteksi! Akses eksklusif terbuka'
      : 'Username tersedia',
  });
});

// Register or get user profile (Secret dot trigger automatically sets isOwner: true and cleans username)
const DISTINCT_NAME_PALETTES = [
  'cyberpunk-rgb',
  'emerald-matrix',
  'sunset-flare',
  'ocean-abyss',
  'ruby-rose',
  'purple-galaxy',
  'neon-mint',
  'fire-lava',
  'ice-blue',
  'gold-glow',
  'electric-violet',
  'holographic',
];

function getDeterministicEffectForUsername(username: string): string {
  if (!username) return 'cyberpunk-rgb';
  const clean = username.replace(/^@/, '').toLowerCase().trim();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash << 5) - hash + clean.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % DISTINCT_NAME_PALETTES.length;
  return DISTINCT_NAME_PALETTES[index];
}

app.post('/api/users/register', (req, res) => {
  const {
    username,
    displayName,
    avatar,
    isOwner,
    isGod,
    activeBadgeId,
    preserveExisting,
    explicitAvatarChange,
  } = req.body;
  const rawUsername = String(username || '').trim();
  const parsed = parseSecretTrigger(rawUsername);
  const isSecretGod = parsed.isSecretGod || Boolean(isGod);
  const isSecretOwner = parsed.isSecretOwner || isSecretGod || Boolean(isOwner);
  const cleanUsername = parsed.cleanUsername;

  if (!cleanUsername || cleanUsername.length < 3 || cleanUsername.length > 20) {
    return res.status(400).json({ success: false, message: 'Username harus 3-20 karakter' });
  }
  if (!/^[a-zA-Z0-9_]+$/.test(cleanUsername)) {
    return res.status(400).json({ success: false, message: 'Format username tidak valid' });
  }

  const sanitizeDisplayName = (rawName: unknown): string => {
    const str = String(rawName || '').trim().replace(/\.+$/, '');
    const stripped = isSecretGod ? str.replace(/god$/i, '') : str;
    return stripped.trim();
  };

  let user = db.users[cleanUsername];
  const resolveAvatarForRole = (rawAv: unknown, allowPhoto: boolean, fallback = '✦'): { avatar: string; dataUrl?: string } => {
    if (typeof rawAv !== 'string' || !rawAv.trim()) return { avatar: fallback };
    if (isImageAvatarValue(rawAv)) {
      if (!allowPhoto) return { avatar: fallback };
      if (rawAv.startsWith('data:image/')) {
        return { avatar: saveBase64AvatarFile(cleanUsername, rawAv), dataUrl: rawAv };
      }
      return { avatar: rawAv };
    }
    return { avatar: rawAv };
  };

  if (!user) {
    const cleanDisp = sanitizeDisplayName(displayName) || cleanUsername;
    const resolvedAv = resolveAvatarForRole(avatar, isSecretGod, '✦');
    user = {
      username: cleanUsername,
      displayName: cleanDisp,
      avatar: resolvedAv.avatar,
      avatarDataUrl: resolvedAv.dataUrl,
      createdAt: new Date().toISOString(),
      totalScore: 0,
      tryoutMatches: 0,
      tryoutAvgAccuracy: 0,
      pvpMatches: 0,
      pvpWins: 0,
      isGod: isSecretGod,
      isOwner: isSecretOwner,
      isVip: isSecretOwner,
      activeBadgeId: activeBadgeId || (isSecretOwner ? 'owner_crown' : undefined),
      ownerThemeId: isSecretGod ? 'inferno-lava' : isSecretOwner ? 'royal-gold' : undefined,
      ownerNameEffect: isSecretGod ? 'crimson-inferno' : isSecretOwner ? 'gold-glow' : 'default',
      ownerNameAnimation: isSecretGod ? 'flame-flicker' : isSecretOwner ? 'shimmer' : 'none',
    };
    db.users[cleanUsername] = user;
    saveDatabase(db);
  } else {
    ensureUserAvatarFileOnDisk(user);
    // If existing user logs in with secret GOD or dot trigger, grant/preserve privileges
    if (isSecretGod) {
      user.isGod = true;
      user.isOwner = true;
      user.isVip = true;
      if (!user.activeBadgeId) {
        user.activeBadgeId = 'owner_crown';
      }
      if (!user.ownerThemeId || user.ownerThemeId === 'default') {
        user.ownerThemeId = 'inferno-lava';
      }
      if (!user.ownerNameEffect || user.ownerNameEffect === 'default' || user.ownerNameEffect === 'gold-glow') {
        user.ownerNameEffect = 'crimson-inferno';
      }
      if (!user.ownerNameAnimation || user.ownerNameAnimation === 'none') {
        user.ownerNameAnimation = 'flame-flicker';
      }
    } else if (isSecretOwner) {
      user.isOwner = true;
      user.isVip = true;
      if (!user.activeBadgeId) {
        user.activeBadgeId = 'owner_crown';
      }
      if (!user.ownerThemeId) {
        user.ownerThemeId = 'royal-gold';
      }
      if (!user.ownerNameEffect || user.ownerNameEffect === 'default') {
        user.ownerNameEffect = 'sovereign-gold';
      }
      if (!user.ownerNameAnimation) {
        user.ownerNameAnimation = 'sovereign-float';
      }
    }
    // If user is VIP (non-owner/non-god) but has default effect, give them cyberpunk-rgb
    if (user.isVip && !user.isOwner && !user.isGod && (!user.ownerNameEffect || user.ownerNameEffect === 'default')) {
      user.ownerNameEffect = 'cyberpunk-rgb';
    }
    // Prevent non-GOD accounts from holding GOD-exclusive crimson-inferno style or photo avatar
    if (!user.isGod) {
      if (user.ownerNameEffect === 'crimson-inferno') {
        user.ownerNameEffect = user.isOwner ? 'sovereign-gold' : user.isVip ? 'cyberpunk-rgb' : 'default';
      }
      if (isImageAvatarValue(user.avatar)) {
        user.avatar = '✦';
        user.avatarDataUrl = undefined;
      }
    }
    // Prevent non-Owner/non-GOD accounts from holding Owner-exclusive Sovereign styles or animations
    if (!user.isOwner && !user.isGod) {
      const ownerOnlyEffects = ['sovereign-gold', 'celestial-aegis', 'imperial-amethyst', 'royal-emerald'];
      const ownerOnlyAnims = ['sovereign-float', 'royal-aurora', 'starlight-drift'];
      if (user.ownerNameEffect && ownerOnlyEffects.includes(user.ownerNameEffect)) {
        user.ownerNameEffect = user.isVip ? 'cyberpunk-rgb' : 'default';
      }
      if (user.ownerNameAnimation && ownerOnlyAnims.includes(user.ownerNameAnimation)) {
        user.ownerNameAnimation = 'none';
      }
    }
    // If user is neither god, owner, nor vip, ensure effect is default
    if (!user.isGod && !user.isOwner && !user.isVip) {
      user.ownerNameEffect = 'default';
      user.ownerNameAnimation = 'none';
    }
    const cleanDisp = sanitizeDisplayName(displayName);
    if (cleanDisp && !preserveExisting) {
      user.displayName = cleanDisp;
    } else if (cleanDisp && !user.displayName) {
      user.displayName = cleanDisp;
    }

    // CRITICAL: Never overwrite a saved GOD custom profile photo during cross-device login!
    const hasSavedGodPhoto = Boolean(user.isGod && isImageAvatarValue(user.avatar));
    const shouldUpdateAvatar =
      Boolean(avatar) &&
      !preserveExisting &&
      (!hasSavedGodPhoto || Boolean(explicitAvatarChange) || isImageAvatarValue(avatar));

    if (shouldUpdateAvatar) {
      const resolvedAv = resolveAvatarForRole(
        avatar,
        Boolean(user.isGod),
        isImageAvatarValue(user.avatar) && !user.isGod ? '✦' : user.avatar || '✦'
      );
      user.avatar = resolvedAv.avatar;
      if (resolvedAv.dataUrl) {
        user.avatarDataUrl = resolvedAv.dataUrl;
      } else if (!isImageAvatarValue(resolvedAv.avatar)) {
        user.avatarDataUrl = undefined;
      }
    }

    if (activeBadgeId && (user.isOwner || user.isGod) && (!preserveExisting || !user.activeBadgeId)) {
      user.activeBadgeId = activeBadgeId;
    }
    saveDatabase(db);
  }

  res.json({ success: true, user: sanitizeUserForClient(user) });
});

// Update Name, Visual Style & Badge in Database
app.post('/api/users/owner-style', (req, res) => {
  const {
    username,
    displayName,
    ownerThemeId,
    ownerNameEffect,
    ownerNameAnimation,
    activeBadgeId,
    godBorderStyle,
    godTitleStyle,
    godNameStyle,
    godDisplayRole,
  } = req.body;
  const cleanUsername = String(username || '').replace(/\.+$/, '').trim().toLowerCase();

  const user = db.users[cleanUsername];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }

  // 1. Display name (custom name) is available for ALL users (akun biasa, VIP, & Owner)!
  if (displayName && typeof displayName === 'string') {
    const cleanName = displayName.trim().slice(0, 30);
    if (cleanName.length > 0) {
      user.displayName = cleanName;
    }
  }

  // 2. Custom name color effects & animations are EXCLUSIVE to VIP, Owner, & GOD!
  //    'crimson-inferno' (devil/GOD style) is strictly restricted to isGod accounts only.
  const isPrivileged = Boolean(user.isGod || user.isOwner || user.isVip);
  const ownerOnlyEffects = ['sovereign-gold', 'celestial-aegis', 'imperial-amethyst', 'royal-emerald'];
  const ownerOnlyAnims = ['sovereign-float', 'royal-aurora', 'starlight-drift'];
  if (isPrivileged) {
    if (ownerNameEffect && typeof ownerNameEffect === 'string') {
      if (ownerNameEffect === 'crimson-inferno' && !user.isGod) {
        user.ownerNameEffect = user.isOwner ? 'sovereign-gold' : 'cyberpunk-rgb';
      } else if (ownerOnlyEffects.includes(ownerNameEffect) && !user.isOwner && !user.isGod) {
        user.ownerNameEffect = 'cyberpunk-rgb';
      } else {
        user.ownerNameEffect = ownerNameEffect;
      }
    }
    if (ownerNameAnimation && typeof ownerNameAnimation === 'string') {
      if (ownerOnlyAnims.includes(ownerNameAnimation) && !user.isOwner && !user.isGod) {
        user.ownerNameAnimation = 'none';
      } else {
        user.ownerNameAnimation = ownerNameAnimation;
      }
    }
  } else {
    // Non-VIP users cannot use custom color effects or animations
    user.ownerNameEffect = 'default';
    user.ownerNameAnimation = 'none';
  }

  // 3. Profile Card Glass Theme (available for all users so public profiles look distinctive)
  if (ownerThemeId && typeof ownerThemeId === 'string') {
    user.ownerThemeId = ownerThemeId;
  }

  // 4. Badges can only be modified if user is owner/god
  if (activeBadgeId && (user.isOwner || user.isGod)) {
    if (typeof activeBadgeId === 'string' && activeBadgeId.startsWith('data:image/')) {
      try {
        const matches = activeBadgeId.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
        if (matches) {
          const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1].replace('+xml', '');
          const buffer = Buffer.from(matches[2], 'base64');
          const filename = `badge_${cleanUsername}_${Date.now()}.${ext}`;
          const badgesDir = path.join(process.cwd(), 'public', 'custom-badges');
          if (!fs.existsSync(badgesDir)) {
            fs.mkdirSync(badgesDir, { recursive: true });
          }
          const filePath = path.join(badgesDir, filename);
          fs.writeFileSync(filePath, buffer);
          user.activeBadgeId = `/custom-badges/${filename}`;
        } else {
          user.activeBadgeId = activeBadgeId;
        }
      } catch (e) {
        user.activeBadgeId = activeBadgeId;
      }
    } else {
      user.activeBadgeId = activeBadgeId;
    }
  }

  // 5. Exclusive GOD Elemental Styles (Border, Title, Name)
  if (user.isGod) {
    const validGodStyles = [
      'inferno-red',
      'celestial-blue',
      'emerald-venom',
      'solar-gold',
      'abyss-violet',
      'frost-cyan',
      'sakura-phantom',
    ];
    if (typeof godBorderStyle === 'string' && validGodStyles.includes(godBorderStyle)) {
      user.godBorderStyle = godBorderStyle;
    }
    if (typeof godTitleStyle === 'string' && validGodStyles.includes(godTitleStyle)) {
      user.godTitleStyle = godTitleStyle;
    }
    if (typeof godNameStyle === 'string' && validGodStyles.includes(godNameStyle)) {
      user.godNameStyle = godNameStyle;
    }
    if (typeof godDisplayRole === 'string' && ['god', 'owner', 'vip'].includes(godDisplayRole)) {
      user.godDisplayRole = godDisplayRole;
    }
  }

  saveDatabase(db);

  res.json({
    success: true,
    user: sanitizeUserForClient(user),
    message: user.isGod
      ? `Pengaturan gaya GOD berhasil disimpan untuk @${cleanUsername}!`
      : user.isOwner
      ? `Pengaturan gaya Owner berhasil disimpan untuk @${cleanUsername}!`
      : user.isVip
      ? `Pengaturan warna nama VIP berhasil disimpan untuk @${cleanUsername}!`
      : `Nama tampilan berhasil disimpan untuk @${cleanUsername}! (Fitur warna & efek khusus member VIP)`,
  });
});

// GOD-Exclusive Full Profile & Leaderboard Stats Editor (Likes, Views, PvP, Tryout, Leaderboard Score)
app.post('/api/owner/edit-user-stats', (req, res) => {
  const {
    actorUsername,
    targetUsername,
    displayName,
    bio,
    totalScore,
    profileLikes,
    profileViews,
    pvpMatches,
    pvpWins,
    tryoutMatches,
    tryoutAvgAccuracy,
  } = req.body || {};

  const cleanActor = parseSecretTrigger(String(actorUsername || '')).cleanUsername;
  const cleanTarget = parseSecretTrigger(String(targetUsername || '')).cleanUsername;
  const actor = db.users[cleanActor];

  if (!actor || !actor.isGod) {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak! Hanya akun GOD yang dapat mengedit statistik & skor profil.',
    });
  }

  const target = db.users[cleanTarget];
  if (!target) {
    return res.status(404).json({ success: false, message: 'Pengguna target tidak ditemukan.' });
  }

  if (typeof displayName === 'string' && displayName.trim().length > 0) {
    target.displayName = displayName.trim().slice(0, 30);
  }
  if (typeof bio === 'string') {
    target.bio = bio.trim().slice(0, 140);
  }
  const toNonNegInt = (val: unknown): number | null => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
  };
  const nextTotalScore = toNonNegInt(totalScore);
  if (nextTotalScore !== null) target.totalScore = nextTotalScore;

  const nextLikes = toNonNegInt(profileLikes);
  if (nextLikes !== null) target.profileLikes = nextLikes;

  const nextViews = toNonNegInt(profileViews);
  if (nextViews !== null) target.profileViews = nextViews;

  const nextPvpMatches = toNonNegInt(pvpMatches);
  if (nextPvpMatches !== null) target.pvpMatches = nextPvpMatches;

  const nextPvpWins = toNonNegInt(pvpWins);
  if (nextPvpWins !== null) target.pvpWins = nextPvpWins;

  const nextTryoutMatches = toNonNegInt(tryoutMatches);
  if (nextTryoutMatches !== null) target.tryoutMatches = nextTryoutMatches;

  if (tryoutAvgAccuracy !== undefined && Number.isFinite(Number(tryoutAvgAccuracy))) {
    target.tryoutAvgAccuracy = Math.max(0, Math.min(100, Math.round(Number(tryoutAvgAccuracy) * 10) / 10));
  }

  saveDatabase(db);
  res.json({
    success: true,
    user: {
      ...sanitizeUserForClient(target),
      profileViews: target.profileViews || 0,
      profileLikes: typeof target.profileLikes === 'number' ? target.profileLikes : (Array.isArray(target.likedBy) ? target.likedBy.length : 0),
    },
    message: `Statistik & skor @${target.username} berhasil diperbarui!`,
  });
});

// Toggle / Activate VIP Status Endpoint
app.post('/api/users/toggle-vip', (req, res) => {
  const { username, passCode, grantVip, targetUsername } = req.body;
  const cleanRequester = String(username || '').replace(/\.+$/, '').trim().toLowerCase();
  const requester = db.users[cleanRequester];

  if (!requester) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }

  // Case 1: Owner / GOD grants/revokes VIP to another user directly
  if (targetUsername && (requester.isOwner || requester.isGod)) {
    const cleanTarget = String(targetUsername).replace(/\.+$/, '').trim().toLowerCase();
    const targetUser = db.users[cleanTarget];
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Pengguna target tidak ditemukan' });
    }
    targetUser.isVip = typeof grantVip === 'boolean' ? grantVip : !targetUser.isVip;
    if (targetUser.isVip && (!targetUser.ownerNameEffect || targetUser.ownerNameEffect === 'default')) {
      targetUser.ownerNameEffect = 'cyberpunk-rgb';
    } else if (!targetUser.isVip && !targetUser.isOwner && !targetUser.isGod) {
      targetUser.ownerNameEffect = 'default';
      targetUser.ownerNameAnimation = 'none';
    }
    saveDatabase(db);
    return res.json({
      success: true,
      user: targetUser,
      message: `Status VIP @${cleanTarget} berhasil ${targetUser.isVip ? 'diaktifkan' : 'dinonaktifkan'}!`,
    });
  }

  // Case 2: User activates VIP status using PASSWORD
  const inputCode = String(passCode || '').trim();
  if (!inputCode) {
    return res.status(400).json({
      success: false,
      message: 'Password VIP wajib diisi! Masukkan password untuk mengaktifkan status VIP.',
    });
  }

  const currentVipPass = (db.vipPassword || 'VIP123').trim();
  const validCodes = [
    currentVipPass.toUpperCase(),
    'VIP123',
    'VIP2025',
    'VIP2026',
    'WAYGROUNDVIP',
    'SULTAN',
    'VIPPASS',
    'VIP'
  ];

  if (validCodes.includes(inputCode.toUpperCase()) || inputCode === currentVipPass) {
    requester.isVip = true;
    if (!requester.ownerNameEffect || requester.ownerNameEffect === 'default') {
      requester.ownerNameEffect = 'cyberpunk-rgb';
    }
    saveDatabase(db);
    return res.json({
      success: true,
      user: requester,
      message: 'Password VIP Valid! Selamat, akun Anda kini berstatus VIP Wayground. Seluruh Fitur Warna Nama Neon, Animasi Teks, 4 Tema Owner, & Lencana VIP telah aktif!',
    });
  } else {
    return res.status(401).json({
      success: false,
      message: 'Password VIP salah! Silakan coba lagi atau tanyakan password kepada Owner.',
    });
  }
});

// Get VIP Password (Owner & GOD Only)
app.get('/api/vip/password', (req, res) => {
  const username = String(req.query.username || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[username];
  if (!user || (!user.isOwner && !user.isGod)) {
    return res.status(403).json({ success: false, message: 'Hanya Owner/GOD yang berhak melihat password VIP' });
  }
  res.json({
    success: true,
    vipPassword: db.vipPassword || 'VIP123',
  });
});

// Update VIP Password (Owner & GOD Only)
app.post('/api/vip/password', (req, res) => {
  const { username, newPassword } = req.body;
  const cleanUsername = String(username || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[cleanUsername];
  if (!user || (!user.isOwner && !user.isGod)) {
    return res.status(403).json({ success: false, message: 'Hanya Owner/GOD yang berhak mengubah password VIP' });
  }
  const cleanPass = String(newPassword || '').trim();
  if (!cleanPass || cleanPass.length < 3) {
    return res.status(400).json({ success: false, message: 'Password VIP minimal 3 karakter' });
  }
  db.vipPassword = cleanPass;
  saveDatabase(db);
  res.json({
    success: true,
    vipPassword: db.vipPassword,
    message: `Password VIP berhasil diperbarui menjadi "${cleanPass}"!`,
  });
});

// GOD-Exclusive Profile Photo Upload / Avatar Update Endpoint
app.post('/api/users/avatar', (req, res) => {
  try {
    const { username, avatar, isGod, displayName } = req.body || {};
    const parsed = parseSecretTrigger(String(username || ''));
    const cleanUsername = parsed.cleanUsername;

    if (!cleanUsername) {
      return res.status(400).json({ success: false, message: 'Username tidak valid' });
    }

    let user = db.users[cleanUsername];

    // Auto-rehydrate GOD account if database was reset while user still has an active GOD session
    if (!user && (parsed.isSecretGod || Boolean(isGod))) {
      user = {
        username: cleanUsername,
        displayName: String(displayName || cleanUsername).trim() || cleanUsername,
        avatar: '✦',
        createdAt: new Date().toISOString(),
        totalScore: 0,
        tryoutMatches: 0,
        tryoutAvgAccuracy: 0,
        pvpMatches: 0,
        pvpWins: 0,
        isGod: true,
        isOwner: true,
        isVip: true,
        activeBadgeId: 'owner_crown',
        ownerThemeId: 'inferno-lava',
        ownerNameEffect: 'crimson-inferno',
        ownerNameAnimation: 'flame-flicker',
      };
      db.users[cleanUsername] = user;
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan. Silakan masuk ulang.' });
    }

    if (parsed.isSecretGod) {
      user.isGod = true;
      user.isOwner = true;
      user.isVip = true;
    }

    if (isImageAvatarValue(avatar) && !user.isGod) {
      return res.status(403).json({
        success: false,
        message: 'Foto profil khusus hanya dapat digunakan oleh akun GOD!',
      });
    }

    if (!avatar || typeof avatar !== 'string') {
      return res.status(400).json({ success: false, message: 'Avatar tidak valid' });
    }

    if (avatar.startsWith('data:image/')) {
      user.avatar = saveBase64AvatarFile(cleanUsername, avatar);
      user.avatarDataUrl = avatar;
    } else {
      user.avatar = avatar;
      if (!isImageAvatarValue(avatar)) {
        user.avatarDataUrl = undefined;
      }
    }

    saveDatabase(db);
    res.json({
      success: true,
      user: sanitizeUserForClient(user),
      message: isImageAvatarValue(user.avatar)
        ? 'Foto profil GOD berhasil disimpan permanen!'
        : 'Avatar simbol berhasil diperbarui!',
    });
  } catch (err) {
    console.error('Error updating avatar:', err);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server saat menyimpan foto profil.' });
  }
});

// Public Web Security Status (returns protection toggle & hint, never exposes password)
app.get('/api/security/status', (req, res) => {
  const sec = db.webSecurity || DEFAULT_WEB_SECURITY;
  res.json({
    success: true,
    isProtected: Boolean(sec.isProtected),
    hint: sec.hint || '',
  });
});

// Public Web Password Verification Endpoint
app.post('/api/security/verify', (req, res) => {
  const sec = db.webSecurity || DEFAULT_WEB_SECURITY;
  if (!sec.isProtected) {
    return res.json({ success: true });
  }
  const inputPass = String(req.body?.password || '').trim();
  if (inputPass === String(sec.password || '').trim()) {
    return res.json({ success: true });
  }
  return res.status(401).json({
    success: false,
    message: 'Kata sandi salah. Silakan hubungi GOD / pengelola kuis untuk mendapatkan akses.',
  });
});

// Get Full Web Security Config (Strictly GOD-Only)
app.get('/api/security/config', (req, res) => {
  const username = String(req.query.username || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[username];
  if (!user || !user.isGod) {
    return res.status(403).json({
      success: false,
      message: 'Hanya akun GOD yang berhak mengakses pengaturan password web!',
    });
  }
  const sec = db.webSecurity || DEFAULT_WEB_SECURITY;
  res.json({
    success: true,
    password: sec.password,
    isProtected: Boolean(sec.isProtected),
    hint: sec.hint || '',
  });
});

// Update Web Security Password / Toggle / Hint Anytime (Strictly GOD-Only)
app.post('/api/security/config', (req, res) => {
  const { username, password, isProtected, hint } = req.body;
  const cleanUsername = String(username || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[cleanUsername];

  if (!user || !user.isGod) {
    return res.status(403).json({
      success: false,
      message: 'Hanya akun GOD yang berhak mengganti password web!',
    });
  }

  const nextProtected = typeof isProtected === 'boolean' ? isProtected : Boolean(db.webSecurity?.isProtected ?? true);
  const nextPassword = typeof password === 'string' ? password.trim() : (db.webSecurity?.password || DEFAULT_WEB_SECURITY.password);
  const nextHint = typeof hint === 'string' ? hint.trim().slice(0, 80) : (db.webSecurity?.hint || '');

  if (nextProtected && !nextPassword) {
    return res.status(400).json({
      success: false,
      message: 'Password web tidak boleh kosong saat proteksi aktif!',
    });
  }

  db.webSecurity = {
    password: nextPassword || DEFAULT_WEB_SECURITY.password,
    isProtected: nextProtected,
    hint: nextHint,
  };
  saveDatabase(db);

  res.json({
    success: true,
    password: db.webSecurity.password,
    isProtected: db.webSecurity.isProtected,
    hint: db.webSecurity.hint,
    message: 'Password & keamanan web berhasil diperbarui!',
  });
});

// Update Owner Active Badge ID in Database
app.post('/api/users/badge', (req, res) => {
  const { username, activeBadgeId } = req.body;
  const cleanUsername = String(username || '').replace(/\.+$/, '').trim().toLowerCase();

  const user = db.users[cleanUsername];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }

  // If badge is base64 data URL, save file to /public/custom-badges/
  if (activeBadgeId && typeof activeBadgeId === 'string' && activeBadgeId.startsWith('data:image/')) {
    try {
      const matches = activeBadgeId.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
      if (matches) {
        const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1].replace('+xml', '');
        const buffer = Buffer.from(matches[2], 'base64');
        const filename = `badge_${cleanUsername}_${Date.now()}.${ext}`;
        const badgesDir = path.join(process.cwd(), 'public', 'custom-badges');
        if (!fs.existsSync(badgesDir)) {
          fs.mkdirSync(badgesDir, { recursive: true });
        }
        const filePath = path.join(badgesDir, filename);
        fs.writeFileSync(filePath, buffer);
        user.activeBadgeId = `/custom-badges/${filename}`;
      } else {
        user.activeBadgeId = activeBadgeId;
      }
    } catch (e) {
      console.error('Failed to write custom badge image file:', e);
      user.activeBadgeId = activeBadgeId;
    }
  } else {
    user.activeBadgeId = activeBadgeId;
  }

  if (!user.isOwner && !user.isGod) {
    // If setting a badge, promote to owner
    user.isOwner = true;
  }
  saveDatabase(db);

  res.json({ success: true, user, message: 'Badge Owner berhasil diperbarui di database publik!' });
});

// List all custom badges stored in public/custom-badges directory
app.get('/api/custom-badges', (req, res) => {
  try {
    const badgesDir = path.join(process.cwd(), 'public', 'custom-badges');
    if (!fs.existsSync(badgesDir)) {
      fs.mkdirSync(badgesDir, { recursive: true });
    }
    const files = fs.readdirSync(badgesDir);
    const badges = files
      .filter((file) => !file.startsWith('.') && file !== '.gitkeep')
      .map((file) => {
        const stats = fs.statSync(path.join(badgesDir, file));
        const cleanName = file
          .replace(/\.[^/.]+$/, '')
          .replace(/^[0-9_]+/, '')
          .replace(/^badge_[^_]+_/, '')
          .replace(/[_-]+/g, ' ')
          .trim();

        return {
          id: `/custom-badges/${file}`,
          filename: file,
          name: cleanName ? `Badge: ${cleanName}` : `Custom Badge (${file})`,
          url: `/custom-badges/${file}`,
          createdAt: stats.birthtimeMs || stats.mtimeMs,
          sizeBytes: stats.size,
          sizeFormatted: `${(stats.size / 1024).toFixed(1)} KB`,
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ success: true, badges });
  } catch (err) {
    console.error('Failed to read custom badges directory:', err);
    res.status(500).json({ success: false, badges: [], message: 'Gagal membaca folder custom-badges' });
  }
});

// Update Public Profile Bio, Visibility & Glass Card Theme
app.post('/api/users/bio', (req, res) => {
  const { username, bio, isProfilePublic, ownerThemeId } = req.body;
  const cleanUsername = String(username || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[cleanUsername];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  if (typeof bio === 'string') {
    user.bio = bio.trim().slice(0, 140);
  }
  if (typeof isProfilePublic === 'boolean') {
    user.isProfilePublic = isProfilePublic;
  }
  if (typeof ownerThemeId === 'string' && ownerThemeId.trim()) {
    user.ownerThemeId = ownerThemeId.trim();
  }
  saveDatabase(db);
  res.json({
    success: true,
    user,
    message: 'Profil publik berhasil diperbarui!',
  });
});

// Increment Profile View Counter (when another visitor views a public profile)
app.post('/api/users/:username/view', (req, res) => {
  const target = req.params.username.replace(/\.+$/, '').trim().toLowerCase();
  const viewer = String(req.body?.viewerUsername || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[target];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  if (viewer !== target) {
    user.profileViews = (user.profileViews || 0) + 1;
    saveDatabase(db);
  }
  res.json({
    success: true,
    profileViews: user.profileViews || 0,
  });
});

// Toggle Like / Apresiasi on a Public Profile
app.post('/api/users/:username/like', (req, res) => {
  const target = req.params.username.replace(/\.+$/, '').trim().toLowerCase();
  const liker = String(req.body?.likerUsername || '').replace(/\.+$/, '').trim().toLowerCase();
  const user = db.users[target];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  if (!liker) {
    return res.status(400).json({ success: false, message: 'Login diperlukan untuk menyukai profil' });
  }
  if (liker === target) {
    return res.status(400).json({ success: false, message: 'Tidak bisa menyukai profil sendiri' });
  }

  const likedBy = Array.isArray(user.likedBy) ? [...user.likedBy] : [];
  const currentLikes = typeof user.profileLikes === 'number' ? user.profileLikes : likedBy.length;
  const existingIdx = likedBy.indexOf(liker);
  let liked = false;
  if (existingIdx >= 0) {
    likedBy.splice(existingIdx, 1);
    liked = false;
    user.profileLikes = Math.max(0, currentLikes - 1);
  } else {
    likedBy.push(liker);
    liked = true;
    user.profileLikes = currentLikes + 1;
  }
  user.likedBy = likedBy;
  saveDatabase(db);

  res.json({
    success: true,
    liked,
    profileLikes: user.profileLikes,
    likedBy: user.likedBy,
  });
});

// Public Community Profiles Directory (Discover & View All Public Profiles)
app.get('/api/profiles', (req, res) => {
  const userList = Object.values(db.users)
    .filter((u) => u.isProfilePublic !== false)
    .map((u) => ({
      username: u.username,
      displayName: u.displayName,
      avatar: u.avatar,
      bio: u.bio || '',
      isProfilePublic: u.isProfilePublic !== false,
      profileViews: u.profileViews || 0,
      profileLikes: typeof u.profileLikes === 'number' ? u.profileLikes : (Array.isArray(u.likedBy) ? u.likedBy.length : 0),
      likedBy: Array.isArray(u.likedBy) ? u.likedBy : [],
      totalScore: u.totalScore,
      pvpMatches: u.pvpMatches,
      pvpWins: u.pvpWins,
      tryoutMatches: u.tryoutMatches,
      tryoutAvgAccuracy: u.tryoutAvgAccuracy,
      lastActive: u.createdAt,
      isGod: Boolean(u.isGod),
      isOwner: Boolean(u.isOwner || u.isGod),
      isVip: Boolean(u.isVip || u.isOwner || u.isGod),
      activeBadgeId: u.activeBadgeId || (u.isOwner || u.isGod ? 'owner_crown' : undefined),
      ownerThemeId: u.ownerThemeId || (u.isGod ? 'inferno-lava' : u.isOwner ? 'royal-gold' : 'default'),
      ownerNameEffect: u.ownerNameEffect || (u.isGod ? 'crimson-inferno' : u.isOwner ? 'gold-glow' : 'default'),
      ownerNameAnimation: u.ownerNameAnimation || (u.isGod ? 'flame-flicker' : u.isOwner ? 'shimmer' : 'none'),
      godBorderStyle: u.isGod ? (u.godBorderStyle || 'inferno-red') : undefined,
      godTitleStyle: u.isGod ? (u.godTitleStyle || 'inferno-red') : undefined,
      godNameStyle: u.isGod ? (u.godNameStyle || 'inferno-red') : undefined,
      godDisplayRole: u.isGod ? (u.godDisplayRole || 'god') : undefined,
    }));

  userList.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.profileLikes - a.profileLikes || b.profileViews - a.profileViews;
  });

  const ranked = userList.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  res.json({ success: true, profiles: ranked });
});

// Get user profile & history (for transparent public view)
app.get('/api/users/:username', (req, res) => {
  const target = parseSecretTrigger(req.params.username).cleanUsername;
  const user = db.users[target];
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  ensureUserAvatarFileOnDisk(user);

  const tryoutHistory = db.tryoutHistory
    .filter((h) => h.username.toLowerCase() === target)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const pvpHistory = db.pvpHistory
    .filter((h) => h.username.toLowerCase() === target)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  res.json({
    success: true,
    user: {
      ...sanitizeUserForClient(user),
      bio: user.bio || '',
      isProfilePublic: user.isProfilePublic !== false,
      profileViews: user.profileViews || 0,
      profileLikes: typeof user.profileLikes === 'number' ? user.profileLikes : (Array.isArray(user.likedBy) ? user.likedBy.length : 0),
      likedBy: Array.isArray(user.likedBy) ? user.likedBy : [],
    },
    tryoutHistory,
    pvpHistory,
  });
});

// Global Leaderboard (Publicly visible with score, owner status, and active badge)
app.get('/api/leaderboard', (req, res) => {
  const userList = Object.values(db.users).map((u) => {
    return {
      username: u.username,
      displayName: u.displayName,
      avatar: u.avatar,
      bio: u.bio || '',
      isProfilePublic: u.isProfilePublic !== false,
      profileViews: u.profileViews || 0,
      profileLikes: typeof u.profileLikes === 'number' ? u.profileLikes : (Array.isArray(u.likedBy) ? u.likedBy.length : 0),
      likedBy: Array.isArray(u.likedBy) ? u.likedBy : [],
      totalScore: u.totalScore,
      pvpMatches: u.pvpMatches,
      pvpWins: u.pvpWins,
      tryoutMatches: u.tryoutMatches,
      tryoutAvgAccuracy: u.tryoutAvgAccuracy,
      lastActive: u.createdAt,
      isGod: Boolean(u.isGod),
      isOwner: Boolean(u.isOwner || u.isGod),
      isVip: Boolean(u.isVip || u.isOwner || u.isGod),
      activeBadgeId: u.activeBadgeId || (u.isOwner || u.isGod ? 'owner_crown' : undefined),
      ownerThemeId: u.ownerThemeId || (u.isGod ? 'inferno-lava' : u.isOwner ? 'royal-gold' : 'default'),
      ownerNameEffect: u.ownerNameEffect || (u.isGod ? 'crimson-inferno' : u.isOwner ? 'gold-glow' : 'default'),
      ownerNameAnimation: u.ownerNameAnimation || (u.isGod ? 'flame-flicker' : u.isOwner ? 'shimmer' : 'none'),
      godBorderStyle: u.isGod ? (u.godBorderStyle || 'inferno-red') : undefined,
      godTitleStyle: u.isGod ? (u.godTitleStyle || 'inferno-red') : undefined,
      godNameStyle: u.isGod ? (u.godNameStyle || 'inferno-red') : undefined,
      godDisplayRole: u.isGod ? (u.godDisplayRole || 'god') : undefined,
    };
  });

  // Sort by totalScore descending, then pvpWins
  userList.sort((a, b) => {
    if (b.totalScore !== a.totalScore) {
      return b.totalScore - a.totalScore;
    }
    return b.pvpWins - a.pvpWins;
  });

  // Assign ranks
  const ranked = userList.map((entry, index) => ({
    ...entry,
    rank: index + 1,
  }));

  res.json({ success: true, leaderboard: ranked });
});

// Record Tryout History
app.post('/api/history/tryout', (req, res) => {
  const { username, quizTitle, score, accuracy, correctCount, totalQuestions, timeSpentSeconds } = req.body;
  const cleanUsername = String(username || '').trim().toLowerCase();

  const user = db.users[cleanUsername];
  if (!user) {
    return res.status(404).json({ success: false, message: 'User tidak ditemukan' });
  }

  const record: TryoutHistoryItem = {
    id: `tryout-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    username: cleanUsername,
    quizTitle: quizTitle || 'Latihan Tryout',
    score: Number(score) || 0,
    accuracy: Number(accuracy) || 0,
    correctCount: Number(correctCount) || 0,
    totalQuestions: Number(totalQuestions) || 0,
    timeSpentSeconds: Number(timeSpentSeconds) || 0,
    date: new Date().toISOString(),
  };

  db.tryoutHistory.unshift(record);

  // Update user stats
  const currentTotal = user.tryoutMatches;
  const newTotal = currentTotal + 1;
  const currentSum = user.tryoutAvgAccuracy * currentTotal;
  const newAvg = (currentSum + record.accuracy) / newTotal;

  user.tryoutMatches = newTotal;
  user.tryoutAvgAccuracy = Math.round(newAvg * 10) / 10;
  user.totalScore += record.score;

  saveDatabase(db);
  res.json({ success: true, record, user });
});

// Record PvP History (called when PvP finishes or via server WS finalize)
app.post('/api/history/pvp', (req, res) => {
  const { results, roomCode, roomName, quizTitle, totalQuestions } = req.body;
  if (!Array.isArray(results)) {
    return res.status(400).json({ success: false, message: 'Results array diperlukan' });
  }

  const allUsernames = results.map((r) => r.username);

  results.forEach((r) => {
    const cleanUsername = String(r.username || '').trim().toLowerCase();
    const user = db.users[cleanUsername];
    if (user) {
      const opponents = allUsernames.filter((u) => u.toLowerCase() !== cleanUsername);
      const record: PvPHistoryItem = {
        id: `pvp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        username: cleanUsername,
        roomCode: roomCode || 'WG-PVP',
        roomName: roomName || 'Room Pertandingan',
        quizTitle: quizTitle || 'PvP Flashcard',
        score: Number(r.score) || 0,
        rank: Number(r.rank) || 1,
        totalPlayers: results.length,
        opponents,
        correctCount: Number(r.correctCount) || 0,
        totalQuestions: Number(totalQuestions) || 0,
        date: new Date().toISOString(),
      };

      db.pvpHistory.unshift(record);
      user.pvpMatches += 1;
      if (r.rank === 1) {
        user.pvpWins += 1;
      }
      user.totalScore += record.score;
    }
  });

  saveDatabase(db);
  res.json({ success: true, message: 'PvP history saved' });
});

// Clear / Remove Demo Data from Database Endpoint
app.post('/api/admin/clean-demo-data', (req, res) => {
  const demoUsernames = ['juara_siti', 'budi_speed', 'rina_matematika', 'demo_user', 'bot_1', 'bot_2'];
  demoUsernames.forEach((u) => {
    delete db.users[u];
  });
  db.tryoutHistory = db.tryoutHistory.filter((h) => !demoUsernames.includes(h.username.toLowerCase()));
  db.pvpHistory = db.pvpHistory.filter((p) => !demoUsernames.includes(p.username.toLowerCase()));
  saveDatabase(db);
  res.json({ success: true, message: 'Data demo di leaderboard berhasil dibersihkan!' });
});

// List Active Waiting Rooms
app.get('/api/rooms', (req, res) => {
  const rooms = Array.from(activeRooms.values())
    .filter((r) => r.status === 'waiting')
    .map((r) => {
      const hostUser = db.users[r.hostUsername.toLowerCase()];
      const isHostGod = Boolean(hostUser?.isGod);
      const isHostOwner = Boolean(hostUser?.isOwner || isHostGod);
      return {
        code: r.code,
        name: r.name,
        hostUsername: r.hostUsername,
        isHostGod,
        isHostOwner,
        hostBadgeId: hostUser?.activeBadgeId,
        hostNameEffect: hostUser?.ownerNameEffect || (isHostGod ? 'crimson-inferno' : isHostOwner ? 'gold-glow' : 'default'),
        hostNameAnimation: hostUser?.ownerNameAnimation || (isHostGod ? 'flame-flicker' : isHostOwner ? 'shimmer' : 'none'),
        hostGodTitleStyle: isHostGod ? hostUser?.godTitleStyle : undefined,
        hostGodNameStyle: isHostGod ? hostUser?.godNameStyle : undefined,
        hostGodDisplayRole: isHostGod ? (hostUser?.godDisplayRole || 'god') : undefined,
        playerCount: r.players.length,
        quizTitle: r.quizTitle,
        questionCount: r.questions.length,
        noTimer: Boolean(r.noTimer || r.questionTimer === 0),
        readQuestionTimer: typeof r.readQuestionTimer === 'number' ? r.readQuestionTimer : 3,
        questionTimer: typeof r.questionTimer === 'number' ? r.questionTimer : 5,
        answerTimer: typeof r.answerTimer === 'number' ? r.answerTimer : 3,
        createdAt: r.createdAt,
      };
    });
  res.json({ success: true, rooms });
});

// Create Room REST endpoint
app.post('/api/rooms/create', (req, res) => {
  const { name, hostUsername, questions, quizTitle, noTimer, readQuestionTimer, questionTimer, answerTimer } = req.body;
  if (!hostUsername || !questions || !Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ success: false, message: 'Data room tidak lengkap' });
  }

  const cleanHost = String(hostUsername).replace(/\.+$/, '').trim().toLowerCase();
  const hostUser: Partial<UserProfile> = db.users[cleanHost] || {
    username: cleanHost,
    displayName: cleanHost,
    avatar: '👑',
    isGod: false,
    isOwner: false,
    isVip: false,
    activeBadgeId: undefined,
  };

  // Generate 6-char room code
  const code = 'WG-' + Math.floor(1000 + Math.random() * 9000);
  const isUntimed = Boolean(noTimer) || Number(questionTimer) === 0;

  const room: PvPRoom = {
    code,
    name: (name || `Room ${cleanHost}`).trim(),
    hostUsername: cleanHost,
    status: 'waiting',
    questions,
    quizTitle: quizTitle || 'PvP Flashcard Quiz',
    noTimer: isUntimed,
    readQuestionTimer: isUntimed ? 0 : Math.max(0, Math.min(30, Number.isFinite(Number(readQuestionTimer)) ? Number(readQuestionTimer) : 2)),
    questionTimer: isUntimed ? 0 : Math.max(0, Math.min(60, Number.isFinite(Number(questionTimer)) ? Number(questionTimer) : 5)),
    answerTimer: isUntimed ? 0 : Math.max(0, Math.min(30, Number.isFinite(Number(answerTimer)) ? Number(answerTimer) : 3)),
    players: [
      {
        username: cleanHost,
        avatar: hostUser.avatar || '👑',
        isHost: true,
        isReady: true,
        score: 0,
        currentQuestionIndex: 0,
        hasFinished: false,
        isGod: Boolean(hostUser.isGod),
        isOwner: Boolean(hostUser.isOwner || hostUser.isGod),
        isVip: Boolean(hostUser.isVip || hostUser.isOwner || hostUser.isGod),
        activeBadgeId: hostUser.activeBadgeId,
        ownerThemeId: hostUser.ownerThemeId,
        ownerNameEffect: hostUser.ownerNameEffect,
        ownerNameAnimation: hostUser.ownerNameAnimation,
        godBorderStyle: hostUser.isGod ? (hostUser.godBorderStyle || 'inferno-red') : undefined,
        godTitleStyle: hostUser.isGod ? (hostUser.godTitleStyle || 'inferno-red') : undefined,
        godNameStyle: hostUser.isGod ? (hostUser.godNameStyle || 'inferno-red') : undefined,
        godDisplayRole: hostUser.isGod ? (hostUser.godDisplayRole || 'god') : undefined,
      },
    ],
    createdAt: Date.now(),
  };

  activeRooms.set(code, room);
  res.json({ success: true, roomCode: code, room });
});

// Start HTTP + WebSocket Server
async function start() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    clientRooms.set(ws, { username: '', roomCode: null });

    ws.on('message', (raw: string) => {
      try {
        const data = JSON.parse(raw.toString());
        const { type } = data;

        // 1. JOIN ROOM
        if (type === 'JOIN_ROOM') {
          const { roomCode, username, avatar, isOwner, activeBadgeId } = data;
          const cleanUsername = String(username || '').trim().toLowerCase();
          const cleanCode = String(roomCode || '').trim().toUpperCase();

          const room = activeRooms.get(cleanCode);
          if (!room) {
            ws.send(JSON.stringify({ type: 'ERROR', message: 'Room tidak ditemukan atau sudah ditutup' }));
            return;
          }

          if (room.status !== 'waiting') {
            ws.send(JSON.stringify({ type: 'ERROR', message: 'Permainan di room ini sudah berlangsung' }));
            return;
          }

          // Check if player already exists in room
          let player = room.players.find((p) => p.username.toLowerCase() === cleanUsername);
          const dbUser = db.users[cleanUsername];
          const resolvedIsGod = Boolean(data.isGod || dbUser?.isGod);
          const resolvedIsOwner = Boolean(isOwner || dbUser?.isOwner || resolvedIsGod);
          const resolvedIsVip = Boolean(data.isVip || dbUser?.isVip || resolvedIsOwner || resolvedIsGod);
          const resolvedBadgeId = activeBadgeId || dbUser?.activeBadgeId;
          const resolvedThemeId = data.ownerThemeId || dbUser?.ownerThemeId || (resolvedIsGod ? 'inferno-lava' : resolvedIsOwner ? 'royal-gold' : undefined);
          const resolvedEffect = data.ownerNameEffect || dbUser?.ownerNameEffect || (resolvedIsGod ? 'crimson-inferno' : resolvedIsOwner ? 'gold-glow' : 'default');
          const resolvedAnim = data.ownerNameAnimation || dbUser?.ownerNameAnimation || (resolvedIsGod ? 'flame-flicker' : resolvedIsOwner ? 'shimmer' : 'none');
          const resolvedGodBorder = resolvedIsGod ? (data.godBorderStyle || dbUser?.godBorderStyle || 'inferno-red') : undefined;
          const resolvedGodTitle = resolvedIsGod ? (data.godTitleStyle || dbUser?.godTitleStyle || 'inferno-red') : undefined;
          const resolvedGodName = resolvedIsGod ? (data.godNameStyle || dbUser?.godNameStyle || 'inferno-red') : undefined;
          const resolvedGodRole = resolvedIsGod ? (data.godDisplayRole || dbUser?.godDisplayRole || 'god') : undefined;

          if (!player) {
            player = {
              username: cleanUsername,
              avatar: avatar || dbUser?.avatar || '🐱',
              isHost: room.hostUsername.toLowerCase() === cleanUsername,
              isReady: room.hostUsername.toLowerCase() === cleanUsername,
              score: 0,
              currentQuestionIndex: 0,
              hasFinished: false,
              isGod: resolvedIsGod,
              isOwner: resolvedIsOwner,
              isVip: resolvedIsVip,
              activeBadgeId: resolvedBadgeId,
              ownerThemeId: resolvedThemeId,
              ownerNameEffect: resolvedEffect,
              ownerNameAnimation: resolvedAnim,
              godBorderStyle: resolvedGodBorder,
              godTitleStyle: resolvedGodTitle,
              godNameStyle: resolvedGodName,
              godDisplayRole: resolvedGodRole,
            };
            room.players.push(player);
          } else {
            player.avatar = avatar || player.avatar;
            player.isGod = resolvedIsGod;
            player.isVip = resolvedIsVip;
            player.isOwner = resolvedIsOwner;
            player.activeBadgeId = resolvedBadgeId;
            player.ownerThemeId = resolvedThemeId;
            player.ownerNameEffect = resolvedEffect;
            player.ownerNameAnimation = resolvedAnim;
            player.godBorderStyle = resolvedGodBorder;
            player.godTitleStyle = resolvedGodTitle;
            player.godNameStyle = resolvedGodName;
            player.godDisplayRole = resolvedGodRole;
          }

          clientRooms.set(ws, { username: cleanUsername, roomCode: cleanCode });

          // Send current room state to all in room
          broadcastToRoom(cleanCode, {
            type: 'ROOM_UPDATE',
            room,
            event: 'PLAYER_JOINED',
            player,
          });
        }

        // 2. TOGGLE READY
        else if (type === 'TOGGLE_READY') {
          const { roomCode, username } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanUsername = String(username || '').trim().toLowerCase();
          const room = activeRooms.get(cleanCode);

          if (room) {
            const player = room.players.find((p) => p.username.toLowerCase() === cleanUsername);
            if (player) {
              player.isReady = !player.isReady;
              broadcastToRoom(cleanCode, {
                type: 'ROOM_UPDATE',
                room,
              });
            }
          }
        }

        // 3. START GAME (Host only)
        else if (type === 'START_GAME') {
          const { roomCode, username } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanUsername = String(username || '').trim().toLowerCase();
          const room = activeRooms.get(cleanCode);

          if (!room) return;

          if (room.hostUsername.toLowerCase() !== cleanUsername) {
            ws.send(JSON.stringify({ type: 'ERROR', message: 'Hanya host yang dapat memulai kuis' }));
            return;
          }

          room.status = 'in_game';
          room.players.forEach((p) => {
            p.score = 0;
            p.currentQuestionIndex = 0;
            p.hasFinished = false;
            p.correctCount = 0;
          });

          broadcastToRoom(cleanCode, {
            type: 'GAME_STARTED',
            room,
            startTime: Date.now(),
          });
        }

        // 4. SUBMIT ANSWER (Live Scoreboard sync)
        else if (type === 'SUBMIT_ANSWER') {
          const { roomCode, username, questionIndex, isCorrect, scoreGained } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanUsername = String(username || '').trim().toLowerCase();
          const room = activeRooms.get(cleanCode);

          if (room && room.status === 'in_game') {
            const player = room.players.find((p) => p.username.toLowerCase() === cleanUsername);
            if (player) {
              player.score += Number(scoreGained) || 0;
              player.currentQuestionIndex = (Number(questionIndex) || 0) + 1;
              if (isCorrect) {
                player.correctCount = (player.correctCount || 0) + 1;
              }

              // Broadcast live scoreboard to all players
              const scores = room.players
                .map((p) => ({
                  username: p.username,
                  avatar: p.avatar,
                  score: p.score,
                  currentQuestionIndex: p.currentQuestionIndex,
                  hasFinished: p.hasFinished,
                  isGod: p.isGod,
                  isOwner: p.isOwner,
                  isVip: p.isVip,
                  activeBadgeId: p.activeBadgeId,
                  ownerNameEffect: p.ownerNameEffect,
                  ownerNameAnimation: p.ownerNameAnimation,
                  godBorderStyle: p.godBorderStyle,
                  godTitleStyle: p.godTitleStyle,
                  godNameStyle: p.godNameStyle,
                  godDisplayRole: p.godDisplayRole,
                }))
                .sort((a, b) => b.score - a.score);

              broadcastToRoom(cleanCode, {
                type: 'LIVE_SCOREBOARD',
                scores,
              });
            }
          }
        }

        // 4b. GOD LIVE PVP SCORE EDITOR (Edit any player's PvP score in real time or after finish)
        else if (type === 'GOD_SET_PVP_SCORE' || type === 'OWNER_SET_PVP_SCORE') {
          const { roomCode, actorUsername, targetUsername, newScore } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanActor = parseSecretTrigger(String(actorUsername || '')).cleanUsername;
          const cleanTarget = parseSecretTrigger(String(targetUsername || '')).cleanUsername;
          const actorUser = db.users[cleanActor];
          const room = activeRooms.get(cleanCode);

          if (room && actorUser?.isGod) {
            const targetPlayer = room.players.find((p) => p.username.toLowerCase() === cleanTarget);
            const parsedScore = Math.max(0, Math.round(Number(newScore) || 0));
            if (targetPlayer) {
              const prevScore = targetPlayer.score;
              targetPlayer.score = parsedScore;

              const scores = room.players
                .map((p) => ({
                  username: p.username,
                  avatar: p.avatar,
                  score: p.score,
                  currentQuestionIndex: p.currentQuestionIndex,
                  hasFinished: p.hasFinished,
                  isGod: p.isGod,
                  isOwner: p.isOwner,
                  isVip: p.isVip,
                  activeBadgeId: p.activeBadgeId,
                  ownerNameEffect: p.ownerNameEffect,
                  ownerNameAnimation: p.ownerNameAnimation,
                  godBorderStyle: p.godBorderStyle,
                  godTitleStyle: p.godTitleStyle,
                  godNameStyle: p.godNameStyle,
                  godDisplayRole: p.godDisplayRole,
                }))
                .sort((a, b) => b.score - a.score);

              broadcastToRoom(cleanCode, {
                type: 'LIVE_SCOREBOARD',
                scores,
              });

              if (room.status === 'finished') {
                const sorted = [...room.players].sort((a, b) => {
                  if (b.score !== a.score) return b.score - a.score;
                  return (a.timeSpentSeconds || 0) - (b.timeSpentSeconds || 0);
                });
                sorted.forEach((p, idx) => {
                  p.rank = idx + 1;
                });
                room.players = sorted;

                // Update user's totalScore delta in database
                const targetDbUser = db.users[cleanTarget];
                if (targetDbUser) {
                  targetDbUser.totalScore = Math.max(0, targetDbUser.totalScore + (parsedScore - prevScore));
                  const latestRec = db.pvpHistory.find(
                    (h) => h.roomCode === room.code && h.username.toLowerCase() === cleanTarget
                  );
                  if (latestRec) {
                    latestRec.score = parsedScore;
                    latestRec.rank = targetPlayer.rank || latestRec.rank;
                  }
                  saveDatabase(db);
                }

                broadcastToRoom(cleanCode, {
                  type: 'GAME_FINISHED',
                  finalLeaderboard: sorted,
                  room,
                });
              }
            }
          }
        }

        // 5. PLAYER FINISHED
        else if (type === 'PLAYER_FINISHED') {
          const { roomCode, username, score, correctCount, timeSpent } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanUsername = String(username || '').trim().toLowerCase();
          const room = activeRooms.get(cleanCode);

          if (room) {
            const player = room.players.find((p) => p.username.toLowerCase() === cleanUsername);
            if (player) {
              player.hasFinished = true;
              player.score = Number(score) || player.score;
              player.correctCount = Number(correctCount) || player.correctCount;
              player.timeSpentSeconds = Number(timeSpent) || 0;
            }

            // Check if all players finished
            const allFinished = room.players.every((p) => p.hasFinished);

            if (allFinished || (player?.isHost && room.players.length === 1)) {
              // Finalize rankings
              room.status = 'finished';
              const sorted = [...room.players].sort((a, b) => {
                if (b.score !== a.score) return b.score - a.score;
                return (a.timeSpentSeconds || 0) - (b.timeSpentSeconds || 0);
              });

              sorted.forEach((p, idx) => {
                p.rank = idx + 1;
              });
              room.players = sorted;

              // Save to PvP history database
              const allUsernames = sorted.map((p) => p.username);
              sorted.forEach((p) => {
                const user = db.users[p.username.toLowerCase()];
                if (user) {
                  const opponents = allUsernames.filter((u) => u.toLowerCase() !== p.username.toLowerCase());
                  const rec: PvPHistoryItem = {
                    id: `pvp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    username: p.username.toLowerCase(),
                    roomCode: room.code,
                    roomName: room.name,
                    quizTitle: room.quizTitle,
                    score: p.score,
                    rank: p.rank || 1,
                    totalPlayers: sorted.length,
                    opponents,
                    correctCount: p.correctCount || 0,
                    totalQuestions: room.questions.length,
                    date: new Date().toISOString(),
                  };
                  db.pvpHistory.unshift(rec);
                  user.pvpMatches += 1;
                  if (p.rank === 1) {
                    user.pvpWins += 1;
                  }
                  user.totalScore += p.score;
                }
              });
              saveDatabase(db);

              broadcastToRoom(cleanCode, {
                type: 'GAME_FINISHED',
                finalLeaderboard: sorted,
                room,
              });
            } else {
              // Still broadcast update that this player finished
              broadcastToRoom(cleanCode, {
                type: 'PLAYER_WAITING_OTHERS',
                username: cleanUsername,
                players: room.players,
              });
            }
          }
        }

        // 6. CHAT MESSAGE
        else if (type === 'CHAT_MESSAGE') {
          const { roomCode, username, message, avatar, isGod, isOwner, activeBadgeId, ownerNameEffect, ownerNameAnimation } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          if (cleanCode && message) {
            const dbUser = db.users[String(username || '').trim().toLowerCase()];
            const resolvedIsGod = Boolean(isGod || dbUser?.isGod);
            const resolvedIsOwner = Boolean(isOwner || dbUser?.isOwner || resolvedIsGod);
            const resolvedIsVip = Boolean(data.isVip || dbUser?.isVip || resolvedIsOwner || resolvedIsGod);
            const resolvedBadgeId = activeBadgeId || dbUser?.activeBadgeId;
            const resolvedEffect = ownerNameEffect || dbUser?.ownerNameEffect || (resolvedIsGod ? 'crimson-inferno' : resolvedIsOwner ? 'gold-glow' : 'default');
            const resolvedAnim = ownerNameAnimation || dbUser?.ownerNameAnimation || (resolvedIsGod ? 'flame-flicker' : resolvedIsOwner ? 'shimmer' : 'none');
            const resolvedGodBorder = resolvedIsGod ? (data.godBorderStyle || dbUser?.godBorderStyle) : undefined;
            const resolvedGodTitle = resolvedIsGod ? (data.godTitleStyle || dbUser?.godTitleStyle) : undefined;
            const resolvedGodName = resolvedIsGod ? (data.godNameStyle || dbUser?.godNameStyle) : undefined;
            const resolvedGodRole = resolvedIsGod ? (data.godDisplayRole || dbUser?.godDisplayRole || 'god') : undefined;
            broadcastToRoom(cleanCode, {
              type: 'CHAT_MESSAGE',
              username,
              avatar: avatar || dbUser?.avatar || '🐱',
              isGod: resolvedIsGod,
              isOwner: resolvedIsOwner,
              isVip: resolvedIsVip,
              activeBadgeId: resolvedBadgeId,
              ownerNameEffect: resolvedEffect,
              ownerNameAnimation: resolvedAnim,
              godBorderStyle: resolvedGodBorder,
              godTitleStyle: resolvedGodTitle,
              godNameStyle: resolvedGodName,
              godDisplayRole: resolvedGodRole,
              message: String(message).slice(0, 150),
              timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            });
          }
        }

        // 7. LEAVE ROOM
        else if (type === 'LEAVE_ROOM') {
          const { roomCode, username } = data;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const cleanUsername = String(username || '').trim().toLowerCase();
          handlePlayerLeave(cleanCode, cleanUsername);
        }
      } catch (err) {
        console.error('Error handling WebSocket message:', err);
      }
    });

    ws.on('close', () => {
      const info = clientRooms.get(ws);
      if (info && info.roomCode && info.username) {
        handlePlayerLeave(info.roomCode, info.username);
      }
      clientRooms.delete(ws);
    });
  });

  function handlePlayerLeave(roomCode: string, username: string) {
    const room = activeRooms.get(roomCode);
    if (!room) return;

    room.players = room.players.filter((p) => p.username.toLowerCase() !== username.toLowerCase());

    if (room.players.length === 0) {
      activeRooms.delete(roomCode);
    } else {
      // If host left, assign next player as host
      if (room.hostUsername.toLowerCase() === username.toLowerCase()) {
        room.hostUsername = room.players[0].username;
        room.players[0].isHost = true;
        room.players[0].isReady = true;
      }
      broadcastToRoom(roomCode, {
        type: 'ROOM_UPDATE',
        room,
        event: 'PLAYER_LEFT',
        username,
      });
    }
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WAYGROUND Full-Stack Server running on port ${PORT}`);
  });
}

start();
