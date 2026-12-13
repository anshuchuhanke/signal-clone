# Signal Clone: Codebase and Interview Guide

This guide is a dependency-ordered tour of the project, followed by an inventory of every tracked application, configuration, test, and documentation file. It explains the architecture as it exists today; the proposed alternatives are not implemented features.

> **Scope and safety:** This is a learning/demo messenger, not the Signal client. It uses a fixed demo OTP, locally signed JWTs, ordinary SQLite storage, and readable message text. There is no Signal Protocol or end-to-end encryption. Never present it as a secure production messenger or put sensitive data in it.

## 1. The short architecture story

```text
Browser
  Next.js App Router + React client components
  Zustand auth/chat stores + browser localStorage
          | REST /api/*                   | WebSocket /ws
          v                                v
  FastAPI routers and dependencies <--> in-memory connection manager
          |
          v
  SQLAlchemy models --> SQLite database
  Uploaded files   --> backend/uploads on local disk
```

The browser uses REST for durable actions and history: registering, listing contacts/chats, loading messages, sending messages, uploads, group changes, and reactions. The WebSocket is for timely events such as new messages, typing, delivery/read updates, group refreshes, and online presence. The database remains the source of truth; an event tells a connected client when to refresh or update its view.

The frontend and backend are separate applications. Next.js does not own the database or FastAPI endpoints. The browser calls the backend using `NEXT_PUBLIC_API_URL`, while `NEXT_PUBLIC_WS_URL` points to the backend socket.

## 2. Technologies used

| Area | Technology | How this project uses it |
|---|---|---|
| Web framework | Next.js 16 App Router | Filesystem routes, nested layouts, server/client component boundaries, metadata, font loading, prerendering and navigation. |
| UI | React 19 + TypeScript | Component rendering, hooks, typed request/response objects, optimistic updates and browser event handling. |
| Styling | Tailwind CSS 4 + CSS variables | Utility classes for layout and design tokens for light/dark colors. `@tailwindcss/turbopack` connects Tailwind to the configured Turbopack build. |
| Client state | Zustand 5 | Shared authenticated-user and conversation state without threading those values through every component. |
| Icons and emoji | `lucide-react`, `emoji-picker-react` | Consistent interface icons and full emoji selection/reactions. |
| Python API | FastAPI + Uvicorn | REST endpoints, validation/dependency injection, WebSocket endpoint, and the ASGI server. |
| Validation | Pydantic | Request/response models, field constraints, and typed API payloads. |
| Persistence | SQLAlchemy + SQLite | ORM models, queries, transactions, and the local database. |
| Authentication | PyJWT | HMAC-signed demo access tokens. The OTP itself is a fixed demo value, not a real SMS flow. |
| Uploads | FastAPI multipart support + local filesystem | Validated image/PDF/audio uploads, generated filenames, and static file delivery. |
| Tests | `unittest`, FastAPI `TestClient`, SQLAlchemy in-memory SQLite | Auth/contacts, seed idempotency, and emoji-reaction integration tests. |
| Quality checks | ESLint, TypeScript, Next production build | Frontend linting, type checking during build, and optimized app generation. |

Important declared frontend dependencies are in [frontend/package.json](../frontend/package.json); the resolved dependency tree is recorded in [frontend/package-lock.json](../frontend/package-lock.json). Python runtime/test dependencies are in [backend/requirements.txt](../backend/requirements.txt).

## 3. Read/build order: why each layer comes after the one before it

This is the best order to understand and explain the code. It follows dependencies, not necessarily the historical order in which the files were committed.

### Step 1: Learn the domain and limits

Start with [README.md](../README.md), [docs/PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md), and [NOTES.md](../NOTES.md). They define the demo scope, the important security caveats, supported features, and remaining deployment work. Before discussing the UI, be clear that the project is not end-to-end encrypted.

### Step 2: Learn the data model before the endpoints

Read [docs/schema.dbml](./schema.dbml), then the SQLAlchemy models in `backend/app/models/`. The schema answers what can be stored; the routers then answer who may read or change it.

- A user can own many contacts.
- A conversation can be direct or a group.
- `conversation_members` is the many-to-many link between users and conversations. It also stores role and each member's read cursor.
- Messages belong to one conversation and one sender. A message may have a reply target, expiry, attachment, reactions, and per-recipient receipts.
- Receipts use `(message_id, user_id)` as a composite key. The read cursor is an integer rather than a foreign key to avoid a circular relationship between a conversation and its latest message.

