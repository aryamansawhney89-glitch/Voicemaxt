import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

// Dedicated v1beta client for Gemini 3.8 TTS models.
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_MODELS = new Set([
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
]);

const ALLOWED_VOICES = new Set(["Puck", "Fenrir", "Charon", "Kore", "Zephyr"]);

interface TtsRequestBody {
  text?: unknown;
  style?: unknown;
  voice?: unknown;
  model?: unknown;
  language?: unknown;
}

function getHttpStatus(err: unknown): number {
  if (typeof err === "object" && err !== null) {
    const candidate = err as { status?: unknown; code?: unknown; message?: unknown };
    if (typeof candidate.status === "number" && candidate.status >= 400 && candidate.status < 600) {
      return candidate.status;
    }
    if (typeof candidate.code === "number" && candidate.code >= 400 && candidate.code < 600) {
      return candidate.code;
    }
    if (typeof candidate.message === "string") {
      if (candidate.message.includes("API_KEY_INVALID") || candidate.message.includes("INVALID_ARGUMENT")) {
        return 400;
      }
      if (candidate.message.includes("PERMISSION_DENIED")) {
        return 403;
      }
      if (candidate.message.includes("NOT_FOUND")) {
        return 404;
      }
      if (candidate.message.includes("RESOURCE_EXHAUSTED")) {
        return 429;
      }
    }
  }
  return 500;
}

function getFriendlyErrorMessage(err: unknown, status: number): string {
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (status === 400 && rawMessage.includes("API_KEY_INVALID")) {
    return "The Gemini API key appears invalid. Please check your key in Settings > Secrets.";
  }
  if (status === 403 || rawMessage.includes("PERMISSION_DENIED")) {
    return "Permission denied by the Gemini API. Please verify your API key in Settings > Secrets.";
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return "Rate limit or quota reached for Gemini TTS. Please wait a moment and try again, or check your key in Settings > Secrets.";
  }
  if (status === 404) {
    return "The selected text-to-speech model could not be found on the v1beta endpoint.";
  }

  return rawMessage || "Failed to generate voiceover audio.";
}

async function generateSpeechWithRetry(params: {
  model: string;
  text: string;
  style: string;
  voice: string;
  language: string;
}) {
  const maxAttempts = 2;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: params.model,
        input: [
          {
            type: "text",
            text: params.text,
            annotations: [
              {
                type: "speech_metadata",
                ...(params.style ? { style: params.style } : {}),
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: params.language,
              voice: params.voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error("The model returned no audio data for this script.");
      }

      return {
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
      };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      const isTransient = status === 500 || status === 502 || status === 503 || status === 504;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/tts", async (req: Request<unknown, unknown, TtsRequestBody>, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.",
      });
      return;
    }

    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!rawText) {
      res.status(400).json({ error: "Please enter a script before generating audio." });
      return;
    }
    if (rawText.length > 6000) {
      res.status(400).json({ error: "Script is too long. Please keep each take under 6,000 characters." });
      return;
    }

    const rawStyle = typeof req.body?.style === "string" ? req.body.style.trim().slice(0, 1200) : "";
    const rawVoice = typeof req.body?.voice === "string" ? req.body.voice : "Puck";
    const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : "Puck";

    const rawModel = typeof req.body?.model === "string" ? req.body.model : "gemini-3.8-flash-tts";
    const model = ALLOWED_MODELS.has(rawModel) ? rawModel : "gemini-3.8-flash-tts";

    const rawLanguage =
      typeof req.body?.language === "string" && /^[a-z]{2}-[A-Z]{2}$/.test(req.body.language)
        ? req.body.language
        : "en-US";

    try {
      const result = await generateSpeechWithRetry({
        model,
        text: rawText,
        style: rawStyle,
        voice,
        language: rawLanguage,
      });

      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        model,
        voice,
      });
    } catch (err) {
      const status = getHttpStatus(err);
      const message = getFriendlyErrorMessage(err, status);
      console.error("[/api/tts] Error generating speech:", err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    } else {
      resFallback(app);
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ToonVox Studio running on http://localhost:${PORT}`);
  });
}

function resFallback(app: express.Express) {
  app.get("*", (_req: Request, res: Response) => {
    res.status(503).send("Application build not found. Run npm run build first.");
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
