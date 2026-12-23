# Manual test checklist

Use fictional sample data and a private test account. Never include real resumes, passwords, tokens or API keys in screenshots or the repository.

| Test | Expected result |
|---|---|
| Start the backend | API responds on port 8001 |
| Start the frontend | Login screen on port 5173 |
| Register with a new email and valid password | Account created |
| Sign in with incorrect password | Helpful error without access |
| Sign in with correct password | Dashboard opens |
| Upload a selectable-text PDF under 5 MB | Extracted text populates the resume field |
| Upload a non-PDF or oversized file | Error is shown |
| Analyze sample resume with a job description | Match estimate, skills, summary and suggestions |
| Generate interview practice | Five tailored questions with suggested answers |
| Open saved history | New successful results are listed |
| Delete an owned test result | That saved item is removed |
| Sign out | Login page returns |
| Refresh or allow session to expire | Sign-in is required again |
| Stop the backend and submit a request | Frontend reports an unavailable backend |
| Generate while Gemini is unavailable | Error appears rather than fabricated results |

Additional tests before deployment: isolation between separate accounts, session expiry, malformed request handling, abuse prevention, data retention and security review.