### Step 3: Make database sessions and identity available

[backend/app/database.py](../backend/app/database.py) creates the SQLAlchemy engine/session factory, the shared model base, UTC timestamp helper, and request-scoped database dependency. [backend/app/security.py](../backend/app/security.py) creates/decodes signed tokens. [backend/app/deps.py](../backend/app/deps.py) turns a bearer token into a database user and checks conversation membership.

The membership dependency is important: knowing a message/conversation ID is not authorization. Private conversation routes call `require_member`; inaccessible conversations are reported as not found.

### Step 4: Add request/response shapes, then routes

The Pydantic classes in `backend/app/schemas/` define the HTTP contract. They constrain strings, lists, file sizes, types, and response fields. The routers in `backend/app/routers/` implement behavior on top of those validated shapes.

- Auth routes normalize phone numbers and implement the demo OTP/register flow.
- Contact and user routes list/add/search users and update profiles.
- Conversation routes create direct chats and groups, manage members/admin settings, list chats, unread counts, and previews.
- Message routes send/list/search/delete messages, mark receipts read, and add/remove reactions.

### Step 5: Keep shared business rules out of routes where useful

[backend/app/services/receipts.py](../backend/app/services/receipts.py) calculates message status from receipt rows in one query. [backend/app/services/contacts.py](../backend/app/services/contacts.py) ensures registered demo users have mutual contact entries. Those helpers are reused from the relevant routes so the rule is not copied into every handler.

### Step 6: Assemble and start the backend

[backend/app/main.py](../backend/app/main.py) is the composition root. Its FastAPI lifespan creates tables and runs the optional seed, then it mounts uploads, configures CORS, registers routers, defines the upload endpoint, and owns the authenticated `/ws` endpoint.

[backend/app/seed.py](../backend/app/seed.py) reads private `DEMO_ACCOUNTS_JSON` configuration. When configured, it idempotently creates those users, their contact links, and a shared `Friends` group. It deliberately does not contain the supplied private account list in source control. If the deployment needs seeded accounts, set that environment variable privately on the backend host.

### Step 7: Build the Next.js route tree and shell

Start at [frontend/src/app/layout.tsx](<../frontend/src/app/layout.tsx>), then [frontend/src/app/(app)/layout.tsx](<../frontend/src/app/(app)/layout.tsx>) and [frontend/src/components/AppShell.tsx](../frontend/src/components/AppShell.tsx). The root layout supplies document metadata, font, and CSS. The authenticated route-group layout puts its children inside a Suspense boundary. The client shell hydrates auth, redirects guests, opens the socket for authenticated sessions, and composes the navigation rail, section sidebar, page pane, and toast host.

### Step 8: Add reusable UI and data access

The components under `frontend/src/components/` render shared pieces. [frontend/src/lib/api.ts](../frontend/src/lib/api.ts) centralizes REST calls, bearer token attachment, and API errors. [frontend/src/lib/types.ts](../frontend/src/lib/types.ts) mirrors the frontend-visible data contract. [frontend/src/store/auth.ts](../frontend/src/store/auth.ts) and [frontend/src/store/chats.ts](../frontend/src/store/chats.ts) share session and conversation state.

### Step 9: Connect real-time events

[frontend/src/hooks/useSocket.ts](../frontend/src/hooks/useSocket.ts) manages the browser WebSocket, reconnect backoff, client event dispatch, delivery acknowledgements, and toast notifications. The backend socket endpoint in `main.py` authenticates each connection and fans out peer events through [backend/app/ws/manager.py](../backend/app/ws/manager.py). A single process is assumed because this manager stores sockets in process memory.

### Step 10: Validate and explain

Run the checks at the end of this guide. Then trace one message from the composer to the API, database, WebSocket, recipient, and receipt update. That one path demonstrates the boundaries between React state, REST, persistence, and real-time transport.

## 4. Next.js and React: detailed interview walkthrough

### 4.1 App Router is a filesystem convention

Next.js maps folders and special files under `frontend/src/app/` to routes:

| File | Browser URL | Meaning |
|---|---|---|
| `app/(auth)/login/page.tsx` | `/login` | Phone, OTP, and profile onboarding. |
| `app/(app)/page.tsx` | `/` | Empty-chat welcome pane. |
| `app/(app)/chat/[id]/page.tsx` | `/chat/42` | One conversation; `[id]` is a dynamic route segment. |
| `app/(app)/calls/page.tsx` | `/calls` | Calls placeholder pane. |
| `app/(app)/stories/page.tsx` | `/stories` | Stories placeholder pane. |
| `app/(app)/settings/page.tsx` | `/settings` | Settings page. |

