# Signal Clone Project Context

Updated: 2026-12-13

## Assignment scope

Build an original Signal Desktop-inspired messaging demo with Next.js/TypeScript, a Python API, SQLite, and WebSockets. Core expectations are onboarding, contacts/search, direct and group messaging, persistence, receipts, typing, responsive UI, seed data, README, and a working deployment. Real end-to-end encryption and calls may be mocked/placeholders; the demo must not claim encryption it does not provide.

## Current implementation

- **Auth:** phone-number demo onboarding with fixed OTP `123456`, locally signed JWTs, and local SQLite account records. This is not production authentication.
- **Contacts:** search people, list/add contacts, create or reuse direct conversations.
- **Chat:** persisted text and attachment sends, optimistic bubbles, replies, message search and older-message pagination, soft delete, reactions, read/delivery receipts.
- **Real time:** per-user multi-socket registry, JWT-protected `/ws`, message broadcast, delivered/read updates, typing, online/last-seen, group update events, reconnect handling.
- **Groups:** create, rename, members view, admin add/remove, system notices, disappearing timers.
- **Media:** authenticated upload (image/PDF/audio, 10 MB limit) and local static-file serving; avatar, image, file, and audio rendering.
- **UI:** three-column responsive shell, dark/light/system appearance, settings, new-chat/group dialogs, incoming-message toasts, keyboard shortcuts, calls/stories/linked-device placeholders, and an accurate non-E2EE warning.
- **Persistence:** SQLAlchemy models and startup seed. See [schema.dbml](schema.dbml).

## Remaining before calling the assignment shipped

- If hosting for a demo, set a unique `JWT_SECRET`, frontend API/WebSocket URLs, and backend CORS origin. Confirm that the host's storage is persistent before relying on database or upload data.
- Test sign-in, messages, receipts, and group behavior using two browser sessions.
- Capture and add current light/dark/mobile screenshots; add the deployed URL to the README.
- Walk through [NOTES.md](../NOTES.md) and make sure the candidate can explain the implementation and its trade-offs.

## Important constraints

- The fixed OTP and local JWT are demo-only and provide no production-grade identity verification.
- The server stores plain message text. There is no Signal Protocol or other E2EE.
- WebSocket connections are stored in memory and require a single backend process; multiple processes need shared pub/sub.
- Free-host filesystems may be ephemeral; SQLite and uploads can be lost on restart or redeploy.
- Uploaded files use local storage and are not end-to-end encrypted; avoid sensitive messages and files during the beta.
