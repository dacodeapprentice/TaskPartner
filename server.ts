import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: "10mb" }));

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function mapWeatherCode(code: number): { label: string; condition: "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow" | "storm"; advice: string } {
  if (code === 0) {
    return {
      label: "Clear sky",
      condition: "clear",
      advice: "Bright and clear — ideal for outdoor errands or a walk.",
    };
  }
  if (code >= 1 && code <= 3) {
    return {
      label: code === 1 ? "Mostly clear" : code === 2 ? "Partly cloudy" : "Overcast",
      condition: code === 3 ? "cloudy" : "partly-cloudy",
      advice: "Mild visibility — comfortable for travel and errands.",
    };
  }
  if (code === 45 || code === 48) {
    return {
      label: "Foggy",
      condition: "cloudy",
      advice: "Reduced visibility — allow extra travel time this morning.",
    };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      label: code >= 63 ? "Rainy" : "Light rain",
      condition: "rain",
      advice: "Bring an umbrella or schedule outdoor chores for another day.",
    };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
    return {
      label: "Snow",
      condition: "snow",
      advice: "Cold and snowy — dress warmly and plan indoor focus blocks.",
    };
  }
  if (code >= 95) {
    return {
      label: "Thunderstorm",
      condition: "storm",
      advice: "Storms expected — stay indoors and keep essential devices charged.",
    };
  }
  return {
    label: "Fair",
    condition: "partly-cloudy",
    advice: "Steady conditions for your daily schedule.",
  };
}