Parenthesized folders are route groups: `(app)` and `(auth)` organize layouts without becoming part of the URL. `[id]` is different: it contributes a dynamic URL segment and is read by the chat client through `useParams()`.

`layout.tsx` is shared UI around all child routes in its folder. The root layout wraps the entire app; `(app)/layout.tsx` wraps authenticated pages. A `page.tsx` is the leaf route content. This keeps global markup/font setup separate from the signed-in shell and separate again from each screen.

### 4.2 Server Components and Client Components

In the App Router, components are Server Components by default. They are useful for static composition and server-rendered output. A module marked `"use client"` becomes a Client Component entry point; it can use state/effects, browser APIs, event handlers, and client navigation hooks.

This project uses the boundary deliberately:

- The root layout and route wrappers remain server components.
- The signed-in shell, login, settings, chat, and interactive controls are client components because they read localStorage, use Zustand, attach listeners, or handle clicks.
- Chat/settings route files import separate `*Client.tsx` files. This lets the route file export Next segment configuration while keeping the interactive implementation client-side.
- Props cross the server/client boundary as serializable values; browser objects and event callbacks stay in client components.

The `(app)/layout.tsx` surrounds `AppShell` with `<Suspense fallback={<Loading />}>` because `AppShell` reads the current URL using `usePathname()`. In this Next version, a route hook that needs navigation state during prerender must sit under a suitable Suspense boundary; the fallback gives the user a deterministic shell while that work resolves.

### 4.3 Cache Components, partial prefetching, and `instant`

[frontend/next.config.ts](../frontend/next.config.ts) enables `cacheComponents` and `partialPrefetching`. Cache Components lets Next prerender a static shell and stream content that cannot be ready immediately. Partial prefetching reuses a route's static App Shell across links and resolves URL-specific content after navigation by default.

Some route pages export `instant = false`. In Next 16, that opts that segment out of instant-navigation validation: it tells Next that navigating to that route may block while the UI/data becomes ready. It does **not** disable prerendering or streaming. The export belongs on the server `page.tsx`, not in a client module; that is one reason the chat and settings routes delegate client behavior to `ChatPageClient.tsx` and `SettingsPageClient.tsx`.

The app's authenticated content is gated after browser auth hydration. Therefore a blank or generic prerendered shell is not the final authenticated screen; the shell shows a loading fallback, checks the token, and redirects a guest. Read the route wrappers and `AppShell` together to understand that lifecycle.

### 4.4 Authentication lifecycle in the browser

1. The login client calls `/auth/request-otp`, then `/auth/verify-otp`.
2. A new user receives the profile step and calls `/auth/register`; an existing user receives a token from verification.
3. `setSession` in the auth store saves the demo token in localStorage and sets the in-memory user/status.
4. On a reload, `AppShell` calls `hydrate()`. The store asks `/auth/me` to validate the saved token.
5. If valid, the UI renders the app shell and `useSocket(true)` opens the socket. If invalid or absent, the status becomes guest and the router replaces the page with `/login`.
6. Logging out calls the backend endpoint best-effort, removes the local token, and clears the Zustand state.

This is a simple browser token model, not an HttpOnly-cookie session. The fixed OTP and default development JWT secret make it demo-only.

### 4.5 Shared state and local state

Zustand stores state shared across distant components:

- The auth store holds `user` and the `"loading" | "authed" | "guest"` lifecycle.
- The chat store holds conversation summaries, loaded/error status, and a `load()` action. The sidebar, nav unread badge, and chat header use it.

React component state is used for temporary UI concerns: open menus, a draft message, selected group members, local presence snapshots, pagination loading, or a modal. This avoids turning every transient interaction into global state.

### 4.6 REST and WebSocket responsibilities

`api<T>()` is the one REST wrapper. It prefixes the backend URL, adds the stored bearer token, avoids forcing a JSON content type for `FormData`, parses server errors into `ApiError`, and returns JSON.
The API URL is read safely at module load so missing Vercel build configuration cannot crash prerendering. An actual request or backend asset resolution throws a clear configuration error if `NEXT_PUBLIC_API_URL` is absent; set the URL in the Vercel environment for the app to work at runtime.

