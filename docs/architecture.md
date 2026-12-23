# HireIQ architecture

## Resume analysis flow

1. A user signs in through the React interface. The backend verifies the salted password hash and returns a signed access token.
2. The client can submit a PDF to the authenticated extraction endpoint, or paste text directly.
3. The client submits resume text and a job description to the authenticated analysis endpoint.
4. FastAPI validates the request and calls Gemini with a JSON response schema. The backend validates the generated result before returning it.
5. The successful result and job description are stored in PostgreSQL under the authenticated user's ID.
6. The frontend displays the score, summary, skills and recommendations.

Interview practice follows a similar flow, generating five structured questions and suggested answers. The history endpoints filter all queries by authenticated user ID; deletion also checks ownership.

## Database schema

```mermaid
erDiagram
    USERS ||--o{ RESUME_ANALYSES : owns
    USERS ||--o{ INTERVIEW_SESSIONS : owns
    USERS {
        bigint id PK
        varchar email UK
        text password_hash
        timestamptz created_at
    }
    RESUME_ANALYSES {
        bigint id PK
        bigint user_id FK
        text job_description
        jsonb result
        timestamptz created_at
    }
    INTERVIEW_SESSIONS {
        bigint id PK
        bigint user_id FK
        text job_description
        jsonb result
        timestamptz created_at
    }
```

## Design decisions

- Keep external Gemini credentials and database passwords on the backend.
- Use JSON schema validation for generated outputs rather than returning arbitrary provider text.
- Store account IDs as foreign keys, and use parameterized database queries.
- Hash passwords with salted PBKDF2-HMAC-SHA256; sign short-lived JWTs.
- Do not persist raw uploaded PDFs or raw resume text in the application's database. AI outputs may still include information derived from resume text.
- Use a same-origin local proxy to simplify the frontend/backend connection.

The launcher binds only to loopback. This local architecture is not a production security review.
