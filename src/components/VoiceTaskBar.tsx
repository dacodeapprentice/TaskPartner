import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Mic, MicOff, Plus, X } from "lucide-react";
import {
  NavTab,
  PriorityLevel,
  ReminderChannel,
  TaskItem,
  UserPreferences,
} from "../types";
import { PRIORITY_META, REMINDER_CHANNEL_LABELS } from "../utils/storage";

interface VoiceTaskBarProps {
  selectedDate: string;
  tasks: TaskItem[];
  prefs: UserPreferences;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  triggerVoiceSignal: number;
  onAddTask: (task: Omit<TaskItem, "id" | "createdAt">) => void;
  onCompleteTaskByQuery: (query: string) => boolean;
  onNavigate: (tab: NavTab) => void;
  onSelectDate: (date: string) => void;
  onFeedback: (message: string, tone?: "info" | "error") => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const VoiceTaskBar: React.FC<VoiceTaskBarProps> = ({
  selectedDate,
  prefs,
  inputRef,
  triggerVoiceSignal,
  onAddTask,
  onFeedback,
}) => {
  const [manualTitle, setManualTitle] = useState("");
  const [dictating, setDictating] = useState(false);
  const [micPopup, setMicPopup] = useState<{ message: string; tone: "info" | "error" } | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const [manualDate, setManualDate] = useState(selectedDate);
  const [manualTime, setManualTime] = useState("");
  const [manualPriority, setManualPriority] = useState<PriorityLevel>("important");
  const [manualChannel, setManualChannel] = useState<ReminderChannel>(prefs.defaultReminderChannel);
  const [manualOffset, setManualOffset] = useState<number>(prefs.defaultReminderOffsetMinutes);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isLarge = prefs.comfortMode === "large";

  useEffect(() => {
    setManualDate(selectedDate);
  }, [selectedDate]);

  useEffect(() => {
    setManualChannel(prefs.defaultReminderChannel);
    setManualOffset(prefs.defaultReminderOffsetMinutes);
  }, [prefs.defaultReminderChannel, prefs.defaultReminderOffsetMinutes]);

  useEffect(() => {
    if (!micPopup) return;
    const id = window.setTimeout(() => setMicPopup(null), 6000);
    return () => window.clearTimeout(id);
  }, [micPopup]);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const notifyMicAuthorization = async () => {
    try {
      if (navigator.permissions?.query) {
        const status = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });
        if (status.state === "denied") {
          setMicPopup({
            message:
              "Microphone access is blocked. Please allow it in your browser's site authorizations.",
            tone: "error",
          });
          return;
        }
        if (status.state === "prompt") {
          setMicPopup({
            message:
              "Please allow microphone permission in your browser's authorizations prompt.",
            tone: "info",
          });
        }
      }
    } catch {
      // Permissions API may not support 'microphone' query in some browsers
    }
  };

  const startTypingDictation = () => {
    if (!speechSupported) {
      setMicPopup({
        message: "Voice-to-text is not supported in this browser. Type your task directly.",
        tone: "error",
      });
      return;
    }

    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setDictating(false);
      return;
    }

    setMicPopup(null);
    void notifyMicAuthorization();

    try {
      const Ctor =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

      if (!Ctor) return;
      const recognition = new Ctor();
      recognition.lang = navigator.language || "en-US";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let latestTranscript = "";
      const existingPrefix = manualTitle.trim() ? `${manualTitle.trim()} ` : "";

      recognition.onresult = (event) => {
        const results = Array.from(event.results);
        latestTranscript = results
          .map((res) => res[0]?.transcript || "")
          .join(" ")
          .trim();
        setManualTitle(`${existingPrefix}${latestTranscript}`.trim());
      };

      recognition.onerror = (event) => {
        setDictating(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicPopup({
            message:
              "Microphone permission is required. Allow it in your browser's authorizations.",
            tone: "error",
          });
        } else if (event.error !== "aborted") {
          setMicPopup({
            message: `Microphone could not listen (${event.error}). Check browser authorizations.`,
            tone: "error",
          });
        }
      };

      recognition.onend = () => {
        setDictating(false);
        if (latestTranscript.trim()) {
          inputRef?.current?.focus();
        }
      };

      recognitionRef.current = recognition;
      setDictating(true);
      recognition.start();
    } catch {
      setDictating(false);
      setMicPopup({
        message:
          "Provide microphone permission in your browser's authorizations to use voice-to-text.",
        tone: "error",
      });
    }
  };

  useEffect(() => {
    if (triggerVoiceSignal > 0) {
      startTypingDictation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerVoiceSignal]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualTitle.trim();
    if (!clean) return;

    onAddTask({
      title: clean,
      date: manualDate || selectedDate,
      time: manualTime,
      priority: manualPriority,
      completed: false,
      reminderChannel: manualChannel,
      reminderOffsetMinutes: manualOffset,
    });
    setManualTitle("");
    setManualTime("");
    onFeedback(`Added "${clean}"`);
  };

  return (
    <section
      aria-label="Add Task"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 md:p-5"
    >
      <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0 flex items-center">
          <input
            ref={inputRef}
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder={
              dictating
                ? "Listening... speak to fill in your task"
                : "Type a daily task or tap the mic to speak..."
            }
            aria-label="Task title"
            className={`w-full min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
              isLarge ? "pl-4 pr-12 py-3 text-lg min-h-[52px]" : "pl-4 pr-11 py-2.5 text-sm md:text-base min-h-[44px]"
            }`}
          />

          {/* Mic Button + Anchored Small Pop-up Notification */}
          <div className="absolute right-1.5 flex items-center">
            {micPopup && (
              <div
                role="status"
                aria-live="polite"
                className={`absolute right-0 bottom-full mb-2.5 w-64 sm:w-72 rounded-lg border shadow-md px-3 py-2 text-xs z-20 flex items-start gap-2 ${
                  micPopup.tone === "error"
                    ? "bg-red-700 text-white border-red-800"
                    : "bg-slate-900 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-200"
                }`}
              >
                <span className="flex-1 leading-snug">{micPopup.message}</span>
                <button
                  type="button"
                  onClick={() => setMicPopup(null)}
                  aria-label="Close microphone notice"
                  className="p-0.5 rounded opacity-80 hover:opacity-100 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <span
                  aria-hidden="true"
                  className={`absolute right-3.5 -bottom-1.5 w-2.5 h-2.5 rotate-45 border-r border-b ${
                    micPopup.tone === "error"
                      ? "bg-red-700 border-red-800"
                      : "bg-slate-900 border-slate-800 dark:bg-slate-100 dark:border-slate-200"
                  }`}
                />
              </div>
            )}

            <button
              type="button"
              onClick={startTypingDictation}
              aria-label={dictating ? "Stop voice to text" : "Turn voice to text in task bar"}
              aria-pressed={dictating}
              title={dictating ? "Stop listening" : "Speak to type task"}
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                dictating
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              {dictating ? (
                <MicOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={!manualTitle.trim()}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50 transition-colors shrink-0 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-600 ${
            isLarge ? "px-6 py-3 text-base min-h-[52px]" : "px-5 py-2.5 text-sm min-h-[44px]"
          }`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Task</span>
        </button>
      </form>

      <div className="mt-2.5 flex justify-end">
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 whitespace-nowrap shrink-0 py-1"
          aria-expanded={showDetails}
        >
          <span>{showDetails ? "Hide details" : "Pick priority, time & reminder"}</span>
          {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Expandable Task Options */}
      {showDetails && (
        <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Priority Color Code
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["urgent", "important", "routine"] as PriorityLevel[]).map((level) => {
                const meta = PRIORITY_META[level];
                const active = manualPriority === level;
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setManualPriority(level)}
                    className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors min-h-[40px] whitespace-nowrap ${
                      active
                        ? `${meta.surfaceClass} ${meta.borderClass} ${meta.textClass} ring-2 ring-offset-1 ring-slate-400 dark:ring-slate-600`
                        : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} aria-hidden="true" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="manual-date" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Date
            </label>
            <input
              id="manual-date"
              type="date"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="manual-time" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Time
            </label>
            <input
              id="manual-time"
              type="time"
              value={manualTime}
              onChange={(e) => setManualTime(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="manual-channel" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Reminder Channel
            </label>
            <div className="flex gap-2">
              <select
                id="manual-channel"
                value={manualChannel}
                onChange={(e) => setManualChannel(e.target.value as ReminderChannel)}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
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
                  className="w-24 px-2 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 min-h-[40px]"
                >
                  <option value={0}>At time</option>
                  <option value={15}>15m early</option>
                  <option value={30}>30m early</option>
                  <option value={60}>1h early</option>
                </select>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
