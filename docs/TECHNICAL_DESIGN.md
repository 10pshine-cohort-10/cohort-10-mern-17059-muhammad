# Notes App — Technical Design

This document records the agreed implementation design. Keep it concise and update it when a technical decision changes.

## 1. Architecture and repository

Use an npm-workspaces monorepo:

```text
notes-app/
├── apps/
│   ├── api/                 # Express + TypeScript
│   └── web/                 # React + Vite + TypeScript
├── packages/
│   └── shared/              # Shared API contracts/types where useful
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── docs/
├── AGENTS.md
├── README.md
├── package.json
└── .env.example
```

Keep shared code small. Do not create a shared package merely to move a few unrelated files.

### Backend layers

```text
src/
├── config/
├── routes/
├── controllers/
├── services/
├── repositories/
├── middleware/
├── validators/
├── utils/
├── types/
└── app.ts
```

- **Routes:** map HTTP methods/paths to middleware and controllers.
- **Controllers:** translate HTTP requests/responses; keep business rules out.
- **Services:** implement business rules and authorization decisions.
- **Repositories:** encapsulate Prisma/database access.
- **Middleware:** authentication, request IDs, validation support, and error handling.
- **Validators:** validate request bodies, params, query strings, and imported data.

Frontend should use feature-oriented modules (for example `features/auth`, `features/notes`, `features/tags`, `features/profile`) with reusable components and API clients separated from page components. Lazy-load heavy route-only dependencies such as the Tiptap editor so they are not included in the initial application bundle.

## 2. Technology decisions

| Area | Decision |
|---|---|
| Language | TypeScript across frontend and backend |
| Runtime/API | Node.js, Express, REST |
| Frontend | React + Vite |
| Styling | Tailwind CSS |
| Database | PostgreSQL |
| ORM | Prisma |
| Rich text | Tiptap |
| Authentication | Short-lived access JWT + rotating refresh token |
| Logging | Pino; HTTP logging integration |
| Backend tests | Mocha + Chai + Supertest |
| Frontend tests | Jest + React Testing Library |
| Static analysis | SonarQube |
| Package manager | npm workspaces |
| Deployment | Local development only |
| CI/CD | Not included |

Use a maintained schema-validation library for API inputs (for example Zod). Confirm the chosen library's compatibility with the installed TypeScript and test tool versions before adding it.

## 3. Data model

Use UUID primary keys and UTC timestamps. Prisma schema is the authoritative database definition; implement changes through Prisma migrations.

### User

- `id`
- `name`
- `email` (unique, normalized)
- `passwordHash`
- `createdAt`
- `updatedAt`

### Note

- `id`
- `userId` (owner; foreign key to User)
- `title`
- `content` (Tiptap JSON, stored as JSON/JSONB)
- `isPinned` (default false)
- `isArchived` (default false)
- `createdAt`
- `updatedAt`

### Tag

- `id`
- `userId` (owner)
- `name`
- `createdAt`
- Unique constraint on `(userId, normalizedName)` or equivalent to prevent duplicate tags per user.

### NoteTag

- `noteId`
- `tagId`
- Composite unique/primary key on `(noteId, tagId)`.

### RefreshTokenSession

- `id`
- `userId`
- `familyId` (token-family identifier; every login starts a family and every rotation stays in the same family)
- `tokenHash` (never store the raw refresh token)
- `expiresAt`
- `revokedAt` (nullable)
- `createdAt`
- Optional metadata such as a non-sensitive session label; do not store secrets.

A token family is the revocation unit. Rotation revokes the presented row and inserts a replacement row with the same `familyId` in one transaction. Reuse of a rotated or revoked token revokes every active row in the family. Index `familyId` for these updates and `userId` for per-user revocation and cleanup.

Add indexes for common access patterns, especially notes by `(userId, updatedAt)`, `(userId, isArchived)`, and `(userId, isPinned)`, and tags by `userId`. Choose cascade behavior deliberately and test it.

All note and tag queries must be scoped to the authenticated user's ID. A foreign key alone does not provide application-level authorization.

## 4. REST API outline

Use a consistent `/api/v1` prefix. Exact request/response DTOs should be defined in code and kept synchronized with frontend types.

### Authentication

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Create account |
| POST | `/api/v1/auth/login` | Authenticate; issue access token and refresh cookie |
| POST | `/api/v1/auth/refresh` | Rotate refresh token and issue new access token |
| POST | `/api/v1/auth/logout` | Revoke current refresh session and clear cookie |
| GET | `/api/v1/auth/me` | Return current user profile |
| PATCH | `/api/v1/auth/me` | Update current user profile (name only) |

