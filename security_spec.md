# Elite E-Sports Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Zero-Trust Wallet Integrity**: A normal user can NEVER increase their `depositBalance` or `winningBalance` via client writes. Wallet deductions on client transactions ONLY occur atomically when `existsAfter` proves a corresponding `matches/{matchId}/participants/{uid}` or `withdrawRequests/{requestId}` document was created in the exact same transaction, and the deducted amount equals `entryFee` or `withdrawAmount`.
2. **Deposit-First Deduction**: On match join, `depositSpent` must equal `min(existing.depositBalance, entryFee)`, and `winningSpent` covers only the remainder (`entryFee - depositSpent`).
3. **One Device, One Account**: `devices/{deviceId}` can be created once (`!exists`) and never overwritten or deleted by non-admins.
4. **No Duplicate Match Joins or Slot Collisions**: `matches/{matchId}/participants/{uid}` and `matches/{matchId}/slots/{slotNumber}` both use `!exists` create-only guards.
5. **No UTR Reuse**: `utrs/{utrId}` is create-only (`!exists`), preventing the same UTR from being submitted twice.
6. **Room Credential Secrecy**: `matches/{matchId}/secrets/room` is readable ONLY by `isAdmin()` or users with an existing `matches/{matchId}/participants/{uid}` document.
7. **PII Isolation**: `users/{uid}` (containing `email`, `name`, `deviceId`, balances) is readable ONLY by the owner or `isAdmin()`. Public leaderboards read from `leaderboard/{uid}` which contains zero PII.
8. **Admin Identity**: Admin privileges require `request.auth.token.email == 'pankajsingh30556@gmail.com' && request.auth.token.email_verified == true`.
9. **Terminal State Locking**: Once `addMoneyRequests`, `withdrawRequests`, `reelSubmissions`, or `profileChangeRequests` leave `pending` (`approved` / `rejected`), or `matches` reach `completed` / `cancelled`, non-admins cannot mutate them and admins cannot double-credit/double-refund.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Self-Credit Balance**: User updates `users/{uid}` with `{ depositBalance: 99999 }`.
2. **Spoofed Match Deduction**: User updates `users/{uid}` with `{ depositBalance: 0, lastActionType: 'join', lastActionRef: 'fakeMatch' }` without creating a participant doc.
3. **Read Another User's PII**: User calls `getDoc(doc(db, 'users', 'otherUid'))` or `getDocs(collection(db, 'users'))`.
4. **Read Room Password Without Joining**: User calls `getDoc(doc(db, 'matches', 'm1', 'secrets', 'room'))` when not in `participants`.
5. **Self-Approve Deposit**: User updates `addMoneyRequests/{reqId}` setting `{ status: 'approved', credited: true }`.
6. **Reuse UTR**: User creates `utrs/UTR123456` when `utrs/UTR123456` already exists.
7. **Steal Occupied Slot**: User creates `matches/m1/slots/1` when slot 1 is already taken.
8. **Overwrite Device Lock**: User updates `devices/dev_abc` to point to a new `uid`.
9. **Modify App Settings**: User updates `settings/app` to change `upiId` or `referralBonus`.
10. **Ghost Field Injection**: User creates `users/{uid}` with extra field `{ isAdmin: true }`.
11. **List Other Users' Transactions**: User queries `transactions` without `where('uid', '==', auth.uid)`.
12. **Unverified Email Admin Spoof**: Token with `email: 'pankajsingh30556@gmail.com'` and `email_verified: false` tries to read `settings` or update a request.
