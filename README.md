# Karate Mastery Hub

## Overview
Karate Mastery Hub is a comprehensive web application designed to manage martial arts practitioners, specifically focusing on referee registration, credential verification, and administrative workflows. The platform leverages artificial intelligence for automated document and certificate validation, a fully-featured realtime chat system for communication, and a robust role-based administrative dashboard for oversight.

The repository is a monorepo containing the main full-stack web application, a dedicated Python AI Engine microservice, and a standalone Socket.IO realtime server.

## Key Features
- **Authentication:** Secure session-based authentication with Google OAuth and standard credential login.
- **OTP Verification:** Email-based OTP verification using native SMTP.
- **User Management & RBAC:** Granular roles (`student`, `referee`, `admin`, `super_admin`) controlling access to specific features.
- **Referee Registration:** Specialized onboarding for referees requiring credential uploads.
- **AI Document Verification:** Automated document OCR and field extraction using an external Python microservice (PyTorch/EasyOCR).
- **Admin Approval Workflow:** Administrative dashboards to review AI-extracted data, approve/reject applications, and manage user statuses.
- **Audit Logging:** System-wide immutable audit trails for sensitive administrative actions.
- **Realtime Chat:** Direct and group messaging with Socket.IO.
- **Chat Features:** Chat requests, read receipts, typing indicators, online/offline status, message editing/deletion, and reactions.
- **Fallback Polling:** Graceful degradation to HTTP polling if the realtime server is unavailable.
- **Rate Limiting:** Request throttling on sensitive endpoints (OTP, login, chat messaging).

## System Architecture

```mermaid
graph TD
    User([User]) --> Frontend
    
    subgraph "Karate Mastery Hub (Vercel)"
        Frontend[Frontend UI\nReact / Tailwind]
        Backend[Backend API\nNitro / Server Functions]
        Frontend <--> Backend
    end
    
    subgraph "External Storage & Services"
        MongoDB[(MongoDB Atlas\nPrimary Database)]
        Uploadthing[(Uploadthing\nFile/Image Storage)]
        Gmail[Gmail SMTP\nOTP & Emails]
    end
    
    subgraph "Microservices (Render)"
        AIEngine[AI Engine\nPython / FastAPI]
        Realtime[Socket.IO Server\nNode / Express]
    end

    Backend <--> MongoDB
    Backend -->|Webhook POST| Realtime
    Backend <-->|REST API| AIEngine
    Backend --> Gmail
    Frontend --> Uploadthing
    
    User <-->|WebSocket| Realtime
    Realtime -.->|Read-only Auth| MongoDB
```
*Note: Vercel, Render, Uploadthing, and Gmail represent the intended deployment targets and integrations. Some may require final environment configuration before going live.*

## Project Structure
```text
karate-mastery-hub/
├── src/                    # Main Full-Stack Application (TanStack Start / Nitro)
│   ├── components/         # Reusable React UI components (Radix UI / Tailwind)
│   ├── hooks/              # Custom React hooks (e.g., useRealtime, useAuth)
│   ├── integrations/       # External service configurations (MongoDB, etc.)
│   ├── lib/                # Shared utilities and API server functions
│   │   └── api/            # Backend server functions (chat, admin, users)
│   ├── models/             # Mongoose database schemas
│   └── routes/             # TanStack Router file-based routing
├── ai-engine/              # Python FastAPI Microservice for Document OCR
│   ├── app/                # Main FastAPI application
│   ├── pipelines/          # AI processing pipelines
│   └── requirements.txt    # Python dependencies
├── realtime-server/        # Standalone Socket.IO Server for Chat
│   ├── server.js           # Express/Socket.IO logic
│   └── package.json        # Node dependencies
├── scripts/                # Development and bootstrap scripts
└── package.json            # Main application dependencies
```

## Technology Stack

**Frontend**
- React 19, DOM, Hooks
- TanStack Router & Start
- TailwindCSS 4, Radix UI, Lucide React
- React Hook Form, Zod

