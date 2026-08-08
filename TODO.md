# Phase 4 — Admin User Management & Enterprise Audit Log System

## Goal
Implement enterprise-grade Admin User Management and an immutable Audit Logging
system. Introduce a dedicated `SuperAdmin` role (only super admins may export
audit logs). Keep `ActivityLog` for legacy/general activity; add a new
append-only `AuditLog` collection for enterprise security/business auditing.

## Steps

### Backend / Models / Services
- [x] Create `src/models/AuditLog.ts` — append-only enterprise audit model
      (userId, performedBy, performedByRole, action, category, description,
      requestId, ipAddress, userAgent, browser, operatingSystem, device,
      country, beforeData, afterData, createdAt)
- [x] Add `superadmin` role + `lastLoginAt` + `approvedAt` to `User` model
- [x] Create `src/lib/audit-log-service.ts` — centralized AuditLogService
      (UA parsing → browser/OS/device, IP capture, emit/persist)
- [x] Wire audit events into auth flows (`src/lib/api/auth.ts`)
      Registration Started, OTP Sent, OTP Verified, Account Created, Login,
      Logout, Failed Login, Password Reset
- [x] Wire audit events into verification flow (`src/lib/api/verification.ts`)
      Documents Uploaded, AI Started, Image Validation, OCR Completed, Field
      Extraction, Matching Completed, Verification Finished, Approved,
      Rejected, Request Re-upload, Suspended, Activated, Deleted, Updated
- [x] Wire audit events into profile update / password change
      Updated Profile, Changed Password

### Admin API (`src/lib/api/admin.ts` extended)
- [x] `listUsers` — full referee list with all requested columns + AI data
- [x] `getUserDetail` — complete profile + verification + AI report + timeline
- [x] `setUserStatus` — approve/reject/request re-upload/suspend/activate/delete
- [x] `listAuditLogs` — filtering + search
- [x] `exportAuditLogs` — SuperAdmin only
- [x] `getDashboardStats` — extended admin dashboard statistics

### Frontend Routes
- [x] `_authenticated.admin.users.tsx` — Users Management page
- [x] `_authenticated.admin.users.$id.tsx` — User Details + timeline
- [x] `_authenticated.admin.audit-logs.tsx` — Audit Logs page
- [x] Extend `_authenticated.dashboard.tsx` admin stats
- [x] Add nav links in `AppShell.tsx` (Users, Audit Logs)

### Verification
- [x] Run `npx tsc --noEmit`
- [x] Run `npx eslint`
- [x] Verify no regressions in existing workflows
