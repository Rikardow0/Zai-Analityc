# Zai Analytics — Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Google-Only Verified Identity**: Every read or write requires an authenticated Firebase user (`request.auth != null`), and every write requires a verified Google email (`request.auth.token.email_verified == true`).
2. **Strict PII Isolation**: `/users/{userId}` holds user email and profile photo metadata. Only the exact owner (`request.auth.uid == userId`) can `get`, `create`, `update`, or `delete` their own document. Blanket `list` on `/users` is explicitly denied.
3. **Master Gate Profile Ownership**: Every financial profile at `/users/{userId}/profiles/{profileId}` must belong to `userId` (`ownerId == request.auth.uid && userId == request.auth.uid`). Every financial record or template under `/users/{userId}/profiles/{profileId}/records/{recordId}` or `.../templates/{templateId}` requires parent profile existence (`exists(...)`) and matching `ownerId == request.auth.uid` and `profileId == profileId` on writes.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `profileId`, `id`, and `createdAt` can never be mutated on update. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **Volumetric & Schema Guardrails**: Every document ID path variable must satisfy `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string field has explicit `.size()` bounds matching `firebase-blueprint.json`, and shadow/ghost keys are rejected via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Adversarial Payload / Action | Expected Result |
|---|---------------|-------------|------------------------------|-----------------|
| 1 | Unauthenticated Read | `/users/u1/profiles/p1` | `auth: null`, `get` | `PERMISSION_DENIED` |
| 2 | Cross-User PII Theft | `/users/victimUid` | `auth: { uid: 'attacker', email_verified: true }`, `get` | `PERMISSION_DENIED` |
| 3 | Users Collection Enumeration | `/users` | `auth: { uid: 'attacker', email_verified: true }`, `list` | `PERMISSION_DENIED` |
| 4 | Unverified Email Write | `/users/u1/profiles/p1` | `auth: { uid: 'u1', email_verified: false }`, `create` | `PERMISSION_DENIED` |
| 5 | Identity Spoofing (`ownerId`) | `/users/u1/profiles/p1` | `{ id: 'p1', ownerId: 'victim', ... }` | `PERMISSION_DENIED` |
| 6 | Shadow / Ghost Field Injection | `/users/u1` | `{ uid: 'u1', ..., isAdmin: true }` | `PERMISSION_DENIED` |
| 7 | Path ID Poisoning | `/users/u1/profiles/bad$id..` | `create` with invalid characters or >128 char ID | `PERMISSION_DENIED` |
| 8 | Orphan Record Write | `/users/u1/profiles/nonexistent/records/r1` | `create` when parent profile does not exist | `PERMISSION_DENIED` |
| 9 | Immutable `createdAt` Tampering | `/users/u1/profiles/p1/records/r1` | `update` modifying `createdAt` or `ownerId` | `PERMISSION_DENIED` |
| 10 | Forged Client Timestamp | `/users/u1/profiles/p1` | `create` with `createdAt: '2020-01-01'` instead of `request.time` | `PERMISSION_DENIED` |
| 11 | String Exhaustion (DoW) | `/users/u1/profiles/p1/records/r1` | `notas` string length > 1000 chars | `PERMISSION_DENIED` |
| 12 | Invalid Enum / Value Poisoning | `/users/u1/profiles/p1/records/r1` | `update` setting `module: 'hacked'` or `primaryAmount: 'nan'` | `PERMISSION_DENIED` |