The socket hook does not replace REST:

- REST reads the authoritative, persisted list of messages.
- A WebSocket `message.new` event tells the active app that data has arrived; the chat reloads its message page and marks it read if visible.
- Outgoing text appears with a temporary negative ID. The REST result replaces it; on failure the temporary item is removed and an error is surfaced.
- Uploads are a two-step process: upload bytes to `/upload`, then send the resulting attachment metadata with the message request.
- Typing and presence are transient; receipts and messages are persisted.

This split makes reconnects and page refreshes recoverable: the client can ask REST for persisted history instead of relying on the socket event log.

### 4.7 Styling and responsive behavior

`globals.css` imports Tailwind and defines design tokens such as `--bg`, `--panel-bg`, `--text`, and bubble colors. Components refer to those variables, so light/dark/system appearance can change centrally. The settings page stores explicit light/dark choice; the absence of an override lets the OS media query select the theme.

Tailwind breakpoint classes control layout: the rail and multiple panes are desktop-oriented, while mobile shows one pane at a time and uses a back link. Next's `Link` provides client-side navigation; browser state and responsive CSS are kept in the shell/components rather than reimplementing routing.

`next/font` loads Inter through the root layout; `next/image` renders the provided logo on login. Small dynamic avatars and media render through shared components because their URL origins are configured at runtime.

### 4.8 Practices worth calling out

- Keep pages/layouts small and put browser-only behavior in explicitly marked client modules.
- Keep API types next to a shared API wrapper; surface request failures instead of hiding them.
- Use effects to attach browser listeners and always remove them in cleanup.
- Use functional React state updates when updates can arrive asynchronously.
- Use controlled fields for drafts and bounded input lengths for user-entered values.
- Use `Suspense` around hooks that Next needs to resolve at navigation/prerender time.
- Keep server route configuration exports in Server Component modules.
- Keep the REST server authoritative for access checks and persistence; client UI is not a security boundary.

## 5. Backend and data flow

### 5.1 Authentication and access control

The demo OTP is `123456`. `normalize_phone()` strips punctuation and normalizes an optional Indian country prefix. `/request-otp` reports whether a phone exists; `/verify-otp` accepts the demo code and either indicates a new profile is needed or issues a JWT for an existing user. `/register` creates the user and returns a JWT.

JWT claims include the user ID as `subject` and a 30-day expiration. `get_current_user` decodes that token and looks the user up. Authenticated endpoints inject this dependency. Private conversation endpoints then call `require_member`; group admin mutations additionally check the member role.

### 5.2 Contacts and direct conversations

Contacts are database relationships, not copies of user profiles. The auto-contact helper ensures registered demo users are mutually listed, and the contact-list endpoint repairs older rows on read. Search is separate and queries names, usernames, and phone values. Starting a direct chat asks the server to find an existing two-member direct conversation first; if none exists, it creates one.

### 5.3 Groups

The group endpoint validates the name and member IDs, inserts a conversation and membership rows, and creates a system message. A group has an admin; admin-only operations rename it and add/remove users. Changes commit first, then the backend sends `group.updated` so online clients reload. Disappearing-message settings are stored as seconds; new messages get an expiry timestamp derived from that setting.

### 5.4 Messages, receipts, and reactions

Sending a message validates type/attachment compatibility and membership, stores the message, adds one receipt for each other member, advances the sender's read cursor, updates conversation activity, and commits. It then broadcasts `message.new`. Listing messages filters deleted/expired messages, pages by ID, and adds sender names, attachments, reactions, and the current user's status.

Receipt status is calculated from all recipient rows: `read` if all recipients read, otherwise `delivered` if all received, otherwise `sent`. In a group, that means every other member. This is a deliberate demo rule; a production UX might show per-person receipts.

Each user has at most one reaction per message; choosing another emoji replaces it, and choosing the same one again removes it. Reactions are stored as strings so emoji sequences are preserved.

### 5.5 WebSocket protocol

`/ws?token=...` authenticates the socket, registers it in the connection manager, and notifies conversation peers about online/offline transitions. The loop handles typing, delivery acknowledgements, and read acknowledgements. On disconnect, the server updates `last_seen_at` only after that user's final socket closes, so multiple tabs don't make the user appear offline prematurely.

