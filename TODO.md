# TODO — Registration Flow Refactor (Pre-Verification)

## Goal
Refactor registration to a **pre-verification** model: do NOT create a `User`
until the email OTP is verified. Use a temporary `PendingRegistration` record.

## Steps
- [x] Create `PendingRegistration` model (`src/models/PendingRegistration.ts`)
  - email, registrationData, hashedPassword, hashedOtp, otpExpiresAt,
    verificationAttempts, resendCount, lastSentAt, createdAt
  - MongoDB TTL index on `otpExpiresAt` for automatic cleanup
- [x] Read latest `src/lib/api/auth.ts` (current state with [TRACE] logs)
- [x] Refactor `src/lib/api/auth.ts`:
  - [x] Rewrite `register` to create/update a `PendingRegistration` + send OTP
    (reject ONLY if a verified `User` already exists)
  - [x] Rewrite `verifyEmail` to verify against `PendingRegistration`, then
    create the real `User` + related records, then delete the pending record
  - [x] Rewrite `resendVerification` to work against `PendingRegistration`
  - [x] Add cleanup of expired pending registrations (in handlers + TTL)
- [x] Preserve login/forgot-password (unchanged upstream)
- [x] Update `src/routes/register.tsx` wording (emailConfigured-aware message)
- [x] Remove/replace temporary [TRACE] logs
- [x] Run TypeScript build (`npx tsc --noEmit`) — only pre-existing unrelated errors
- [x] Run lint (`npx eslint`) — clean
- [x] Fix E11000 duplicate-key on `users.email_1` during verify: delete any leftover
  unverified `User` before creating the verified account (legacy/concurrent data)
- [ ] Run tests / smoke test
