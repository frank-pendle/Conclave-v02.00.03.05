import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type, FunctionDeclaration } from "@google/genai";
import "dotenv/config";
import { parseDocument } from "./server/fileParser.ts";

let cachedKey = "";
let sharedAi: GoogleGenAI | null = null;
let sharedTtsAi: GoogleGenAI | null = null;

function getClients() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || "";
  if (!sharedAi || !sharedTtsAi || cachedKey !== apiKey) {
    cachedKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    // Dedicated v1beta client required for speechMetadata and speechConfig on @google/genai >= 3.0.0
    sharedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return { ai: sharedAi, ttsAi: sharedTtsAi, hasKey: Boolean(apiKey) };
}

const createFileDeclaration: FunctionDeclaration = {
  name: "createFile",
  description:
    "Create and save a structured document, executive brief, architecture spec, or collaborative meeting deliverable into Shared Materials when requested by the host or team.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: "File name with extension (e.g., Q4_Expansion_Plan.md, Vendor_Matrix.md)",
      },
      content: {
        type: Type.STRING,
        description: "Complete, well-structured Markdown or text content of the document.",
      },
      presentOnStage: {
        type: Type.BOOLEAN,
        description: "Set to true if this document should immediately be presented on the main meeting stage.",
      },
    },
    required: ["name", "content"],
  },
};

