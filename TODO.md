# TODO — Authentication Upgrade (Google OAuth + Email OTP Verification)

## Steps

- [x] 1. Gather project understanding (auth flow, models, routes, session cookie)
- [x] 2. Create `src/lib/otp.ts` — OTP generate/hash/verify utilities
- [x] 3. Create `src/lib/email.ts` — Resend email sending (verification + password reset)
- [x] 4. Update `src/models/User.ts` — add `provider`, `googleId`, `emailVerified`, `sessionVersion`, OTP fields
- [x] 5. Update `src/lib/session-cookie.shared.ts` — SessionToken with optional version
- [x] 6. Update `src/lib/session-cookie.ts` — versioned signed tokens + OAuth state cookie helpers
- [x] 7. Update `src/lib/session.ts` — enforce sessionVersion + return emailVerified
- [x] 8. Update `src/integrations/mongodb/auth-middleware.ts` — pass emailVerified
- [x] 9. Update `src/lib/api/auth.ts` — register/login OTP gate, verifyEmail, resendVerification, forgot/reset password, Google OAuth serverFns
- [x] 10. Create `src/routes/auth.google.callback.tsx` — Google OAuth callback route
- [x] 11. Update `src/lib/use-session.ts` + `src/lib/session-context.ts` — Session includes emailVerified
- [x] 12. Update `src/routes/auth.tsx` — Google button, OTP verification step, forgot/reset password UI
- [x] 13. Update `src/lib/api/admin.ts` — createStudent sets emailVerified: true
- [x] 14. Update `scripts/setup-admin.ts` — admin created as emailVerified: true
- [x] 15. Update `src/routes/_authenticated.profile.tsx` — verified badge
- [x] 16. Update `.env.example` + create `ENV_SETUP.md`
- [ ] 17. Run `npm run build` (dev servers stopped) and verify no TS/ESLint errors

## Build Hang Investigation (completed)

- [x] Diagnosed intermittent build hang at `[nitro:vercel]` stage
- [x] Root cause: concurrent `vite dev` servers holding locks on shared nitro dirs (`node_modules/.nitro`, `.vercel/output`)
- [x] Verified build completes successfully when dev servers stopped / debug mode
- [x] TypeScript check (`npx tsc --noEmit`) passes with exit 0
- [x] Route generation already succeeded (`routeTree.gen.ts` includes `auth.google.callback`)

