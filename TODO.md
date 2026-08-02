# TODO — Registration & Verification Workflow Redesign

## ✅ Completed

### Backend (server functions)

- [x] `verifyEmail` — sets `accountStatus = "EmailVerified"` when current is "Draft"; returns `accessBlocked: true` for non-approved users
- [x] `login` — returns `accessBlocked: true` with `accountStatus` for non-approved users
- [x] `getCurrentUser` — returns `accessBlocked: true` when user status is not "Approved" (unless admin)
- [x] AI verification — uses real Tesseract OCR confidence, heuristic image quality, selfie card detection, selfie face detection, tampering detection; stores complete AI report; AI never auto-approves
- [x] `markDocumentUploadStarted` server fn — transitions user to PendingDocuments
- [x] `updateRefereeProfile` — sets PendingDocuments on Draft/Rejected profiles
- [x] Approval flow: `accountActive = true`, `role = "referee"`, sends approval email
- [x] Rejection flow: `accountActive = false`, stores rejection reason, sends rejection email
- [x] Suspend flow: `accountActive = false`, increments `sessionVersion` (force logout), sends suspend email
- [x] Reactivate flow: `accountActive = true`, sends reactivation email
- [x] `listVerificationRequests` — adds filters: cardSeason, region, refereeGrade
- [x] CSV export — includes OCR Accuracy, Selfie Check, Tampering, Admin Decision columns
- [x] `logAdminAction` — captures IP address + User-Agent from request headers
- [x] Audit logs: `verification_*` logs are read-only, cannot be deleted

### Models

- [x] `User.model` — `accountActive: Boolean` (default: false), synced on approve/suspend/reactivate/reject
- [x] `VerificationRequest.model` — `selfieCheck` (cardDetected, faceDetected, confidence, notes), `tamperingDetected` (edited, photoshop, missingRegions, suspiciousModifications, notes), `ocrAccuracy`, `rejectionReason`

### Email

- [x] `suspendedEmailHtml` template
- [x] `reactivatedEmailHtml` template
- [x] Used in suspend/reactivate server functions

### Frontend

- [x] Landing page (`/`) links to `/register` instead of `/auth?mode=register`
- [x] Auth page (`/auth`) — login, OTP verification, forgot/reset password only; no registration form
- [x] Auth page "Don't have an account?" links to `/register`
- [x] Auth page accepts `?verify=otp&email=...` search params for auto-starting OTP flow
- [x] `register.tsx` — full registration form with all required fields (Full Name, File Number, DOB, Belt, Grade, Region, Card Season, Renewal Date, Gmail, Password)
- [x] `register.tsx` — after successful registration, navigates to `/auth?verify=otp&email=...` for seamless OTP flow
- [x] `_authenticated.tsx` route guard — redirects non-approved users (except admin) to `/verify-documents`
- [x] `verify-documents.tsx` — full status-aware page:
  - Draft → "Verify your email first" prompt with link to `/auth?verify=otp`
  - Approved → redirect to dashboard with success message
  - Rejected → show rejection reason with contact info
  - Suspended → show suspended message with admin notes
  - AIProcessing → polling with real status, animated spinner
  - PendingAdminReview → AI report summary dashboard, uploaded documents preview
  - NeedMoreDocuments → admin notes, re-upload form
  - EmailVerified/PendingDocuments → upload form with image preview + validation
- [x] Admin Verification Center — full table with image thumbnails, OCR Accuracy, AI Score, filters and sorting
- [x] Admin detail modal — personal info, uploaded images, AI report, OCR data, status history, admin actions

### Verification

- [x] `npx tsc --noEmit` — zero errors
- [x] `npx eslint .` — zero errors
- [x] `npm run build` — builds successfully (client + SSR + Nitro)