The manager is an in-memory mapping of user IDs to WebSocket objects. It supports multiple tabs on one API process, but two backend workers do not share that mapping. Scaling to multiple workers requires shared pub/sub/presence storage such as Redis.

### 5.6 Uploads and persistence

The upload endpoint accepts a small allowlist of image, PDF, and audio MIME types and caps the body at 10 MiB. It generates an opaque UUID filename and writes to `backend/uploads`. The database stores a URL, MIME type, and size on the message attachment row. The main app mounts that directory at `/uploads`.

The local SQLite database and upload directory may be ephemeral on a hosted platform. A production design would use persistent managed storage, migrations, object storage, authorization-aware downloads, and malware/content handling.

## 6. File-by-file inventory

This table covers all tracked project files in the repository after removing the redundant frontend-only create-next-app README. The lockfile and visual assets are included because they are part of the runnable project, even though they are not application logic.

### Root files

| File | Purpose |
|---|---|
| [.gitignore](../.gitignore) | Excludes Python environments/bytecode, local database/uploads, frontend dependencies/build output, and environment secrets. |
| [README.md](../README.md) | Project overview, setup, environment, feature list, security limitations, deployment notes, and API summary. |
| [NOTES.md](../NOTES.md) | Short explain-back prompts for interview practice. |

### Backend files

| File | Purpose |
|---|---|
| [backend/.env.example](../backend/.env.example) | Safe template for backend CORS, database URL, and JWT secret variables. |
| [backend/requirements.txt](../backend/requirements.txt) | Python runtime and test dependencies. |
| [backend/app/__init__.py](../backend/app/__init__.py) | Marks the backend application directory as a Python package. |
| [backend/app/database.py](../backend/app/database.py) | SQLAlchemy engine/session factory, declarative base, UTC clock, and request-scoped DB dependency. |
| [backend/app/deps.py](../backend/app/deps.py) | JWT-based current-user dependency and private-conversation membership check. |
| [backend/app/security.py](../backend/app/security.py) | JWT signing and decoding helpers. |
| [backend/app/main.py](../backend/app/main.py) | FastAPI app assembly, startup lifespan, CORS, upload endpoint, REST router registration, and WebSocket endpoint. |
| [backend/app/seed.py](../backend/app/seed.py) | Validates private demo account configuration, removes legacy fixtures, and idempotently seeds accounts, contacts, and group. |
| [backend/app/models/__init__.py](../backend/app/models/__init__.py) | Re-exports model classes and registers their metadata for startup table creation. |
| [backend/app/models/user.py](../backend/app/models/user.py) | User and Contact ORM models. |
| [backend/app/models/conversation.py](../backend/app/models/conversation.py) | Conversation and membership/role/read-cursor ORM models. |
| [backend/app/models/message.py](../backend/app/models/message.py) | Message, receipt, reaction, and attachment ORM models. |
| [backend/app/routers/__init__.py](../backend/app/routers/__init__.py) | Python package marker for endpoint modules. |
| [backend/app/routers/auth.py](../backend/app/routers/auth.py) | Demo phone/OTP onboarding, current-user lookup, and logout. |
| [backend/app/routers/contacts.py](../backend/app/routers/contacts.py) | Contact list/add, profile update, and user search endpoints. |
| [backend/app/routers/conversations.py](../backend/app/routers/conversations.py) | Direct/group creation, group-member/admin operations, settings, summaries, unread counts, and previews. |
| [backend/app/routers/messages.py](../backend/app/routers/messages.py) | Message send/list/search, receipts, reaction CRUD, soft deletion, and WebSocket event broadcasts. |
| [backend/app/schemas/__init__.py](../backend/app/schemas/__init__.py) | Python package marker for Pydantic schemas. |
| [backend/app/schemas/auth.py](../backend/app/schemas/auth.py) | Auth/profile input and output contracts, including ORM-to-response conversion. |
| [backend/app/schemas/contact.py](../backend/app/schemas/contact.py) | Contact create/output payloads. |
| [backend/app/schemas/conversation.py](../backend/app/schemas/conversation.py) | Conversation, message-preview, create/update, and group-member payloads. |
| [backend/app/schemas/message.py](../backend/app/schemas/message.py) | Message/attachment/reaction payloads and validation limits. |
| [backend/app/services/__init__.py](../backend/app/services/__init__.py) | Python package marker for shared business services. |
| [backend/app/services/contacts.py](../backend/app/services/contacts.py) | Idempotent two-way contact provisioning for registered users. |
| [backend/app/services/receipts.py](../backend/app/services/receipts.py) | Batched calculation of sent/delivered/read state for messages. |
| [backend/app/ws/__init__.py](../backend/app/ws/__init__.py) | Python package marker for WebSocket support. |
| [backend/app/ws/manager.py](../backend/app/ws/manager.py) | In-memory per-user multi-socket registry and safe fan-out helpers. |
| [backend/tests/__init__.py](../backend/tests/__init__.py) | Python test package marker. |
| [backend/tests/test_demo_auth.py](../backend/tests/test_demo_auth.py) | OTP/register, normalization, mutual contact creation, and old-account backfill tests. |
| [backend/tests/test_message_reactions.py](../backend/tests/test_message_reactions.py) | API-level test for modern and multi-code-point emoji reactions. |
| [backend/tests/test_seed.py](../backend/tests/test_seed.py) | Seed idempotency, group/contact creation, and targeted legacy cleanup tests. |