function classifyGeminiError(error: any) {
  const msg = String(error?.message || "Gemini API request failed");
  const lower = msg.toLowerCase();
  const isQuota =
    error?.status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("429") ||
    lower.includes("rate limit");
  const isAuth =
    error?.status === 403 ||
    error?.status === 401 ||
    lower.includes("permission_denied") ||
    lower.includes("api_key_invalid");
  const status = isQuota ? 429 : isAuth ? 403 : error?.status || 500;
  return { msg, isQuota, isAuth, status };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "50mb" }));

  app.get("/api/config", (_req, res) => {
    const { hasKey } = getClients();
    res.json({ hasKey });
  });

  // Streaming SSE endpoint for low-latency Gemini 4 conversational turns
  app.post("/api/meeting/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, any>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const {
        prompt,
        systemInstruction,
        deepReasoning = false,
        useSearch = false,
        enableTools = true,
      } = req.body;

      const { ai, hasKey } = getClients();
      if (!hasKey) {
        sendEvent({
          type: "error",
          status: 403,
          error: "Missing GEMINI_API_KEY. Please configure your API key in the Settings > Secrets panel.",
        });
        res.end();
        return;
      }

      const buildConfig = (level: ThinkingLevel) => {
        const cfg: any = {
          systemInstruction,
          thinkingConfig: { thinkingLevel: level },
        };
        const tools: any[] = [];
        if (useSearch) {
          tools.push({ googleSearch: {} });
        }
        if (enableTools) {
          tools.push({ functionDeclarations: [createFileDeclaration] });
        }
        if (tools.length > 0) {
          cfg.tools = tools;
          if (useSearch && enableTools) {
            cfg.toolConfig = { includeServerSideToolInvocations: true };
          }
        }
        return cfg;
      };

      const primaryModel = deepReasoning ? "gemini-4-neon" : "gemini-4-hydrogen";
      const primaryThinking = deepReasoning ? ThinkingLevel.HIGH : ThinkingLevel.LOW;

      let streamResp;
      try {
        streamResp = await ai.models.generateContentStream({
          model: primaryModel,
          contents: prompt,
          config: buildConfig(primaryThinking),
        });
      } catch (err: any) {
        const info = classifyGeminiError(err);
        if ((info.isQuota || info.isAuth) && primaryModel === "gemini-4-neon") {
          streamResp = await ai.models.generateContentStream({
            model: "gemini-4-hydrogen",
            contents: prompt,
            config: buildConfig(ThinkingLevel.MEDIUM),
          });
        } else {
          throw err;
        }
      }

      let fullText = "";
      const groundingMap = new Map<string, string>();
      const collectedCalls: any[] = [];

      for await (const chunk of streamResp) {
        if (req.destroyed) break;

        const delta = chunk.text || "";
        if (delta) {
          fullText += delta;
          sendEvent({ type: "delta", text: delta });
        }

        if (chunk.functionCalls && chunk.functionCalls.length > 0) {
          for (const fc of chunk.functionCalls) {
            collectedCalls.push(fc);
          }
        }

        const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(groundingChunks)) {
          for (const gc of groundingChunks) {
            if (gc?.web?.uri) {
              groundingMap.set(gc.web.uri, gc.web.title || gc.web.uri);
            }
          }
        }
      }

      if (collectedCalls.length > 0) {
        sendEvent({ type: "functionCalls", calls: collectedCalls });
      }

      if (groundingMap.size > 0) {
        const urls = Array.from(groundingMap.entries()).map(([uri, title]) => ({ uri, title }));
        sendEvent({ type: "grounding", urls });
      }

      sendEvent({ type: "done", fullText });
      res.end();
    } catch (error: any) {
      console.error("Meeting Stream Error:", error);
      const info = classifyGeminiError(error);
      sendEvent({
        type: "error",
        status: info.status,
        isQuota: info.isQuota,
        error: info.msg,
      });
      res.end();
    }
  });

  // Unary Gemini 4 endpoint for Meeting Minutes, Shared Notes synthesis, and fast non-verbal reaction cues
  app.post("/api/generate", async (req, res) => {
    try {
      const {
        prompt,
        contents,
        systemInstruction,
        deepReasoning = false,
        fastJson = false,
        responseSchema,
        useSearch = false,
      } = req.body;

      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Please check the Settings > Secrets panel.",
        });
      }

      const inputContents = contents || prompt;
      const model = deepReasoning ? "gemini-4-neon" : "gemini-4-hydrogen";
      const cfg: any = {};

      if (systemInstruction) {
        cfg.systemInstruction = systemInstruction;
      }
      if (fastJson) {
        cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else if (deepReasoning) {
        cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
      }
      if (responseSchema) {
        cfg.responseMimeType = "application/json";
        cfg.responseSchema = responseSchema;
      } else if (useSearch) {
        cfg.tools = [{ googleSearch: {} }];
      }

      let response;
      try {
        response = await ai.models.generateContent({
          model,
          contents: inputContents,
          config: cfg,
        });
      } catch (err: any) {
        const info = classifyGeminiError(err);
        if ((info.isQuota || info.isAuth) && model === "gemini-4-neon") {
          response = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: inputContents,
            config: cfg,
          });
        } else {
          throw err;
        }
      }

      res.json({
        text: response.text || "",
        functionCalls: response.functionCalls,
        candidates: response.candidates,
      });
    } catch (error: any) {
      console.error("Gemini Generate Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({
        error: info.msg,
        status: info.status,
        isQuota: info.isQuota,
      });
    }
  });

  // Neural Gemini 3.8 TTS with v1beta speechMetadata persona voice styling & backchanneling
  app.post("/api/tts", async (req, res) => {
    try {
      const { text, voice, stylePrompt, preferExpressive = true } = req.body;
      const { ttsAi, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({ error: "Missing GEMINI_API_KEY" });
      }

      const voiceName = voice || "Kore";
      const style =
        stylePrompt ||
        "Natural, warm, engaged colleague speaking conversationally on a live video call";

      let base64Audio: string | undefined;
      let mimeType: string | undefined;

      const hasBackchannelTags = /\|[a-z]+\||<(?:breath|laugh|gasp)>/i.test(text || "");
      const primaryTtsModel =
        preferExpressive || hasBackchannelTags
          ? "gemini-3.8-flash-tts"
          : "gemini-3.8-flash-lite-tts";
      const fallbackTtsModel =
        primaryTtsModel === "gemini-3.8-flash-tts"
          ? "gemini-3.8-flash-lite-tts"
          : "gemini-3.8-flash-tts";

      try {
        const response = await ttsAi.models.generateContent({
          model: primaryTtsModel,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: String(text || ""),
                  speechMetadata: {
                    style,
                  },
                } as any,
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        base64Audio = inline?.data;
        mimeType = inline?.mimeType || "audio/wav";
      } catch (primaryErr: any) {
        console.warn(`${primaryTtsModel} fallback to ${fallbackTtsModel}:`, primaryErr?.message);
        const cleanPlainText = String(text || "")
          .replace(/\|([a-z]+)\|/gi, "$1,")
          .replace(/<(?:breath|laugh|gasp)>/gi, "")
          .trim();

        const fallbackResponse = await ttsAi.models.generateContent({
          model: fallbackTtsModel,
          contents: [
            {
              role: "user",
              parts: [{ text: cleanPlainText }],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        const fallbackInline = fallbackResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        base64Audio = fallbackInline?.data;
        mimeType = fallbackInline?.mimeType || "audio/wav";
      }

      res.json({ audio: base64Audio, mimeType: mimeType || "audio/wav" });
    } catch (error: any) {
      console.error("TTS API Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({ error: info.msg });
    }
  });

  // Verbatim speech transcription via gemini-3.5-transcribe
  app.post("/api/transcribe", async (req, res) => {
    try {
      const { audio, mimeType } = req.body;
      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({ error: "Missing GEMINI_API_KEY" });
      }

      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "audio/webm",
                data: audio,
              },
            },
            {
              text: "Transcribe this user speech in the virtual team meeting verbatim. Return ONLY the transcribed words with no commentary.",
            },
          ],
        },
      });

      res.json({ text: response.text?.trim() || "" });
    } catch (error: any) {
      console.error("Transcribe API Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({ error: info.msg });
    }
  });

  // On-demand 16:9 photorealistic webcam portrait generation for custom teammates
  app.post("/api/generate-avatar", async (req, res) => {
    try {
      const { name, role, description } = req.body;
      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Check Settings > Secrets.",
        });
      }

      const portraitPrompt = `Natural eye-level widescreen 16:9 webcam view of ${name || "a professional colleague"}, ${role || "Team Specialist"} (${description || "experienced, approachable leader"}). Sitting in a tastefully lit modern home studio or architectural office with softly blurred bookshelves and plants in the background, natural window daylight, looking directly into the laptop camera lens with a warm, intelligent, attentive expression, realistic skin texture, shallow depth of field, authentic documentary portrait photography.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-image",
        contents: {
          parts: [{ text: portraitPrompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: "16:9",
          },
        },
      });

      let imageUrl: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || "image/png";
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageUrl) {
        return res.status(502).json({ error: "No portrait image returned from model." });
      }

      res.json({ imageUrl });
    } catch (error: any) {
      console.error("Generate Avatar Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({ error: info.msg, isQuota: info.isQuota });
    }
  });

  app.post("/api/parse-file", async (req, res) => {
    try {
      const { fileName, fileBase64, mimeType, files } = req.body;

      if (Array.isArray(files) && files.length > 0) {
        const parsedList = [];
        for (const f of files) {
          const rawBase64 = f.fileBase64.includes(";base64,")
            ? f.fileBase64.split(";base64,")[1]
            : f.fileBase64;
          const buffer = Buffer.from(rawBase64, "base64");
          const parsed = await parseDocument(f.fileName, buffer, f.mimeType);
          parsedList.push(parsed);
        }
        return res.json({ success: true, results: parsedList });
      }

      if (!fileName || !fileBase64) {
        return res.status(400).json({ error: "fileName and fileBase64 are required" });
      }

      const rawBase64 = fileBase64.includes(";base64,")
        ? fileBase64.split(";base64,")[1]
        : fileBase64;
      const buffer = Buffer.from(rawBase64, "base64");
      const result = await parseDocument(fileName, buffer, mimeType);

      res.json({ success: true, result });
    } catch (error: any) {
      console.error("Parse File API Error:", error);
      res.status(500).json({ error: error.message || "Failed to parse document" });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
