# Phase 4 — Final UI Completion & Safe Refinement (TODO tracker)

## Backend (additive only)
- [ ] 1. Extend `getDashboardStats` (users.ts): todayRegistrations, todayLogins, todayAiVerifications, avgAiConfidence, failedLoginAttempts, otpRequests, otpFailures
- [ ] 2. Add `adminDecision` to `listUsers` verification object (users.ts)
- [ ] 3. Add additive audit emits in auth.ts: `login_failed`, `otp_sent`, `otp_failed` (no control-flow change)

## Frontend
- [ ] 4. Admin Dashboard (`_authenticated.admin.tsx`): add Phase 4 stats grid using getDashboardStats
- [ ] 5. Users page (`_authenticated.admin.users.tsx`): AI Decision, Verification Status, Region columns; Actions dropdown; confirmation dialog; error state
- [ ] 6. User Details (`_authenticated.admin.users.$userId.tsx`): Approval Date, Last Login, selfie, structured AI report, admin decision
- [ ] 7. New shared `AiAnalysisDetails` component (extracted from Verification Center)
- [ ] 8. Verification Center: fix superadmin bug, status labels, error state, use shared component
- [ ] 9. Audit Logs page: date-range + admin filters, Clear Filters, Log Details modal (before/after)

## Verification
- [ ] 10. Run `npm run lint`
- [ ] 11. Run `npm run build`
- [ ] 12. Run `npx tsc --noEmit`
- [ ] 13. Regression review
