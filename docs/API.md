# API Reference

The API is served under `/api/v1`. Operational health checks are available at `/api/health`.

## Conventions

- Requests and responses use JSON.
- Timestamps are ISO 8601 strings in UTC.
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

The access token is a short-lived HS256 JWT with `sub` set to the user ID, plus the configured `iss`, `aud`, `iat`, and `exp` claims. It contains no name, email, password, or password hash.

The refresh token is returned only in an `HttpOnly` cookie named `refresh_token`; it is never included in the JSON response. The cookie uses:

- `Path=/api/v1/auth`
- `SameSite=Lax`
- `Secure` when `NODE_ENV=production`
- `Max-Age` derived from `REFRESH_TOKEN_TTL_DAYS`

Only a SHA-256 hash of the refresh token is stored in `RefreshTokenSession`.

Errors:

| Status | Code | Meaning |
|---|---|---|
| `400` | `VALIDATION_ERROR` | The body is missing fields, has invalid values, or contains unknown fields. |
| `401` | `INVALID_CREDENTIALS` | The email or password is incorrect. The same response is used for unknown emails and wrong passwords. |
| `429` | `RATE_LIMITED` | Too many login attempts from this client. |
| `500` | `INTERNAL_SERVER_ERROR` | An unexpected server error occurred. |

Login is limited to 10 requests per client IP per 15-minute window.

### Session security

- The frontend must keep the access token in memory only; do not use `localStorage` or `sessionStorage`.
- The refresh cookie is host-only and not readable by JavaScript. Future refresh/logout requests must be sent with credentials.
- Local development uses HTTP, so the cookie is not marked `Secure` there. Production must be served over HTTPS so `Secure` is effective.
- Future refresh and logout endpoints must validate the request `Origin` and/or a CSRF token before accepting cookie-authenticated state changes. `SameSite=Lax` is a defense-in-depth measure, not the only CSRF protection.