### Notes

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/notes` | List/search/filter current user's notes |
| POST | `/api/v1/notes` | Create note |
| GET | `/api/v1/notes/:id` | Get one owned note |
| PATCH | `/api/v1/notes/:id` | Update title/content/state/tags as allowed |
| DELETE | `/api/v1/notes/:id` | Delete owned note |

List query parameters should support documented pagination, search, tag, pinned, and archived filters. Validate pagination limits and filter values.

### Tags and import/export

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/tags` | List current user's tags |
| POST | `/api/v1/tags` | Create tag |
| PATCH | `/api/v1/tags/:id` | Rename owned tag |
| DELETE | `/api/v1/tags/:id` | Delete owned tag |
| GET | `/api/v1/notes/export` | Export current user's notes as JSON |
| POST | `/api/v1/notes/import` | Validate and import JSON for current user |

Use appropriate HTTP status codes. Do not return password hashes, refresh-token hashes, stack traces, or internal database details.

## 5. Authentication and security

### Token lifecycle

- Issue a short-lived signed access JWT after login. Sign an HS256 token with `jose` using `JWT_SECRET`, `JWT_ISSUER`, and `JWT_AUDIENCE`; keep the user ID in `sub`, add a unique `jti`, and avoid unnecessary personal claims.
- Return the access token to the frontend and keep it in memory; do not persist it in `localStorage` or `sessionStorage`.
- Issue a cryptographically random refresh token in a `Secure`, `HttpOnly`, appropriately `SameSite` cookie. Set `Secure` in HTTPS environments; document the local-development cookie configuration. Use `Path=/api/v1/auth` and a host-only cookie.
- Store only a hash of the refresh token in the database. Use SHA-256 for the high-entropy random token; never store or log the raw value.
- Rotate the refresh token on every successful refresh. Revoke the old token/session atomically.
- Detect reuse of a rotated/revoked refresh token and revoke the affected session (or token family) as appropriate.
- Logout revokes the current refresh session and clears the cookie.
- Define access and refresh expiration values in configuration (`ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_DAYS`); do not hardcode secrets or durations throughout the code.
- Require refresh and logout requests to carry an `Origin` that exactly matches `FRONTEND_ORIGIN`; reject missing or unexpected origins. Keep CORS restricted to that origin with credentials enabled.

### Refresh rotation and reuse detection

- Each login creates a new `RefreshTokenSession` row and a new `familyId`. Each refresh inserts a new row with the same `familyId`.
- Rotation and family revocation run in an interactive Prisma transaction.
- A PostgreSQL transaction-scoped advisory lock keyed by `familyId` serializes every rotation and revocation within a family. Concurrent refreshes of the same token therefore produce exactly one successful rotation; the other request is treated as reuse.
- A presented token whose `revokedAt` is set is treated as reuse: every row in its family with `revokedAt = null` is revoked atomically before returning the generic unauthorized error. This prevents an attacker from continuing with a sibling token.
- Expired tokens are rejected without issuing a replacement and without revoking a family.
- Logout revokes the active family and clears the cookie. It is idempotent and intentionally not rate limited so clients can always clear the cookie.
- Access tokens are stateless and remain valid until expiry after logout; the short access-token lifetime bounds this window.

### Access-token authentication

- Protected routes use reusable middleware that requires `Authorization: Bearer <token>`.
- The middleware verifies the HS256 signature, issuer, audience, expiration, and required claims with `jose`, then attaches the user ID from `sub` to a typed request context.
- Missing, malformed, expired, wrong-issuer, wrong-audience, unsupported-algorithm, and invalid-signature tokens return the generic `401 UNAUTHORIZED` response.
- The user ID is never taken from request bodies, query strings, or custom headers.

### Additional safeguards

- Hash passwords using Argon2id or bcrypt with a suitable work factor.
- Validate and normalize email addresses.
- Apply rate limiting to registration, login, and refresh endpoints. Logout is intentionally unlimited so clients can always clear the cookie.
- Configure CORS to allow only `FRONTEND_ORIGIN` and credentials where required.
- Protect cookie-authenticated refresh/logout operations against CSRF with exact `Origin` validation plus a deliberate `SameSite` policy.
- Validate all request data and enforce request-size limits.
- Treat rich-text content as untrusted. Render through Tiptap's safe rendering path; sanitize any HTML output before rendering if HTML is generated or accepted.
- Enforce user ownership in service/repository queries, not only in the UI.
- Use generic authentication error messages where appropriate to reduce account enumeration.
- Never log passwords, tokens, cookies, authorization headers, private note bodies, or imported file contents.

