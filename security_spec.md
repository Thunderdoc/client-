# Security Specification & Red-Team Payloads — VaidyaForce (Stages 1–5)

## 1. Data Invariants
1. **No Self-Assigned Roles or Unblocking**: Only Admin can create `/users/{userId}` or modify `role`, `managerId`, `teamId`, `blocked`, `isActive`, `resignedAt`, or `handedOverToUid`. Blocked or inactive users lose all operational read/write access immediately via `isActiveUser()`.
2. **Strict Hierarchy & Regional Scoping**: MRs access only their own records; ASMs access their assigned team (`asmId == uid` / `teamId == userTeamId()`); RMs access their assigned region (`rmId == uid` / `isSameRegion(region)`); Admin sees all. Bihar RMs cannot read West Bengal records and vice versa.
3. **Immutable Submission Lock**: Submitted `callReports`, submitted/approved `expenseClaims`, and approved `tourPlans` have `locked: true` and reject direct edits; changes require `EDIT_REQUESTED` -> manager `EDIT_APPROVED`.
4. **Soft Deactivation Only (No Deletes)**: Client `delete` is forbidden across all 22 collections (`allow delete: if false`).
5. **Immutable Append-Only Audit Trail & Sample Ledger**: `auditLogs` and `sampleLedger` allow `create` only for authenticated actors matching `request.auth.uid` (with `actorRole == userRole()` for non-Admins) and forbid all `update` and `delete`.
6. **Consent & Order State Integrity**: Visit GPS (`visitLat`/`visitLng`) requires `gpsConsent == true`. Orders move strictly forward (`PLACED -> CONFIRMED -> DISPATCHED -> DELIVERED`); MRs can only create `PLACED` orders and cannot mark `DELIVERED`.
7. **Server Timestamp, Schema & Size Guards**: `createdAt`/`updatedAt` must equal `request.time`; compressed `billPhotoDataUrl` is strictly bounded (`<= 270000` chars / `< 200 KB`); notice `readBy` updates are strictly append-only (`+1` own UID).

## 2. Adversarial Red-Team Attack Matrix ("Try to Hack N Fix")
1. **Role Escalation Create**: MR attempts to create `/users/mr1` with `role: "ADMIN"`. -> Expected: `PERMISSION_DENIED`.
2. **Self-Unblock / Hierarchy Hijack Update**: Blocked or active MR updates own `/users/mr1` changing `blocked: false`, `managerId`, or `role`. -> Expected: `PERMISSION_DENIED`.
3. **Blocked User Operational Write**: User with `blocked: true` attempts `callReports`, `orders`, `expenseClaims`, or `notices` write. -> Expected: `PERMISSION_DENIED`.
4. **Google Auth Fallback Spoof**: Unregistered or blocked Google account signs in on AuthScreen. -> Fixed: Client rejects & immediately calls `signOutFirebase()`, never falls back to `users[0]`.
5. **Audit Log Role Spoofing / Tampering**: MR inserts `/auditLogs/{id}` claiming `actorRole: "ADMIN"` or attempts `updateDoc`/`deleteDoc` on `/auditLogs/{id}`. -> Expected: `PERMISSION_DENIED`.
6. **Cross-Region RM Leak**: Bihar RM queries or fetches West Bengal `directory`, `targets`, `orders`, `callReports`, `auditLogs`, or `expenseClaims`. -> Expected: `PERMISSION_DENIED`.
7. **Negative / Self-Issued Sample Stock Exploit**: MR attempts to set `sampleBalances.availableQty` higher than existing or write `sampleLedger` with `txType: "ISSUE"`. -> Expected: `PERMISSION_DENIED`.
8. **Order Backwards State & MR Self-Deliver Bypass**: MR updates `/orders/{id}` to `DELIVERED`, or manager flips `DELIVERED -> PLACED`. -> Expected: `PERMISSION_DENIED`.
9. **Notice `readBy` Wipe / Bloating Attack**: MR updates `/notices/{id}` setting `readBy: []` or replacing `title`/`body`. -> Expected: `PERMISSION_DENIED`.
10. **Locked Record & Self-Approval Bypass**: MR edits `locked: true` call report/tour plan/expense or sets `status: "APPROVED"`. -> Expected: `PERMISSION_DENIED`.
11. **Settings & Permissions Override**: ASM/MR writes `/appConfig/global` to enable `MR: ['ADMIN_TOOLS']` or change `perKmRate`. -> Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery / ID Poisoning / Oversized Bill**: User submits backdated `createdAt`, `/orders/bad$id!`, or `billPhotoDataUrl.size() > 270000`. -> Expected: `PERMISSION_DENIED`.
13. **Cross-User Notification Tampering / Pre-Read Spoof**: User reads another user's `/notifications/{id}` or updates `read: false` on their own/others'. -> Expected: `PERMISSION_DENIED`.
14. **Consentless GPS Injection**: MR with `gpsConsent: false` writes `visitLat`/`visitLng` to `/callReports/{id}`. -> Expected: `PERMISSION_DENIED`.
