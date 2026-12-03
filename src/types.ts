export type PriorityLevel = "urgent" | "important" | "routine";

export type ReminderChannel = "none" | "browser" | "email" | "sms" | "both";

export type ComfortMode = "balanced" | "large" | "compact";

export type NavTab = "calendar" | "print";

export type DayOutlook = "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow";

export interface DayNote {
  outlook?: DayOutlook;
  note: string;
}

export interface TaskItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM or ""
  priority: PriorityLevel;
  completed: boolean;
  reminderChannel: ReminderChannel;
  reminderOffsetMinutes: number;
  reminderSent?: boolean;
  notes?: string;
  createdAt: string;
}

export type WeatherCondition = "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow" | "storm";

export interface WeatherForecastDay {
  date: string;
  condition: WeatherCondition;
  label: string;
  tempMaxC: number;
  tempMinC: number;
}

export interface DeviceWeatherData {
  location: string;
  source: string;
  current: {
    tempC: number;
    apparentC: number;
    windKmh: number;
    condition: WeatherCondition;
    label: string;
  };
  days: WeatherForecastDay[];
}

export interface UserPreferences {
  userName: string;
  comfortMode: ComfortMode;
  darkMode: boolean;
  use24HourClock: boolean;
  tempUnit?: "F" | "C";
  weatherCountry?: string;
  weatherCity?: string;
  voiceReadback: boolean;
  emailAddress: string;
  phoneNumber: string;
  defaultReminderChannel: ReminderChannel;
  defaultReminderOffsetMinutes: number;
  onboardingCompleted: boolean;
}
