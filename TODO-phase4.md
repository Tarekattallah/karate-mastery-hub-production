# Phase 4 — Admin User Management & Audit Log System

## Progress

- [x] Inspect existing architecture (auth, PendingRegistration, User, VerificationRequest, ActivityLog, admin, RBAC, AI)
- [ ] 1. Create AuditLog model (`src/models/AuditLog.ts`) — append-only, full enterprise fields
- [ ] 2. Create centralized AuditLogService (`src/lib/audit-log-service.ts`)
- [ ] 3. Extend RBAC: add `superadmin` role (backward-compatible with `admin`)
- [ ] 4. Wire `emitAuditLog` into auth.ts (registration, otp, login, logout, failed login, password reset)
- [ ] 5. Wire `emitAuditLog` into verification.ts (documents, AI, approve/reject/suspend/etc.)
- [ ] 6. Wire `emitAuditLog` into admin.ts (create/update/delete user)
- [ ] 7. Create Admin Users Management API (`src/lib/api/users.ts`)
- [ ] 8. Create Admin Users page (`src/routes/_authenticated.admin.users.tsx`)
- [ ] 9. Create User Details page + Timeline (`src/routes/_authenticated.admin.users.$userId.tsx`)
- [ ] 10. Create Audit Logs page (`src/routes/_authenticated.admin.audit-logs.tsx`)
- [ ] 11. Dashboard statistics API (`getDashboardStats`)
- [ ] 12. SuperAdmin-only audit log export (backend enforced)
- [ ] 13. Add admin navigation links
- [ ] 14. Run lint, build, tsc, tests; review git diff
