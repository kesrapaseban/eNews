# Firestore Security Specification — MetroBerita / ShadowChat

## 1. Data Invariants
1. **Default-Deny Safety Net**: Any unspecified path under `/databases/{database}/documents` is unconditionally denied (`allow read, write: if false`).
2. **PII Isolation (Split Collection)**: Private user PII (`email`, `pin`, `plan`, `paidUntil`, `notes`, `settings`) lives strictly in `/users/{uid}` and can only be read by `isOwner(uid)` or `isAdmin()`. Public contact discovery uses `/public_profiles/{uid}` with zero PII fields.
3. **Zero Privilege Escalation**: Regular users can NEVER create or update `isAdmin: true`, `plan: 'paid'`, `paidUntil`, `status: 'suspended'`, or `featureOverrides`. Only verified admins (`/admins/{uid}` or bootstrapped verified owner `kesrapaseban@gmail.com`) may alter billing/role state.
4. **Immutable Identity & Atomic Username Claim**: A `/users/{uid}` profile creation requires an atomic `/usernames/{username}` document (`existsAfter`) owned by the same `request.auth.uid`. Neither `uid`, `username`, nor `createdAt` can ever be changed after creation.
5. **Master Gate for Chat Subcollections**: Access to `/chats/{chatId}/messages/{messageId}` requires verifying membership against parent `/chats/{chatId}` (`get()`). `participantIds` is strictly bounded to `1..10` valid UIDs.
6. **Temporal Integrity**: Every `createdAt` on create and `updatedAt` on update MUST equal `request.time`.
7. **Terminal State Locking**: Once an `/upgrade_requests/{requestId}` leaves `status == 'pending'`, non-admin updates are unconditionally blocked.
8. **Immutable Audit Trail**: `/audit_logs/{logId}` is strictly Admin-only and append-only (`update` and `delete` denied).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Self-Admin Escalation on Create (`/users/{uid}`)**: `{ uid: "attacker", isAdmin: true, plan: "paid", ... }` -> Blocked (`isAdmin == false && plan == 'trial'`).
2. **Shadow Field Injection (`/users/{uid}` update)**: `{ name: "Alice", isVerifiedBypass: true, updatedAt: SERVER_TIME }` -> Blocked (`affectedKeys().hasOnly(...)` & `keys().hasOnly(...)`).
3. **Immutable Username Hijack (`/users/{uid}` update)**: `{ username: "new_name", updatedAt: SERVER_TIME }` -> Blocked (`incoming().username == existing().username` & not in allowed keys).
4. **Cross-User PII Read (`/users/{victimUid}` get)**: Authenticated non-admin reads another user's `/users/{victimUid}` -> Blocked (`isOwner(uid) || isAdmin()`).
5. **Unverified Email Admin Spoof (`/config/tiers` update)**: Token has `email: "kesrapaseban@gmail.com"` with `email_verified: false` -> Blocked (`request.auth.token.email_verified == true`).
6. **ID Poisoning Attack (`/chats/../../../evil_1500_char_id`)**: Document ID contains illegal characters or exceeds 128 chars -> Blocked (`isValidId()`).
7. **Orphaned / Non-Member Message Injection (`/chats/{chatId}/messages/{msgId}`)**: User not in parent `/chats/{chatId}.participantIds` creates a message -> Blocked (Master Gate `get()`).
8. **Sender Spoofing in Message (`/chats/{chatId}/messages/{msgId}`)**: Member sets `senderId: "other_user_uid"` -> Blocked (`incoming().senderId == request.auth.uid`).
9. **Client Timestamp Forgery (`/stories/{storyId}`)**: `createdAt` set to a client past/future timestamp instead of `request.time` -> Blocked (`incoming().createdAt == request.time`).
10. **Terminal Upgrade Request Tampering (`/upgrade_requests/{id}`)**: User modifies an already `approved` or `rejected` upgrade request -> Blocked (`existing().status == 'pending'`).
11. **Value Poisoning on Allowed Key (`/users/{uid}` update)**: Updating allowed key `name` with an oversized 500-char string or boolean -> Blocked (`isValidUserProfile(incoming())` enforces `name is string && name.size() >= 1 && name.size() <= 80`).
12. **Unbounded Array / Scraping List Query (`/users` list or `/chats` list without filter)**: Non-admin queries all `/users` or `/chats` without `participantIds` containing `request.auth.uid` -> Blocked (`allow list` evaluates `resource.data`).
