# Notes App — Product Requirements

## 1. Purpose

Build a full-stack Notes App for the 10Pearls internship assignment. Users can securely manage their own notes through a React interface backed by a Node.js REST API and a relational database.

## 2. Users and permissions

The application has one account type: **regular user**. There is no admin role or role-based permission system in the current scope.

- A visitor can register and sign in.
- An authenticated user can manage their own profile and notes.
- A user must not be able to access, change, import over, or delete another user's data.

## 3. Functional requirements

### 3.1 Authentication and profile

- Register with the required account details.
- Sign in with valid credentials.
- Sign out and invalidate the active refresh-token session.
- Refresh an expired access token through the refresh-token cookie.
- Provide a basic profile screen showing the signed-in user's account details.
- Provide a way to end the current session from the application.

### 3.2 Notes

- Create, view, edit, and delete notes.
- Use a rich-text editor powered by Tiptap.
- Save a note's title and rich-text content.
- Display useful creation and last-updated timestamps.
- Associate every note with its owner.
- Support pinning and unpinning notes.
- Support archiving and restoring notes.
- Search notes by title and text content.
- Filter notes by relevant state and selected tag/category.

### 3.3 Tags and categories

- Allow users to create and manage their own tags.
- Assign one or more tags to a note and remove them.
- Filter notes by tag.
- Prevent a user from assigning another user's tag to their note.

### 3.4 Import and export

- Support JSON import and export as the initial interchange format.
- Export only the authenticated user's notes and their supported metadata (including tags and pin/archive state).
- Validate imported JSON before writing to the database.
- Do not trust imported owner IDs; imported notes must belong to the currently authenticated user.
- Handle malformed files and duplicate/invalid records with clear feedback.
- Apply sensible file-size and record-count limits. Do not partially import data without clearly reporting the outcome.

### 3.5 Logging and exception handling

- Use Pino structured logs for application events, HTTP requests, and errors.
- Include useful context such as request ID and operation name.
- Never log credentials, tokens, cookies, or private note content.
- Use centralized error middleware and consistent client-safe error responses.

### 3.6 Testing and code quality

- Backend: Mocha, Chai, and Supertest for unit and API integration tests.
- Frontend: Jest and React Testing Library for component and interaction tests.
- Include tests for authentication, authorization/ownership, note CRUD, tags, import validation, and important error paths.
- Configure SonarQube analysis for JavaScript/TypeScript code.

## 4. Screens and user experience

Required screens:
1. **Sign up** — account creation with validation feedback.
2. **Login** — sign in with clear invalid-credential feedback.
3. **Dashboard** — list the current user's notes, create a note, search and filter.
4. **Note editor** — edit rich text, save, and cancel; show validation and save state.
5. **Profile** — show account details and provide logout.

The dashboard should make pinned and archived states understandable. Archived notes should not be mixed into the normal active-notes view by default; users must be able to find and restore them.

## 5. Scope boundaries

### Included

- Authentication and session lifecycle.
- Private notes CRUD.
- Tiptap rich-text editing.
- Profile and logout.
- Search and filters.
- Tags/categories.
- Pin and archive.
- JSON import/export.
- Pino logging and centralized exception handling.
- Backend and frontend tests.
- SonarQube static analysis.
- Git branching and merging.
- Local development.

### Excluded unless the user later approves

- Real-time collaboration or Socket.IO.
- Sharing notes with other users.
- Admin dashboard or multiple roles.
- Cloud deployment, production hosting, or CI/CD pipelines.
- Mobile applications.
- Attachments, image uploads, reminders, and public note links.
- Billing, subscriptions, and analytics dashboards.

## 6. Acceptance criteria

The project is acceptable when all of the following are demonstrated:

- A new user can register, log in, refresh a session, and log out.
- A logged-in user can create, read, update, and delete their own notes.
- Rich-text formatting survives save and reload.
- Users cannot access another user's notes or tags, including by manipulating API IDs.
- Users can search and filter their notes.
- Users can create tags and assign/remove them from notes.
- Users can pin/unpin, archive/restore, and delete notes.
- JSON export produces only the current user's data; valid JSON can be imported safely into that user's account.
- API failures return consistent, safe error responses and are logged without exposing secrets or note content.
- Backend unit/integration tests and frontend component tests cover the important flows.
- SonarQube analysis can be run and its findings reviewed.
- Setup and usage instructions are documented and reproducible locally.

## 7. Delivery approach

Implement in vertical slices. Establish the monorepo and database first, then authentication, note CRUD, the editor, organization features, import/export, and quality checks. Keep the six optional features in scope, but do not let them delay the secure foundation.
