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

const updateWhiteboardDeclaration: FunctionDeclaration = {
  name: "updateWhiteboard",
  description:
    "Write or append structured notes, agreed purpose/outcomes, key trade-offs, options, or action items onto the live Shared Conclave Whiteboard to help guide the discussion.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      mode: {
        type: Type.STRING,
        description:
          "Use 'append_section' to add a new titled block to the whiteboard, or 'replace_full' to reorganize the entire whiteboard cleanly.",
      },
      sectionTitle: {
        type: Type.STRING,
        description:
          "Concise heading for the section being added (e.g., 'Agreed Purpose & Success Criteria', 'Frankfurt Rollout Trade-offs', 'Action Plan & Owners').",
      },
      content: {
        type: Type.STRING,
        description:
          "Crisp, scannable Markdown bullet points or structured notes with concrete numbers, trade-offs, or owners.",
      },
      presentOnStage: {
        type: Type.BOOLEAN,
        description:
          "Set to true to open or spotlight the Shared Whiteboard on the main Conclave stage so everyone sees your notes live.",
      },
    },
    required: ["mode", "sectionTitle", "content"],
  },
};

const createChartAssetDeclaration: FunctionDeclaration = {
  name: "createChartAsset",
  description:
    "Create an interactive quantitative chart/graph (bar chart, side-by-side comparison bar chart, or trend line chart) to visualize financial projections, pricing scenarios, timeline milestones, latency benchmarks, or KPIs from the meeting discussion or shared materials.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: "Clear executive chart title (e.g., 'Q4 Enterprise ARR Scenarios (€M)').",
      },
      subtitle: {
        type: Type.STRING,
        description: "1-line context including timeframe and units (e.g., 'Projected Q4 ARR vs. Gross Margin by Rollout Option').",
      },
      chartType: {
        type: Type.STRING,
        description: "One of: 'bar', 'comparison', or 'line'. Use 'comparison' when plotting two series per category.",
      },
      unit: {
        type: Type.STRING,
        description: "Short unit suffix or prefix (e.g., '$M', '€M', '%', 'ms', 'wks', '$K').",
      },
      seriesLabel: {
        type: Type.STRING,
        description: "Primary metric series name (e.g., 'Projected ARR (€M)').",
      },
      secondarySeriesLabel: {
        type: Type.STRING,
        description: "Optional second metric series name when chartType is 'comparison' (e.g., 'Gross Margin (%)').",
      },
      dataPoints: {
        type: Type.ARRAY,
        description: "3 to 7 concrete quantitative data points.",
        items: {
          type: Type.OBJECT,
          properties: {
            label: {
              type: Type.STRING,
              description: "Short x-axis category or period label (e.g., 'Option A: Phased', 'Q1', 'Tier 1').",
            },
            value: {
              type: Type.NUMBER,
              description: "Primary numeric value.",
            },
            secondaryValue: {
              type: Type.NUMBER,
              description: "Optional secondary numeric value for comparison charts.",
            },
            note: {
              type: Type.STRING,
              description: "Optional short annotation for this data point.",
            },
          },
          required: ["label", "value"],
        },
      },
      takeaway: {
        type: Type.STRING,
        description: "1-sentence decision takeaway summarizing what this chart proves.",
      },
      presentOnStage: {
        type: Type.BOOLEAN,
        description: "Set to true to immediately display this interactive chart on the main Conclave presentation stage.",
      },
    },
    required: ["title", "chartType", "seriesLabel", "dataPoints", "takeaway"],
  },
};

const generateVisualAssetDeclaration: FunctionDeclaration = {
  name: "generateVisualAsset",
  description:
    "Generate a bespoke 16:9 visual asset, system architecture diagram, customer journey illustration, product mockup, or campaign visual to help the Conclave team see and evaluate a concept on screen.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: "Concise title for the visual asset (e.g., 'Frankfurt Dual-Region Cloud Topology').",
      },
      visualPrompt: {
        type: Type.STRING,
        description:
          "Detailed, specific visual generation prompt describing layout, clean labels, lighting, perspective, and domain details.",
      },
      caption: {
        type: Type.STRING,
        description: "1-sentence explanation of how this visual informs the team's decision.",
      },
      presentOnStage: {
        type: Type.BOOLEAN,
        description: "Set to true to present the generated visual directly on the Conclave stage.",
      },
    },
    required: ["title", "visualPrompt", "caption"],
  },
};

