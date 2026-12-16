# Notes App

A full-stack notes application built as a 10Pearls internship project. It supports private user accounts, rich-text notes, organization tools, and import/export.

## Project status

This repository is the project documentation and implementation starting point. Build the application incrementally according to `AGENTS.md` and the documents in `docs/`.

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

The exact scripts should be added as the monorepo is scaffolded. The intended setup sequence is:

1. Clone the repository.
2. Install dependencies from the repository root with `npm install`.
3. Create a PostgreSQL database for local development.
4. Copy the environment example files to local `.env` files and fill in local values. Never commit secrets.
5. Run Prisma migrations.
6. Start the API and frontend using the root development scripts.

Do not guess script names before they exist. Keep this README synchronized with the actual scripts and environment variables once the project is scaffolded.

## Testing

Run the backend tests with `npm test --workspace @notes-app/api`. Authentication tests use the PostgreSQL database configured in `apps/api/.env`, require the Prisma migrations to be applied, and remove their test users after the suite. Copy `apps/api/.env.example` to `apps/api/.env`, replace the example `DATABASE_URL` and `JWT_SECRET` placeholder, and set `FRONTEND_ORIGIN` to the exact browser origin allowed to call credentialed auth endpoints (for local Vite development, `http://localhost:5173`). Apply schema changes with `npm run prisma:migrate:deploy --workspace @notes-app/api` (or `prisma:migrate:dev` while developing).

## Documentation

- `AGENTS.md` — instructions for AI coding agents and contributors.
- `docs/PROJECT_SPEC.md` — product requirements, scope, and acceptance criteria.
- `docs/TECHNICAL_DESIGN.md` — architecture, data model, API, security, testing, logging, quality analysis, and Git workflow.
- `docs/API.md` — implemented HTTP API contracts and error responses.

## Project principles

Build the mandatory assignment requirements and the six selected optional features. Prefer secure, understandable, maintainable code over unnecessary abstractions. Keep the app local-first; deployment and CI/CD are not part of the current scope.