### Database and project documentation

| File | Purpose |
|---|---|
| [docs/PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) | Assignment requirements, current scope, remaining ship checklist, and important constraints. |
| [docs/schema.dbml](./schema.dbml) | DBML ER diagram source for the relational model. |
| [docs/INTERVIEW_GUIDE.md](./INTERVIEW_GUIDE.md) | This file: build-order walkthrough, deep Next.js explanation, full inventory, trade-offs, and interview prompts. |

### Frontend configuration and assets

| File | Purpose |
|---|---|
| [frontend/.env.local.example](../frontend/.env.local.example) | Example browser-visible REST and WebSocket base URLs. |
| [frontend/.gitignore](../frontend/.gitignore) | Ignores Node dependencies, Next build output, environment files, TypeScript build metadata, and OS/editor artifacts. |
| [frontend/AGENTS.md](../frontend/AGENTS.md) | Next.js-generated agent guidance; development tooling may refresh it. It is not imported by the app. |
| [frontend/eslint.config.mjs](../frontend/eslint.config.mjs) | ESLint configuration using Next.js Core Web Vitals and TypeScript presets. |
| [frontend/next.config.ts](../frontend/next.config.ts) | Enables Cache Components and partial prefetching and wires Tailwind's Turbopack loader. |
| [frontend/package.json](../frontend/package.json) | Frontend scripts and direct dependency declarations. |
| [frontend/package-lock.json](../frontend/package-lock.json) | Reproducible npm dependency resolution; generated by npm, not hand-written application logic. |
| [frontend/tsconfig.json](../frontend/tsconfig.json) | Strict TypeScript compiler settings, Next plugin, bundler resolution, and `@/*` source alias. |
| [frontend/public/signal-lockup-ultramarine.png](../frontend/public/signal-lockup-ultramarine.png) | Login wordmark rendered with `next/image`. |
| [frontend/public/file.svg](../frontend/public/file.svg) | Unreferenced create-next-app starter illustration. Kept because public files can also be requested directly by URL. |
| [frontend/public/globe.svg](../frontend/public/globe.svg) | Unreferenced create-next-app starter illustration; no application component imports it. |
| [frontend/public/next.svg](../frontend/public/next.svg) | Unreferenced Next.js starter logo; not the app's login logo. |
| [frontend/public/vercel.svg](../frontend/public/vercel.svg) | Unreferenced Vercel starter logo. |
| [frontend/public/window.svg](../frontend/public/window.svg) | Unreferenced create-next-app starter illustration. |
| [frontend/src/app/favicon.ico](../frontend/src/app/favicon.ico) | Browser tab/favicon asset. |

### Frontend routes and global shell

