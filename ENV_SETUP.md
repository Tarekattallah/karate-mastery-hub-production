# ENV_SETUP.md — Environment Configuration Guide

This document describes every environment variable used by the Karate Learning
Platform, how to obtain the required keys, and how to set up the full
authentication stack (email/OTP + Google OAuth).

---

## 1. Quick reference

| Variable                 | Required for                        | Default / status   |
| ------------------------ | ----------------------------------- | ------------------ |
| `MONGODB_URI`            | Everything (database)               | **Required**       |
| `SESSION_SECRET`         | Session & OAuth cookie signing      | **Required**       |
| `ADMIN_EMAIL`            | `npm run setup:admin`               | For setup script   |
| `ADMIN_INITIAL_PASSWORD` | `npm run setup:admin`               | For setup script   |
| `GOOGLE_CLIENT_ID`       | Google OAuth sign-in                | Optional (feature) |
| `GOOGLE_CLIENT_SECRET`   | Google OAuth sign-in                | Optional (feature) |
| `GOOGLE_REDIRECT_URI`    | Google OAuth sign-in                | Optional (feature) |
| `EMAIL_HOST`             | Email verification / password reset | Optional (default `smtp.gmail.com`) |
| `EMAIL_PORT`             | Email verification / password reset | Optional (default `465`)           |
| `EMAIL_SECURE`           | Email verification / password reset | Optional (default `true`)          |
| `EMAIL_USER`             | Email verification / password reset | **Required** for real emails      |
| `EMAIL_PASS`             | Email verification / password reset | **Required** for real emails      |
| `EMAIL_FROM`             | Email verification / password reset | Optional (defaults to `EMAIL_USER`) |
| `NODE_ENV`               | Runtime mode (`development`)        | Optional           |

> **Note on optional vars:** if `GOOGLE_*` are not set, Google sign-in shows
> "not configured". If `EMAIL_USER`/`EMAIL_PASS` are not set, OTP emails are
> logged to the server console instead of being sent (development only).

---

## 2. Setting up your `.env` file

1. Copy the template:

   ```bash
   cp .env.example .env
   ```

2. Fill in at least `MONGODB_URI` and `SESSION_SECRET`.

3. Generate a strong `SESSION_SECRET`:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
   ```

4. Run the admin bootstrap (optional but recommended):

   ```bash
   npm run setup:admin
   ```

---

## 3. MongoDB

The app connects to MongoDB using `MONGODB_URI` and uses the `karate_mastery_hub`
database. Create a database user with read/write access to that database.

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net
```

---

## 4. Session cookie security

`SESSION_SECRET` is an HMAC-SHA256 key. It signs:

- the session cookie (`session`)
- the OAuth CSRF state cookie (`oauth_state`)

If the secret changes, **all existing sessions are invalidated**.

```env
SESSION_SECRET=<64 hex chars>
```

---

## 5. Google OAuth setup (Continue with Google)

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project (or pick an existing one).
3. **OAuth consent screen**:
   - Set app name, support email.
   - Add the scopes `email`, `profile`, `openid` (default for sign-in).
   - Add **test users** while in "Testing" mode.
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized JS origins**: `http://localhost:5173` (dev) and your production origin.
   - **Authorized redirect URIs** add **exactly**:
     - `http://localhost:5173/auth/google/callback`
     - `https://<your-domain>/auth/google/callback`
5. Copy the **Client ID** and **Client secret**.

```env
GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxx
GOOGLE_REDIRECT_URI=http://localhost:5173/auth/google/callback
```

> The redirect URI in `.env` **must exactly match** one of the URIs registered
> in Google. Otherwise the OAuth flow fails with `redirect_uri_mismatch`.

---

## 6. Gmail SMTP email setup (OTP verification + password reset)

The platform sends email over SMTP using **Gmail's SMTP server** via a
dependency-free transport built on Node's built-in `net`/`tls` modules.

```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=465
EMAIL_SECURE=true
EMAIL_USER=you@gmail.com
EMAIL_PASS=your_16_char_app_password
EMAIL_FROM=Karate Learning <you@gmail.com>
```

### How to get a Gmail App Password

1. Enable **2-Step Verification** on the Google account you'll send from
   (mandatory — App Passwords are unavailable otherwise).
2. Go to **Google Account → Security → 2-Step Verification → App passwords**.
3. Create an app password (e.g. for "Mail"), Google shows a 16-character code.
4. Put that code in `EMAIL_PASS` (no spaces). Use your full Gmail address in
   `EMAIL_USER`.

### How the transport works

- `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_SECURE` default to `smtp.gmail.com`,
  `465`, and `true` (implicit TLS). You can point these at any SMTP server.
- `EMAIL_FROM` is the "From" address; it defaults to `EMAIL_USER` if unset.
- If `EMAIL_USER`/`EMAIL_PASS` are missing, the app treats email as
  **not configured** and (in development) prints the OTP to the server console.

