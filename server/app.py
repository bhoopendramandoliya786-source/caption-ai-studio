import os
import tempfile
from pathlib import Path
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from faster_whisper import WhisperModel

app = FastAPI(title="Caption AI Studio API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODEL_SIZE = os.getenv("WHISPER_MODEL", "base")
model = None

def get_model():
    global model
    if model is None:
        model = WhisperModel(MODEL_SIZE, device="cpu", compute_type="int8")
    return model

@app.get("/")
def health():
    return {"ok": True, "service": "Caption AI Studio", "model": MODEL_SIZE}

@app.post("/transcribe")
async def transcribe(
    file: UploadFile = File(...),
    language: str = Form("hi"),
):
    allowed = {".mp4", ".webm", ".mov", ".m4v", ".mkv", ".mp3", ".wav", ".m4a"}
    suffix = Path(file.filename or "upload.mp4").suffix.lower()
    if suffix not in allowed:
        raise HTTPException(status_code=400, detail="यह video/audio format समर्थित नहीं है।")
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            temp_path = tmp.name
            while chunk := await file.read(1024 * 1024):
                tmp.write(chunk)
        size = os.path.getsize(temp_path)
        if size > 150 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="फाइल 150 MB से बड़ी है। छोटी वीडियो भेजें।")
        selected_language = None if language == "auto" else language
        whisper = get_model()
        segments, info = whisper.transcribe(
            temp_path,
            language=selected_language,
            vad_filter=True,
            word_timestamps=True,
            beam_size=3,
        )
        output = []
        for seg in segments:
            if not seg.text or not seg.text.strip():
                continue
            words = []
            for word in (seg.words or []):
                words.append({
                    "start": float(word.start),
                    "end": float(word.end),
                    "text": word.word.strip(),
                    "probability": float(word.probability) if word.probability is not None else None,
                })
            output.append({
                "start": float(seg.start),
                "end": float(seg.end),
                "text": seg.text.strip(),
                "words": words,
            })
        return {"language": info.language, "duration": float(info.duration or 0), "segments": output}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(exc)[:300]}")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
        await file.close()