| File | Purpose |
|---|---|
| [frontend/src/app/layout.tsx](../frontend/src/app/layout.tsx) | Root HTML/body layout, title/description metadata, Inter font, and global stylesheet import. |
| [frontend/src/app/globals.css](../frontend/src/app/globals.css) | Tailwind import, theme variables, system dark-mode fallback, global body/button behavior, and scrollbar styling. |
| [frontend/src/app/(app)/layout.tsx](<../frontend/src/app/(app)/layout.tsx>) | Server layout wrapping authenticated route content and the URL-reading shell in Suspense. |
| [frontend/src/app/(app)/page.tsx](<../frontend/src/app/(app)/page.tsx>) | Home/empty conversation pane at `/`. |
| [frontend/src/app/(app)/calls/page.tsx](<../frontend/src/app/(app)/calls/page.tsx>) | Calls placeholder pane at `/calls`. |
| [frontend/src/app/(app)/stories/page.tsx](<../frontend/src/app/(app)/stories/page.tsx>) | Stories placeholder pane at `/stories`. |
| [frontend/src/app/(app)/chat/[id]/page.tsx](<../frontend/src/app/(app)/chat/[id]/page.tsx>) | Server route wrapper for a dynamic chat ID; exports route navigation configuration and renders the client page. |
| [frontend/src/app/(app)/chat/[id]/ChatPageClient.tsx](<../frontend/src/app/(app)/chat/[id]/ChatPageClient.tsx>) | Chat lifecycle: fetch/paginate messages, optimistic sends, reactions, replies, delete, typing/presence and chat details. |
| [frontend/src/app/(app)/settings/page.tsx](<../frontend/src/app/(app)/settings/page.tsx>) | Server route wrapper for settings and its navigation config. |
| [frontend/src/app/(app)/settings/SettingsPageClient.tsx](<../frontend/src/app/(app)/settings/SettingsPageClient.tsx>) | Profile editing/photo upload and device-local theme selection. |
| [frontend/src/app/(auth)/login/page.tsx](<../frontend/src/app/(auth)/login/page.tsx>) | Client-side phone, OTP, and profile registration flow. |
| [frontend/src/components/AppShell.tsx](../frontend/src/components/AppShell.tsx) | Auth hydration/guard, socket startup, keyboard shortcuts, responsive columns, nav toggle, and theme application. |

### Frontend reusable components, data, and state

| File | Purpose |
|---|---|
| [frontend/src/components/Avatar.tsx](../frontend/src/components/Avatar.tsx) | Image or deterministic-color initials/group icon avatar; exports the shared name-color helper. |
| [frontend/src/components/ChatHeader.tsx](../frontend/src/components/ChatHeader.tsx) | Chat title/avatar/status and top actions. |
| [frontend/src/components/ChatMenu.tsx](../frontend/src/components/ChatMenu.tsx) | Chat options popover, outside-click/Escape dismissal, mute and details actions, and disabled demo placeholders. |
| [frontend/src/components/ComingSoon.tsx](../frontend/src/components/ComingSoon.tsx) | Shared placeholder used for linked devices. |
| [frontend/src/components/Composer.tsx](../frontend/src/components/Composer.tsx) | Draft text, emoji insertion, reply preview, file selection/upload callback, typing event, send, and expanded composer. |
| [frontend/src/components/GroupInfoPanel.tsx](../frontend/src/components/GroupInfoPanel.tsx) | Group/conversation details, member list and admin operations, mute, rename, and disappearing timer. |
| [frontend/src/components/MessageBubble.tsx](../frontend/src/components/MessageBubble.tsx) | Message rendering, grouped sender/avatar layout, attachments, replies, receipts, reactions and message actions. |
| [frontend/src/components/NavRail.tsx](../frontend/src/components/NavRail.tsx) | Desktop navigation rail, active section, aggregate unread badge, and settings link. |
| [frontend/src/components/NewChatDialog.tsx](../frontend/src/components/NewChatDialog.tsx) | Contact/user search, direct-chat creation, contact addition, and group creation selection UI. |
| [frontend/src/components/ReceiptIcon.tsx](../frontend/src/components/ReceiptIcon.tsx) | SVG indicators for sending, sent, delivered, and read states. |
| [frontend/src/components/SectionSidebar.tsx](../frontend/src/components/SectionSidebar.tsx) | Calls/stories-specific list pane and navigation rail toggle. |
| [frontend/src/components/Sidebar.tsx](../frontend/src/components/Sidebar.tsx) | Chat list, message/chat search, unread counts, last-message previews, menus, and new-chat launch. |
| [frontend/src/components/ToastHost.tsx](../frontend/src/components/ToastHost.tsx) | Global transient status toast driven by a browser custom event. |
| [frontend/src/hooks/useSocket.ts](../frontend/src/hooks/useSocket.ts) | Authenticated WebSocket lifecycle, URL resolution, reconnect, event forwarding, and delivery acknowledgement. |
| [frontend/src/lib/api.ts](../frontend/src/lib/api.ts) | Shared REST client, asset URL helper, token header injection, and typed `ApiError`. |
| [frontend/src/lib/format.ts](../frontend/src/lib/format.ts) | UTC parsing and human-readable chat/bubble/day timestamp formatters. |
| [frontend/src/lib/types.ts](../frontend/src/lib/types.ts) | TypeScript API/domain types for users, contacts, conversations, messages, attachments, and receipts. |
| [frontend/src/store/auth.ts](../frontend/src/store/auth.ts) | Zustand authentication/session state, token persistence, hydration, profile update, and logout. |
| [frontend/src/store/chats.ts](../frontend/src/store/chats.ts) | Zustand conversation list, load state/error, and refresh action. |