**Backend**
- Node.js (via Nitro & TanStack Start Server Functions)
- Mongoose (MongoDB ODM)
- Bcryptjs (Password hashing)

**Realtime Microservice**
- Express, Socket.IO, MongoDB native driver

**AI Engine Microservice**
- Python, FastAPI
- EasyOCR, OpenCV, PyTorch
- Pydantic

**Storage & Email**
- Uploadthing (File management)
- Node native `net/tls` (Gmail SMTP)

## Authentication & Security
- **Sessions:** Secure, HTTP-only cookie-based sessions.
- **OTP:** 6-digit email OTPs stored securely with expiration timestamps.
- **Passwords:** Hashed using `bcryptjs` with salt rounds.
- **RBAC:** Strict backend server function checks for `requireAdmin`, `requireSuperAdmin`, and `requireAuth`.
- **Chat Security:** Realtime Socket.IO server securely validates `userId` against the MongoDB `participants` array before broadcasting any message or typing event. Webhooks require a secret Bearer token (`REALTIME_WEBHOOK_SECRET`).
- **Rate Limiting:** Explicit time-based throttling applied to API routes preventing spam and brute-force attacks.

## AI Verification
1. User uploads a credential image/document.
2. The Node backend forwards the image URL to the `ai-engine` via REST API.
3. The AI Engine performs validation (OpenCV) and extracts text (EasyOCR).
4. The pipeline performs field matching, calculates confidence scores, and returns an automated decision (`APPROVED`, `REJECTED`, or `MANUAL_REVIEW`).
5. Admins review the extracted data and the AI's confidence in the Admin Dashboard before making a final decision.

## Chat / Messaging
The platform features a dual-architecture messaging system:
- **Socket.IO Realtime (Active):** A standalone microservice handles WebSocket connections, distributing `new_message`, `typing_start`, and `typing_stop` events instantly to isolated `user_${userId}` rooms.
- **Polling (Fallback):** If the realtime server is disconnected, the frontend gracefully degrades to HTTP polling (using TanStack Query) every 3-5 seconds to ensure message delivery.
- **Features:** Supports direct messages, formal chat requests (must be accepted before messaging), group chats, message editing/deletion, emoji reactions, and read receipts. Online status is determined via a `lastActiveAt` timestamp in the database.

## Admin System
The admin ecosystem is protected by strict RBAC and includes:
- **Dashboard:** High-level metrics and pending approval queues.
- **Verification Review:** Interfaces to compare user-uploaded documents against AI-extracted data.
- **User Management:** Ability to suspend, activate, and delete users.
- **Audit Logs:** Immutable tracking of all administrative actions (e.g., "Admin X approved User Y").

## API / Server Architecture
The application uses TanStack Start's `createServerFn` for RPC-style backend communication. Key logic modules include:
- `src/lib/api/auth.ts`: Login, registration, OTP generation.
- `src/lib/api/chat.ts`: Messaging CRUD, chat requests, webhook dispatching.
- `src/lib/api/admin.ts`: User management, suspension, dashboard metrics.
- `src/lib/api/verification.ts`: Interactions with the AI Engine.

## Environment Variables

### Currently Used Variables

| Variable | Used By | Purpose | Required |
|---|---|---|---|
| `MONGODB_URI` | Main App, Realtime | MongoDB Atlas connection string | Yes |
| `SESSION_SECRET` | Main App | Signs HTTP-only session cookies | Yes |
| `ADMIN_EMAIL` | Bootstrap Script | Initial super-admin creation | Dev/Setup |
| `ADMIN_INITIAL_PASSWORD` | Bootstrap Script | Initial super-admin creation | Dev/Setup |
| `GOOGLE_CLIENT_ID` | Main App | OAuth integration | No |
| `GOOGLE_CLIENT_SECRET`| Main App | OAuth integration | No |
| `GOOGLE_REDIRECT_URI` | Main App | OAuth callback URL | No |
| `EMAIL_HOST` | Main App | SMTP Host (smtp.gmail.com) | Yes (for OTP) |
| `EMAIL_USER` | Main App | Gmail address | Yes (for OTP) |
| `EMAIL_PASS` | Main App | 16-char Gmail App Password | Yes (for OTP) |
| `AI_ENGINE_URL` | Main App | Local/Remote AI service URL | Yes |
| `AI_ENGINE_API_KEY` | Main App, AI Engine | Shared secret for AI requests | Yes |
| `VITE_REALTIME_URL` | Frontend | Socket.IO server connection URL | Yes |
| `REALTIME_WEBHOOK_URL`| Main App | Where backend sends new messages | Yes |
| `REALTIME_WEBHOOK_SECRET`| Main App, Realtime | Secures webhook delivery | Yes |

