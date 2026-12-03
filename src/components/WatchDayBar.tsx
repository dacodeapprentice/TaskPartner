import React, { useEffect, useMemo, useState } from "react";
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
import { DayOutlook, DeviceWeatherData, WeatherCondition } from "../types";
import { COUNTRIES_WITH_CITIES, getCitiesForCountry } from "../utils/locations";
import { formatTemp, toLocalDateString } from "../utils/storage";

interface WatchDayBarProps {
  use24Hour: boolean;
  onToggle24Hour: () => void;
  tempUnit: "F" | "C";
  onToggleTempUnit: () => void;
  weatherCountry: string;
  weatherCity: string;
  onChangeWeatherLocation: (country: string, city: string) => void;
  weather: DeviceWeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: () => void;
  isLarge: boolean;
}

export function DayOutlookIcon({
  outlook,
  className = "w-4 h-4",
}: {
  outlook: DayOutlook;
  className?: string;
}) {
  switch (outlook) {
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
  }
}

export function WeatherConditionIcon({
  condition,
  className = "w-6 h-6",
}: {
  condition: WeatherCondition;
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

export const WatchDayBar: React.FC<WatchDayBarProps> = ({
  use24Hour,
  onToggle24Hour,
  tempUnit,
  onToggleTempUnit,
  weatherCountry,
  weatherCity,
  onChangeWeatherLocation,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  isLarge,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const availableCities = useMemo(
    () => getCitiesForCountry(weatherCountry),
    [weatherCountry]
  );

  const activeCity = availableCities.includes(weatherCity)
    ? weatherCity
    : availableCities[0];

  const handleCountryChange = (nextCountry: string) => {
    const cities = getCitiesForCountry(nextCountry);
    onChangeWeatherLocation(nextCountry, cities[0]);
  };

  const handleCityChange = (nextCity: string) => {
    onChangeWeatherLocation(weatherCountry, nextCity);
  };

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
  const deviceTimeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  }, []);

  const periodGreeting =
    hours < 12 ? "Morning" : hours < 17 ? "Afternoon" : "Evening";
  const todayStr = toLocalDateString(now);

  return (
    <section
      aria-label="Device Clock and City Weather"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 overflow-hidden"
    >
      <div className="grid grid-cols-1 min-[640px]:grid-cols-12 gap-4 min-[640px]:gap-6 items-center">
        {/* Left: Live Watch & Date */}
        <div className="min-[640px]:col-span-5 flex items-center gap-3.5 sm:gap-4 min-[640px]:border-r min-[640px]:border-slate-200 dark:min-[640px]:border-slate-800 min-[640px]:pr-5 min-w-0">
          <div
            className="shrink-0 w-12 h-12 sm:w-16 sm:h-16 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center"
            aria-hidden="true"
          >
            <svg viewBox="0 0 100 100" className="w-10 h-10 sm:w-14 sm:h-14">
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
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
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
              className={`font-mono font-semibold tracking-tight text-slate-900 dark:text-slate-50 tabular-nums mt-0.5 truncate ${
                isLarge ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl lg:text-3xl"
              }`}
            >
              {formattedClock}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {fullTodayDate}
              {deviceTimeZone ? ` · ${deviceTimeZone.replace(/_/g, " ")}` : ""}
            </p>
          </div>
        </div>

        {/* Right: Country & City Weather */}
        <div className="min-[640px]:col-span-7 min-w-0 pt-3.5 border-t border-slate-200 dark:border-slate-800 min-[640px]:pt-0 min-[640px]:border-t-0 flex flex-col gap-3">
          {/* Location Selectors + Unit Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px] grid grid-cols-2 gap-2">
              <div className="min-w-0">
                <label htmlFor="weather-country" className="sr-only">
                  Country
                </label>
                <select
                  id="weather-country"
                  aria-label="Country"
                  value={weatherCountry}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[36px]"
                >
                  {COUNTRIES_WITH_CITIES.map((entry) => (
                    <option key={entry.code} value={entry.code}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="weather-city" className="sr-only">
                  City
                </label>
                <select
                  id="weather-city"
                  aria-label="City"
                  value={activeCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                  className="w-full min-w-0 px-2.5 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[36px]"
                >
                  {availableCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleTempUnit}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap min-h-[36px]"
                aria-label="Toggle Fahrenheit or Celsius"
              >
                °{tempUnit}
              </button>
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={weatherLoading}
                className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg transition-colors disabled:opacity-60 min-w-[36px] min-h-[36px] flex items-center justify-center"
                aria-label="Refresh weather"
                title="Refresh weather"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* Flat Hairline-Separated Current Weather + 3-Day Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              {weather ? (
                <>
                  <WeatherConditionIcon
                    condition={weather.current.condition}
                    className="w-6 h-6 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatTemp(weather.current.tempC, tempUnit)}
                      </span>
                      <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                        {weather.current.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 truncate">
                      <span className="inline-flex items-center gap-1 min-w-0 truncate">
                        <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{weather.location}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="whitespace-nowrap">
                        Feels {formatTemp(weather.current.apparentC, tempUnit)}
                      </span>
                    </p>
                  </div>
                </>
              ) : weatherLoading ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Searching weather for {activeCity}...
                </p>
              ) : weatherError ? (
                <p className="text-xs text-red-600 dark:text-red-400">{weatherError}</p>
              ) : null}
            </div>

            {weather && weather.days.length > 0 && (
              <div className="flex items-center gap-3 sm:gap-4 text-xs shrink-0 sm:pl-3 sm:border-l sm:border-slate-200 dark:sm:border-slate-800">
                {weather.days.slice(0, 3).map((day) => {
                  const [y, m, d] = day.date.split("-").map(Number);
                  const dt = new Date(y, (m || 1) - 1, d || 1);
                  const label =
                    day.date === todayStr
                      ? "Today"
                      : dt.toLocaleDateString(undefined, { weekday: "short" });
                  return (
                    <div key={day.date} className="flex items-center gap-1 whitespace-nowrap">
                      <WeatherConditionIcon condition={day.condition} className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{label}</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatTemp(day.tempMaxC, tempUnit)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