## 7. What could be done differently

These are interview trade-offs and future improvements, not claims about the existing implementation.

| Current choice | Alternative | Why consider it |
|---|---|---|
| Fixed OTP and 30-day local JWT | Real identity provider, SMS provider, short-lived access token plus refresh rotation, HttpOnly Secure cookies | Real identity verification, revocation, and safer browser token handling. |
| Development JWT fallback secret | Required validated secret at startup, secret manager | A default secret is unsafe outside a local demo. |
| `Base.metadata.create_all()` | Alembic migrations | Migrations support controlled schema evolution, review, rollback planning, and production upgrades. |
| SQLite | PostgreSQL | Better concurrent writes, operational tooling, and multi-instance hosting. |
| Local uploaded files | S3-compatible object storage and signed URLs | Durable files across deploys, scalable serving, and access control. |
| Process-local WebSocket registry | Redis Pub/Sub, a managed realtime service, or a broker | Presence and message events work across multiple backend workers/instances. |
| REST refresh after socket event | Versioned event payloads, query cache invalidation (TanStack Query), or normalized client cache | Less refetching and more explicit client cache consistency as the app grows. |
| One large chat client component | Smaller hooks/components for pagination, message actions, presence, and composer orchestration | Easier unit testing and narrower state ownership. Keep extraction behavior-preserving. |
| `unittest` and API-level tests | Add UI/component tests and browser end-to-end tests | Verify accessibility, keyboard flow, route guards, socket reconnects, and real user interactions. |
| All users mutual contacts in this demo | Explicit contacts, invitations, or privacy-scoped discoverability | Prevents a real service from exposing every account to every user. |
| Plaintext database messages | Signal Protocol or another audited E2EE design | A secure messenger needs key management, device identity, cryptographic protocol, and careful threat modeling—not just encrypted storage. |
| In-memory sockets and no job queue | Shared event broker and background jobs | Supports horizontal scale, durable notifications, cleanup, and retryable work. |

## 8. Interview questions to rehearse

1. **Why use a route group?** `(app)` lets authenticated routes share a layout without adding `/app` to their URLs.
2. **Why is the shell a Client Component?** It reads the pathname, hydrates local auth state, subscribes to browser events, and starts a browser WebSocket.
3. **Why keep route `page.tsx` files as server wrappers?** Next route configuration belongs in server page/layout modules; the interactive implementation can still be imported as a client component.
4. **What does `instant = false` mean?** That segment opts out of instant-navigation validation and may block; it does not switch off prerendering.
5. **Why use REST and WebSockets together?** REST is durable request/response and supports reconnect recovery; sockets deliver low-latency events to currently connected clients.
6. **How is a private conversation protected?** The token resolves a user and each protected conversation route verifies membership; group admin routes also check role.
7. **How are group read receipts calculated?** Each recipient gets a receipt row; a group message is delivered/read only when all other members satisfy that state.
8. **What is optimistic UI?** Show a local temporary message immediately, replace it with the server result on success, and remove it/show an error on failure.
9. **What is the current scaling limit?** The in-memory socket manager and local SQLite/uploads assume a single backend process and durable local storage.
10. **What would you never claim about this project?** That it is production-authenticated or end-to-end encrypted.

## 9. Commands to run and validate

From the repository root:

```bash
# Start backend from a configured backend environment
cd backend
python3 -m unittest discover -s tests -v
python3 -m compileall -q app tests
uvicorn app.main:app --reload --port 8000 --env-file .env

# In a second terminal
cd frontend
npm ci
npm run lint
npm run build
npm run dev
```

Use two browser profiles/accounts to exercise direct chat, receipts, presence, and group events. When deploying seeded demo accounts, configure `DEMO_ACCOUNTS_JSON` privately on the backend; do not put real account details in source control. Configure the frontend REST/WebSocket URLs and backend CORS origin for the deployment.