**Development fallback:** if `EMAIL_USER`/`EMAIL_PASS` are unset and
`NODE_ENV !== "production"`, the OTP/reset codes are printed to the server
console with a `[DEV OTP]` prefix so you can still complete the flow locally.

```
========== [DEV OTP] ==========
Purpose: Email verification
Email: ahmed@gmail.com
Code: 123456
================================
```

**Production behavior:** once Gmail SMTP is configured, the OTP is **always**
sent to the user's email address. If a configured sender fails, the app
**throws** and the registration is aborted — it never falls back to the console.
This guarantees every user receives the code.

---

## 7. Admin account

The bootstrap script `scripts/setup-admin.ts` creates an admin user using:

```env
ADMIN_EMAIL=admin@example.com
ADMIN_INITIAL_PASSWORD=ChangeMe_12345
```

Run it once with `npm run setup:admin`. It:

- Creates an admin account with `emailVerified: true`, `provider: "email"`.
- Demotes any other `admin` role users to `student` (single-admin policy).

---

## 8. Authentication flows implemented

### Email register → OTP verify

1. User registers with full name, email, password.
2. Server creates the user with `emailVerified: false` and sends a 6-digit OTP.
3. User enters the OTP on the `/auth` page → `verifyEmail` serverFn.
4. Server marks `emailVerified: true`, clears OTP data, issues session cookie.
5. User is redirected to `/dashboard`.

### Email login

1. If the user is verified, a session cookie is issued immediately.
2. If `emailVerified` is `false`, the server sends a fresh OTP and the client
   shows the verification step before issuing a session.

### Password reset

1. User clicks "Forgot password?" and enters email.
2. Server sends a 6-digit reset code (only if an account exists; always returns
   the same response to avoid email enumeration).
3. User enters the code + new password.
4. Server verifies, updates the hash, increments `sessionVersion` (invalidates
   all existing sessions), and requires re-login.

### Google OAuth

1. Client calls `getGoogleAuthUrl` serverFn (redirects to Google).
2. Google redirects back to `/auth/google/callback` with `?code&state`.
3. The callback route validates the CSRF `state` cookie, exchanges the code for
   tokens, fetches the Google profile, and upserts the user.
4. On success a session cookie is issued and the user goes to `/dashboard`.

### Session versioning / logout everywhere

- Password reset increments `sessionVersion`, invalidating all devices.
- This is enforced in both `getCurrentUser` and the server auth middleware.

---

## 9. AI Engine integration

The platform delegates all referee-card verification (image validation,
document detection, OCR, field extraction, normalization, comparison,
confidence and decision) to the **Karate AI Verification Engine**, a separate
microservice. The website only ever talks to it through the Node backend
(`src/lib/api/ai-engine.ts`); the browser never sees the AI Engine URL or API
key.

```env
# AI Engine REST API base URL (the engine runs on its own port).
AI_ENGINE_URL=http://localhost:8000

# Shared secret the website uses to authenticate to the AI Engine.
# Must match the AI Engine's AI_API_KEY.
AI_ENGINE_API_KEY=<shared-secret>
```

### Wiring

1. Run the AI Engine (see `ai-engine/README.md`):
   ```bash
   cd ai-engine
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
2. Set `AI_ENGINE_URL` and `AI_ENGINE_API_KEY` in `.env` to match the engine.
3. The website's `submitVerificationRequest` server function stores the uploads
   in MongoDB, then calls the AI Engine in the background. The structured AI
   report (`aiReport`) and the corrected card image (`processedImage`) are saved
   on the `VerificationRequest` document and surfaced in the admin verification
   center and the user's verification page.

> The AI Engine **only reports** — it never approves or rejects. Final approval
> is always performed by an administrator in the Verification Center.

---

## 10. Troubleshooting

**Build hangs after `[nitro:vercel]` log lines**

- This is caused by concurrent `vite dev` servers holding locks on shared nitro
  build dirs (`node_modules/.nitro`, `.vercel/output`).
- Stop dev servers before running `npm run build`.
- Type checks: `npx tsc --noEmit`.
- Lint: `npx eslint .`.

**Google OAuth `redirect_uri_mismatch`**

- Confirm `GOOGLE_REDIRECT_URI` exactly matches an authorized redirect URI in
  the Google Cloud console.

**OTP emails not arriving**

- Confirm `EMAIL_USER`/`EMAIL_PASS` are set and the Gmail App Password is valid.
- Confirm the sending account has **2-Step Verification** enabled (App Passwords
  require it).
- In development, check the server console for `[DEV OTP]` lines.

**Gmail SMTP "Application-specific password required" / auth failure**

- The password in `EMAIL_PASS` must be a 16-character **App Password**, not your
  normal Gmail login password.
- Make sure 2-Step Verification is enabled on the sending account first.

**"SESSION_SECRET must be set to a secure value."**

- Set `SESSION_SECRET` to a long random string (see §4). The placeholder value
  is refused on purpose.
