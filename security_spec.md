# Firestore Security Specification (Phase 0)

## 1. Data Invariants
- `/admins/{adminUid}`: Only the verified owner (`hussanjabba15@gmail.com` with `email_verified == true`) can create, update, or delete admin records.
- `/siteConfig/launch` & `/siteConfig/settings`: Public `get` only (no list needed). Writes strictly require `isAdmin()`, strict key schemas, bounded string/array lengths, and `updatedAt == request.time`.
- `/updates/{updateId}`: Public `get`/`list` strictly restricted to `published == true`. Unpublished drafts are readable only by `isAdmin()`. All mutations require `isAdmin()`, valid enum category, bounded strings/details list (`<= 20`), immutable `createdAt`, and `updatedAt == request.time`.
- `/launchWaitlist/{entryId}`: PII-isolated collection. Public `create` is allowed ONLY with exact keys `['contact', 'note', 'createdAt']`, bounded sizes, valid `entryId`, and `createdAt == request.time`. `get`, `list`, `update`, and `delete` are strictly denied to non-admins (`isAdmin()` only for read/list/delete; `update` denied for everyone).
- `/ads/{adId}`: Public `get`/`list` strictly restricted to `enabled == true`. All mutations require `isAdmin()`, valid theme/style enums, bounded strings and placements list (`<= 4`), immutable `createdAt`, and `updatedAt == request.time`.
- `/siteConfig/adsMeta`: Public `get` only (`list: false`). Writes strictly require `isAdmin()`, exact keys, `rotateSeconds` in `0..120`, and `updatedAt == request.time`.
- `/siteConfig/security`: Strictly admin-only `get`, `create`, and `update` (`list: false`, `delete: false`). Enforces exact keys, numeric bounds, `customBannedWords` max 100 items, and `updatedAt == request.time`.
- `/vents/{ventId}`: Public `get`/`list`. Public `create` requires valid `ventId`, exact keys, `text` length `1..500`, `hearts == 0` (admins may migrate existing heart counts), and `createdAt == request.time`. `update` denied; `delete` is `isAdmin()` only.
- `/reports/{reportId}`: Public `create` allowed only with valid `reportId`, exact keys, `status == 'pending'`, `adminNote == ''`, `createdAt == request.time`, and `updatedAt == request.time`. `get`, `list`, `update`, and `delete` strictly require `isAdmin()`, with `createdAt` immutable and `affectedKeys` restricted to `['status', 'adminNote', 'updatedAt']`.
- `/blockedIps/{ipHash}`: Strictly admin-only `get`, `list`, `create`, `delete` (`update: false`). Requires valid `ipHash`, exact keys, and `createdAt == request.time`.
- `/invites/{code}`: Strictly admin-only `get`, `list`, `create`, `update`, `delete`. Requires valid `code`, exact keys, `createdAt` immutable, and `affectedKeys` restricted to `['note', 'used', 'usedAt', 'usedIpMasked']`.
- `/test/connection`: Public single-doc `get` for startup connectivity check only; no `list` or `write`.

## 2. The "Dirty Dozen" Attack Payloads
1. Unverified email spoofing `hussanjabba15@gmail.com` (`email_verified: false`) writing `/siteConfig/launch` -> `PERMISSION_DENIED`.
2. Non-admin authenticated user modifying `/admins/self` -> `PERMISSION_DENIED`.
3. Visitor reading `/launchWaitlist` list to scrape emails -> `PERMISSION_DENIED`.
4. Visitor creating `/launchWaitlist/x` with shadow field `{ isAdmin: true, contact: "a@b.com", note: "", createdAt: now }` -> `PERMISSION_DENIED`.
5. Visitor creating `/launchWaitlist/x` with backdated client timestamp -> `PERMISSION_DENIED`.
6. Non-admin creating/editing `/updates/u1` -> `PERMISSION_DENIED`.
7. Visitor listing `/updates` without `where('published', '==', true)` filter -> `PERMISSION_DENIED`.
8. Admin or user updating `/updates/u1` with 1MB `title` string -> `PERMISSION_DENIED`.
9. Admin or user injecting `details` array with 100 items -> `PERMISSION_DENIED`.
10. Visitor mutating `/updates/u1` `createdAt` timestamp -> `PERMISSION_DENIED`.
11. Poisoned 200-char document ID with slashes/spaces on `/launchWaitlist/{id}` -> `PERMISSION_DENIED`.
12. Visitor reading disabled `/ads/draft1` (`enabled: false`) -> `PERMISSION_DENIED`.
13. Visitor reading `/siteConfig/security`, `/reports`, `/blockedIps`, or `/invites` -> `PERMISSION_DENIED`.
14. Visitor creating `/vents/v1` with forged `hearts: 99999` -> `PERMISSION_DENIED`.
15. Visitor creating `/reports/r1` with `status: 'reviewed_banned'` or pre-filled `adminNote` -> `PERMISSION_DENIED`.

