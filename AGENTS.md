# AI Agent Instructions

This file is the source of truth for AI coding agents working in this repository. Follow it before making changes. These instructions are tool-agnostic and apply to Codex, Claude Code, Cursor, Copilot, and other agents.

## 1. Project objective

Build the Notes App described in [`docs/PROJECT_SPEC.md`](docs/PROJECT_SPEC.md) and implemented according to [`docs/TECHNICAL_DESIGN.md`](docs/TECHNICAL_DESIGN.md).

The project is an educational full-stack application for the 10Pearls internship. Follow the assignment requirements and the decisions recorded in these documents. Do not silently expand the scope.

## 2. Non-negotiable engineering rules

- Use TypeScript across frontend and backend. Avoid `any`; use `unknown` and narrow types where necessary.
- Use the agreed stack: React + Vite + Tailwind CSS, Node.js + Express, PostgreSQL + Prisma, and Tiptap.
- Keep the monorepo and layered architecture. Do not collapse routing, business logic, and database access into one file.
- Validate all untrusted input at API boundaries.
- Enforce ownership on the server for every note operation. A user must never read or modify another user's notes by changing an ID.
- Hash passwords with a suitable password-hashing algorithm. Never store plaintext passwords.
- Keep access tokens out of persistent browser storage. Never log passwords, access tokens, refresh tokens, cookies, or other secrets.
- Use Pino for structured application and HTTP logging.
- Use centralized error handling and consistent API error responses.
- Write tests for meaningful business logic and security-sensitive behavior. Use Mocha/Chai/Supertest on the backend and Jest/React Testing Library on the frontend.
- Keep secrets in environment variables. Commit only `.env.example`, never real `.env` files.
- Do not add CI/CD, deployment infrastructure, roles, or unrelated features unless the user explicitly changes the requirements.

## 3. Required working method

Before coding:
1. Read this file, `README.md`, and both documents in `docs/`.
2. Inspect the existing repository and package scripts before proposing changes.
3. Identify the smallest coherent implementation step.
4. If a requirement is genuinely ambiguous or conflicts with these documents, ask one concise clarification instead of inventing a product decision.

While coding:
- Prefer small, focused changes that fit the existing structure.
- Reuse established patterns and dependencies. Do not add a package when the existing stack can solve the problem.
- Keep controllers thin; put business rules in services and database queries in repositories/data-access modules.
- Use Prisma migrations for schema changes. Do not edit the database schema manually as a substitute for migrations.
- Keep API contracts and frontend types aligned.
- Add or update tests with each feature or bug fix.
- Update documentation only when behavior, setup, API contracts, or architectural decisions change.
- Do not create placeholder implementations, fake success responses, hardcoded user data, or silently swallowed errors.

Before declaring work complete:
1. Run relevant tests and report the exact commands and outcomes.
2. Run lint/type-check/build scripts if they exist.
3. Review the diff for secrets, debug statements, accidental scope changes, and insecure authorization.
4. State any tests or checks that could not be run and why.

## 4. Definition of done

A task is complete only when:
- Its acceptance criteria are met.
- Authentication and note ownership are enforced server-side where relevant.
- Validation and useful error handling are present.
- Appropriate tests are added or updated and pass.
- No secrets or sensitive values are logged or committed.
- The implementation follows the architecture and coding conventions in the technical design.
- The final response summarizes files changed, behavior implemented, tests run, and known limitations.

## 5. Decision precedence

Use this order if instructions appear inconsistent:
1. The user's latest explicit instruction.
2. `docs/PROJECT_SPEC.md` for product scope and acceptance criteria.
3. `docs/TECHNICAL_DESIGN.md` for implementation decisions.
4. Existing code conventions, provided they do not conflict with the above.

Do not reinterpret optional features as excluded: all six selected optional features are in scope.
