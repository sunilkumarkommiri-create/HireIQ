# HireIQ frontend

React source plus a compiled local development dashboard. Requires the existing HireIQ FastAPI backend with authentication and history updates on port **8001**, and Node.js. No API keys are needed in the frontend.

## Run on Windows

1. Keep your existing backend PowerShell terminal running.
2. Extract the ZIP into `Downloads\HireIQ`, keeping the `frontend` folder.
3. Open a new PowerShell window and run:

```powershell
cd "$HOME\Downloads\HireIQ\frontend"
node start.mjs
```

4. Open **http://127.0.0.1:5173** and sign in with your existing HireIQ account. No dependency installation is required for this prebuilt version. The launcher serves only local compiled assets and forwards supported API requests to the local backend.
5. Click **Use sample data**, then **Analyze resume**. On success, open **Saved history** and view the result. Test **Interview practice** similarly.

## Source development (optional)

Use Node 20+ and stop the prebuilt launcher first. From the frontend folder:

```powershell
npm install
npm run dev
```

Vite proxies the frontend's /api requests to http://127.0.0.1:8001. Run `npm run build` to regenerate dist after edits. Direct dependencies are version-pinned; npm will generate the lockfile when installed.

## Notes

- Authentication tokens are held only in JavaScript memory. Refreshing or signing out clears them. The backend accepts JWTs for 30 minutes.
- Resume PDFs must contain selectable text, be unlocked and not exceed 5 MB. Resume text and role descriptions are sent to Gemini on generation. Successful outputs and the job descriptions are saved in account-scoped history. Raw resume text is not persisted by these frontend features, but results may contain resume-derived personal details.
- Match scores are AI coaching estimates, not official ATS scores or employment decisions.
- This is a local development system, not an internet-facing deployment. Production requires separate HTTPS, deployment configuration, rate limits, security review and other operational controls.
