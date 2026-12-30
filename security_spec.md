# Security Specification — VigiaOSINT Firestore

## Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the authenticated user matching `request.auth.uid == userId`.
2. Private PII (`email`) is isolated to `/users/{userId}` and readable only by the document owner.
3. Every subcollection document (`watchlist`, `history`) must verify parent ownership and `incoming().ownerId == request.auth.uid`.
4. All document IDs (`userId`, `itemId`, `entryId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
5. `createdAt` / `addedAt` / `updatedAt` timestamps must match `request.time`.
6. Unknown/ghost fields are rejected using strict `hasAll` and `hasOnly` key allowlists.
7. Immutable fields (`ownerId`, `createdAt`, `addedAt`, `type`, `value`) cannot change during updates.
8. Every `list` query explicitly enforces ownership via bound path wildcard (`userId == request.auth.uid`) and `resource.data.ownerId == request.auth.uid`.

## Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read of `/users/alice`** -> PERMISSION_DENIED
2. **Cross-user read of `/users/alice` by `bob`** -> PERMISSION_DENIED
3. **Unverified email write to `/users/alice`** (`email_verified: false`) -> PERMISSION_DENIED
4. **Shadow/ghost field on create** (`isAdmin: true`) -> PERMISSION_DENIED
5. **Owner spoofing on watchlist create** (`ownerId: 'bob'` under `/users/alice/watchlist/...`) -> PERMISSION_DENIED
6. **Invalid theme enum** (`themePreference: 'neon-hack'`) -> PERMISSION_DENIED
7. **Oversized `value` field** (> 254 chars) -> PERMISSION_DENIED
8. **ID poisoning** (`itemId: 'a'.repeat(200)`) -> PERMISSION_DENIED
9. **Client-spoofed timestamp** (`addedAt: 2020-01-01`) -> PERMISSION_DENIED
10. **Immutable `ownerId` mutation on update** -> PERMISSION_DENIED
11. **Invalid status enum on history create** (`status: 'hacked'`) -> PERMISSION_DENIED
12. **Unscoped cross-user list query** (`users/alice/watchlist` by `bob`) -> PERMISSION_DENIED
