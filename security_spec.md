# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: All unmatched paths in Firestore are denied for read and write.
2. **Identity & Ownership**: A `/users/{userId}` document can only be created, read, or updated by the authenticated, email-verified user whose `request.auth.uid == userId` and `incoming().uid == request.auth.uid`.
3. **PII Isolation**: Email addresses are stored exclusively in `/users/{userId}/private/{docId}` where `docId == 'info'`, and can only be read or written by the verified owner (`request.auth.uid == userId`) when the parent `/users/{userId}` exists (`exists` or `existsAfter`).
4. **Immutable Fields**: `uid` and `createdAt` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Bounds**: `username` must be a string between 2 and 18 chars matching `^[a-zA-Z0-9_\-]+$`, numeric stats must be non-negative integers within bounded limits, and shadow fields are blocked via `hasOnly`.

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated Write**: `auth = null` attempting to create `/users/user_1`. -> `PERMISSION_DENIED`
2. **Unverified Email Write**: `auth.token.email_verified = false` attempting to create `/users/user_1`. -> `PERMISSION_DENIED`
3. **Identity Spoofing**: `auth.uid = 'attacker'` creating `/users/victim` or setting `uid: 'victim'`. -> `PERMISSION_DENIED`
4. **Shadow Field Injection**: Payload includes extra field `isAdmin: true` on create or update. -> `PERMISSION_DENIED`
5. **Username Overflow / Regex Bypass**: Setting `username` to a 50-char string or containing `<script>`. -> `PERMISSION_DENIED`
6. **Negative Stat Poisoning**: Setting `elo: -500` or `wins: -1`. -> `PERMISSION_DENIED`
7. **Timestamp Forgery**: Passing a client Date instead of `request.time` for `createdAt` or `updatedAt`. -> `PERMISSION_DENIED`
8. **Immutable Field Mutation**: Updating `createdAt` or `uid` on `/users/user_1`. -> `PERMISSION_DENIED`
9. **Cross-User PII Read**: `auth.uid = 'user_2'` attempting `get` on `/users/user_1/private/info`. -> `PERMISSION_DENIED`
10. **Orphaned Subcollection Write**: Creating `/users/user_1/private/info` when `/users/user_1` does not exist. -> `PERMISSION_DENIED`
11. **Path ID Poisoning**: Creating `/users/bad!id` with non-alphanumeric ID characters. -> `PERMISSION_DENIED`
12. **Collection Scraping (`list`)**: Attempting `list` on `/users` or `/users/{userId}/private`. -> `PERMISSION_DENIED`
