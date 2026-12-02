import React, { useEffect, useState } from "react";
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  MapPin,
  RefreshCw,
  Sun,
} from "lucide-react";
import { WeatherData, WeatherDay } from "../types";
import { formatHumanDate, formatTemp, toLocalDateString } from "../utils/storage";

interface WatchWeatherBarProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  weather: WeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: (cityOverride?: string) => void;
  use24Hour: boolean;
  onToggle24Hour: () => void;
  tempUnit: "F" | "C";
  onToggleTempUnit: () => void;
  isLarge: boolean;
}

export function WeatherConditionIcon({
  condition,
  className = "w-5 h-5",
}: {
  condition: WeatherDay["condition"];
  className?: string;
}) {
  switch (condition) {
    case "clear":
      return <Sun className={`${className} text-amber-500`} aria-hidden="true" />;
    case "partly-cloudy":
      return <CloudSun className={`${className} text-amber-500`} aria-hidden="true" />;
    case "cloudy":
      return <Cloud className={`${className} text-slate-500 dark:text-slate-400`} aria-hidden="true" />;
    case "rain":
      return <CloudRain className={`${className} text-blue-600 dark:text-blue-400`} aria-hidden="true" />;
    case "snow":
      return <CloudSnow className={`${className} text-sky-500`} aria-hidden="true" />;
    case "storm":
      return <CloudLightning className={`${className} text-indigo-600 dark:text-indigo-400`} aria-hidden="true" />;
  }
}

