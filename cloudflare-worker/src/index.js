const ALLOWED_ORIGIN = "https://bhoopendramandoliya786-source.github.io";
const MAX_BYTES = 25 * 1024 * 1024;

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "Caption AI Studio Speech API" }, 200, origin);
    }
    if (request.method !== "POST" || url.pathname !== "/transcribe") {
      return json({ error: "Not found" }, 404, origin);
    }
    if (origin && origin !== ALLOWED_ORIGIN) {
      return json({ error: "Origin not allowed" }, 403, origin);
    }
    if (!env.GROQ_API_KEY) {
      return json({ error: "Server setup incomplete: GROQ_API_KEY is missing." }, 503, origin);
    }
    if (env.APP_ACCESS_CODE && request.headers.get("Authorization") !== `Bearer ${env.APP_ACCESS_CODE}`) {
      return json({ error: "Access code गलत है।" }, 401, origin);
    }
    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > MAX_BYTES) {
      return json({ error: "फाइल 25 MB से बड़ी है। छोटी वीडियो या compressed audio भेजें।" }, 413, origin);
    }
    try {
      const incoming = await request.formData();
      const file = incoming.get("file");
      if (!(file instanceof File)) {
        return json({ error: "वीडियो/ऑडियो फाइल नहीं मिली।" }, 400, origin);
      }
      if (file.size > MAX_BYTES) {
        return json({ error: "फाइल 25 MB से बड़ी है।" }, 413, origin);
      }
      const language = String(incoming.get("language") || "hi");
      const allowedLanguages = new Set(["hi", "en", "ur", "auto"]);
      if (!allowedLanguages.has(language)) {
        return json({ error: "Unsupported language option." }, 400, origin);
      }
      const form = new FormData();
      form.append("file", file, file.name || "upload.webm");
      form.append("model", "whisper-large-v3-turbo");
      form.append("response_format", "verbose_json");
      form.append("timestamp_granularities[]", "word");
      form.append("timestamp_granularities[]", "segment");
      form.append("temperature", "0");
      if (language !== "auto") form.append("language", language);
      const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { "Authorization": `Bearer ${env.GROQ_API_KEY}` },
        body: form
      });
      const body = await response.text();
      if (!response.ok) {
        return json({ error: "Speech service error", detail: body.slice(0, 600) }, response.status, origin);
      }
      let data;
      try { data = JSON.parse(body); }
      catch { return json({ error: "Speech service returned invalid JSON." }, 502, origin); }
      return json(data, 200, origin);
    } catch (error) {
      return json({ error: "Transcription request failed.", detail: String(error?.message || error).slice(0, 300) }, 500, origin);
    }
  }
};
