# Signal Clone

A Signal Desktop-inspired messaging demo built with Next.js, FastAPI, SQLite, and WebSockets.

## Live demo

[Open the app](https://signal-clone-frontend-alpha.vercel.app/)

Use any seeded account below and the demo OTP `123456`.

| Name | Phone |
|---|---|
| Divanshu Pathak | `9115900001` |
| Ekamjot Singh | `9115900002` |
| Abhinandan Bhardwaj | `9115900003` |
| Diya Garg | `9115900004` |
| Aditya Banyal | `9115900005` |
| Me | `9115900000` |

The accounts are seeded with mutual contacts and a shared **Friends** group. Use two separate browser sessions to try live messaging and presence.

## Run locally

Requirements: Python 3.10+, Node.js 20+, and npm.

### 1. Start the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Add the following to `backend/.env` to seed the demo accounts:

```env
DEMO_ACCOUNTS_JSON='[{"phone":"9115900001","display_name":"Divanshu Pathak"},{"phone":"9115900002","display_name":"Ekamjot Singh"},{"phone":"9115900003","display_name":"Abhinandan Bhardwaj"},{"phone":"9115900004","display_name":"Diya Garg"},{"phone":"9115900005","display_name":"Aditya Banyal"},{"phone":"9115900000","display_name":"Me"}]'
```

Then run:

```bash
uvicorn app.main:app --reload --port 8000 --env-file .env
```

### 2. Start the frontend

In a second terminal:

```bash
cd frontend
cp .env.local.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The API documentation is available at [http://localhost:8000/docs](http://localhost:8000/docs).

## Architecture

- **Frontend:** Next.js App Router, React, TypeScript, and Zustand.
- **Backend:** FastAPI REST API with SQLAlchemy and SQLite.
- **Real time:** Authenticated WebSockets carry messages, typing, receipts, and presence.
- **Uploads:** Files are stored by the backend and referenced by message attachments.

## Database schema

The backend creates these SQLite tables from its SQLAlchemy models:

```mermaid
erDiagram
    USERS ||--o{ CONTACTS : owns
    USERS ||--o{ CONTACTS : "is listed as"
    USERS ||--o{ CONVERSATION_MEMBERS : joins
    CONVERSATIONS ||--o{ CONVERSATION_MEMBERS : includes
    USERS ||--o{ MESSAGES : sends
    CONVERSATIONS ||--o{ MESSAGES : contains
    MESSAGES ||--o{ MESSAGES : replies_to
    MESSAGES ||--o{ MESSAGE_RECEIPTS : tracks
    USERS ||--o{ MESSAGE_RECEIPTS : receives
    MESSAGES ||--o{ REACTIONS : has
    USERS ||--o{ REACTIONS : adds
    MESSAGES ||--o{ ATTACHMENTS : includes
```

`conversation_members` joins users to conversations; `message_receipts` tracks per-user delivery/read state. The full column-level schema is in [docs/schema.dbml](docs/schema.dbml), and the entity definitions are in `backend/app/models/`.

## API overview

REST endpoints use the `/api` prefix; protected endpoints require a bearer token. See `/docs` on the running backend for the interactive API reference.

| Area | Key endpoints |
|---|---|
| Authentication | `POST /auth/request-otp`, `POST /auth/verify-otp`, `POST /auth/register`, `GET /auth/me` |
| Contacts and users | `GET/POST /contacts`, `GET /users/search`, `PATCH /users/me` |
| Conversations | `GET /conversations`, `POST /conversations/direct`, `POST /conversations/group`, `GET/POST /conversations/{id}/members` |
| Messages | `GET/POST /conversations/{id}/messages`, `POST /conversations/{id}/read`, `GET /messages/search`, `POST/DELETE /messages/{id}/reactions` |
| Uploads and health | `POST /upload`, `GET /health` |

WebSockets connect at `/ws?token=<JWT>`.

## Notes

The fixed OTP and locally signed JWT are for demonstration only. Messages are not end-to-end encrypted; calls and stories are placeholders. Do not use real or sensitive data. The backend needs `DEMO_ACCOUNTS_JSON` configured to seed demo users and contacts on startup. See [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) for a detailed architecture walkthrough.