export const WatchWeatherBar: React.FC<WatchWeatherBarProps> = ({
  selectedDate,
  onSelectDate,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  use24Hour,
  onToggle24Hour,
  tempUnit,
  onToggleTempUnit,
  isLarge,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState(weather?.location || "");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (weather?.location && !editingCity) {
      setCityInput(weather.location);
    }
  }, [weather?.location, editingCity]);

  const hours = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const secondAngle = seconds * 6;
  const minuteAngle = minutes * 6 + seconds * 0.1;
  const hourAngle = (hours % 12) * 30 + minutes * 0.5;

  const formattedClock = use24Hour
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;

  const dayOfWeek = now.toLocaleDateString(undefined, { weekday: "long" });
  const fullTodayDate = now.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const periodGreeting =
    hours < 12 ? "Morning" : hours < 17 ? "Afternoon" : "Evening";

  const todayStr = toLocalDateString(now);
  const selectedDayWeather = weather?.days.find((d) => d.date === selectedDate);
  const forecastSlice = weather?.days.slice(0, 5) ?? [];

  const handleCitySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (cityInput.trim()) {
      onRefreshWeather(cityInput.trim());
    }
    setEditingCity(false);
  };

  return (
    <section
      aria-label="Live Watch and Weather Forecast"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 md:p-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Live Analog + Digital Watch */}
        <div className="lg:col-span-5 flex items-center gap-5 lg:border-r lg:border-slate-200 dark:lg:border-slate-800 lg:pr-6">
          <div
            className="shrink-0 w-20 h-20 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
            aria-hidden="true"
          >
            <svg viewBox="0 0 100 100" className="w-16 h-16">
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-slate-300 dark:text-slate-700"
              />
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                <line
                  key={deg}
                  x1="50"
                  y1="9"
                  x2="50"
                  y2={deg % 90 === 0 ? "15" : "12"}
                  stroke="currentColor"
                  strokeWidth={deg % 90 === 0 ? "2.4" : "1.2"}
                  className="text-slate-400 dark:text-slate-600"
                  transform={`rotate(${deg} 50 50)`}
                />
              ))}
              {/* Hour hand */}
              <line
                x1="50"
                y1="50"
                x2="50"
                y2="27"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                className="text-slate-900 dark:text-slate-100"
                transform={`rotate(${hourAngle} 50 50)`}
              />
              {/* Minute hand */}
              <line
                x1="50"
                y1="50"
                x2="50"
                y2="18"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                className="text-slate-700 dark:text-slate-300"
                transform={`rotate(${minuteAngle} 50 50)`}
              />
              {/* Second hand */}
              <line
                x1="50"
                y1="56"
                x2="50"
                y2="15"
                stroke="#1D4ED8"
                strokeWidth="1.4"
                strokeLinecap="round"
                transform={`rotate(${secondAngle} 50 50)`}
              />
              <circle cx="50" cy="50" r="3" fill="#1D4ED8" />
            </svg>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {dayOfWeek} · {periodGreeting}
              </span>
              <button
                type="button"
                onClick={onToggle24Hour}
                className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline focus-visible:outline-2 focus-visible:outline-blue-600 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0"
                title="Switch between 12-hour and 24-hour watch"
              >
                {use24Hour ? "24h" : "12h"}
              </button>
            </div>
            <div
              className={`font-mono font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums mt-0.5 ${
                isLarge ? "text-3xl md:text-4xl" : "text-2xl md:text-3xl"
              }`}
            >
              {formattedClock}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 truncate">
              {fullTodayDate}
            </p>
          </div>
        </div>

        {/* Right: Weather & 5-Day Planning Strip */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0">
                {weather ? (
                  <WeatherConditionIcon
                    condition={selectedDayWeather?.condition ?? weather.current.condition}
                    className="w-6 h-6"
                  />
                ) : (
                  <Sun className="w-6 h-6 text-slate-400" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0">
                {weatherLoading && !weather ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Loading local weather forecast...
                  </p>
                ) : weatherError && !weather ? (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {weatherError}
                  </p>
                ) : weather ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {selectedDate === todayStr
                          ? formatTemp(weather.current.tempC, tempUnit)
                          : selectedDayWeather
                          ? `${formatTemp(selectedDayWeather.tempMaxC, tempUnit)} / ${formatTemp(selectedDayWeather.tempMinC, tempUnit)}`
                          : formatTemp(weather.current.tempC, tempUnit)}
                      </span>
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        {selectedDayWeather?.label ?? weather.current.label}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {formatHumanDate(selectedDate, todayStr)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                      {selectedDayWeather?.advice ?? weather.current.advice}
                    </p>
                  </>
                ) : null}
              </div>
            </div>

            {/* City & Unit controls */}
            <div className="flex items-center gap-2 shrink-0">
              {editingCity ? (
                <form onSubmit={handleCitySubmit} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={cityInput}
                    onChange={(e) => setCityInput(e.target.value)}
                    placeholder="Enter city..."
                    aria-label="City name for weather"
                    className="w-36 px-2.5 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Set
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingCity(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="max-w-[130px] truncate">{weather?.location || "Set city"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleTempUnit}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                aria-label="Toggle Fahrenheit or Celsius"
              >
                °{tempUnit}
              </button>

              <button
                type="button"
                onClick={() => onRefreshWeather()}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg transition-colors shrink-0"
                aria-label="Refresh weather"
                title="Refresh weather"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* 5-day click-to-plan weather strip */}
          {forecastSlice.length > 0 && (
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Plan ahead by day and weather">
              {forecastSlice.map((day) => {
                const isSelected = day.date === selectedDate;
                const [y, m, d] = day.date.split("-").map(Number);
                const dt = new Date(y, (m || 1) - 1, d || 1);
                const shortWeekday =
                  day.date === todayStr
                    ? "Today"
                    : dt.toLocaleDateString(undefined, { weekday: "short" });
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onSelectDate(day.date)}
                    className={`flex flex-col items-center justify-center py-2 px-1.5 rounded-lg border text-center transition-colors min-h-[58px] ${
                      isSelected
                        ? "bg-blue-50 dark:bg-blue-950/50 border-blue-600 dark:border-blue-500 text-slate-900 dark:text-white"
                        : "bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <span className="text-xs font-medium whitespace-nowrap">{shortWeekday}</span>
                    <div className="flex items-center gap-1 mt-1">
                      <WeatherConditionIcon condition={day.condition} className="w-3.5 h-3.5" />
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {formatTemp(day.tempMaxC, tempUnit)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
