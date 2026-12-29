# Caption AI Studio — Cloudflare Speech Worker

This Worker keeps the Groq API key on the server. Never put the Groq key in index.html or send it in a browser request.

## Cloudflare setup (phone browser is okay)

1. Open https://dash.cloudflare.com/ and sign in.
2. Go to **Workers & Pages** → **Create** → **Worker** → **Deploy**.
3. Open the new Worker → **Edit code** and replace the starter code with `src/index.js` from this folder. Save and deploy.
4. Open **Settings** → **Variables and Secrets**. Add these as **Secrets**:
   - `GROQ_API_KEY` = your Groq API key
   - `APP_ACCESS_CODE` = a private passcode you choose (at least 16 characters). Keep it private.
5. Copy the Worker URL. The health check is `https://YOUR-WORKER.workers.dev/health`.

## API

POST `/transcribe` as multipart form data:
- `file`: audio/video file
- `language`: `hi`, `en`, `ur`, or `auto`
- Header: `Authorization: Bearer YOUR_APP_ACCESS_CODE`

Returns Groq `verbose_json` with segment and word timestamps. The browser app should send the app access code in the Authorization header; the Groq API key must remain only in Worker Secrets.

## Limits and safety

- This Worker currently caps uploads at 25 MB to match the documented Groq Free-tier file size limit; account limits can differ.
- The Worker checks the Pages origin and supports a private app access code. This is not a substitute for Cloudflare rate limiting; enable a rate limit rule for `/transcribe` before sharing the app publicly.
- Groq API usage may be subject to current plan limits, pricing, and data policies. Check your account before processing private videos.
