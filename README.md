# Notes App

A full-stack notes application built as a 10Pearls internship project. It supports private user accounts, rich-text notes, organization tools, and import/export.

## Project status

The backend API, frontend foundation, and all planned milestones are implemented: authentication (registration, login, session restoration, protected routes, logout), profile viewing and name updates, and the notes workspace (dashboard with previews and timestamps, Tiptap rich-text editor, note CRUD, tag management, note tagging, search, combined tag/pinned/archive filters, pinning, archiving, loading/empty/error states, delete confirmation, validated and confirmed JSON import, and JSON export download).

## Agreed stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Tiptap, Jest, React Testing Library
- **Backend:** Node.js, Express, TypeScript, Pino, Mocha, Chai, Supertest
- **Database:** PostgreSQL with Prisma ORM
- **Quality:** SonarQube analysis
- **Repository:** npm workspaces monorepo
- **API:** REST
- **Authentication:** short-lived access JWT plus rotating refresh token in a secure HttpOnly cookie

## Scope

The application includes signup, login, logout, private notes, rich-text editing, profile information, search, filtering, tags/categories, pinning, archiving, and JSON import/export. See `docs/PROJECT_SPEC.md` for the full scope and acceptance criteria.

## Prerequisites

Install a supported Node.js LTS release, npm, and PostgreSQL. Git is required. SonarQube setup options are documented in `docs/TECHNICAL_DESIGN.md`.

## Local setup

1. Clone the repository.
2. Install dependencies from the repository root with `npm install`.
3. Create a PostgreSQL database for local development.
4. Copy `apps/api/.env.example` to `apps/api/.env` and fill in the database URL and a random `JWT_SECRET`.
5. Copy `apps/web/.env.example` to `apps/web/.env`. The default `VITE_API_BASE_URL` points at the local API at `http://localhost:4000/api`.
6. Run Prisma migrations with `npm run prisma:migrate:deploy --workspace @notes-app/api`.
7. Start the API and frontend in separate terminals:

   ```bash
   npm run dev --workspace @notes-app/api
   npm run dev --workspace @notes-app/web
   ```

The Vite frontend runs at `http://localhost:5173`, which must match `FRONTEND_ORIGIN` in `apps/api/.env`. The home page includes a backend health check that verifies API connectivity. Never commit `.env` files or real secrets.

## Testing

Run the backend tests with `npm test --workspace @notes-app/api`. Backend tests use the PostgreSQL database configured in `apps/api/.env`, require the Prisma migrations to be applied, and remove their test users after the suite.

Run the frontend tests with `npm test --workspace @notes-app/web`. The frontend uses Jest, React Testing Library, and jsdom. Run frontend type checking and the production build with:

```bash
npm run typecheck --workspace @notes-app/web
npm run build --workspace @notes-app/web
```

Apply schema changes with `npm run prisma:migrate:deploy --workspace @notes-app/api` (or `prisma:migrate:dev` while developing).

## Documentation

- `AGENTS.md` — instructions for AI coding agents and contributors.
- `docs/PROJECT_SPEC.md` — product requirements, scope, and acceptance criteria.
- `docs/TECHNICAL_DESIGN.md` — architecture, data model, API, security, testing, logging, quality analysis, and Git workflow.
- `docs/API.md` — implemented HTTP API contracts and error responses.

## Project principles

Build the mandatory assignment requirements and the six selected optional features. Prefer secure, understandable, maintainable code over unnecessary abstractions. Keep the app local-first; deployment and CI/CD are not part of the current scope.
