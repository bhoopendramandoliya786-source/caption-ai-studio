# Caption AI Studio — free speech-to-text server

This folder contains a small FastAPI + faster-whisper backend intended for a Hugging Face Docker Space.

## Deploy
1. Create a new Hugging Face Space and choose **Docker** as the SDK.
2. Copy these three files from this folder into the root of that Space:
   - `app.py`
   - `requirements.txt`
   - `Dockerfile`
3. Wait for the Space to build. Its public URL will look like `https://YOUR-NAME-caption-api.hf.space`.
4. Open that URL in a browser. It should show JSON with `"ok": true`.
5. Paste the Space URL into Caption AI Studio's **Server API URL** setting (once the frontend server mode is enabled).

## API
POST `/transcribe` as multipart form data:
- `file`: video/audio file (up to 150 MB)
- `language`: `hi`, `en`, or `auto`

Returns timestamped caption segments. The service runs Whisper Base on CPU (int8). Free CPU Spaces may sleep, queue, or have usage limits. Uploaded files are deleted after each request; do not upload private or sensitive recordings.
