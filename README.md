# Signal Clone

A Signal Desktop-inspired messaging demo built for the Scaler SDE Fullstack assignment. It uses Next.js, FastAPI, SQLite, and WebSockets. The UI and messaging flows are original implementations; this is not the Signal client and does **not** implement Signal Protocol encryption.

## Features

- Supabase email magic-link sign-in with backend-verified sessions and an invite allowlist.
- Seeded demo users, contacts, direct chats, groups, and messages.
- Search chats, message text, and people; add contacts and start direct conversations.
- Send persisted text messages with optimistic UI, replies, pagination, soft-delete, and reactions.
- Create groups, manage members as an admin, rename groups, and set disappearing-message timers.
- WebSocket delivery for messages, typing state, delivery/read receipts, group changes, and online presence.
- Image, PDF, and audio uploads; profile photos; responsive layout and light/dark/system appearance.
- Calls, stories, notifications, privacy controls, and linked devices are placeholders.

> **Beta limitations:** Messages are stored as readable text; this does not implement end-to-end encryption or the Signal Protocol. Supabase sessions persist in browser storage. File downloads require an authenticated beta session and chat membership, but the bytes are stored locally. Use only with people you invited, avoid sensitive messages/files, and keep backups.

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
# Set SUPABASE_URL and BETA_ALLOWED_EMAILS in backend/.env
uvicorn app.main:app --reload --port 8000
```

The API creates the SQLite schema at startup. In development it seeds sample conversations unless `SEED_DEMO_DATA=false`. By default the database is `backend/signal.db`. Interactive API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs), and the health check is [http://localhost:8000/api/health](http://localhost:8000/api/health).

### Supabase email sign-in

1. Create a Supabase project and invite each tester from **Authentication → Users**. The app does not allow public account creation.
2. In **Authentication → URL Configuration**, add `http://localhost:3000/login` and your production `/login` URL to the redirect allowlist. Configure the email template to send a magic link.
3. Copy the project URL and publishable/anon key into `frontend/.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Set `SUPABASE_URL` and a comma-separated `BETA_ALLOWED_EMAILS` on the backend. The backend verifies Supabase access-token signatures and rejects addresses not on that list.
5. Start both services. Only invited accounts whose email is also allowlisted can access chats.

### Frontend

In another terminal:

```bash
cd frontend
cp .env.local.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in using the link sent to an invited email address. To test real-time messaging, invite two accounts and start a direct conversation from the app.

The frontend environment file must use the backend's `/api` base URL and `/ws` socket URL:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api
NEXT_PUBLIC_WS_URL=ws://localhost:8000/ws
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
```

## Architecture

- `frontend/src/app/`: App Router pages and route layouts.
- `frontend/src/components/`: reusable chat, composer, sidebar, settings, and dialog UI.
- `frontend/src/hooks/useSocket.ts`: authenticated WebSocket client and reconnect handling.
- `frontend/src/store/`: Zustand stores for authentication and conversations.
- `backend/app/routers/`: HTTP endpoints for auth, conversations, contacts, users, and messages.
- `backend/app/ws/manager.py`: in-memory user-to-socket registry; one user may have multiple tabs.
- `backend/app/models/`: SQLAlchemy models.
- `backend/app/services/receipts.py`: calculates sent/delivered/read state from recipient receipt rows.

See [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md), [docs/schema.dbml](docs/schema.dbml), and [NOTES.md](NOTES.md) for the current implementation map, database diagram, and interview explain-back notes.

## API overview

All REST paths below are under `/api` and require `Authorization: Bearer <JWT>` unless marked public.

| Method | Path | Purpose |
|---|---|---|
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
| GET | `/uploads/{filename}` | Download an avatar or shared file when authorized |

WebSockets connect at `/ws?token=<JWT>`. The server and client exchange JSON events for messages, typing, receipts, presence, and group updates.

## Configuration and deployment

Deploy the frontend and backend to their existing hosts. Configure the frontend's API, WebSocket, and Supabase public settings, and configure the backend's `SUPABASE_URL`, `BETA_ALLOWED_EMAILS`, and exact frontend origin in `CORS_ORIGINS`. Never put a Supabase service-role key in the frontend.

For Render, attach a persistent disk mounted at `/var/data`, set `APP_ENV=production`, `DATA_DIR=/var/data`, `DATABASE_URL=sqlite:////var/data/signal.db`, and `UPLOAD_DIR=/var/data/uploads`, and run one backend instance. A Render persistent disk requires a paid web service, is accessible to only one instance, and deploys can incur brief downtime. Without it, SQLite and uploads are ephemeral. Back up any existing production database before switching paths; the new path starts a separate database. The in-memory WebSocket manager also requires one backend process. Set `SEED_DEMO_DATA=false`; the API refuses to start without a persistent data directory, Supabase URL, and beta allowlist configuration.

SQLite is retained to satisfy the assignment. It is suitable for a small, single-instance beta, not horizontal scaling or high write volume. Uploaded media is access-checked against the beta session and chat membership, but is stored locally and is not end-to-end encrypted; do not upload sensitive files.

Add the current production URL here before submission; it was not included in the repository context available for this update.

## Checks

```bash
# frontend
cd frontend
npm run lint
npm run build

# backend syntax check
cd ../backend
python3 -m compileall -q app
python3 -m unittest discover -s tests -v
```
