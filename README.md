# Signal Clone

A Signal Desktop-inspired messaging demo built for the Scaler SDE Fullstack assignment. It uses Next.js, FastAPI, SQLite, and WebSockets. The UI and messaging flows are original implementations; this is not the Signal client and does **not** implement Signal Protocol encryption.

## Features

- Phone-number onboarding with a fixed demo OTP (`123456`) and local JWT sessions.
- Seeded friend-group demo accounts, contacts, and a shared group.
- Registered users are automatically added as mutual contacts to simplify starting chats.
- Search chats, message text, and people; add contacts and start direct conversations.
- Persisted text and attachment sends, optimistic UI, replies, pagination, soft-delete, and reactions.
- Create groups, manage members as an admin, rename groups, and set disappearing-message timers.
- WebSocket delivery for messages, typing state, delivery/read receipts, group changes, and online presence.
- Image, PDF, and audio uploads; profile photos; responsive layout and light/dark/system appearance.
- Calls, stories, notifications, privacy controls, and linked devices are placeholders.

> **Demo limitations:** The fixed OTP and locally signed JWT are for demonstration only; they are not production authentication. Messages are stored as readable text and are not end-to-end encrypted. Uploaded files are served from local disk. Do not use real or sensitive data.

## Requirements

- Python 3.10+
- Node.js 20+
- npm

## Run locally

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000 --env-file .env
```

The API creates the SQLite schema and idempotently seeds the configured demo accounts, contacts, and the `Friends` group at startup. Configure `DEMO_ACCOUNTS_JSON` privately in the backend environment as a JSON array of `{ "phone": "...", "display_name": "..." }` objects; do not commit real account details. When configured, startup removes the previous seeded sample accounts and their associated chats while preserving unrelated users and conversations. If the variable is unset, no demo-account cleanup or seeding runs. By default the database is `backend/signal.db`. Interactive API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs), and the health check is [http://localhost:8000/api/health](http://localhost:8000/api/health).

### Frontend

In another terminal:

```bash
cd frontend
cp .env.local.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), enter a configured account phone number, and use OTP `123456`. Configured demo accounts are members of the `Friends` group, so open that chat on separate devices or browser sessions to test real-time messaging. The demo OTP is not production authentication.

The frontend environment file uses the backend's `/api` base URL and `/ws` socket URL:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_WS_URL=ws://localhost:8000/ws
```

## Architecture

- `frontend/src/app/`: App Router pages and route layouts.
- `frontend/src/components/`: reusable chat, composer, sidebar, settings, and dialog UI.
- `frontend/src/hooks/useSocket.ts`: JWT-authenticated WebSocket client and reconnect handling.
- `frontend/src/store/`: Zustand stores for authentication and conversations.
- `backend/app/routers/`: HTTP endpoints for auth, conversations, contacts, users, and messages.
- `backend/app/ws/manager.py`: in-memory user-to-socket registry; one user may have multiple tabs.
- `backend/app/models/`: SQLAlchemy models.
- `backend/app/services/receipts.py`: calculates sent/delivered/read state from recipient receipt rows.

See [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) for the detailed walkthrough, [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) for current scope, [docs/schema.dbml](docs/schema.dbml) for the database diagram, and [NOTES.md](NOTES.md) for explain-back prompts.

## API overview

All REST paths below are under `/api`. OTP request/verification and registration are public; other routes require `Authorization: Bearer <JWT>`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/request-otp` | Start the demo OTP flow |
| POST | `/auth/verify-otp` | Verify OTP and sign in an existing user |
| POST | `/auth/register` | Register a new user after OTP verification |
| GET | `/auth/me` | Read the current user |
| PATCH | `/users/me` | Update the current user's name, about, and avatar |
| GET/POST | `/contacts` | List or add contacts |
| GET | `/users/search?q=` | Search people |
| GET | `/conversations` | List chats and unread counts |
| POST | `/conversations/direct` | Create or reuse a direct chat |
| POST | `/conversations/group` | Create a group |
| GET | `/conversations/{id}/messages` | Read messages; supports `before` and `limit` |
| POST | `/conversations/{id}/messages` | Persist and broadcast a message |
| POST | `/conversations/{id}/read` | Update the read bookmark and receipts |
| GET/POST | `/conversations/{id}/members` | List or add group members |
| DELETE | `/conversations/{id}/members/{user_id}` | Remove a group member as an admin |
| PATCH | `/conversations/{id}` | Rename a group or update the disappearing timer |
| GET | `/messages/search?q=` | Search message text |
| POST/DELETE | `/messages/{id}/reactions` | Add/change or remove your reaction |
| DELETE | `/messages/{id}` | Soft-delete your own message |
| POST | `/upload` | Upload an image, PDF, or audio file (10 MB max) |
| GET | `/uploads/{filename}` | Serve a locally stored upload |

WebSockets connect at `/ws?token=<JWT>`. The server and client exchange JSON events for messages, typing, receipts, presence, and group updates.

## Configuration and deployment

Set `JWT_SECRET` to a random secret, configure the exact frontend origin in backend `CORS_ORIGINS`, and set `NEXT_PUBLIC_API_URL` plus `NEXT_PUBLIC_WS_URL` for every Vercel environment that should run the app. The frontend can prerender without the API URL, but API requests and backend asset links require it at runtime. SQLite and uploads are stored locally and may be ephemeral on free hosting; data can be lost when the service restarts or redeploys. The in-memory WebSocket manager requires one backend process. For temporary group testing, run the backend locally and expose it using a temporary tunnel; this demo setup is not hardened for production or sensitive data.

## Checks

```bash
# frontend
cd frontend
npm run lint
npm run build

# backend
cd ../backend
python3 -m compileall -q app
python3 -m unittest discover -s tests -v
```
