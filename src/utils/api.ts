import { UserProfile, LeaderboardEntry, TryoutHistoryItem, PvPHistoryItem, PvPRoom, CustomBadgeItem } from '../types';

export const CURRENT_USER_KEY = 'wayground_current_username';

export function getStoredUsername(): string | null {
  try {
    return localStorage.getItem(CURRENT_USER_KEY);
  } catch {
    return null;
  }
}

export function setStoredUsername(username: string): void {
  try {
    localStorage.setItem(CURRENT_USER_KEY, username.toLowerCase());
  } catch (err) {
    console.error('Failed to store username:', err);
  }
}

export function clearStoredUsername(): void {
  try {
    localStorage.removeItem(CURRENT_USER_KEY);
  } catch {
    // ignore
  }
}

// REST API Methods
export async function checkUsernameAvailability(username: string): Promise<{
  available: boolean;
  message: string;
  isSecretGod?: boolean;
  isSecretOwner?: boolean;
  cleanUsername?: string;
  existingUser?: {
    displayName: string;
    avatar: string;
    isGod?: boolean;
    isOwner?: boolean;
    godBorderStyle?: string;
    godTitleStyle?: string;
    godNameStyle?: string;
  };
}> {
  try {
    const res = await fetch(`/api/users/check-username?username=${encodeURIComponent(username)}`);
    return await res.json();
  } catch {
    return { available: false, message: 'Gagal menghubungi server' };
  }
}

export async function registerUserProfile(
  username: string,
  displayName: string,
  avatar: string,
  isOwner?: boolean,
  activeBadgeId?: string,
  isGod?: boolean,
  options?: {
    preserveExisting?: boolean;
    explicitAvatarChange?: boolean;
  }
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        displayName,
        avatar,
        isOwner,
        activeBadgeId,
        isGod,
        preserveExisting: options?.preserveExisting,
        explicitAvatarChange: options?.explicitAvatarChange,
      }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Koneksi server gagal' };
  }
}

export async function updateOwnerBadge(
  username: string,
  activeBadgeId: string
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/badge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, activeBadgeId }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal menyimpan badge ke server' };
  }
}

export async function updateOwnerStyle(
  username: string,
  params: {
    displayName?: string;
    ownerThemeId?: string;
    ownerNameEffect?: string;
    ownerNameAnimation?: string;
    activeBadgeId?: string;
    godBorderStyle?: string;
    godTitleStyle?: string;
    godNameStyle?: string;
    godDisplayRole?: 'god' | 'owner' | 'vip';
  }
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/owner-style', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, ...params }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal menyimpan kustomisasi Owner ke database' };
  }
}

export async function ownerEditUserStats(
  actorUsername: string,
  targetUsername: string,
  updates: {
    displayName?: string;
    bio?: string;
    totalScore?: number;
    profileLikes?: number;
    profileViews?: number;
    pvpMatches?: number;
    pvpWins?: number;
    tryoutMatches?: number;
    tryoutAvgAccuracy?: number;
  }
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/owner/edit-user-stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actorUsername,
        targetUsername,
        ...updates,
      }),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal menghubungi server untuk memperbarui statistik.' };
  }
}

export async function activateVipStatus(
  username: string,
  passCode?: string
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/toggle-vip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, passCode }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal mengaktifkan VIP' };
  }
}

export async function toggleUserVipByOwner(
  ownerUsername: string,
  targetUsername: string,
  grantVip: boolean
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/toggle-vip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: ownerUsername, targetUsername, grantVip }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal mengubah status VIP pengguna' };
  }
}

export async function fetchVipPassword(
  ownerUsername: string
): Promise<{ success: boolean; vipPassword?: string; message?: string }> {
  try {
    const res = await fetch(`/api/vip/password?username=${encodeURIComponent(ownerUsername)}`);
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal memuat password VIP' };
  }
}

export async function updateVipPassword(
  ownerUsername: string,
  newPassword: string
): Promise<{ success: boolean; vipPassword?: string; message?: string }> {
  try {
    const res = await fetch('/api/vip/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: ownerUsername, newPassword }),
    });
    return await res.json();
  } catch (err) {
    return { success: false, message: 'Gagal memperbarui password VIP' };
  }
}

export async function fetchCustomBadges(): Promise<{
  success: boolean;
  badges: CustomBadgeItem[];
  message?: string;
}> {
  try {
    const res = await fetch('/api/custom-badges');
    return await res.json();
  } catch {
    return { success: false, badges: [] };
  }
}

export async function updateGodAvatar(
  username: string,
  avatar: string,
  options?: { isGod?: boolean; displayName?: string }
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        avatar,
        ...(options?.isGod !== undefined ? { isGod: options.isGod } : {}),
        ...(options?.displayName ? { displayName: options.displayName } : {}),
      }),
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      if (res.status === 413) {
        return { success: false, message: 'Ukuran file foto terlalu besar untuk server.' };
      }
      return { success: false, message: `Server mengembalikan respons tidak valid (HTTP ${res.status}).` };
    }
  } catch {
    return { success: false, message: 'Gagal menyimpan foto profil ke server' };
  }
}

export async function fetchSecurityStatus(): Promise<{
  success: boolean;
  isProtected: boolean;
  hint: string;
}> {
  try {
    const res = await fetch('/api/security/status');
    return await res.json();
  } catch {
    return { success: false, isProtected: true, hint: '' };
  }
}

