# Hybrid Pulse — Firestore Security Specification (Phase 0)

## Data Invariants
1. **User Isolation & PII Protection**: `/users/{userId}` stores private athlete data (`email`, `plan`, `stripeCustomerId`, `stripeSubscriptionId`, `weeklyRunGoalKm`). Only the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read or write it.
2. **Subcollection Ownership**: All personal workout collections (`/users/{userId}/exercises`, `loads`, `runs`, `challenges`, `coachMessages`, `following`) belong strictly to `{userId}` and require `ownerId == request.auth.uid`.
3. **Public Community Safety (Zero PII)**: `/athletes`, `/communityPosts`, and `/communityChat` never store emails or Stripe billing fields, always enforce `visibility == 'community'`, and require verified authentication (`isSignedIn() && isVerifiedUser()`).
4. **Atomic Post Likes**: Creating or deleting `/communityPosts/{postId}/likes/{likeUid}` (`likeUid == request.auth.uid`) must occur in the same atomic batch as incrementing/decrementing `likesCount` on `/communityPosts/{postId}` by exactly `1`.
5. **Strict Schemas & Temporal Integrity**: All writes validate required/allowed keys (`hasAll` + `hasOnly`), string `.size()` bounds, numeric bounds, ID regex (`^[a-zA-Z0-9_\-]+$`), and server timestamps (`request.time`).

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/users/u1` or `/communityPosts/p1` (`request.auth == null`).
2. **Unverified email** (`request.auth.token.email_verified == false`) attempting to write `/communityChat/m1`.
3. **Cross-user read/write** (`uid == 'u2'` reading/writing `/users/u1/loads/l1`).
4. **Owner ID spoofing** creating `/users/u1/loads/l1` with `ownerId: 'u2'`.
5. **Shadow / ghost field injection** creating `/users/u1` with extra `isAdmin: true`.
6. **PII leakage attempt** injecting `email` into `/athletes/u1` or `/communityPosts/p1`.
7. **ID poisoning** creating document with ID > 128 chars or containing invalid symbols (`../bad`).
8. **String exhaustion** posting a 50,000-character message to `/communityChat/m1`.
9. **Timestamp forgery** passing a backdated client `createdAt` instead of `request.time`.
10. **Immutable field tampering** trying to change `uid` or `createdAt` during `/users/u1` update.
11. **Non-atomic like manipulation** updating `likesCount` on `/communityPosts/p1` by `+50` without matching `/likes/{uid}` batch write.
12. **Orphan comment injection** creating a comment under `/communityPosts/nonexistent/comments/c1`.
