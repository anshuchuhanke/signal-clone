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

## Notes

The fixed OTP and locally signed JWT are for demonstration only. Messages are not end-to-end encrypted; calls and stories are placeholders. Do not use real or sensitive data. The backend needs `DEMO_ACCOUNTS_JSON` configured to seed demo users and contacts on startup. See [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md) for a detailed architecture walkthrough.