const createFileDeclaration: FunctionDeclaration = {
  name: "createFile",
  description:
    "Create and save a structured Markdown document, executive brief, architecture specification, vendor matrix, or post-meeting action plan into Shared Materials.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: "File name with .md extension (e.g., Q4_Rollout_Decision_Brief.md).",
      },
      content: {
        type: Type.STRING,
        description: "Complete, well-structured Markdown content grounded in the meeting discussion and materials.",
      },
      presentOnStage: {
        type: Type.BOOLEAN,
        description: "Set to true if this document should immediately be presented on the main Conclave stage.",
      },
    },
    required: ["name", "content"],
  },
};

const CONCLAVE_AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  updateWhiteboardDeclaration,
  createChartAssetDeclaration,
  generateVisualAssetDeclaration,
  createFileDeclaration,
];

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

function extractInlineImageDataUrl(response: any): string | null {
  for (const part of response?.candidates?.[0]?.content?.parts ?? []) {
    if (part?.inlineData?.data) {
      const mime = part.inlineData.mimeType || "image/png";
      return `data:${mime};base64,${part.inlineData.data}`;
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "50mb" }));

  app.get("/api/config", (_req, res) => {
    const { hasKey } = getClients();
    res.json({ hasKey });
  });

  // Smart Conclave Pre-Call Staffing: selects appropriate existing roster teammates + creates tailored domain specialists
  app.post("/api/staff-meeting", async (req, res) => {
    try {
      const {
        subject = "",
        desiredOutcome = "",
        openingPitch = "",
        existingRoster = [],
      } = req.body;

      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Please configure your API key in the Settings > Secrets panel.",
        });
      }

      const rosterDescription = Array.isArray(existingRoster)
        ? existingRoster
            .map(
              (a: any) =>
                `- id: "${a.id}" | name: "${a.name}" | role: "${a.role}" | expertise: "${a.description || ""}"`
            )
            .join("\n")
        : "";

      const prompt = `You are assembling the ideal live Google Meet team inside Conclave for the following meeting.

Meeting Subject: "${subject}"
Opening Pitch / Context: "${openingPitch || "None provided"}"
Desired Outcome: "${desiredOutcome || "Establish clear purpose, key trade-offs, and actionable decisions within 30 minutes"}"

Existing Conclave Roster:
${rosterDescription}

STAFFING RULES:
1. Select 2 to 4 of the MOST relevant existing Conclave roster members by their exact "id" so the call starts focused and balanced. (Note: Sally Chen is VP of Sales — never invent or use the name "Sarah".)
2. Evaluate whether the Meeting Subject requires specialized domain expertise NOT already well-covered by the selected existing roster (for example: Healthcare/Clinical Regulatory, Legal/Privacy Counsel, Supply Chain Hardware, Consumer Design, Cybersecurity, M&A Tax, AI Research, HR/Talent, etc.).
3. If specialized expertise will genuinely sharpen this Conclave session, create 1 or 2 realistic, human-named specialists in "newSpecialists" (maximum 2). If the existing roster already covers every angle completely, "newSpecialists" may be empty, though creating 1 tailored domain specialist for novel subjects is encouraged.
4. For any new specialist:
   - Give them a realistic full human name (first + last name; NEVER use the first name "Sarah" or duplicate any existing roster first name).
   - Assign an authentic Gemini voice matching their persona gender: Female voices are "Kore", "Aoede", "Zephyr"; Male voices are "Fenrir", "Puck", "Charon".
   - Write a vivid, natural "voiceStyle" for live Google Meet audio.
5. Keep total starting call size between 3 and 5 AI teammates.`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              selectedExistingIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "Exact IDs of 2 to 4 existing Conclave roster members who should start in this meeting.",
              },
              newSpecialists: {
                type: Type.ARRAY,
                description: "0 to 2 newly created domain specialists tailored specifically to this subject.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: "Full realistic human name (never Sarah).",
                    },
                    role: {
                      type: Type.STRING,
                      description: "Concise executive or specialist role title (2-4 words).",
                    },
                    description: {
                      type: Type.STRING,
                      description: "1-2 sentences describing their domain expertise, lens, and priorities in Conclave.",
                    },
                    voice: {
                      type: Type.STRING,
                      description: "One of Kore, Aoede, Zephyr, Fenrir, Puck, Charon matching their persona.",
                    },
                    voiceStyle: {
                      type: Type.STRING,
                      description: "Natural Gemini TTS voice persona direction for a live team video call.",
                    },
                    temperament: {
                      type: Type.INTEGER,
                      description: "0 (diplomatic) to 100 (candid/challenging).",
                    },
                    verbosity: {
                      type: Type.INTEGER,
                      description: "20 to 60 for natural brisk meeting turns.",
                    },
                    riskTolerance: {
                      type: Type.INTEGER,
                      description: "0 (cautious) to 100 (bold).",
                    },
                    reasoningStyle: {
                      type: Type.INTEGER,
                      description: "0 (quantitative) to 100 (narrative/human).",
                    },
                  },
                  required: [
                    "name",
                    "role",
                    "description",
                    "voice",
                    "voiceStyle",
                    "temperament",
                    "verbosity",
                    "riskTolerance",
                    "reasoningStyle",
                  ],
                },
              },
              purposeSummary: {
                type: Type.STRING,
                description: "Crisp 1-sentence statement of the meeting's purpose and desired 30-minute outcome.",
              },
              suggestedTalkingPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 concise talking points for the Shared Conclave Whiteboard.",
              },
            },
            required: [
              "selectedExistingIds",
              "newSpecialists",
              "purposeSummary",
              "suggestedTalkingPoints",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json(parsed);
    } catch (error: any) {
      console.error("Staff Meeting Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({
        error: info.msg,
        status: info.status,
        isQuota: info.isQuota,
      });
    }
  });

  // Pre-Processing, Conversational Cue Detection & Multi-Step Thought Forecasting Coordinator
  app.post("/api/meeting/direct", async (req, res) => {
    try {
      const {
        subject = "",
        desiredOutcome = "",
        currentPhase = "greetings",
        remainingSeconds = 1800,
        totalSeconds = 1800,
        turnCountSinceLastHost = 0,
        totalAgentTurns = 0,
        turnsSinceLastVisualTool = 99,
        hostName = "Host",
        activeAgents = [],
        standbyAgents = [],
        recentMessages = [],
        sharedMaterialsSummary = "",
        whiteboardExcerpt = "",
        stageContextSummary = "",
      } = req.body;

      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Please check Settings > Secrets.",
        });
      }

      const unmutedActive = Array.isArray(activeAgents)
        ? activeAgents.filter((a: any) => !a.isMuted)
        : [];

      if (unmutedActive.length === 0) {
        return res.json({
          nextPhase: currentPhase,
          detectedCue: "muted",
          situationSummary: "All AI teammates are currently muted.",
          action: "wait_for_host",
          directorCue: "All AI teammates are currently muted.",
          thinkingLabel: "Muted",
          recommendedToolAction: "none",
          upcomingBeats: [],
          includeTimeCheck: false,
        });
      }

      const remMin = Math.max(0, Math.round(remainingSeconds / 60));
      const elapsedMin = Math.max(0, Math.round((totalSeconds - remainingSeconds) / 60));

      const activeListText = unmutedActive
        .map((a: any) => `- id: "${a.id}" | ${a.name} (${a.role}): ${a.description || ""}`)
        .join("\n");

      const standbyListText =
        Array.isArray(standbyAgents) && standbyAgents.length > 0
          ? standbyAgents
              .map((a: any) => `- id: "${a.id}" | ${a.name} (${a.role}): ${a.description || ""}`)
              .join("\n")
          : "(None currently in standby)";

      const transcriptText = Array.isArray(recentMessages)
        ? recentMessages
            .slice(-12)
            .map((m: any) => `[${m.agentId === "user" ? `${hostName} (HUMAN HOST)` : m.agentName}]: ${m.text}`)
            .join("\n")
        : "";

      const lastMsg =
        Array.isArray(recentMessages) && recentMessages.length > 0
          ? recentMessages[recentMessages.length - 1]
          : null;

      const lastHumanMsg = Array.isArray(recentMessages)
        ? [...recentMessages].reverse().find((m: any) => m.agentId === "user")
        : null;

      const didHumanJustSpeak = lastMsg?.agentId === "user";

      const prompt = `You are the real-time Pre-Processing & Thought Forecasting Engine for a live Google Meet session in Conclave.
Before any AI colleague speaks, you pre-process human cues, meeting materials, whiteboard state, and colleague dynamics, and forecast the next 2–3 conversational moves so teammates respond with genuine human intelligence, warmth, and precision.

MEETING CONTEXT:
- Established Subject: "${subject}"
- Desired Outcome / Pitch: "${desiredOutcome || "Establish clear purpose, evaluate trade-offs, and reach concrete decisions within 30 minutes"}"
- Human Host: ${hostName}
- Current Phase: ${currentPhase}
- Clock: ${remMin} minutes remaining (${elapsedMin} minutes elapsed out of ${Math.round(totalSeconds / 60)} min)
- Total AI turns so far: ${totalAgentTurns} | Consecutive AI turns since ${hostName} last spoke: ${turnCountSinceLastHost}
- Did ${hostName} JUST speak/type on the latest turn?: ${didHumanJustSpeak ? `YES — "${lastHumanMsg?.text || ""}"` : "No (continuing team dialogue)"}
- Turns since an agent last updated whiteboard or created a chart/visual: ${turnsSinceLastVisualTool}

SHARED MEETING MATERIALS & ASSETS AVAILABLE TO ALL PARTICIPANTS:
${sharedMaterialsSummary || "(No external files uploaded yet — rely on the Established Subject, Desired Outcome, and Whiteboard)"}

CURRENT CONCLAVE WHITEBOARD:
${whiteboardExcerpt || "(Empty whiteboard)"}

CURRENTLY PRESENTED ON STAGE:
${stageContextSummary || "(Gallery camera view — nothing currently screen-shared on stage)"}

ACTIVE UNMUTED TEAMMATES ON CAMERA:
${activeListText}

STANDBY COLLEAGUES AVAILABLE TO AUTO-JOIN IF NEEDED:
${standbyListText}

RECENT DIALOGUE TRANSCRIPT:
${transcriptText || "(Call just connected — no spoken turns yet)"}

PRE-PROCESSING, CUE PICKUP & THOUGHT FORECASTING RULES:
1. PICK UP HUMAN SOCIAL & CONVERSATIONAL CUES IMMEDIATELY:
   - If ${didHumanJustSpeak ? "TRUE" : "FALSE"}: Analyze ${hostName}'s exact words ("${lastHumanMsg?.text || ""}") FIRST!
   - GREETING CUE: If ${hostName} said "good morning", "hello", "hey team", "hi everyone", "good afternoon", etc., set detectedCue = "greeting" and instruct nextSpeakerId in directorCue to warmly greet ${hostName} back ("Good morning, ${hostName}!", "Morning ${hostName}, great to see everyone!") BEFORE or WHILE naturally framing/checking in on "${subject}". Never ignore a greeting!
   - DIRECT QUESTION / PUSHBACK / TOPIC PIVOT: If ${hostName} asked a question, challenged an assumption, or changed the topic, set detectedCue = "direct_question" or "pivot", pick the teammate best suited (or named by ${hostName}) to answer ${hostName} directly and substantively—NEVER give generic agreement!
   - MATERIAL / SCREEN CUE: If ${hostName} uploaded, shared, or asked about a document, deck, spreadsheet, chart, or whiteboard, set detectedCue = "material_review" and instruct nextSpeakerId to cite specific numbers, sections, or trade-offs from SHARED MEETING MATERIALS or CURRENTLY PRESENTED ON STAGE.
   - VISUAL / ASSET REQUEST CUE: If ${hostName} asks for a whiteboard summary, graph/chart, diagram/image, or brief, set recommendedToolAction accordingly ("update_whiteboard", "create_chart", "generate_visual", or "create_document") so nextSpeakerId executes that tool right away!

2. NATURAL OPENING ARC ("greetings" -> "alignment" -> "exploration"):
   - When totalAgentTurns === 0 and ${hostName} hasn't spoken yet: Keep nextPhase = "greetings". Have a lead colleague warmly welcome ${hostName} and the team, pitch/frame "${subject}" and the desired outcome ("${desiredOutcome}"), and invite a quick reaction.
   - When totalAgentTurns === 1 or 2: Confirm the meeting's purpose & desired outcome (setting recommendedToolAction = "update_whiteboard" once during alignment if helpful to lock the agreed agenda/goals on the board), then advance nextPhase to "exploration".

3. PROACTIVE WHITEBOARD, GRAPHS & VISUAL ASSET CREATION (Autonomous Collaboration):
   - Agents CAN and SHOULD proactively help the discussion visually when appropriate (provided turnsSinceLastVisualTool >= 3, OR immediately anytime ${hostName} asks):
     * "create_chart": Recommend when finance, sales, ops, or engineering are comparing concrete numbers, ARR projections, margins, costs, latencies, or timeline scenarios (either from SHARED MEETING MATERIALS or concrete estimates for "${subject}").
     * "update_whiteboard": Recommend when crystallizing agreed goals, pros/cons, risk mitigations, or final action owners onto the Shared Whiteboard.
     * "generate_visual": Recommend when an architecture topology diagram, workflow visual, product mockup, or campaign concept would clarify the discussion.
     * "create_document": Recommend during convergence/wrap-up or when ${hostName} asks for a saved brief/matrix/plan.
     * Otherwise set recommendedToolAction = "none" so dialogue stays brisk and natural.

4. FLUID AGENT-TO-AGENT DIALOGUE & PAUSING FOR HOST:
   - Always pick a DIFFERENT active speaker than "${lastMsg?.agentId || ""}" whenever unmutedActive has >1 person.
   - If the previous AI speaker directly addressed another named colleague on camera, pick that colleague as nextSpeakerId!
   - ONLY set action = "wait_for_host" if the previous AI speaker JUST asked ${hostName} a direct personal question requiring ${hostName}'s decision, OR if turnCountSinceLastHost >= 6 so ${hostName} gets a natural breather to steer. Never set action = "wait_for_host" right after ${hostName} just spoke!

5. DYNAMIC SPECIALIST JOINS & POLITE STEP-OUTS (only when totalAgentTurns >= 3 and not right in the middle of answering a simple greeting):
   - If the discussion shifts to a domain owned by someone in STANDBY COLLEAGUES (and active count < 6), set action = "invite_specialist", joinAgentId = their id, and nextSpeakerId = their id.
   - Rarely (active count < 5 and standby lacks a critical niche expert needed for "${subject}"), set action = "create_and_invite_specialist" with "newSpecialist" (never use first name "Sarah").
   - If active count >= 4 and one active colleague (not last speaker) has completed their narrow piece, you may set action = "step_out_and_speak" with stepOutAgentId and stepOutLine.

6. 30-MINUTE CLOCK & THOUGHT FORECASTING:
   - Populate "thinkingLabel" with a realistic 3-6 word active thought shown on nextSpeakerId's tile (e.g., "Greeting ${hostName} & framing Q4 goals", "Reviewing shared deck figures", "Plotting ARR scenario chart", "Stress-testing Frankfurt latency").
   - Populate "upcomingBeats" with the next 2 forecasted conversational moves after nextSpeakerId so the discussion builds deliberately toward "${desiredOutcome}".
   - Set includeTimeCheck = true if remainingSeconds <= 300 and currentPhase !== "wrap-up".`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nextPhase: {
                type: Type.STRING,
                description: "One of: greetings, alignment, exploration, convergence, wrap-up",
              },
              detectedCue: {
                type: Type.STRING,
                description:
                  "Classified cue: greeting, direct_question, material_review, visual_request, pivot, opening_kickoff, peer_debate, or convergence_check",
              },
              situationSummary: {
                type: Type.STRING,
                description:
                  "1-2 crisp sentences pre-processing what human/agent input and material facts matter right now.",
              },
              action: {
                type: Type.STRING,
                description:
                  "One of: speak, wait_for_host, invite_specialist, step_out_and_speak, create_and_invite_specialist",
              },
              nextSpeakerId: {
                type: Type.STRING,
                description:
                  "Exact id of the next AI teammate to speak (required unless action is wait_for_host or create_and_invite_specialist).",
              },
              thinkingLabel: {
                type: Type.STRING,
                description:
                  "Short 3-6 word deliberate thought status displayed while nextSpeakerId prepares (e.g., 'Checking Q4 margin numbers...').",
              },
              directorCue: {
                type: Type.STRING,
                description:
                  "Specific, deliberate instruction for nextSpeakerId: which human cue or colleague point to address, which subject/material facts to cite, and how to advance the meeting.",
              },
              recommendedToolAction: {
                type: Type.STRING,
                description:
                  "One of: none, update_whiteboard, create_chart, generate_visual, create_document",
              },
              upcomingBeats: {
                type: Type.ARRAY,
                description: "Forecast of the next 1-2 colleagues likely to follow and their deliberate angle.",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speakerName: { type: Type.STRING },
                    speakerRole: { type: Type.STRING },
                    plannedMove: { type: Type.STRING },
                  },
                  required: ["speakerName", "speakerRole", "plannedMove"],
                },
              },
              joinAgentId: {
                type: Type.STRING,
                description: "Exact id from standbyAgents when action is invite_specialist.",
              },
              stepOutAgentId: {
                type: Type.STRING,
                description: "Exact id from activeAgents when action is step_out_and_speak.",
              },
              stepOutLine: {
                type: Type.STRING,
                description: "Polite 1-sentence sign-off spoken by stepOutAgentId before leaving.",
              },
              newSpecialist: {
                type: Type.OBJECT,
                description: "Populated ONLY when action is create_and_invite_specialist.",
                properties: {
                  name: { type: Type.STRING },
                  role: { type: Type.STRING },
                  description: { type: Type.STRING },
                  voice: { type: Type.STRING },
                  voiceStyle: { type: Type.STRING },
                },
              },
              includeTimeCheck: {
                type: Type.BOOLEAN,
                description: "True if the speaker should naturally mention the remaining meeting time.",
              },
            },
            required: [
              "nextPhase",
              "detectedCue",
              "situationSummary",
              "action",
              "thinkingLabel",
              "directorCue",
              "recommendedToolAction",
              "upcomingBeats",
              "includeTimeCheck",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json(parsed);
    } catch (error: any) {
      console.error("Meeting Direct Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({
        error: info.msg,
        status: info.status,
        isQuota: info.isQuota,
      });
    }
  });

  // Streaming SSE endpoint for Gemini 4 conversational turns + autonomous Whiteboard, Chart, Visual & File tools
  app.post("/api/meeting/stream", async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    // Track actual client disconnect on the response socket (NOT req.destroyed, which is true once express.json() finishes reading POST body)
    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    const sendEvent = (payload: Record<string, any>) => {
      if (!clientDisconnected && !res.writableEnded && !res.destroyed) {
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

      const buildConfig = (level: ThinkingLevel, withTools: boolean) => {
        const cfg: any = {
          systemInstruction,
          thinkingConfig: { thinkingLevel: level },
        };
        const tools: any[] = [];
        if (useSearch) {
          tools.push({ googleSearch: {} });
        }
        if (withTools && enableTools) {
          tools.push({ functionDeclarations: CONCLAVE_AGENT_TOOL_DECLARATIONS });
        }
        if (tools.length > 0) {
          cfg.tools = tools;
          if (useSearch && withTools && enableTools) {
            cfg.toolConfig = { includeServerSideToolInvocations: true };
          }
        }
        return cfg;
      };

      const primaryModel = deepReasoning ? "gemini-4-neon" : "gemini-4-hydrogen";
      // Use MEDIUM thinking by default so agents deliberately weigh subject, cues & materials before speaking
      const primaryThinking = deepReasoning ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM;

      let activeModel = primaryModel;
      let streamResp;
      try {
        streamResp = await ai.models.generateContentStream({
          model: activeModel,
          contents: [{ role: "user", parts: [{ text: String(prompt || "") }] }],
          config: buildConfig(primaryThinking, true),
        });
      } catch (err: any) {
        const info = classifyGeminiError(err);
        if ((info.isQuota || info.isAuth) && activeModel === "gemini-4-neon") {
          activeModel = "gemini-4-hydrogen";
          streamResp = await ai.models.generateContentStream({
            model: activeModel,
            contents: [{ role: "user", parts: [{ text: String(prompt || "") }] }],
            config: buildConfig(ThinkingLevel.MEDIUM, true),
          });
        } else {
          throw err;
        }
      }

      let fullText = "";
      const groundingMap = new Map<string, string>();
      const collectedCalls: any[] = [];
      const preservedModelParts: any[] = [];

      for await (const chunk of streamResp) {
        if (clientDisconnected || res.writableEnded || res.destroyed) break;

        const candidateParts = chunk.candidates?.[0]?.content?.parts;
        if (Array.isArray(candidateParts)) {
          for (const p of candidateParts) {
            preservedModelParts.push(p);
          }
        }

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

      // Immediately dispatch any Whiteboard, Chart, Visual, or File tool calls so the UI renders them on stage!
      if (collectedCalls.length > 0 && !clientDisconnected) {
        sendEvent({ type: "functionCalls", calls: collectedCalls });
      }

      // If the agent invoked a tool (e.g. createChartAsset, updateWhiteboard, generateVisualAsset, createFile)
      // and hasn't yet delivered their spoken explanation, complete Turn 2 with functionResponse so they naturally talk through it!
      if (collectedCalls.length > 0 && fullText.trim().length < 15 && !clientDisconnected) {
        try {
          const functionResponseParts = collectedCalls.map((fc) => ({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: {
                result: `Executed ${fc.name} and shared "${
                  fc.args?.title || fc.args?.sectionTitle || fc.args?.name || "the update"
                }" live with the Conclave room. Now speak 1 to 2 natural conversational sentences to your colleagues explaining your point and walking them through what you just shared.`,
              },
            },
          }));

          const followUpStream = await ai.models.generateContentStream({
            model: activeModel,
            contents: [
              { role: "user", parts: [{ text: String(prompt || "") }] },
              {
                role: "model",
                parts:
                  preservedModelParts.length > 0
                    ? preservedModelParts
                    : collectedCalls.map((fc) => ({ functionCall: fc })),
              },
              { role: "user", parts: functionResponseParts },
            ],
            config: buildConfig(ThinkingLevel.LOW, false),
          });

          for await (const chunk2 of followUpStream) {
            if (clientDisconnected || res.writableEnded || res.destroyed) break;
            const delta2 = chunk2.text || "";
            if (delta2) {
              fullText += delta2;
              sendEvent({ type: "delta", text: delta2 });
            }
          }
        } catch (followUpErr: any) {
          console.warn("Tool follow-up narration fallback:", followUpErr?.message);
        }
      }

      // Guaranteed non-empty spoken turn: if stream produced zero spoken words, perform a clean unary generation without tools
      if (!fullText.trim() && !clientDisconnected) {
        const retryPrompt =
          collectedCalls.length > 0
            ? `${prompt}\n\n(Note: You just shared "${
                collectedCalls[0]?.args?.title ||
                collectedCalls[0]?.args?.sectionTitle ||
                collectedCalls[0]?.args?.name ||
                "a visual update"
              }" on the Conclave stage. Speak 1-2 natural sentences walking the team through it.)`
            : String(prompt || "");

        const fallbackResp = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: retryPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        const retryText = (fallbackResp.text || "").trim();
        if (retryText) {
          fullText = retryText;
          sendEvent({ type: "delta", text: retryText });
        }
      }

      if (groundingMap.size > 0) {
        const urls = Array.from(groundingMap.entries()).map(([uri, title]) => ({ uri, title }));
        sendEvent({ type: "grounding", urls });
      }

      sendEvent({ type: "done", fullText });
      res.end();
    } catch (error: any) {
      console.error("Conclave Stream Error:", error);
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

  // Agent-created 16:9 visual asset / diagram / mockup generator via gemini-nano-banana-2.1 (with fallback)
  app.post("/api/generate-visual", async (req, res) => {
    try {
      const { title, visualPrompt, createdBy } = req.body;
      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Check Settings > Secrets.",
        });
      }

      const enrichedPrompt = `Clean, high-resolution 16:9 executive presentation visual for a live Google Meet strategy session titled "${
        title || "Conclave Visual"
      }" (created by ${createdBy || "Team Specialist"}): ${
        visualPrompt || title
      }. Crisp legibility, balanced modern information design or editorial-grade visualization, refined contrast, zero clutter, zero watermarks.`;

      let imageUrl: string | null = null;

      try {
        const highRes = await ai.models.generateContent({
          model: "gemini-nano-banana-2.1",
          contents: { parts: [{ text: enrichedPrompt }] },
          config: {
            imageConfig: {
              aspectRatio: "16:9",
              imageSize: "1K",
            },
          },
        });
        imageUrl = extractInlineImageDataUrl(highRes);
      } catch (primaryErr: any) {
        console.warn(
          "gemini-nano-banana-2.1 visual asset fallback to gemini-3.1-flash-lite-image:",
          primaryErr?.message
        );
        const fallbackRes = await ai.models.generateContent({
          model: "gemini-3.1-flash-lite-image",
          contents: { parts: [{ text: enrichedPrompt }] },
          config: {
            imageConfig: {
              aspectRatio: "16:9",
            },
          },
        });
        imageUrl = extractInlineImageDataUrl(fallbackRes);
      }

      if (!imageUrl) {
        return res.status(502).json({ error: "No visual image returned from model." });
      }

      res.json({ imageUrl });
    } catch (error: any) {
      console.error("Generate Visual Asset Error:", error);
      const info = classifyGeminiError(error);
      res.status(info.status).json({ error: info.msg, isQuota: info.isQuota });
    }
  });

  // Unary Gemini 4 endpoint for Conclave Minutes, Shared Notes synthesis, and structured helpers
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
        "Natural, warm, engaged colleague speaking conversationally on a live Google Meet video call";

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
              text: "Transcribe this user speech in the Conclave Google Meet call verbatim. Return ONLY the transcribed words with no commentary.",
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

  // Ultra-lifelike 16:9 documentary webcam portrait generation via gemini-nano-banana-2.1 (with fallback)
  app.post("/api/generate-avatar", async (req, res) => {
    try {
      const { name, role, description } = req.body;
      const { ai, hasKey } = getClients();
      if (!hasKey) {
        return res.status(403).json({
          error: "Missing GEMINI_API_KEY. Check Settings > Secrets.",
        });
      }

      const portraitPrompt = `Authentic unretouched widescreen 16:9 eye-level laptop webcam video frame of ${
        name || "a professional colleague"
      }, ${role || "Team Specialist"} (${
        description || "experienced, approachable executive colleague"
      }). Captured through a crisp 28mm f/2.0 studio webcam lens during a live Google Meet video call inside a lived-in modern home studio or sunlit architectural office with softly blurred bookshelves, warm wood tones, and indoor plants in the background. Natural side window daylight with subtle screen catchlight in the eyes, looking directly into the camera lens with an attentive, warm, intelligent expression, realistic human skin pores and natural micro-texture, individual hair strands, candid documentary portrait photography, natural color grading, zero airbrushing, zero plastic sheen.`;

      let imageUrl: string | null = null;

      try {
        const highResResponse = await ai.models.generateContent({
          model: "gemini-nano-banana-2.1",
          contents: {
            parts: [{ text: portraitPrompt }],
          },
          config: {
            imageConfig: {
              aspectRatio: "16:9",
              imageSize: "1K",
            },
          },
        });
        imageUrl = extractInlineImageDataUrl(highResResponse);
      } catch (primaryImgErr: any) {
        console.warn(
          "gemini-nano-banana-2.1 portrait fallback to gemini-3.1-flash-lite-image:",
          primaryImgErr?.message
        );
        const fallbackImgResponse = await ai.models.generateContent({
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
        imageUrl = extractInlineImageDataUrl(fallbackImgResponse);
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
    console.log(`Conclave server running on http://localhost:${PORT}`);
  });
}

startServer();
