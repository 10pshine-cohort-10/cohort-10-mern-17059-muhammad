# API Reference

The API is served under `/api/v1`. Operational health checks are available at `/api/health`.

## Conventions

- Requests and responses use JSON. JSON request bodies are limited to 1 MB. Malformed JSON returns `400 INVALID_JSON`, an oversized body returns `413 PAYLOAD_TOO_LARGE`, an unsupported charset or content encoding returns `415 UNSUPPORTED_MEDIA_TYPE`, and other unreadable bodies return `400 BAD_REQUEST`.
- Timestamps are ISO 8601 strings in UTC, ending in `Z`.
- Error responses use one shape:

  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Please check the submitted information.",
      "details": [
        { "field": "email", "message": "Enter a valid email address." }
      ]
    }
  }
  ```

  `details` is always an array. Validation errors use `{ field, message }` entries; other errors normally return `[]`.
- Do not expose stack traces, password hashes, or internal database details in responses.

## Authentication

### Register an account

`POST /api/v1/auth/register`

Request body:

| Field | Type | Rules |
|---|---|---|
| `name` | string | Required, trimmed, 1-100 characters. |
| `email` | string | Required, trimmed, lowercased, valid email, at most 254 characters. |
| `password` | string | Required, 12-128 characters. |

Unknown fields are rejected.

Passwords are hashed with Argon2id. The raw password and its hash are never returned or logged.

Success: `201 Created`

```json
{
  "user": {
    "id": "9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is missing fields, has invalid values, or contains unknown fields. |
| `409` | `EMAIL_ALREADY_EXISTS` | The normalized email address is already registered. |
| `429` | `RATE_LIMITED` | Too many registration attempts from this client. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

Registration is limited to 10 requests per client IP per 15-minute window. Responses include the standard `RateLimit` and `RateLimit-Policy` headers; rate-limited responses also include `Retry-After`. Registration does not issue tokens; login, refresh, and logout are separate endpoints.

### Log in

`POST /api/v1/auth/login`

Request body:

| Field | Type | Rules |
|---|---|---|
| `email` | string | Required, trimmed, lowercased, valid email, at most 254 characters. |
| `password` | string | Required, at most 128 characters. Login does not re-apply the registration complexity policy; an incorrect password is an authentication failure, not a validation error. |

Unknown fields are rejected. Successful login responses use `Cache-Control: no-store`.

Success: `200 OK`

```json
{
  "user": {
    "id": "9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "name": "Ada Lovelace",
    "email": "ada@example.com"
  },
  "accessToken": "signed-access-token"
}
```

The access token is a short-lived HS256 JWT with `sub` set to the user ID, plus the configured `iss`, `aud`, `iat`, `exp`, and a unique `jti` claim. It contains no name, email, password, or password hash.

The refresh token is returned only in an `HttpOnly` cookie named `refresh_token`; it is never included in the JSON response. The cookie uses:

- `Path=/api/v1/auth`
- `SameSite=Lax`
- `Secure` when `NODE_ENV=production`
- `Max-Age` derived from `REFRESH_TOKEN_TTL_DAYS`

Only a SHA-256 hash of the refresh token is stored in `RefreshTokenSession`. Each login starts a new token family that is revoked as a unit on logout or reuse detection.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is missing fields, has invalid values, or contains unknown fields. |
| `401` | `INVALID_CREDENTIALS` | The email or password is incorrect. The same response is used for unknown emails and wrong passwords. |
| `429` | `RATE_LIMITED` | Too many login attempts from this client. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

Login is limited to 10 requests per client IP per 15-minute window.

### Refresh the session

`POST /api/v1/auth/refresh`

No request body is used. The refresh token is read exclusively from the `refresh_token` HttpOnly cookie. Refresh tokens supplied in a request body, query string, or custom header are ignored.

The request must include an `Origin` header that exactly matches the configured `FRONTEND_ORIGIN`.

Success: `200 OK`

```json
{
  "accessToken": "signed-access-token"
}
```

The response uses `Cache-Control: no-store`, returns a replacement refresh token in the same `HttpOnly` cookie, and never includes the refresh token in JSON.

Rotation rules:

- Every successful refresh revokes the presented token and inserts a replacement token in the same token family.
- The revocation and replacement insert happen in one database transaction.
- Only the SHA-256 hash of each refresh token is stored.
- A PostgreSQL advisory lock serializes rotation and revocation within a family, so two concurrent requests cannot both rotate the same token. The losing request is treated as token reuse.
- Presenting a rotated or revoked token revokes every active token in that family. Neither the old token nor its replacement can be used afterwards.
- Presenting an expired token is rejected without issuing tokens or rotating the family.

Unknown, missing, expired, revoked, and reused tokens all return the same generic response and never reveal which condition occurred.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `401` | `UNAUTHORIZED` | The refresh cookie is missing, unknown, expired, revoked, or reused. |
| `403` | `FORBIDDEN` | The request `Origin` is missing or does not match `FRONTEND_ORIGIN`. |
| `429` | `RATE_LIMITED` | Too many refresh attempts from this client. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

Refresh is limited to 60 requests per client IP per 15-minute window.

### Log out

`POST /api/v1/auth/logout`

No request body is used. The refresh token is read from the `refresh_token` cookie. The request must include an `Origin` header that exactly matches `FRONTEND_ORIGIN`.

The endpoint revokes every active token in the family that owns the presented token, then clears the cookie with the same `Path`, `SameSite`, and `Secure` settings used when setting it.

Success: `204 No Content`

Logout is idempotent: a missing cookie, unknown token, already-revoked session, or repeated logout all return `204 No Content` and clear the cookie. The endpoint is intentionally not rate limited so a client can always clear its browser cookie.

If database revocation fails, the API still clears the browser cookie but returns a generic `500`; the server-side session may remain valid until it expires.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `403` | `FORBIDDEN` | The request `Origin` is missing or does not match `FRONTEND_ORIGIN`. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

### Get the current user

`GET /api/v1/auth/me`

Requires `Authorization: Bearer <access-token>`.

Success: `200 OK`

```json
{
  "user": {
    "id": "9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Responses use `Cache-Control: no-store`. Password hashes, refresh-token records, and other internal fields are never returned.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, invalid, or refers to a user that no longer exists. |

Logging out revokes the refresh-token family but does not invalidate an already-issued access token; access tokens remain valid until their short expiration.

### Update the current user

`PATCH /api/v1/auth/me`

Requires `Authorization: Bearer <access-token>`. Only the authenticated user's own profile can be updated; the user ID comes from the verified access token, not the request body.

Request body:

```json
{
  "name": "Ada Byron Lovelace"
}
```

`name` is required, trimmed, must contain at least one non-whitespace character, and is limited to 100 characters. The body is strict: unknown fields such as `email`, `id`, or `passwordHash` are rejected with `400 VALIDATION_ERROR` rather than ignored. Email changes, password changes, and other account fields are not supported by this endpoint.

Success: `200 OK`

```json
{
  "user": {
    "id": "9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "name": "Ada Byron Lovelace",
    "email": "ada@example.com",
    "createdAt": "2026-01-01T00:00:00.000Z"
  }
}
```

Responses use `Cache-Control: no-store` and never include password hashes, refresh-token records, or other internal fields.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is missing, malformed, contains unknown fields, or `name` is invalid. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, invalid, or refers to a user that no longer exists. |

### Access-token authentication

Protected endpoints accept a short-lived access JWT in the `Authorization` header:

```text
Authorization: Bearer <access-token>
```

The API verifies the HS256 signature, issuer, audience, expiration, and subject using `JWT_SECRET`, `JWT_ISSUER`, and `JWT_AUDIENCE`. The authenticated user ID comes only from the verified `sub` claim and is attached to the request context. User IDs supplied in bodies, query strings, or other headers are never trusted.

Authentication failures use the standard error shape:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication is required.",
    "details": []
  }
}
```

### CSRF and origin protection

Refresh and logout are cookie-authenticated state-changing operations. Both require an `Origin` header that exactly matches `FRONTEND_ORIGIN`, and missing or unexpected origins are rejected with `403 FORBIDDEN`.

- `FRONTEND_ORIGIN` must be an exact `http` or `https` origin with no path and no wildcard. Wildcard origins are rejected at startup.
- CORS allows only that origin, sets `Access-Control-Allow-Credentials: true`, and permits the `Authorization` and `Content-Type` request headers.
- `SameSite=Lax` is defense-in-depth, not the only CSRF protection.
- Local development may use `http://localhost:5173` over HTTP. Production should use HTTPS so the cookie's `Secure` flag is effective.
- Non-browser clients such as `curl` must send the configured `Origin` header when calling refresh or logout.

### Session security

- The frontend must keep the access token in memory only; do not use `localStorage` or `sessionStorage`.
- The refresh cookie is host-only and not readable by JavaScript. Refresh and logout requests must be sent with credentials.
- Local development uses HTTP, so the cookie is not marked `Secure` there. Production must be served over HTTPS so `Secure` is effective.
- The refresh-token family is the revocation unit. Logout and reuse detection revoke every active token in the family.
- Never log passwords, access tokens, refresh tokens, token hashes, cookies, or authorization headers.

## Notes

All note endpoints require `Authorization: Bearer <access-token>`. The owner comes only from the verified access token, never from the request body, query string, or a custom header. Every database operation is scoped to the authenticated user, and a note owned by another user returns the same `404 NOT_FOUND` response as a note that does not exist.

Note responses use this shape:

```json
{
  "note": {
    "id": "7b1f5c1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "title": "Meeting notes",
    "content": {
      "type": "doc",
      "content": [
        {
          "type": "paragraph",
          "content": [{ "type": "text", "text": "Discuss the roadmap." }]
        }
      ]
    },
    "isPinned": false,
    "isArchived": false,
    "createdAt": "2026-12-15T09:00:00.000Z",
    "updatedAt": "2026-12-15T09:00:00.000Z",
    "tags": [
      { "id": "4f0f7a5a-1a7e-4c2f-9f0a-2f0a3c9b8d11", "name": "Work" }
    ]
  }
}
```

- The owner `userId` is not returned.
- New notes start with `isPinned` and `isArchived` set to `false`. Both can be changed with `PATCH /api/v1/notes/:id`.
- `tags` is always an array and contains the tags currently assigned to the note.
- Note responses use `Cache-Control: no-store`.

### Create a note

`POST /api/v1/notes`

Request body:

```json
{
  "title": "Meeting notes",
  "content": {
    "type": "doc",
    "content": [
      {
        "type": "paragraph",
        "content": [{ "type": "text", "text": "Discuss the roadmap." }]
      }
    ]
  }
}
```

| Field | Type | Rules |
|---|---|---|
| `title` | string | Required, trimmed, 1-200 characters. |
| `content` | object | Required Tiptap JSON document with `type: "doc"`. See [Note content validation](#note-content-validation). |

Unknown fields are rejected, including `userId`, `id`, `isPinned`, `isArchived`, `createdAt`, and `updatedAt`.

Success: `201 Created`

```json
{
  "note": {
    "id": "7b1f5c1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
    "title": "Meeting notes",
    "content": { "type": "doc", "content": [] },
    "isPinned": false,
    "isArchived": false,
    "createdAt": "2026-12-15T09:00:00.000Z",
    "updatedAt": "2026-12-15T09:00:00.000Z",
    "tags": []
  }
}
```

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is missing fields, has invalid values, contains unknown fields, or has invalid rich-text content. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `413` | `PAYLOAD_TOO_LARGE` | The request body exceeds the API's 1 MB JSON limit. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

### List notes

`GET /api/v1/notes`

Returns only the authenticated user's notes, ordered by most recently updated first. All filters are optional, are scoped to the authenticated user, and can be combined.

| Query parameter | Type | Rules |
|---|---|---|
| `search` | string | Case-insensitive text search across the note title and Tiptap text content. Trimmed, at most 200 characters. `%` and `_` are matched literally. An empty value is ignored. |
| `tagId` | UUID | Return only notes assigned to this tag. The tag must be usable by the authenticated user; another user's tag matches no notes. |
| `isPinned` | `true` \| `false` | Return only pinned or unpinned notes. |
| `isArchived` | `true` \| `false` | Return only archived or active notes. Default listing does not filter either state. |

Unknown query parameters and invalid values return `400 VALIDATION_ERROR`.

Examples:

```text
GET /api/v1/notes?search=roadmap
GET /api/v1/notes?tagId=4f0f7a5a-1a7e-4c2f-9f0a-2f0a3c9b8d11
GET /api/v1/notes?isPinned=true&isArchived=false
GET /api/v1/notes?search=meeting&tagId=4f0f7a5a-1a7e-4c2f-9f0a-2f0a3c9b8d11&isPinned=true
```

```json
{
  "notes": [
    {
      "id": "7b1f5c1e-6f95-4d9e-9f8f-8f4e5c2b7a11",
      "title": "Meeting notes",
      "content": { "type": "doc", "content": [] },
      "isPinned": false,
      "isArchived": false,
      "createdAt": "2026-12-15T09:00:00.000Z",
      "updatedAt": "2026-12-15T09:00:00.000Z",
      "tags": []
    }
  ]
}
```

An account with no matching notes receives `200 OK` with `{ "notes": [] }`.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | A query parameter is invalid or unsupported. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

### Get a note

`GET /api/v1/notes/:id`

`:id` must be a UUID. Success: `200 OK` with the standard `{ "note": ... }` response.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | `:id` is not a valid UUID. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `404` | `NOT_FOUND` | The note does not exist or belongs to another user. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

### Update a note

`PATCH /api/v1/notes/:id`

Request body must contain at least one of:

| Field | Type | Rules |
|---|---|---|
| `title` | string | Trimmed, 1-200 characters. |
| `content` | object | Tiptap JSON document with `type: "doc"`. |
| `isPinned` | boolean | Pin or unpin the note. |
| `isArchived` | boolean | Archive or restore the note. |

Unknown fields are rejected, including `userId`, `id`, `createdAt`, and `updatedAt`. Only the supplied fields change, so pinning or archiving a note preserves its title, content, and tags; `updatedAt` is refreshed by the server.

Success: `200 OK` with the standard `{ "note": ... }` response.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is empty, contains unknown fields, has invalid values, or has invalid rich-text content. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `404` | `NOT_FOUND` | The note does not exist or belongs to another user. |
| `413` | `PAYLOAD_TOO_LARGE` | The request body exceeds the API's 1 MB JSON limit. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

### Delete a note

`DELETE /api/v1/notes/:id`

Success: `204 No Content`

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | `:id` is not a valid UUID. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `404` | `NOT_FOUND` | The note does not exist or belongs to another user. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

## Tags

All tag endpoints require `Authorization: Bearer <access-token>`. Tags are always scoped to the authenticated user. Duplicate names are detected after trimming, Unicode NFKC normalization, and lowercasing, so `Work`, ` work `, and `WORK` are the same tag for one user. Different users may each have a tag with the same name.

A tag response uses this shape:

```json
{
  "tag": {
    "id": "4f0f7a5a-1a7e-4c2f-9f0a-2f0a3c9b8d11",
    "name": "Work",
    "createdAt": "2026-12-15T09:00:00.000Z"
  }
}
```

The owner `userId` and the internal normalized name are not returned. Tag responses use `Cache-Control: no-store`.

### Create a tag

`POST /api/v1/tags`

```json
{ "name": "Work" }
```

`name` is required, trimmed, 1-50 characters, and cannot contain control characters. Unknown fields are rejected. An existing normalized name returns `409 TAG_ALREADY_EXISTS`. Success: `201 Created` with `{ "tag": ... }`.

### List tags

`GET /api/v1/tags`

Returns only the authenticated user's tags, ordered by name. An account with no tags receives `200 OK` with `{ "tags": [] }`.

### Rename a tag

`PATCH /api/v1/tags/:id`

```json
{ "name": "Projects" }
```

`:id` must be a UUID. The same rules and duplicate handling as tag creation apply. A tag owned by another user returns `404 NOT_FOUND`. Success: `200 OK` with `{ "tag": ... }`.

### Delete a tag

`DELETE /api/v1/tags/:id`

Deletes the owned tag and removes it from every note it was assigned to. Success: `204 No Content`. A tag owned by another user returns `404 NOT_FOUND`.

### Assign or replace the tags on a note

`PUT /api/v1/notes/:id/tags`

```json
{ "tagIds": ["4f0f7a5a-1a7e-4c2f-9f0a-2f0a3c9b8d11"] }
```

The request replaces the note's complete tag set. `tagIds` is required, must be an array of UUIDs, is de-duplicated, and may contain at most 50 tags. Every tag must belong to the authenticated user. An invalid ID returns `400 VALIDATION_ERROR`; a missing note, another user's note, or a missing/foreign tag returns `404 NOT_FOUND` without revealing which resource failed. Success: `200 OK` with the updated `{ "note": ... }` including `tags`. The note's `updatedAt` is refreshed.

### Remove a tag from a note

`DELETE /api/v1/notes/:id/tags/:tagId`

Removes the association between the owned note and the tag. Success: `204 No Content`, including when the tag was not assigned. The note's `updatedAt` is refreshed when an association is removed. A missing note or another user's note returns `404 NOT_FOUND`. Malformed IDs return `400 VALIDATION_ERROR`.

### Tag errors

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | A tag name, tag ID, note ID, or `tagIds` value is invalid, or the body contains unknown fields. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `404` | `NOT_FOUND` | The tag or note does not exist or belongs to another user. |
| `409` | `TAG_ALREADY_EXISTS` | The normalized tag name already exists for this user. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

## JSON export and import

Both endpoints require authentication, operate only on the authenticated user's data, and use `Cache-Control: no-store`.

### Export notes

`GET /api/v1/notes/export`

Exports every note owned by the authenticated user, including archived and pinned notes, with its tags.

```json
{
  "format": "notes-app-export",
  "version": 1,
  "exportedAt": "2026-12-15T09:00:00.000Z",
  "notes": [
    {
      "title": "Meeting notes",
      "content": {
        "type": "doc",
        "content": [
          {
            "type": "paragraph",
            "content": [{ "type": "text", "text": "Discuss the roadmap." }]
          }
        ]
      },
      "isPinned": true,
      "isArchived": false,
      "createdAt": "2026-12-14T08:00:00.000Z",
      "updatedAt": "2026-12-15T09:00:00.000Z",
      "tags": ["Work", "Planning"]
    }
  ]
}
```

- The document format identifier is `notes-app-export` and the current version is `1`.
- Note IDs and owner IDs are intentionally omitted. Tags are represented by name.
- The response never contains another user's notes.

### Import notes

`POST /api/v1/notes/import`

Send an export document, or any document with the same validated structure, as the request body. The whole document is validated before any write occurs.

Rules and limits:

- `format` must be `notes-app-export` and `version` must be `1`.
- `exportedAt` must be an ISO 8601 UTC timestamp ending in `Z`.
- `notes` must be an array with at most 500 notes.
- Each note requires `title`, `content`, `isPinned`, `isArchived`, `createdAt`, `updatedAt`, and `tags`. The Tiptap content rules and 256 KB content limit are the same as for note creation.
- `title` is trimmed and limited to 200 characters. `tags` must be an array of at most 50 valid tag names.
- Unknown fields are rejected everywhere, including imported `id`, `userId`, or owner data. Imported ownership is always replaced with the authenticated user.
- The request body uses the API's 1 MB JSON limit.
- The entire import runs in one database transaction. If any note, tag, or association cannot be written, nothing is imported.

Duplicate policy:

- Import always creates new notes. Notes are not de-duplicated by title, ID, or content, so importing the same document twice creates a second set of notes.
- Tags are matched by normalized name. An existing tag owned by the authenticated user is reused; otherwise a new tag is created.
- Tag names within one imported note are de-duplicated.

Success: `201 Created`

```json
{
  "summary": {
    "notesImported": 1,
    "tagsCreated": 1,
    "tagsReused": 0
  }
}
```

`tagsCreated` and `tagsReused` count distinct tags resolved during the import; they do not include repeated references to the same tag.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The document is malformed, uses an unsupported format or version, violates a limit, or contains invalid note content or tags. |
| `401` | `UNAUTHORIZED` | The access token is missing, malformed, expired, or invalid. |
| `413` | `PAYLOAD_TOO_LARGE` | The request body exceeds the API's 1 MB JSON limit. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. Failed imports are rolled back. |

### Note content validation

`content` must be a Tiptap JSON document:

- The root must be an object with `type` equal to `"doc"`.
- The root may contain a `content` array of nodes.
- Nodes may contain `type`, `text`, `attrs`, `marks`, and `content`. Unknown fields are rejected.
- A `text` node must contain a string `text` value and may contain `marks`. Non-text nodes cannot contain `text`.
- A node cannot contain both `text` and child `content`.
- Node and mark `type` values must start with a letter and contain only letters, digits, underscores, or hyphens.
- Attribute values must be valid JSON values.
- Limits: 256 KB of serialized content, 100 levels of nesting, 20,000 nodes, 200,000 text characters, 50 marks per node, and 64 characters per type name.

Malformed or oversized content returns `400 VALIDATION_ERROR` with a `content` detail. Note titles and validation messages are never written to logs.
