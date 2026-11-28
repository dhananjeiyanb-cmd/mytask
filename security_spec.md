# Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document across `users`, `tasks`, `meetings`, `momTemplates`, and `appPrefs` belongs exclusively to a single verified Firebase Auth user (`request.auth != null && request.auth.token.email_verified == true`). No user can read, list, create, update, or delete another user's documents.
2. **Identity Integrity**: `ownerId` (or `uid` on `/users/{userId}`) must strictly equal `request.auth.uid` on create and is immutable on update.
3. **Document ID Hardening**: All document IDs (`userId`, `taskId`, `meetingId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. **Strict Schema & No Ghost Fields**: Every `create` verifies both `hasAll` (required fields) and `hasOnly` (allowed schema fields). Every `update` verifies the entity validation helper first and enforces explicit `affectedKeys().hasOnly(...)` action branches.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable (`incoming().createdAt == existing().createdAt`) on update. `updatedAt` must equal `request.time` on both create and update.
6. **Bounded Strings & Arrays**: Every string enforces a `.size()` limit and every list enforces a `.size() <= MAX` bound plus first-element type validation when non-empty.
7. **Secure List Queries**: `allow list` on `/tasks` and `/meetings` strictly evaluates `resource.data.ownerId == request.auth.uid` without `get()`/`exists()` calls. `/users`, `/momTemplates`, and `/appPrefs` deny `list` completely.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Any operation when `request.auth == null`.
2. **Unverified Email Spoofing**: Creating a task when `request.auth.token.email_verified == false`.
3. **Cross-User Identity Spoofing**: User A creating `/tasks/TASK-1001` with `ownerId: "user-B"`.
4. **Cross-User Read / PII Leak**: User A calling `get` on `/users/user-B` or `/appPrefs/user-B` (which contains colleague emails).
5. **Unfiltered Collection Scraping**: User A calling `list` on `/tasks` without `where('ownerId', '==', 'user-A')` or calling `list` on `/users`.
6. **Shadow / Ghost Field Injection (Create)**: Creating a task with an unexpected field `isAdmin: true` or `role: "superadmin"`.
7. **Shadow / Ghost Field Injection (Update)**: Updating an existing task with a ghost key `isVerified: true`.
8. **Ownership Hijack (Update)**: User A updating their own task to transfer `ownerId` to `"user-B"`.
9. **Timestamp Forgery (Create)**: Creating a meeting note with a client-forged `createdAt` timestamp instead of `request.time`.
10. **Immortal Field Tampering (Update)**: Modifying `createdAt` or `id` on an existing task or meeting note.
11. **Resource / ID Poisoning**: Creating a document at `/tasks/<200-char-invalid-id>` or sending a 50,000-char `title` string.
12. **Array Type/Size Poisoning**: Writing `notes: [12345]` (non-string element) or exceeding max list bounds on `tasks` / `meetings` / `appPrefs`.
