import React, { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { DayNote, TaskItem, UserPreferences } from "../types";
import {
  addDays,
  DAY_OUTLOOK_LABELS,
  formatLongDate,
  formatTimeDisplay,
  PRIORITY_META,
  toLocalDateString,
} from "../utils/storage";
import { buildPrintableTextDownload } from "../utils/reminders";

interface PrintSheetViewProps {
  selectedDate: string;
  tasks: TaskItem[];
  dayNotes: Record<string, DayNote>;
  prefs: UserPreferences;
}

export const PrintSheetView: React.FC<PrintSheetViewProps> = ({
  selectedDate,
  tasks,
  dayNotes,
  prefs,
}) => {
  const [scope, setScope] = useState<"daily" | "weekly">("daily");
  const [largePrint, setLargePrint] = useState<boolean>(prefs.comfortMode === "large");

  const datesToRender = useMemo(() => {
    if (scope === "daily") return [selectedDate];
    return Array.from({ length: 7 }, (_, i) => addDays(selectedDate, i));
  }, [scope, selectedDate]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadTxt = () => {
    const relevantTasks = tasks
      .filter((t) => datesToRender.includes(t.date))
      .slice()
      .sort((a, b) => {
        const dateDiff = a.date.localeCompare(b.date);
        if (dateDiff !== 0) return dateDiff;
        return (a.time || "99:99").localeCompare(b.time || "99:99");
      });
    const title =
      scope === "daily"
        ? `Daybook — ${formatLongDate(selectedDate)}`
        : `Daybook Weekly Plan (${selectedDate} to ${addDays(selectedDate, 6)})`;
    const content = buildPrintableTextDownload(relevantTasks, title, prefs.use24HourClock);
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daybook-${scope}-${selectedDate}.txt`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const todayStr = toLocalDateString();

  return (
    <div className="space-y-5">
      {/* Print Controls Toolbar (Hidden on Print) */}
      <section className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 md:p-5 flex flex-wrap items-center justify-between gap-3 sm:gap-4 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setScope("daily")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                scope === "daily"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Single Day Sheet
            </button>
            <button
              type="button"
              onClick={() => setScope("weekly")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                scope === "weekly"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              7-Day Weekly Sheet
            </button>
          </div>

          <button
            type="button"
            onClick={() => setLargePrint((v) => !v)}
            aria-pressed={largePrint}
            className={`px-3 py-2 text-xs font-medium rounded-lg border whitespace-nowrap ${
              largePrint
                ? "bg-blue-50 dark:bg-blue-950/60 border-blue-600 text-blue-800 dark:text-blue-300"
                : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            }`}
          >
            {largePrint ? "Large Print: On" : "Large Print: Off"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleDownloadTxt}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Save Text (.txt)</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 min-h-[42px] whitespace-nowrap"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Print Paper Sheet</span>
          </button>
        </div>
      </section>

      {/* Authentic High-Contrast Paper Sheet */}
      <article
        aria-label="Printable Daily Sheet"
        className={`print-only-sheet bg-white text-slate-950 border border-slate-300 rounded-xl p-4 sm:p-6 md:p-10 mx-auto max-w-4xl overflow-hidden ${
          largePrint ? "text-lg" : "text-sm"
        }`}
      >
        <header className="border-b-2 border-slate-900 pb-4 mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-600">
              DAYBOOK · PRINTED ACCESSIBILITY EDITION
              {prefs.userName ? ` · FOR ${prefs.userName.toUpperCase()}` : ""}
            </p>
            <h2 className={`font-bold text-slate-950 mt-1 ${largePrint ? "text-3xl" : "text-2xl"}`}>
              {scope === "daily"
                ? formatLongDate(selectedDate)
                : `Week Starting ${formatLongDate(selectedDate)}`}
            </h2>
          </div>

          <div className="text-right text-xs text-slate-700 font-mono tabular-nums">
            <div>[!] Urgent · [*] Important · [ ] Routine</div>
            <div className="mt-0.5">Printed: {todayStr}</div>
          </div>
        </header>

        <div className="space-y-8">
          {datesToRender.map((dateStr) => {
            const dayTasks = tasks
              .filter((t) => t.date === dateStr)
              .sort((a, b) => {
                const pDiff = PRIORITY_META[a.priority].order - PRIORITY_META[b.priority].order;
                if (pDiff !== 0) return pDiff;
                return (a.time || "99:99").localeCompare(b.time || "99:99");
              });
            const dayNote = dayNotes[dateStr];
            const trimmedNote = dayNote?.note?.trim();

            return (
              <section key={dateStr} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-300 pb-1.5">
                  <h3 className={`font-bold text-slate-950 ${largePrint ? "text-xl" : "text-base"}`}>
                    {formatLongDate(dateStr)}
                  </h3>
                  {dayNote?.outlook && (
                    <span className="text-xs font-mono text-slate-700">
                      Outlook: {DAY_OUTLOOK_LABELS[dayNote.outlook]}
                    </span>
                  )}
                </div>

                {trimmedNote && (
                  <p className="text-xs text-slate-700 border-b border-slate-200 pb-2">
                    Note: {trimmedNote}
                  </p>
                )}

                {dayTasks.length === 0 ? (
                  <p className="text-slate-500 italic py-2">
                    No pre-scheduled tasks. Write extra tasks below:
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {dayTasks.map((task) => {
                      const meta = PRIORITY_META[task.priority];
                      return (
                        <li
                          key={task.id}
                          className="flex flex-wrap sm:flex-nowrap items-start gap-3 py-1.5 border-b border-slate-200"
                        >
                          <span
                            className={`inline-block border-2 border-slate-900 rounded-sm shrink-0 mt-0.5 text-center font-mono font-bold ${
                              largePrint ? "w-6 h-6 leading-5 text-sm" : "w-5 h-5 leading-4 text-xs"
                            }`}
                          >
                            {task.completed ? "✓" : ""}
                          </span>
                          <div className="flex-1 min-w-0 break-words">
                            <div>
                              <span className="font-mono font-semibold mr-2">
                                {meta.printSymbol}
                              </span>
                              <span className={task.completed ? "line-through text-slate-500" : "font-medium"}>
                                {task.title}
                              </span>
                            </div>
                            {task.notes && (
                              <p className="text-xs text-slate-600 mt-0.5 break-words">
                                {task.notes}
                              </p>
                            )}
                          </div>
                          <div className="font-mono text-xs text-slate-700 tabular-nums shrink-0 pl-8 sm:pl-0">
                            {formatTimeDisplay(task.time, prefs.use24HourClock)} · {meta.label}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Extra ruled lines for pen & paper notes */}
                {scope === "daily" && (
                  <div className="pt-4">
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      Handwritten Notes &amp; Extra Reminders
                    </p>
                    {[1, 2, 3, 4].map((line) => (
                      <div key={line} className="h-8 border-b border-slate-300" />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </article>
    </div>
  );
};
