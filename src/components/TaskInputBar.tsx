import React, { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import {
  PriorityLevel,
  ReminderChannel,
  TaskItem,
  UserPreferences,
} from "../types";
import { PRIORITY_META, REMINDER_CHANNEL_LABELS } from "../utils/storage";
import { requestBrowserNotificationPermission, speakText } from "../utils/reminders";

interface TaskInputBarProps {
  selectedDate: string;
  prefs: UserPreferences;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onAddTask: (task: Omit<TaskItem, "id" | "createdAt">) => void;
  onFeedback: (message: string, tone?: "info" | "error") => void;
}

export const TaskInputBar: React.FC<TaskInputBarProps> = ({
  selectedDate,
  prefs,
  inputRef,
  onAddTask,
  onFeedback,
}) => {
  const [manualTitle, setManualTitle] = useState("");
  const [manualDate, setManualDate] = useState(selectedDate);
  const [manualTime, setManualTime] = useState("");
  const [manualPriority, setManualPriority] = useState<PriorityLevel>("important");
  const [manualChannel, setManualChannel] = useState<ReminderChannel>(prefs.defaultReminderChannel);
  const [manualOffset, setManualOffset] = useState<number>(prefs.defaultReminderOffsetMinutes);
  const [manualNotes, setManualNotes] = useState("");

  const isLarge = prefs.comfortMode === "large";

  useEffect(() => {
    setManualDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setManualChannel(prefs.defaultReminderChannel);
    setManualOffset(prefs.defaultReminderOffsetMinutes);
  }, [prefs.defaultReminderChannel, prefs.defaultReminderOffsetMinutes]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualTitle.trim();
    if (!clean) return;

    if (
      manualChannel !== "none" &&
      manualTime &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      void requestBrowserNotificationPermission();
    }

    onAddTask({
      title: clean,
      date: manualDate || selectedDate,
      time: manualTime,
      priority: manualPriority,
      completed: false,
      reminderChannel: manualChannel,
      reminderOffsetMinutes: manualOffset,
      notes: manualNotes.trim() || undefined,
    });
    setManualTitle("");
    setManualTime("");
    setManualNotes("");
    onFeedback(`Added "${clean}"`);
    if (prefs.voiceReadback) {
      speakText(`Added ${clean}`);
    }
  };

  return (
    <section
      aria-label="Add Task"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 overflow-hidden"
    >
      <form onSubmit={handleManualSubmit} className="space-y-3">
        {/* Primary Row: Task Title, Date, Time, Add Button */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <input
            ref={inputRef}
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Write a daily task..."
            aria-label="Task title"
            className={`flex-1 min-w-0 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 px-3.5 ${
              isLarge ? "py-2.5 text-lg min-h-[48px]" : "py-2 text-sm md:text-base min-h-[42px]"
            }`}
          />

          <div className="grid grid-cols-2 md:flex items-center gap-2 shrink-0">
            <input
              id="manual-date"
              type="date"
              aria-label="Task date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="w-full min-w-0 md:w-38 px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[42px]"
            />
            <input
              id="manual-time"
              type="time"
              aria-label="Task time"
              value={manualTime}
              onChange={(e) => setManualTime(e.target.value)}
              className="w-full min-w-0 md:w-30 px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[42px]"
            />
          </div>

          <button
            type="submit"
            disabled={!manualTitle.trim()}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50 transition-colors shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
              isLarge ? "px-6 py-2.5 text-base min-h-[48px]" : "px-5 py-2 text-sm min-h-[42px]"
            }`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Task</span>
          </button>
        </div>

        {/* Options Row: Priority, Reminder, Notes */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="min-w-0 md:col-span-4">
            <div
              role="group"
              aria-label="Priority Color Code"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800"
            >
              {(["urgent", "important", "routine"] as PriorityLevel[]).map((level) => {
                const meta = PRIORITY_META[level];
                const active = manualPriority === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setManualPriority(level)}
                    aria-pressed={active}
                    className={`min-w-0 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium transition-colors min-h-[34px] whitespace-nowrap ${
                      active
                        ? `bg-white dark:bg-slate-800 ${meta.textClass} shadow-xs`
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-w-0 md:col-span-4 flex items-center gap-2">
            <select
              id="manual-channel"
              aria-label="Reminder channel"
              value={manualChannel}
              onChange={(e) => setManualChannel(e.target.value as ReminderChannel)}
              className="w-full min-w-0 flex-1 px-2.5 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              {(Object.keys(REMINDER_CHANNEL_LABELS) as ReminderChannel[]).map((ch) => (
                <option key={ch} value={ch}>
                  {REMINDER_CHANNEL_LABELS[ch]}
                </option>
              ))}
            </select>
            {manualChannel !== "none" && (
              <select
                aria-label="Reminder timing"
                value={manualOffset}
                onChange={(e) => setManualOffset(Number(e.target.value))}
                className="w-28 shrink-0 px-2.5 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
              >
                <option value={0}>At time</option>
                <option value={15}>15m early</option>
                <option value={30}>30m early</option>
                <option value={60}>1h early</option>
              </select>
            )}
          </div>

          <div className="min-w-0 md:col-span-4">
            <input
              id="manual-notes"
              type="text"
              aria-label="Task notes"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Optional notes or details..."
              className="w-full min-w-0 px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 min-h-[40px]"
            />
          </div>
        </div>
      </form>
    </section>
  );
};
