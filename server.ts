import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Modality } from "@google/genai";
import "dotenv/config";
import { parseDocument } from "./server/fileParser.ts";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));

  // Helper to get AI instance with latest key
  const getAI = (requestApiKey?: string) => {
    const apiKey = requestApiKey || process.env.API_KEY || process.env.GEMINI_API_KEY || "";
    return new GoogleGenAI({ apiKey });
  };

  // API Routes
  app.get("/api/config", (req, res) => {
    res.json({
      hasKey: !!(process.env.API_KEY || process.env.GEMINI_API_KEY)
    });
  });

  app.post("/api/generate", async (req, res) => {
    try {
      const { model, contents, config, apiKey: userApiKey } = req.body;
      const ai = getAI(userApiKey);
      
      const response = await ai.models.generateContent({
        model,
        contents,
        config
      });

      res.json({
        text: response.text,
        functionCalls: response.functionCalls,
        candidates: response.candidates
      });
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      const isQuota = 
        error?.status === 429 || 
        error?.message?.includes('RESOURCE_EXHAUSTED') ||
        error?.message?.includes('quota') ||
        error?.message?.includes('429');
      res.status(isQuota ? 429 : (error.status || 500)).json({ 
        error: error.message || "Internal Server Error",
        status: isQuota ? 429 : error.status,
        isQuota
      });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const { text, voice, apiKey: userApiKey } = req.body;
      const ai = getAI(userApiKey);
      const voiceName = voice || 'Kore';
      
      let base64Audio: string | undefined;
      let mimeType: string | undefined;

      try {
        const response = await ai.models.generateContent({
          model: "gemini-3.8-flash-lite-tts",
          contents: [{ parts: [{ text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        base64Audio = inline?.data;
        mimeType = inline?.mimeType;
      } catch (err: any) {
        console.warn("gemini-3.8-flash-lite-tts failed, attempting fallback...", err?.message);
        const fallbackResponse = await ai.models.generateContent({
          model: "gemini-3.8-flash-tts",
          contents: [{ parts: [{ text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        const fallbackInline = fallbackResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        base64Audio = fallbackInline?.data;
        mimeType = fallbackInline?.mimeType;
      }

      res.json({ audio: base64Audio, mimeType });
    } catch (error: any) {
      console.error("TTS API Error:", error);
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  app.post("/api/transcribe", async (req, res) => {
    try {
      const { audio, mimeType, apiKey: userApiKey } = req.body;
      const ai = getAI(userApiKey);

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || 'audio/webm',
                  data: audio
                }
              },
              { text: 'Transcribe this user speech in the virtual meeting verbatim. Return ONLY the transcribed words with no commentary.' }
            ]
          }
        ]
      });

      res.json({ text: response.text?.trim() || "" });
    } catch (error: any) {
      console.error("Transcribe API Error:", error);
      res.status(error.status || 500).json({ error: error.message });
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

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
