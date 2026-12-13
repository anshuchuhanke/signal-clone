# Signal Clone Project Context

Updated: 2026-12-13

## Assignment scope

Build an original Signal Desktop-inspired messaging demo with Next.js/TypeScript, a Python API, SQLite, and WebSockets. Core expectations are onboarding, contacts/search, direct and group messaging, persistence, receipts, typing, responsive UI, seed data, README, and a working deployment. Real end-to-end encryption and calls may be mocked/placeholders; the demo must not claim encryption it does not provide.

## Current implementation

- **Auth:** Supabase email magic-link sign-in, verified bearer-token validation, invite-only backend email allowlist, and local SQLite account mapping. Supabase sessions persist in the browser SDK.
- **Contacts:** search people, list/add contacts, create or reuse direct conversations.
- **Chat:** persisted text and attachment sends, optimistic bubbles, replies, message search and older-message pagination, soft delete, reactions, read/delivery receipts.
- **Real time:** per-user multi-socket registry, JWT-protected `/ws`, message broadcast, delivered/read updates, typing, online/last-seen, group update events, reconnect handling.
- **Groups:** create, rename, members view, admin add/remove, system notices, disappearing timers.
- **Media:** authenticated upload (image/PDF/audio, 10 MB limit) and chat-membership-checked download; avatar, image, file, and audio rendering.
- **UI:** three-column responsive shell, dark/light/system appearance, settings, new-chat/group dialogs, incoming-message toasts, keyboard shortcuts, calls/stories/linked-device placeholders, and an accurate non-E2EE warning.
- **Persistence:** SQLAlchemy models and startup seed. See [schema.dbml](schema.dbml).

## Remaining before calling the assignment shipped

- Push to the branch used by Render, confirm the deploy succeeds, and verify sign-in/message/receipt behavior using two live browser sessions.
- Configure the production Supabase project, invite testers, set the backend email allowlist and frontend public settings, and allowlist the production `/login` redirect URL.
- Attach a persistent Render disk at `/var/data`, set `DATA_DIR`, point SQLite and uploads there, and run exactly one backend instance. Back up the current database before changing its path.
- Capture and add current light/dark/mobile screenshots; add the deployed URL to the README.
- Walk through [NOTES.md](../NOTES.md) and make sure the candidate can explain the implementation and its trade-offs.

## Important constraints

- Supabase access-token signatures and the configured email allowlist are enforced by backend dependencies; the frontend route guard is only a UX guard.
- The server stores plain message text. There is no Signal Protocol or other E2EE.
- WebSocket connections are stored in memory and require a single backend process; multiple processes need shared pub/sub.
- Render's filesystem is ephemeral without a persistent disk. A disk-backed SQLite service is single-instance and may have deploy downtime.
- Uploaded files use local storage and are not end-to-end encrypted; avoid sensitive messages and files during the beta.
