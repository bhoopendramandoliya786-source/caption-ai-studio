const ALLOWED_ORIGIN = "https://bhoopendramandoliya786-source.github.io";
const MAX_BYTES = 20 * 1024 * 1024;

function cors() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...cors(), "Content-Type": "application/json; charset=utf-8" }
  });
}
function base64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}
function seconds(value) {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return 0;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}
function sentenceGroups(words) {
  const groups = [];
  let current = [];
  for (const word of words) {
    current.push(word);
    if (/[.!?।؟]["'”’)]?$/.test(word.word) || current.length >= 18) {
      groups.push(current); current = [];
    }
  }
  if (current.length) groups.push(current);
  return groups.map(list => ({
    start: list[0].start,
    end: list[list.length - 1].end,
    text: list.map(w => w.word).join(" "),
    words: list
  }));
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "Caption AI Studio Gemini Speech API" });
    }
    if (request.method !== "POST" || url.pathname !== "/transcribe") return json({ error: "Not found" }, 404);
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403);
    if (!env.GEMINI_API_KEY) return json({ error: "Server setup incomplete: GEMINI_API_KEY secret is missing." }, 503);
    if (env.APP_ACCESS_CODE && request.headers.get("Authorization") !== `Bearer ${env.APP_ACCESS_CODE}`) {
      return json({ error: "Access code गलत है।" }, 401);
    }
    try {
      const incoming = await request.formData();
      const file = incoming.get("file");
      if (!(file instanceof File)) return json({ error: "ऑडियो फाइल नहीं मिली।" }, 400);
      if (file.size > MAX_BYTES) return json({ error: "ऑडियो 20 MB से बड़ी है। छोटी वीडियो से टेस्ट करें।" }, 413);
      const mime = file.type || "audio/wav";
      if (!mime.startsWith("audio/")) return json({ error: "Worker को audio भेजें, video नहीं।" }, 415);

      const language = String(incoming.get("language") || "auto");
      const languageMap = { hi: "hi-IN", en: "en-US", ur: "ur-PK" };
      const audioBytes = new Uint8Array(await file.arrayBuffer());
      const audioPart = { inlineData: { mimeType: mime, data: base64(audioBytes) } };
      const audioTranscriptionConfig = { wordTimestamp: true, mode: "VERBATIM" };
      if (languageMap[language]) audioTranscriptionConfig.languageCodes = [languageMap[language]];

      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-transcribe-1:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [audioPart] }],
          generationConfig: { audioTranscriptionConfig }
        })
      });
      const raw = await response.text();
      if (!response.ok) return json({ error: "Gemini speech service error", detail: raw.slice(0, 900) }, response.status);
      let data;
      try { data = JSON.parse(raw); } catch { return json({ error: "Gemini ने invalid JSON लौटाया।" }, 502); }

      const parts = data.candidates?.[0]?.content?.parts || [];
      const allWords = [];
      let transcript = "";
      for (const part of parts) {
        if (part.text) transcript += part.text;
        const tx = part.audioTranscription || part.audio_transcription;
        if (tx?.text) transcript += (transcript ? " " : "") + tx.text;
        for (const item of (tx?.words || [])) {
          const word = String(item.word || "").trim();
          const start = seconds(item.startOffset ?? item.start_offset);
          const end = seconds(item.endOffset ?? item.end_offset);
          if (word && end > start) allWords.push({ word, start, end });
        }
      }
      if (!allWords.length) {
        return json({ error: "Gemini response में word timestamps नहीं मिले।", detail: JSON.stringify(data).slice(0, 700) }, 502);
      }
      allWords.sort((a, b) => a.start - b.start);
      const segments = sentenceGroups(allWords);
      return json({ text: transcript.trim() || segments.map(s => s.text).join(" "), words: allWords, segments });
    } catch (error) {
      return json({ error: "Transcription request failed.", detail: String(error?.message || error).slice(0, 400) }, 500);
    }
  }
};