## 6. Error handling and logging

### API error shape

Use one predictable error format, for example:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted information.",
    "details": []
  }
}
```

Do not expose stack traces or internal exception messages in production responses. Map known validation, authentication, authorization, not-found, conflict, and unexpected errors to suitable status codes. A final Express error middleware should handle uncaught request errors.

### Pino

- Use Pino for structured JSON logs.
- Add HTTP request logging with a request/correlation ID.
- Use appropriate levels (`debug`, `info`, `warn`, `error`).
- Redact authorization headers, cookies, passwords, tokens, and other secrets.
- Do not log note text or imported/exported content.
- Use readable pretty logs only in development; production-style output should remain structured.
- Log exceptions with safe context and stack details only in server logs.

## 7. Testing strategy

### Backend

Use Mocha + Chai for unit tests and Supertest for HTTP integration tests. Test:
- Service/business rules and validation.
- Repository behavior where useful, preferably against a dedicated test database.
- Registration, login, refresh rotation, and logout.
- Note CRUD and ownership isolation (including attempts to use another user's IDs).
- Tags and note-tag relationships.
- Search, filters, pin/archive behavior.
- Import validation, limits, and owner reassignment.
- Centralized error responses.

Keep tests isolated and deterministic. Use a separate test database and clean up test data.

### Frontend

Use Jest + React Testing Library. Test:
- Authentication forms and validation states.
- Notes list and editor interactions.
- Search/filter behavior.
- Tag selection and pin/archive actions.
- Import/export user feedback.
- Loading, empty, success, and error states.

Prefer tests based on user-visible behavior rather than implementation details. Do not introduce Vitest as a replacement for the agreed Jest requirement.

## 8. SonarQube on Linux Mint

**Recommended starting point:** use SonarQube Cloud if the repository can be analyzed through a supported hosted project and its plan/access terms fit the project. This avoids running a persistent analysis server on the development laptop. Keep credentials in local environment variables and never commit them.

If a hosted project is unsuitable or unavailable, use **SonarQube Community Build locally on demand**, not as an always-running background service. On Linux Mint, use Docker Engine (not Docker Desktop) only if it is already available and the machine has sufficient memory and disk space. Start the server for analysis, run the scanner, then stop it. SonarQube server requirements can change, so check the current official installation documentation before choosing a version or allocating resources.

In either case:
- Configure analysis for the TypeScript/JavaScript source.
- Exclude generated output, dependencies, build artifacts, and test coverage output from source analysis as appropriate.
- Generate test coverage reports and configure the scanner to consume them where supported.
- Review findings; do not blindly suppress issues.
- Do not claim a clean quality gate unless an analysis has actually run and passed.

Official documentation:
- SonarQube Cloud: https://docs.sonarsource.com/sonarqube-cloud/
- SonarQube Server: https://docs.sonarsource.com/sonarqube-server/

## 9. Git workflow

Use a simple branch workflow:

- `main`: stable, working project.
- `feature/<short-description>`: one focused feature or change.
- `fix/<short-description>`: one focused bug fix.

Commit in small, meaningful units. Use clear imperative messages, for example:
- `feat(auth): add refresh token rotation`
- `feat(notes): implement note search`
- `test(notes): cover ownership checks`
- `fix(api): return consistent validation errors`

Merge only after relevant tests and checks pass. Avoid committing generated dependencies, build output, local databases, logs, secrets, or `.env` files.

## 10. Implementation sequence

1. Initialize npm-workspaces monorepo, TypeScript configuration, lint/format scripts, and environment examples.
2. Configure PostgreSQL, Prisma schema, and migrations.
3. Build Express foundation: config, request IDs, Pino, validation, and centralized errors.
4. Implement registration/login/refresh/logout and authentication tests.
5. Implement note CRUD with ownership checks and API integration tests.
6. Build React authentication flow, dashboard, and Tiptap editor.
7. Add tags/categories, search, filters, pinning, and archiving.
8. Add validated JSON import/export.
9. Add profile screen and complete frontend tests.
10. Configure SonarQube, run full tests and static analysis, fix important findings, and finalize README instructions.

Do not start all features at once. Complete each slice with tests before moving on.
