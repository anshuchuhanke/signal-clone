# Explain-back notes

Use these prompts to practice explaining the implementation in your own words before the interview.

## Frontend

- The App Router maps files such as `src/app/(app)/chat/[id]/page.tsx` to browser URLs. Parentheses are a route group and do not become URL segments.
- The UI uses client components where it needs browser state, event handlers, local storage, or a WebSocket. The shell keeps the navigation and chat list around while pages change.
- The demo OTP endpoint accepts the fixed code `123456`; the backend returns a locally signed JWT that Zustand and browser local storage use for authenticated requests.
- A message appears optimistically with a temporary negative ID. The REST response replaces it with the database message and ID; a failure removes the temporary row and displays an error.
- The socket hook reconnects and dispatches server events to the active chat UI. REST remains the source of persisted history.

## Backend and database

- FastAPI routers define request handlers and Pydantic schemas validate the request/response shapes.
- `get_current_user` verifies the app's signed JWT and loads its local SQLite user row. Membership is checked separately for every private conversation operation.
- `conversation_members` is a many-to-many junction table. It also stores each member's role and read bookmark.
- A receipt row belongs to one recipient for each message. Group delivery/read state means all other members have acknowledged it.
- The read bookmark is not a foreign key because it is only a cursor into a conversation's messages; using a foreign key would create a circular schema dependency.
- Search and unread counts only include chats the authenticated user belongs to.

## Real-time flow

1. The sender posts a message. The API stores it and creates one receipt per recipient.
2. The server broadcasts `message.new` to recipients connected through WebSockets.
3. A receiving client acknowledges `message.delivered`; opening a conversation marks eligible receipts read.
4. The sender receives `message.status`. Offline messages remain persisted and are marked delivered when the recipient reconnects.
- Typing and presence are transient events. The socket manager is process-local, so a multi-process deployment needs Redis or another pub/sub layer.

## Deliberate limitations

- The fixed OTP and local JWT are demonstration-only and must not be used as production authentication.
- Encryption is not implemented. Messages are stored as readable database text.
- SQLite and upload storage are local and may be ephemeral on free hosting; the WebSocket manager is process-local. Files are not end-to-end encrypted and should not contain sensitive data.
- Calls, stories, push notifications, linked devices, and true privacy controls remain placeholders.
