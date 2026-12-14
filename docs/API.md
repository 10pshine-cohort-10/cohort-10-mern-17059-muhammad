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
