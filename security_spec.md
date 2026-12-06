# DailyMate AI — Security & Firestore Rules Specification

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: User PII (`email`, `whatsappNumber`) is isolated under `/users/{userId}/private/{docId}` and readable/writable only when `request.auth.uid == userId` and `email_verified == true`.
2. **Private vs. Shared Agenda Isolation**: An agenda with `visibility == 'private'` or `visibility == 'restricted'` can never be read or listed by another user (including family members). Only `ownerId == request.auth.uid` can access private records.
3. **Financial Privacy by Default**: `financeAccounts`, `transactions`, `budgets`, and `bills` are strictly private to `ownerId == request.auth.uid` unless explicitly marked `shared` by the owner. Child accounts cannot read parent financial records.
4. **AI Memory Isolation**: `memories` are strictly owned by `ownerId == request.auth.uid` and never shared across family members.
5. **Milestone Referential Integrity**: Every milestone must reference an existing parent `/projects/{projectId}` owned by the authenticated user.
6. **Immutable Audit Trail**: `auditLogs` are append-only (`allow update, delete: if false`) so automated AI actions cannot erase history.
7. **Temporal & Identity Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`, and `ownerId` is immutable after creation.

## 2. "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Cross-User Private Agenda Read**: User B attempts `get /agendas/userA-private-agenda`.
2. **Cross-User List Scraping**: User B runs `list /transactions` without `ownerId == B`.
3. **Identity Spoofing on Create**: User B creates `/tasks/t1` with `ownerId: "userA"`.
4. **Shadow / Ghost Field Injection**: User A creates `/agendas/a1` with extra field `isAdmin: true`.
5. **Role Escalation in User Profile**: User A updates `/users/userA` setting `role: "owner"` on an unauthorized profile or adding `isAdmin: true`.
6. **Unverified Email Write**: Unverified auth token attempts to write `/financeAccounts/f1`.
7. **ID Poisoning**: User A writes `/projects/<1500-char-invalid-id>`.
8. **Orphan Milestone Creation**: User A creates `/milestones/m1` referencing a non-existent `projectId`.
9. **Audit Log Tampering**: User A attempts `delete /auditLogs/log1` or `update /auditLogs/log1`.
10. **Terminal State Mutation**: User A updates a `Completed` agenda's `ownerId` or mutates immutable `createdAt`.
11. **AI Memory Cross-Family Leak**: Adult/Child member reads `/memories/parentMem1`.
12. **Unbounded String Resource Exhaustion**: User A submits a 50KB `title` string into `/notes/n1`.
