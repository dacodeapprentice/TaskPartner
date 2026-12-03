import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT || 3000);

type WeatherCondition = "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow" | "storm";

function mapWmoWeatherCode(code: number): { condition: WeatherCondition; label: string } {
  if (code === 0) return { condition: "clear", label: "Clear sky" };
  if (code === 1 || code === 2) return { condition: "partly-cloudy", label: "Partly cloudy" };
  if (code === 3) return { condition: "cloudy", label: "Overcast" };
  if (code === 45 || code === 48) return { condition: "cloudy", label: "Foggy" };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
    return { condition: "rain", label: code >= 63 || code >= 81 ? "Rain" : "Light rain" };
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    return { condition: "snow", label: "Snow" };
  }
  if ([95, 96, 99].includes(code)) {
    return { condition: "storm", label: "Thunderstorm" };
  }
  return { condition: "partly-cloudy", label: "Fair" };
}

interface GeoResult {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
}

app.get("/api/weather", async (req, res) => {
  try {
    const city = String(req.query.city || "").trim();
    const countryCode = String(req.query.country || "").trim().toUpperCase();

    if (!city) {
      res.status(400).json({ error: "Please select a city to check the weather." });
      return;
    }

    const geoUrl =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}` +
      `&count=10&language=en&format=json`;

    const geoResp = await fetch(geoUrl, { headers: { Accept: "application/json" } });
    if (!geoResp.ok) {
      res.status(502).json({ error: "Unable to search city coordinates online." });
      return;
    }

    const geoJson = (await geoResp.json()) as { results?: GeoResult[] };
    const results = geoJson.results ?? [];
    if (results.length === 0) {
      res.status(404).json({ error: `No weather location found for "${city}".` });
      return;
    }

    const matched =
      (countryCode
        ? results.find((r) => (r.country_code || "").toUpperCase() === countryCode)
        : undefined) ?? results[0];

    const weatherUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(matched.latitude))}` +
      `&longitude=${encodeURIComponent(String(matched.longitude))}` +
      `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
      `&timezone=auto&forecast_days=16`;

    const weatherResp = await fetch(weatherUrl, { headers: { Accept: "application/json" } });
    if (!weatherResp.ok) {
      res.status(502).json({ error: "Unable to fetch forecast from Open-Meteo." });
      return;
    }

    const raw = (await weatherResp.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
      };
    };

    const currentCode = Number(raw.current?.weather_code ?? 1);
    const currentMapped = mapWmoWeatherCode(currentCode);

    const times = raw.daily?.time ?? [];
    const codes = raw.daily?.weather_code ?? [];
    const maxs = raw.daily?.temperature_2m_max ?? [];
    const mins = raw.daily?.temperature_2m_min ?? [];

    const days = times.map((date, idx) => {
      const mapped = mapWmoWeatherCode(Number(codes[idx] ?? currentCode));
      return {
        date,
        condition: mapped.condition,
        label: mapped.label,
        tempMaxC: Number(maxs[idx] ?? raw.current?.temperature_2m ?? 0),
        tempMinC: Number(mins[idx] ?? raw.current?.temperature_2m ?? 0),
      };
    });

    const locationLabel = matched.country
      ? `${matched.name}, ${matched.country}`
      : matched.name;

    res.json({
      location: locationLabel,
      source: "Open-Meteo",
      current: {
        tempC: Number(raw.current?.temperature_2m ?? 0),
        apparentC: Number(raw.current?.apparent_temperature ?? raw.current?.temperature_2m ?? 0),
        windKmh: Math.round(Number(raw.current?.wind_speed_10m ?? 0)),
        condition: currentMapped.condition,
        label: currentMapped.label,
      },
      days,
    });
  } catch {
    res.status(500).json({ error: "Failed to load weather data." });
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