app.get("/api/weather", async (req, res) => {
  try {
    const cityQuery = typeof req.query.city === "string" ? req.query.city.trim() : "";
    let lat = typeof req.query.lat === "string" ? Number(req.query.lat) : NaN;
    let lon = typeof req.query.lon === "string" ? Number(req.query.lon) : NaN;
    let resolvedCity = typeof req.query.label === "string" && req.query.label.trim() ? req.query.label.trim() : "";

    if (cityQuery) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`;
      const geoResp = await fetch(geoUrl);
      if (!geoResp.ok) {
        res.status(502).json({ error: "Weather location lookup failed." });
        return;
      }
      const geoJson = await geoResp.json() as {
        results?: Array<{ name: string; country?: string; admin1?: string; latitude: number; longitude: number }>;
      };
      const first = geoJson.results?.[0];
      if (!first) {
        res.status(404).json({ error: `Could not find a location named "${cityQuery}".` });
        return;
      }
      lat = first.latitude;
      lon = first.longitude;
      resolvedCity = [first.name, first.admin1 || first.country].filter(Boolean).join(", ");
    }

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      lat = 37.7749;
      lon = -122.4194;
      resolvedCity = resolvedCity || "San Francisco, CA";
    }

    if (!resolvedCity) {
      resolvedCity = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    }

    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=auto&forecast_days=7`;

    const weatherResp = await fetch(forecastUrl);
    if (!weatherResp.ok) {
      res.status(502).json({ error: "Unable to load live weather forecast right now." });
      return;
    }

    const data = await weatherResp.json() as {
      timezone?: string;
      current?: {
        temperature_2m: number;
        apparent_temperature: number;
        weather_code: number;
        wind_speed_10m: number;
      };
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_probability_max: number[];
      };
    };

    const currentInfo = mapWeatherCode(data.current?.weather_code ?? 0);
    const days = (data.daily?.time ?? []).map((date, idx) => {
      const code = data.daily?.weather_code?.[idx] ?? 0;
      const mapped = mapWeatherCode(code);
      return {
        date,
        tempMaxC: Math.round(data.daily?.temperature_2m_max?.[idx] ?? 20),
        tempMinC: Math.round(data.daily?.temperature_2m_min?.[idx] ?? 12),
        precipChance: Math.round(data.daily?.precipitation_probability_max?.[idx] ?? 0),
        label: mapped.label,
        condition: mapped.condition,
        advice: mapped.advice,
      };
    });

    res.json({
      location: resolvedCity,
      latitude: lat,
      longitude: lon,
      timezone: data.timezone || "auto",
      current: {
        tempC: Math.round(data.current?.temperature_2m ?? 18),
        feelsLikeC: Math.round(data.current?.apparent_temperature ?? 18),
        windKmh: Math.round(data.current?.wind_speed_10m ?? 8),
        label: currentInfo.label,
        condition: currentInfo.condition,
        advice: currentInfo.advice,
      },
      days,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch weather.";
    res.status(500).json({ error: message });
  }
});

app.post("/api/parse-voice-task", async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "Voice assistant requires GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const body = req.body as {
      transcript?: string;
      localDate?: string;
      localTime?: string;
      existingTasks?: Array<{ id: string; title: string; date: string; completed: boolean }>;
      defaultReminderChannel?: string;
    };

    const transcript = (body.transcript || "").trim();
    if (!transcript) {
      res.status(400).json({ error: "Please provide a spoken or typed command." });
      return;
    }

    const todayStr = body.localDate || new Date().toISOString().slice(0, 10);
    const nowTime = body.localTime || "09:00";
    const defaultChannel = body.defaultReminderChannel || "browser";
    const taskListSummary = (body.existingTasks || [])
      .slice(0, 25)
      .map((t) => `- [${t.completed ? "done" : "open"}] "${t.title}" (${t.date})`)
      .join("\n");

    const prompt = `Current local date: ${todayStr}
Current local time: ${nowTime}
Default reminder channel: ${defaultChannel}

Existing tasks:
${taskListSummary || "(none yet)"}

User command:
"${transcript}"

Interpret this natural voice or typed command for a universal daily task planner.
Rules:
1. If the user wants to add a task or reminder (e.g. "Remind me to call Sarah tomorrow at 3pm urgent", "Take heart pill at 8am", "Deploy API v2 Friday morning"), set action="add_task" and fill task fields cleanly.
   - Resolve relative dates like "today", "tomorrow", "Friday", "next Monday" to exact YYYY-MM-DD based on ${todayStr}. If no date is mentioned, use ${todayStr}.
   - Resolve time to 24-hour HH:MM (e.g. "09:00", "15:30"). If no time is mentioned, leave time as empty string "".
   - Priority: "urgent" (red - health, bills, critical deadlines, emergencies, words like urgent/asap/important/critical), "important" (amber - appointments, calls, work/family commitments), or "routine" (green - everyday errands, habits, flexible chores).
   - reminderChannel: "email" if they mention email/mail, "sms" if they mention text/phone/sms/message, "both" if both, "browser" if they say remind me/alert without channel, or "none" if no reminder needed (or default to "${defaultChannel}" if they say "remind me").
   - reminderOffsetMinutes: integer (0, 15, 30, or 60). Default 15 when reminderChannel is not "none".
2. If the user wants to mark an existing task complete/done (e.g. "Check off morning walk", "I finished taking my pills"), set action="complete_task" and set targetTaskQuery to the closest phrase matching the task title.
3. If the user wants to open a section (e.g. "Open calendar", "Print my list", "Go to reminders", "Show today"), set action="navigate" and navigationTarget to "today" | "calendar" | "print" | "reminders".
4. If the user wants to view a specific day without adding a task (e.g. "Show me tomorrow", "Look at Saturday"), set action="select_date" and targetDate to YYYY-MM-DD.
5. Keep spokenReply warm, ultra-clear, and under 18 words so it works great both visually and read aloud.`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            action: {
              type: Type.STRING,
              description: "One of: add_task, complete_task, navigate, select_date",
            },
            taskTitle: {
              type: Type.STRING,
              description: "Clean plain-language task title when action is add_task",
            },
            taskDate: {
              type: Type.STRING,
              description: "YYYY-MM-DD date",
            },
            taskTime: {
              type: Type.STRING,
              description: "24h HH:MM time or empty string",
            },
            priority: {
              type: Type.STRING,
              description: "One of: urgent, important, routine",
            },
            reminderChannel: {
              type: Type.STRING,
              description: "One of: none, browser, email, sms, both",
            },
            reminderOffsetMinutes: {
              type: Type.INTEGER,
              description: "0, 15, 30, or 60",
            },
            targetTaskQuery: {
              type: Type.STRING,
              description: "Task query to check off when action is complete_task",
            },
            navigationTarget: {
              type: Type.STRING,
              description: "One of: today, calendar, print, reminders",
            },
            targetDate: {
              type: Type.STRING,
              description: "YYYY-MM-DD date when action is select_date",
            },
            spokenReply: {
              type: Type.STRING,
              description: "Short plain-language confirmation",
            },
          },
          required: ["action", "spokenReply"],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      res.status(502).json({ error: "Empty response from voice parser." });
      return;
    }

    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to process voice command.";
    res.status(500).json({ error: message });
  }
});

app.post("/api/transcribe-audio", async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "Audio transcription requires GEMINI_API_KEY in Settings > Secrets.",
      });
      return;
    }

    const body = req.body as {
      audioBase64?: string;
      mimeType?: string;
    };

    const data = (body.audioBase64 || "").trim();
    if (!data) {
      res.status(400).json({ error: "No recorded audio was provided." });
      return;
    }

    const rawMime = (body.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";

    const response = await ai.models.generateContent({
      model: "gemini-3.5-transcribe",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: rawMime,
              data,
            },
          },
          { text: "Transcribe this spoken task cleanly into plain text without extra commentary." },
        ],
      },
    });

    res.json({ text: (response.text || "").trim() });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to transcribe recorded audio.";
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Daybook server running at http://localhost:${PORT}`);
  });
}

startServer();
