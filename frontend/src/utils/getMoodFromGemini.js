import axios from "axios";
import { toast } from "react-hot-toast";
import { API_BASE_URL } from "../config";

// Mood detection now runs on the backend (POST /api/diary/mood), which keeps
// the Gemini API key off the browser and falls back between Gemini models.
export async function getMoodFromGemini(content) {
  try {
    const res = await axios.post(`${API_BASE_URL}/api/diary/mood`, { content });
    return res.data?.mood || "neutral";
  } catch (error) {
    const message = error?.response?.data?.message || error.message;
    console.error("Mood detection failed:", message);
    toast.error("Couldn't detect mood, saved as neutral.");
    return "neutral";
  }
}
