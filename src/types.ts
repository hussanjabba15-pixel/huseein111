export type ThemeMode = 'light' | 'dark';
export type Gender = 'boy' | 'girl';

export interface GeoAccess {
  allowed: boolean;
  countryCode: string;
  countryName: string;
  city: string;
  ipMasked: string;
  reason: string;
  onlineCount: number;
}

export interface FriendItem {
  userId: string;
  shortCode?: string;
  gender: Gender | null;
  nickname: string | null;
  online: boolean;
  addedAt?: number;
}

export interface PendingFriendRequest {
  fromUserId: string;
  shortCode?: string;
  gender: Gender | null;
}

export interface DmMessage {
  id: string;
  senderId: string;
  text: string;
  timestamp: number;
}

export interface ChatMessageItem {
  id: string;
  type: 'message' | 'system' | 'icebreaker';
  sender?: 'self' | 'stranger';
  text: string;
  timestamp: number;
  isMatchReason?: boolean;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export type GameState =
  | {
      type: 'xo';
      mySymbol: 'X' | 'O';
      turn: 'X' | 'O';
      board: Array<'X' | 'O' | null>;
      winner: 'X' | 'O' | 'draw' | null;
      winningLine: number[] | null;
      scores: { self: number; stranger: number };
    }
  | {
      type: 'rps';
      round: number;
      myPick: RpsChoice | null;
      strangerPick: RpsChoice | null;
      strangerPicked: boolean;
      winner: 'self' | 'stranger' | 'draw' | null;
      scores: { self: number; stranger: number };
    };

export interface PendingGameInvite {
  game: 'xo' | 'rps';
  from: 'self' | 'stranger';
}

export type ReportStatus = 'pending' | 'reviewed_banned' | 'reviewed_warned' | 'dismissed';

export interface ReportTranscriptEntry {
  senderUserId: string;
  senderShortCode: string;
  text: string;
  timestamp: number;
}

export interface ReportRecord {
  id: string;
  reporterUserId: string;
  reporterShortCode: string;
  reportedUserId: string;
  reportedShortCode: string;
  reportedGender: Gender | null;
  reason: string;
  details: string;
  transcript: ReportTranscriptEntry[];
  status: ReportStatus;
  createdAt: number;
  reviewedAt: number | null;
  adminNote: string | null;
}

export interface AdminUserRecord {
  userId: string;
  shortCode: string;
  gender: Gender | null;
  reputation: number;
  reportsCount: number;
  profanityStrikes: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: number | null;
  friendsCount: number;
  createdAt: number;
  lastSeen: number;
  online: boolean;
}
