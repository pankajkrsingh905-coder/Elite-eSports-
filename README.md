# Elite E-Sports — Scarfall Tournament Platform

A mobile-first dark gaming web application built with **React, Vite, Tailwind CSS, React Router, and Firebase** (Authentication, Cloud Firestore, Firebase Storage, Cloud Messaging, and Cloud Functions).

---

## Folder Structure

```
/
├── firebase-blueprint.json          # Schema & collection blueprint
├── firestore.rules                  # Hardened Firestore security rules
├── storage.rules                    # Firebase Storage security rules
├── public/
│   └── firebase-messaging-sw.js     # Background push notification service worker
├── functions/
│   ├── package.json
│   └── index.js                     # Cloud Functions (match reminders, refunds, push alerts)
└── src/
    ├── firebase.js                  # Single Firebase config & SDK initialization file
    ├── config/
    │   └── constants.ts             # ADMIN_EMAIL, brand assets, default settings
    ├── types/
    │   └── index.ts                 # TypeScript models
    ├── utils/
    │   ├── device.ts                # Device ID lock, week keys, currency/date formatters
    │   └── firestoreError.ts        # Structured Firestore error handling
    ├── hooks/
    │   └── useAuth.tsx              # Auth readiness, device lock, real-time listeners
    ├── services/
    │   ├── authService.ts           # Google sign-in, onboarding, rules gate
    │   ├── matchService.ts          # Live match listeners & atomic slot booking
    │   ├── walletService.ts         # Add Money (unique UTR) & Withdraw hold transactions
    │   ├── communityService.ts      # Leaderboard, reels, profile requests, notices
    │   └── adminService.ts          # All 14 admin operations inside Firestore transactions
    ├── components/
    │   ├── BottomNav.tsx
    │   ├── EmptyState.tsx
    │   ├── ErrorBoundary.tsx
    │   ├── JoinMatchModal.tsx
    │   ├── LoadingSpinner.tsx
    │   ├── MatchCard.tsx
    │   ├── NotificationsDrawer.tsx
    │   ├── SplashScreen.tsx
    │   └── TopHeader.tsx
    ├── pages/
    │   ├── HomePage.tsx
    │   ├── LoginPage.tsx
    │   ├── OnboardingPage.tsx
    │   ├── RulesAgreementPage.tsx
    │   ├── MatchesPage.tsx
    │   ├── MatchDetailsPage.tsx
    │   ├── WalletPage.tsx
    │   ├── LeaderboardPage.tsx
    │   ├── ReferEarnPage.tsx
    │   ├── ProfilePage.tsx
    │   ├── RulesPage.tsx
    │   └── NoticesPage.tsx
    └── admin/
        ├── AdminContext.tsx
        ├── AdminLayout.tsx
        ├── AdminDashboard.tsx
        ├── AdminMatches.tsx
        ├── AdminPlayers.tsx
        ├── AdminFinance.tsx
        └── AdminSettings.tsx
```

---

## Step-by-Step Setup Guide

### 1. Paste Your Firebase Keys (Optional Override)
All Firebase configuration lives in **`src/firebase.js`**.
- The app is already connected to project **`elite-esports-cbaf9`**.
- To override with custom keys, open `src/firebase.js` and fill `MANUAL_FIREBASE_OVERRIDE` (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) and `FCM_VAPID_KEY`. Also update `public/firebase-messaging-sw.js` with matching keys for background push notifications.

### 2. Enable Google Sign-In
1. Open [Firebase Console](https://console.firebase.google.com/) -> select **`elite-esports-cbaf9`**.
2. Go to **Authentication -> Sign-in method**.
3. Enable **Google** provider and save.
4. Add your app domain (e.g. `localhost` or your deployed URL) under **Authentication -> Settings -> Authorized domains**.

### 3. Create Firestore & Firebase Storage
1. Go to **Firestore Database** -> verify the database exists.
2. Go to **Storage** -> click **Get Started** to activate your default Storage bucket (`elite-esports-cbaf9.firebasestorage.app`).

### 4. Paste & Deploy Security Rules
1. **Firestore Rules**: Copy the contents of `firestore.rules` into **Firestore Database -> Rules** and click **Publish** (or run `firebase deploy --only firestore:rules`).
2. **Storage Rules**: Copy the contents of `storage.rules` into **Storage -> Rules** and click **Publish** (or run `firebase deploy --only storage`).

### 5. Set the Admin Email
The owner admin email is stored in two synchronized places:
1. `src/config/constants.ts` -> `export const ADMIN_EMAIL = 'pankajsingh30556@gmail.com';`
2. `firestore.rules` -> `request.auth.token.email == 'pankajsingh30556@gmail.com'` (and `storage.rules`).
Sign in with that exact Google account to reveal the **Admin** button in the top bar and Profile screen.

### 6. Deploy Cloud Functions (Push Notifications & Server Triggers)
```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```
*(Requires Firebase Blaze plan for Cloud Functions & Cloud Scheduler.)*

### 7. Run Locally
```bash
npm install
npm run dev
```

---

## Final Test Checklist

- [ ] **Signup & Onboarding**: Sign in with a new Google account (`prompt: select_account`), enter Game Name + Game UID + optional valid Referral Code, and accept the one-time Rules & Terms gate.
- [ ] **One Device, One Account**: Sign out and try signing in with a *second* Google account in the same browser/device -> verify it is blocked and signed out with the device lock message.
- [ ] **UPI & QR Save**: Sign in as admin -> **Admin -> Settings & CMS** -> enter UPI ID, upload a QR code image, set limits/helpline/YouTube/push timing/rules -> verify changes appear live in **Wallet** and **Profile**.
- [ ] **Add & Delete Match**: Create a Battle Ground Solo/Duo/Squad match, TDM match, and 1v1 match in **Admin -> Matches**. Delete an unstarted match with joined players and verify automatic wallet refunds + transaction records.
- [ ] **Joining a Match & Slot Grid**: Join a match as a player, pick a slot (or auto-assign), add Duo/Squad teammates if applicable, verify Deposit Wallet charges first before Winning Wallet, and verify Room ID & Password unlock ONLY after joining.
- [ ] **Add-Money Approval**: Submit an Add-Money request with a unique UTR and screenshot; try reusing the same UTR (must fail). Approve as admin -> verify Deposit Wallet credits and transaction is recorded (plus first-deposit referral bonus if referred).
- [ ] **Withdraw Approval / Rejection**: Submit a Withdraw request from Winning Wallet (verify balance is held immediately). Test both **Mark Paid** and **Reject & Refund** (returns amount to Winning Wallet).
- [ ] **Match Cancel Refund**: Mark an upcoming match with joined players as **Cancelled** -> verify every joined player receives an automatic refund to their exact deducted wallet(s) + notification.
- [ ] **Results Payout & Leaderboard**: Post ranks and kills in **Admin -> Matches -> Post Results** -> verify Winning Wallet payouts, transaction records, completed match winners list, and All Time / This Week leaderboard updates.
- [ ] **Banning**: Ban a player in **Admin -> Players** -> verify the player is immediately logged out and blocked from logging back in (`"Your account has been banned. Contact support."`).
- [ ] **Push Notifications**: Grant browser notification permission at login, confirm `fcmTokens` saves to `users/{uid}`, and verify `sendMatchReminders` Cloud Function sends reminders before match start.
