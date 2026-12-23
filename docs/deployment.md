# HireIQ hosted portfolio demo (Render + Neon)

The cloud entry point serves the compiled React app and FastAPI routes on a single HTTPS origin. The existing local backend entry point `main:app` and Node launcher still work; cloud configuration is activated by `deploy:app`. Local accounts and history are not copied to the hosted database.

## 1. Create a new database

At Neon, create a new PostgreSQL project for HireIQ. Choose the free plan if you want a trial/demo without an ongoing paid subscription, and review the limits in the dashboard. Use a dedicated database and role for this portfolio only. From the Connect dialog, copy the direct PostgreSQL connection URI into Render's environment variables later. Never paste it in a public place. The backend verifies the PostgreSQL server's hostname and TLS certificate using the system CA trust store.

## 2. Prepare secrets locally

Use an AI Studio API key for a project you intend to use for this demo (prefer a separate quota-limited, unbilled project). Choose a text-generation model available to that key. Generate a separate JWT signing secret and invite code on your private computer. Run the following command twice and keep the two outputs separate:

```powershell
.\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
```

Do not share the outputs in chat, terminal screenshots, repository files or README.

## 3. Create a Render Web Service

1. Push the deployment update files to your HireIQ repository.
2. In Render, create **New → Web Service** and connect the existing GitHub repository.
3. Select the main branch. Leave root directory blank (the Dockerfile is at repository root).
4. Select Docker as the runtime. Select the free instance if available and appropriate for your demo. Leave the Dockerfile at its default root path.
5. Set the health check path to `/healthz`.
6. Configure the environment variables below in the Render dashboard BEFORE deploying.

| Key | Value |
|---|---|
| DATABASE_URL | Neon PostgreSQL connection URI (secret) |
| GEMINI_API_KEY | Your own Gemini API key (secret) |
| GEMINI_MODEL | Your working model name, e.g. the one already used locally |
| JWT_SECRET | Fresh randomly generated signing secret (at least 43 characters; secret) |
| HIREIQ_INVITE_CODE | A separate random invite code (at least 24 characters; secret) |
| HIREIQ_USER_DAILY_LIMIT | 5 (optional) |
| HIREIQ_GLOBAL_DAILY_LIMIT | 30 (optional) |

Render supplies the PORT; the Dockerfile uses it. No frontend CORS URL or frontend API key is required.

Review the hosting plan and provider costs before creating the service. Do not enable paid features unless you intentionally choose to pay. Free services may sleep or be restricted by resource and quota limits. For Gemini, configure separate provider quotas/billing limits; the application attempt budget is not a guarantee against charges.

## 4. Deploy and verify

Deploy the service. The Docker build installs the frontend dependencies, compiles the cloud frontend, installs the checked-in backend requirements, and starts `deploy:app`. At startup the application creates its database tables and initializes a persistent daily attempts table. Set up a new test account through the website's registration flow using the invitation code. Sign in and use only fictional sample data. Verify resume analysis, interview practice, history, deletion, and rejected invitations.

Add the actual Render URL to the README after verifying the site works. Share the invitation code privately with intended reviewers. Do not publish it in the repository.

## Deployment decisions and limitations

- The cloud version requires invitations for signup, uses unique individual accounts, and tells visitors to submit fictional test data. Avoid sharing the same account between people.
- An atomic PostgreSQL budget counts generation attempts before contacting Gemini; the default is five per account and 30 globally per UTC day. Provider failures also count, to avoid uncontrolled retries. The budget limits attempt counts, not exact API costs.
- A process-local request throttle and request-size limit help protect a single-instance demo; public backend troubleshooting routes are disabled.
- HTTPS is terminated by Render. The browser uses a same-origin API; the PostgreSQL connection is encrypted and certificate-verified.
- No existing account passwords, saved analyses, or resume files migrate to the cloud. Database credentials, AI key and JWT secret must stay out of source control.
- The demonstration is not a production security review. A broader public launch needs abuse protection, data-retention tools, privacy review, monitoring, and a cost plan.
- Local mock tests cover cloud routing, invite gating, quota transaction logic, TLS configuration, and frontend build. An actual Docker build, hosted DB connection, Gemini generation and browser end-to-end test still need to be verified after deployment.

Official provider documentation:
- https://render.com/docs/docker
- https://render.com/docs/free
- https://neon.com/docs/connect/connect-securely
