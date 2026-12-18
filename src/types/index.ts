import type { Timestamp } from 'firebase/firestore';

export type MatchMap = 'Battle Ground' | 'TDM';
export type MatchMode = 'solo' | 'duo' | 'squad' | '1v1';
export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';

export type TransactionType =
  | 'add money'
  | 'withdraw'
  | 'entry fee'
  | 'prize'
  | 'refund'
  | 'referral bonus'
  | 'reel reward'
  | 'manual add'
  | 'manual deduct';

export type WalletType = 'deposit' | 'winning' | 'both';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photo: string;
  gameName: string;
  gameUID: string;
  referralCode: string;
  referredBy: string;
  referralRewarded: boolean;
  referralCount: number;
  referralEarnings: number;
  depositBalance: number;
  winningBalance: number;
  totalMatches: number;
  totalKills: number;
  totalWins: number;
  totalPrizeEarned: number;
  banned: boolean;
  termsAgreed: boolean;
  profileCompleted: boolean;
  deviceId: string;
  fcmTokens?: string[];
  lastActionType?: string;
  lastActionRef?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface LeaderboardEntry {
  uid: string;
  gameName: string;
  photo: string;
  totalMatches: number;
  totalKills: number;
  totalWins: number;
  totalPrizeEarned: number;
  weeklyMatches: number;
  weeklyKills: number;
  weeklyWins: number;
  weeklyPrizeEarned: number;
  weekKey: string;
  updatedAt: Timestamp;
}

export interface PrizeTier {
  rank: number;
  label: string;
  amount: number;
}

export interface TeammateInfo {
  gameName: string;
  gameUID: string;
}

export interface TournamentMatch {
  id: string;
  title: string;
  map: MatchMap;
  mode: MatchMode;
  entryFee: number;
  prizePool: number;
  perKillPrize: number;
  prizeDistribution: PrizeTier[];
  rules: string;
  startTime: Timestamp;
  joinCutoffMinutes: number;
  maxPlayers: number;
  slotsFilled: number;
  status: MatchStatus;
  reminderSent: boolean;
  resultsPosted: boolean;
  joinedUids: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MatchSecret {
  roomId: string;
  roomPassword: string;
  updatedAt: Timestamp;
}

export interface MatchParticipant {
  uid: string;
  matchId: string;
  gameName: string;
  gameUID: string;
  photo: string;
  slotNumber: number;
  teammates: TeammateInfo[];
  entryFee: number;
  depositDeducted: number;
  winningDeducted: number;
  rank: number;
  kills: number;
  prizeWon: number;
  refunded: boolean;
  prizePaid: boolean;
  joinedAt: Timestamp;
}

export interface MatchSlot {
  slotNumber: number;
  uid: string;
  gameName: string;
  createdAt: Timestamp;
}

export interface AddMoneyRequest {
  id: string;
  uid: string;
  gameName: string;
  amount: number;
  utr: string;
  screenshotUrl: string;
  status: RequestStatus;
  adminNote: string;
  credited: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WithdrawRequest {
  id: string;
  uid: string;
  gameName: string;
  amount: number;
  upiId: string;
  status: RequestStatus;
  adminNote: string;
  settled: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface WalletTransaction {
  id: string;
  uid: string;
  gameName: string;
  type: TransactionType;
  amount: number;
  wallet: WalletType;
  balanceAfter: number;
  depositBalanceAfter: number;
  winningBalanceAfter: number;
  note: string;
  referenceId: string;
  createdAt: Timestamp;
}

export interface ReelSubmission {
  id: string;
  uid: string;
  gameName: string;
  platform: 'YouTube' | 'Instagram';
  reelUrl: string;
  status: RequestStatus;
  rewardCoins: number;
  adminNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProfileChangeRequest {
  id: string;
  uid: string;
  currentGameName: string;
  currentGameUID: string;
  requestedGameName: string;
  requestedGameUID: string;
  reason: string;
  status: RequestStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AppNotification {
  id: string;
  uid: string;
  title: string;
  body: string;
  category: 'wallet' | 'match' | 'referral' | 'reel' | 'notice' | 'profile';
  read: boolean;
  createdAt: Timestamp;
}

export interface Notice {
  id: string;
  title: string;
  message: string;
  badgeText: string;
  isOffer: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AppSettings {
  upiId: string;
  qrImage?: string;
  qrCodeUrl: string;
  minAddMoney: number;
  maxAddMoney: number;
  minWithdraw: number;
  maxWithdraw: number;
  referralBonus: number;
  helplineNumber: string;
  youtubeUrl: string;
  pushMinutesBeforeMatch: number;
  rulesText: string;
  updatedAt?: Timestamp;
}

export interface PaymentSettings {
  qrImage: string;
  upiId: string;
  updatedAt?: Timestamp | null;
}