export async function verifyWebPasswordServer(
  password: string
): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await fetch('/api/security/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal menghubungi server verifikasi sandi' };
  }
}

export async function fetchWebSecurityConfig(username: string): Promise<{
  success: boolean;
  password?: string;
  isProtected?: boolean;
  hint?: string;
  message?: string;
}> {
  try {
    const res = await fetch(`/api/security/config?username=${encodeURIComponent(username)}`);
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal memuat pengaturan sandi web' };
  }
}

export async function updateWebSecurityConfig(params: {
  username: string;
  password: string;
  isProtected: boolean;
  hint: string;
}): Promise<{
  success: boolean;
  password?: string;
  isProtected?: boolean;
  hint?: string;
  message?: string;
}> {
  try {
    const res = await fetch('/api/security/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal menyimpan password web ke server' };
  }
}

export async function fetchUserProfile(username: string): Promise<{
  success: boolean;
  user?: UserProfile;
  tryoutHistory?: TryoutHistoryItem[];
  pvpHistory?: PvPHistoryItem[];
  message?: string;
}> {
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(username)}`);
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal mengambil data profil' };
  }
}

export async function fetchPublicProfiles(): Promise<{
  success: boolean;
  profiles: LeaderboardEntry[];
}> {
  try {
    const res = await fetch('/api/profiles');
    return await res.json();
  } catch {
    return { success: false, profiles: [] };
  }
}

export async function updateUserBioProfile(
  username: string,
  params: {
    bio?: string;
    isProfilePublic?: boolean;
    ownerThemeId?: string;
  }
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  try {
    const res = await fetch('/api/users/bio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, ...params }),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal menyimpan pengaturan profil publik' };
  }
}

export async function recordProfileView(
  targetUsername: string,
  viewerUsername?: string
): Promise<{ success: boolean; profileViews?: number }> {
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(targetUsername)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewerUsername }),
    });
    return await res.json();
  } catch {
    return { success: false };
  }
}

export async function toggleProfileLike(
  targetUsername: string,
  likerUsername: string
): Promise<{
  success: boolean;
  liked?: boolean;
  profileLikes?: number;
  likedBy?: string[];
  message?: string;
}> {
  try {
    const res = await fetch(`/api/users/${encodeURIComponent(targetUsername)}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ likerUsername }),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal memperbarui apresiasi profil' };
  }
}

export function getShareableProfileUrl(username: string): string {
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('profile', username.replace(/^@/, '').trim().toLowerCase());
    return url.toString();
  } catch {
    return `?profile=${encodeURIComponent(username)}`;
  }
}

export async function fetchGlobalLeaderboard(): Promise<{ success: boolean; leaderboard: LeaderboardEntry[] }> {
  try {
    const res = await fetch('/api/leaderboard');
    return await res.json();
  } catch {
    return { success: false, leaderboard: [] };
  }
}

export async function cleanDemoLeaderboardData(): Promise<{ success: boolean; message?: string }> {
  try {
    const res = await fetch('/api/admin/clean-demo-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal menghubungi server' };
  }
}

export async function recordTryoutHistory(data: {
  username: string;
  quizTitle: string;
  score: number;
  accuracy: number;
  correctCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/history/tryout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    return result.success;
  } catch {
    return false;
  }
}

export async function fetchActiveRooms(): Promise<{ success: boolean; rooms: any[] }> {
  try {
    const res = await fetch('/api/rooms');
    return await res.json();
  } catch {
    return { success: false, rooms: [] };
  }
}

export async function createPvPRoom(data: {
  name: string;
  hostUsername: string;
  questions: any[];
  quizTitle: string;
  noTimer?: boolean;
  readQuestionTimer?: number;
  questionTimer: number;
  answerTimer?: number;
}): Promise<{ success: boolean; roomCode?: string; room?: PvPRoom; message?: string }> {
  try {
    const res = await fetch('/api/rooms/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return await res.json();
  } catch {
    return { success: false, message: 'Gagal membuat room' };
  }
}

// WebSocket Helper for Real-Time PvP
export class PvPWebSocketManager {
  private ws: WebSocket | null = null;
  private messageHandlers: ((data: any) => void)[] = [];
  private openHandlers: (() => void)[] = [];
  private closeHandlers: (() => void)[] = [];
  private shouldReconnect = true;

  connect() {
    this.shouldReconnect = true;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      this.openHandlers.forEach((h) => h());
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.messageHandlers.forEach((h) => h(data));
      } catch (err) {
        console.error('Failed to parse WS message:', err);
      }
    };

    this.ws.onclose = () => {
      this.closeHandlers.forEach((h) => h());
      if (this.shouldReconnect) {
        setTimeout(() => {
          if (this.shouldReconnect) this.connect();
        }, 3000);
      }
    };

    this.ws.onerror = (err) => {
      console.warn('WebSocket error:', err);
    };
  }

  send(data: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  onMessage(handler: (data: any) => void) {
    this.messageHandlers.push(handler);
    return () => {
      this.messageHandlers = this.messageHandlers.filter((h) => h !== handler);
    };
  }

  onOpen(handler: () => void) {
    this.openHandlers.push(handler);
    return () => {
      this.openHandlers = this.openHandlers.filter((h) => h !== handler);
    };
  }

  onClose(handler: () => void) {
    this.closeHandlers.push(handler);
    return () => {
      this.closeHandlers = this.closeHandlers.filter((h) => h !== handler);
    };
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
