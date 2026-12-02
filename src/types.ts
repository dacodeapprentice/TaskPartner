export type PriorityLevel = "urgent" | "important" | "routine";

export type ReminderChannel = "none" | "browser" | "email" | "sms" | "both";

export type ComfortMode = "balanced" | "large" | "compact";

export type NavTab = "today" | "calendar" | "print" | "reminders";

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

export interface WeatherDay {
  date: string;
  tempMaxC: number;
  tempMinC: number;
  precipChance: number;
  label: string;
  condition: "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow" | "storm";
  advice: string;
}

export interface WeatherData {
  location: string;
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    windKmh: number;
    label: string;
    condition: "clear" | "partly-cloudy" | "cloudy" | "rain" | "snow" | "storm";
    advice: string;
  };
  days: WeatherDay[];
  updatedAt: string;
}

export interface UserPreferences {
  userName: string;
  comfortMode: ComfortMode;
  darkMode: boolean;
  use24HourClock: boolean;
  tempUnit: "F" | "C";
  voiceReadback: boolean;
  locationCity: string;
  locationLat?: number;
  locationLon?: number;
  emailAddress: string;
  phoneNumber: string;
  defaultReminderChannel: ReminderChannel;
  defaultReminderOffsetMinutes: number;
  onboardingCompleted: boolean;
}

export interface ParsedVoiceResult {
  action: "add_task" | "complete_task" | "navigate" | "select_date";
  taskTitle?: string;
  taskDate?: string;
  taskTime?: string;
  priority?: PriorityLevel;
  reminderChannel?: ReminderChannel;
  reminderOffsetMinutes?: number;
  targetTaskQuery?: string;
  navigationTarget?: NavTab;
  targetDate?: string;
  spokenReply: string;
}