### Planned Deployment Variables
*These variables correspond to services that are configured in code (like Uploadthing) but may not yet have credentials established in your local `.env.example`.*
- `UPLOADTHING_SECRET`
- `UPLOADTHING_APP_ID`

## Local Development

### Requirements
- Node.js (v20+)
- Python (v3.10+)
- Local or Atlas MongoDB instance

### 1. Main Application
```bash
# Install dependencies
npm install

# Copy env and configure
cp .env.example .env

# Run development server
npm run dev
```

### 2. Realtime Server
```bash
cd realtime-server
npm install
cp .env.example .env # Configure PORT and MONGODB_URI
npm run dev
```

### 3. AI Engine
```bash
cd ai-engine
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Build & Verification

The project is configured with strict linting and type-checking.

```bash
# Type check without emitting files
npx tsc --noEmit

# Build production bundle
npm run build

# Run ESLint (The Python .venv is explicitly ignored in eslint.config.js for performance)
npm run lint
```
*Note: `npm run lint` will report minor cosmetic Prettier/CRLF formatting issues on Windows. These do not affect functionality or logic.*

## Deployment Architecture

The repository is structured to be deployed across multiple specialized platforms:

- **Frontend (Current/Prepared):** Deployed to Vercel for edge caching and fast static delivery.
- **Backend API (Current/Prepared):** Nitro server functions deployed to Render as a Node service.
- **AI Engine (Prepared):** Deployed to Render as a Python/FastAPI Docker service.
- **Socket.IO (Prepared):** Deployed to Render as a standalone Node Web Service for persistent WebSocket connections.
- **MongoDB (Prepared):** Hosted on MongoDB Atlas.
- **Uploadthing (Planned):** For scalable avatar and document storage.
- **Gmail SMTP (Current):** Handling outbound transactional emails and OTPs.

## Deployment Preparation

Before deploying to production (e.g., Render/Vercel), ensure the following steps are completed:
1. **MongoDB:** Ensure your Atlas Network Access allows connections from Render/Vercel IPs (or `0.0.0.0/0`).
2. **CORS:** Update `FRONTEND_URL` in the Realtime server and AI engine to match your production Vercel domain.
3. **Environment Variables:** Securely inject all secrets into the Vercel and Render dashboards. Never commit `.env`.
4. **App Passwords:** Generate a fresh Gmail App Password specifically for the production environment.
5. **Webhook Routing:** Point `REALTIME_WEBHOOK_URL` to your production Render Socket.IO URL (e.g., `https://my-realtime-app.onrender.com/webhook`).

## Current Project Status

| Component | Status |
|---|---|
| Main Application | Implemented & Verified |
| Authentication | Implemented & Verified |
| OTP | Implemented (Gmail SMTP) |
| AI Verification | Implemented (EasyOCR/Python) |
| Admin System | Implemented (RBAC & Dashboard) |
| Audit Logging | Implemented |
| Chat | Implemented (Polling + Socket.IO) |
| Socket.IO Server | Implemented (Standalone) |
| MongoDB | Implemented |
| Uploadthing | Prepared / Configured in Code |
| Vercel Deployment | Prepared |
| Render Deployment | Prepared |

## License
License: Not yet specified.
