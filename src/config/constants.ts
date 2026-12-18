// Single source of truth for the owner admin email.
// Checked in both the UI and Firestore/Storage security rules.
export const ADMIN_EMAIL = 'pankajsingh30556@gmail.com';

export const APP_NAME = 'Elite E-Sports';
export const GAME_NAME = 'Scarfall';

export const BRAND_ASSETS = {
  logo: '/src/assets/images/elite_esports_logo_1797336957923.jpg',
  battleGroundBanner: '/src/assets/images/scarfall_br_banner_1797336958986.jpg',
  tdmBanner: '/src/assets/images/scarfall_tdm_banner_1797336960193.jpg',
  duelBanner: '/src/assets/images/scarfall_duel_banner_1797336961521.jpg',
};

export const DEFAULT_RULES_TEXT = `1. Fair Play & Anti-Cheat Policy
All Scarfall matches hosted on Elite E-Sports are strictly monitored. Using hacks, scripts, third-party aimbots, wallhacks, emulators (unless specified), or teaming up with enemy squads in Solo/Duo/Squad matches is strictly prohibited.

2. Penalty for Violations
Any player found cheating, abusing glitches, or using modified game files will receive an immediate permanent account ban and full wallet freeze with zero refund.

3. Match Timing & Room Credentials
Room ID and Password are released inside Match Details for joined players before the match starts. Players must join the custom room before the start time. No refunds are issued for late entry or missed matches.

4. Cancelled Match Refunds
If an admin cancels or deletes an upcoming match before it begins, 100% of the entry fee is automatically refunded to the exact wallet(s) from which it was deducted.

5. Add Money & Withdrawals
- Minimum and maximum add-money and withdrawal amounts follow live platform limits.
- Every deposit requires a valid, unique UTR / Transaction ID. Reusing UTRs or submitting fake screenshots results in account suspension.
- Withdrawals are processed exclusively from your Winning Wallet. Deposit Wallet funds are reserved for match entries.

6. Winnings Distribution
Match prizes and kill rewards are credited to your Winning Wallet after official match verification by the tournament admin.`;

export const DEFAULT_APP_SETTINGS = {
  upiId: '',
  qrImage: '',
  qrCodeUrl: '',
  minAddMoney: 10,
  maxAddMoney: 10000,
  minWithdraw: 50,
  maxWithdraw: 10000,
  referralBonus: 10,
  helplineNumber: '',
  youtubeUrl: '',
  pushMinutesBeforeMatch: 15,
  rulesText: DEFAULT_RULES_TEXT,
};
