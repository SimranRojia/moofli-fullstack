// Mood detection for diary entries, using the Gemini API.
//
// The API key lives only on the server (GEMINI_API_KEY), so it is never
// shipped inside the frontend bundle.
//
// Models are tried in order. Google retires Gemini models regularly
// (gemini-2.5-flash, which this app used before, is now deprecated and
// returns 404 for many keys), so if one model is gone we fall through to the
// next one instead of failing. Set GEMINI_MODEL on the server to put a
// specific model first.

const MOODS = [
  "happy", "good", "content", "pleased", "positive", "great",
  "sad", "unhappy", "down", "anxious", "worried", "bad",
  "angry", "depressed", "furious", "miserable",
  "neutral", "okay", "normal", "fine",
  "excited", "joyful", "ecstatic", "amazing", "wonderful",
  "calm", "relaxed",
];

const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-2.5-flash-lite"];

const getModels = () => {
  const preferred = (process.env.GEMINI_MODEL || "").trim();
  return [...new Set([preferred, ...DEFAULT_MODELS].filter(Boolean))];
};

const buildPrompt = (content) => `You are a mood detection model.
Read the diary entry below and reply with exactly one word, the mood that fits it best, chosen from this list:
${MOODS.join(", ")}.

Diary entry:
"""
${content}
"""`;

// Picks the first known mood word in the model's reply.
const parseMood = (text) => {
  const words = (text || "").toLowerCase().match(/[a-z]+/g) || [];
  const found = words.find((w) => MOODS.includes(w));
  return found || null;
};

const callGemini = async (model, apiKey, content) => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: buildPrompt(content) }] }],
      generationConfig: { temperature: 0 },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error?.message || `HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }

  // Newer models can split the answer across several parts; join them all.
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts.filter((p) => !p.thought).map((p) => p.text || "").join(" ");
};

const detectMood = async (content) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY is not set on the server");
    err.status = 503;
    throw err;
  }

  let lastError;
  for (const model of getModels()) {
    try {
      const text = await callGemini(model, apiKey, content);
      const mood = parseMood(text);
      if (mood) return { mood, model };
      console.warn(`Mood: ${model} replied with an unknown mood: ${JSON.stringify(text)}`);
      return { mood: "neutral", model };
    } catch (err) {
      lastError = err;
      console.warn(`Mood: ${model} failed (${err.status || "network"}): ${err.message}`);
      // 404 = model retired / not available to this key, 429/5xx = busy:
      // try the next model. Anything else (bad key, bad request) won't be
      // fixed by switching model.
      const retryable = !err.status || err.status === 404 || err.status === 429 || err.status >= 500;
      if (!retryable) break;
    }
  }
  throw lastError;
};

// POST /api/diary/mood  { content }  ->  { mood }
exports.detectMoodHandler = async (req, res) => {
  const content = (req.body?.content || "").toString().trim();
  if (!content) return res.status(400).json({ message: "content is required" });

  try {
    const { mood, model } = await detectMood(content.slice(0, 8000));
    res.json({ mood, model });
  } catch (err) {
    console.error("🔥 Mood detection failed:", err.message);
    res.status(502).json({ mood: "neutral", message: `Mood detection failed: ${err.message}` });
  }
};

exports.detectMood = detectMood;
exports.parseMood = parseMood;
exports.MOODS = MOODS;
