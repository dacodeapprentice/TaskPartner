import React, { useMemo, useState } from "react";
import {
  Check,
  Mail,
  MessageSquare,
  Printer,
  Trash2,
  Volume2,
} from "lucide-react";
import { PriorityLevel, TaskItem, UserPreferences } from "../types";
import {
  addDays,
  formatHumanDate,
  formatTimeDisplay,
  PRIORITY_META,
  REMINDER_CHANNEL_LABELS,
  toLocalDateString,
} from "../utils/storage";
import { buildMailtoHref, buildSmsHref, speakText } from "../utils/reminders";

interface TodayViewProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  tasks: TaskItem[];
  prefs: UserPreferences;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onUpdatePriority: (id: string, priority: PriorityLevel) => void;
  onOpenPrint: () => void;
  onTriggerAlert: (task: TaskItem) => void;
}

type FilterTab = "all" | PriorityLevel | "completed";

export const TodayView: React.FC<TodayViewProps> = ({
  selectedDate,
  onSelectDate,
  tasks,
  prefs,
  onToggleTask,
  onDeleteTask,
  onUpdatePriority,
  onOpenPrint,
  onTriggerAlert,
}) => {
  const [filter, setFilter] = useState<FilterTab>("all");
  const todayStr = toLocalDateString();
  const isLarge = prefs.comfortMode === "large";
  const isCompact = prefs.comfortMode === "compact";

  const dayTasks = useMemo(() => {
    return tasks
      .filter((t) => t.date === selectedDate)
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const pDiff = PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order;
        if (pDiff !== 0) return pDiff;
        return (a.time || "99:99").localeCompare(b.time || "99:99");
      });
  }, [tasks, selectedDate]);

  const filteredTasks = useMemo(() => {
    if (filter === "all") return dayTasks;
    if (filter === "completed") return dayTasks.filter((t) => t.completed);
    return dayTasks.filter((t) => t.priority === filter);
  }, [dayTasks, filter]);

  const totalCount = dayTasks.length;
  const completedCount = dayTasks.filter((t) => t.completed).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  return (
    <section
      aria-label="Daily Tasks and Progress"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 md:p-6"
    >
      {/* Header + Progress Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2
              className={`font-semibold text-slate-900 dark:text-slate-50 ${
                isLarge ? "text-2xl" : "text-xl"
              }`}
            >
              {formatHumanDate(selectedDate, todayStr)}’s Plan
            </h2>
            <span className="text-sm text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              · {selectedDate}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
            {totalCount === 0
              ? "Nothing scheduled for this day yet."
              : `${completedCount} of ${totalCount} tasks checked off (${progressPct}%)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onSelectDate(todayStr)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedDate === todayStr
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => onSelectDate(addDays(todayStr, 1))}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedDate === addDays(todayStr, 1)
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Tomorrow
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenPrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap min-h-[38px]"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Version</span>
          </button>
        </div>
      </div>

      {/* Linear Progress Meter */}
      <div className="mt-4 mb-5">
        <div
          className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily task completion progress"
        >
          <div
            className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Priority Filter Tabs + Color Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800"
          role="tablist"
          aria-label="Filter tasks by priority"
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "urgent", label: "Urgent" },
              { id: "important", label: "Important" },
              { id: "routine", label: "Routine" },
              { id: "completed", label: "Checked Off" },
            ] as Array<{ id: FilterTab; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            const dotClass =
              tab.id === "urgent" || tab.id === "important" || tab.id === "routine"
                ? PRIORITY_META[tab.id].dotClass
                : null;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {dotClass && <span className={`w-2 h-2 rounded-full ${dotClass}`} aria-hidden="true" />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">
          Priority colors: Red = Urgent · Amber = Important · Green = Routine
        </span>
      </div>

      {/* Task Rows */}
      {filteredTasks.length === 0 ? (
        <div className="py-12 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          <p className="text-base font-medium text-slate-700 dark:text-slate-200">
            {totalCount === 0
              ? `No tasks for ${formatHumanDate(selectedDate, todayStr)} yet.`
              : "No tasks match this priority filter."}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Use "Tap to Speak" or type a task above to add one in seconds.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {filteredTasks.map((task) => {
            const meta = PRIORITY_META[task.priority];
            const timeLabel = formatTimeDisplay(task.time, prefs.use24HourClock);
            return (
              <li
                key={task.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isCompact ? "py-2.5" : isLarge ? "py-4" : "py-3.5"
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  {/* Large Accessible Checkbox */}
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={task.completed ? `Uncheck ${task.title}` : `Check off ${task.title}`}
                    aria-pressed={task.completed}
                    className={`mt-0.5 shrink-0 rounded-lg border-2 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                      isLarge ? "w-11 h-11" : "w-10 h-10"
                    } ${
                      task.completed
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-600 hover:border-blue-600"
                    }`}
                  >
                    {task.completed && <Check className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Explicit text + color priority indicator (no color-only signaling) */}
                      <button
                        type="button"
                        onClick={() => {
                          const order: PriorityLevel[] = ["urgent", "important", "routine"];
                          const next = order[(order.indexOf(task.priority) + 1) % order.length];
                          onUpdatePriority(task.id, next);
                        }}
                        title="Click to cycle priority color"
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${meta.textClass} hover:underline`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                        <span>{meta.label}</span>
                      </button>

                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>

                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {timeLabel}
                      </span>

                      {task.reminderChannel !== "none" && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {REMINDER_CHANNEL_LABELS[task.reminderChannel]}
                            {task.reminderOffsetMinutes > 0 ? ` (${task.reminderOffsetMinutes}m early)` : ""}
                          </span>
                        </>
                      )}
                    </div>

                    <p
                      className={`mt-1 leading-snug break-words ${
                        isLarge ? "text-lg" : "text-base"
                      } ${
                        task.completed
                          ? "line-through text-slate-400 dark:text-slate-500"
                          : "font-medium text-slate-900 dark:text-slate-50"
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>
                </div>

                {/* Task Actions */}
                <div className="flex items-center gap-1.5 pl-13 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        `${task.title}. Priority ${meta.label}. Scheduled for ${timeLabel}.`
                      )
                    }
                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                    aria-label={`Read aloud: ${task.title}`}
                    title="Read aloud"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>

                  {(task.reminderChannel === "email" || task.reminderChannel === "both") && (
                    <a
                      href={buildMailtoHref(task, prefs)}
                      className="p-2 rounded-lg text-slate-500 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      aria-label={`Send email reminder for ${task.title}`}
                      title="Send Email Reminder"
                    >
                      <Mail className="w-4 h-4" />
                    </a>
                  )}

                  {(task.reminderChannel === "sms" || task.reminderChannel === "both") && (
                    <a
                      href={buildSmsHref(task, prefs)}
                      className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                      aria-label={`Send phone text reminder for ${task.title}`}
                      title="Send Phone Text Reminder"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </a>
                  )}

                  {task.reminderChannel === "browser" && (
                    <button
                      type="button"
                      onClick={() => onTriggerAlert(task)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      title="Preview alert chime"
                    >
                      Alert
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
                    aria-label={`Delete ${task.title}`}
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
