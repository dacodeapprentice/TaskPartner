import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Mic, MicOff, Plus, X } from "lucide-react";
import {
  NavTab,
  PriorityLevel,
  ReminderChannel,
  TaskItem,
  UserPreferences,
} from "../types";
import { PRIORITY_META, REMINDER_CHANNEL_LABELS } from "../utils/storage";
import { requestBrowserNotificationPermission, speakText } from "../utils/reminders";

interface VoiceTaskBarProps {
  selectedDate: string;
  tasks: TaskItem[];
  prefs: UserPreferences;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  triggerVoiceSignal: number;
  onVoiceSignalHandled?: () => void;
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

function detectDevicePlatform(): string {
  if (typeof navigator === "undefined") return "this device";
  const ua = navigator.userAgent || "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/i.test(ua)) return "Android";
  if (/Macintosh|Mac OS X/i.test(ua)) return "Mac";
  if (/Windows/i.test(ua)) return "Windows PC";
  if (/Linux/i.test(ua)) return "Linux";
  return "your device";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export const VoiceTaskBar: React.FC<VoiceTaskBarProps> = ({
  selectedDate,
  prefs,
  inputRef,
  triggerVoiceSignal,
  onVoiceSignalHandled,
  onAddTask,
  onFeedback,
}) => {
  const [manualTitle, setManualTitle] = useState("");
  const [dictating, setDictating] = useState(false);
  const [openingMic, setOpeningMic] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micPopup, setMicPopup] = useState<{ message: string; tone: "info" | "error" } | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const [manualDate, setManualDate] = useState(selectedDate);
  const [manualTime, setManualTime] = useState("");
  const [manualPriority, setManualPriority] = useState<PriorityLevel>("important");
  const [manualChannel, setManualChannel] = useState<ReminderChannel>(prefs.defaultReminderChannel);
  const [manualOffset, setManualOffset] = useState<number>(prefs.defaultReminderOffsetMinutes);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const isLarge = prefs.comfortMode === "large";

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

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

  const stopActiveStreamsAndRecorders = () => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    } catch {
      // ignore stop errors
    }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore stop errors
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopActiveStreamsAndRecorders();
    };
  }, []);

  const getSpeechConstructor = () => {
    if (typeof window === "undefined") return undefined;
    return (
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition
    );
  };

  const resolveActiveMicLabel = async (stream: MediaStream, platform: string): Promise<string> => {
    const trackLabel = stream.getAudioTracks()[0]?.label?.trim();
    if (trackLabel) return trackLabel;
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const activeInput = devices.find((d) => d.kind === "audioinput" && d.label.trim());
        if (activeInput?.label) return activeInput.label.trim();
      }
    } catch {
      // ignore enumerateDevices errors
    }
    return `${platform} microphone`;
  };

  const transcribeRecordedBlob = async (blob: Blob, mimeType: string, existingPrefix: string) => {
    if (!isMountedRef.current) return;
    setTranscribing(true);
    try {
      const audioBase64 = await blobToBase64(blob);
      const resp = await fetch("/api/transcribe-audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64, mimeType }),
      });
      const json = (await resp.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!isMountedRef.current) return;
      if (!resp.ok) {
        setMicPopup({
          message: json.error || "Could not transcribe the recording.",
          tone: "error",
        });
        return;
      }
      const spoken = (json.text || "").trim();
      if (spoken) {
        setManualTitle(`${existingPrefix}${spoken}`.trim());
        inputRef?.current?.focus();
      } else {
        setMicPopup({
          message: "No speech was detected in the recording. Try speaking closer to your mic.",
          tone: "info",
        });
      }
    } catch {
      if (isMountedRef.current) {
        setMicPopup({
          message: "Unable to transcribe audio right now. Please type your task.",
          tone: "error",
        });
      }
    } finally {
      if (isMountedRef.current) {
        setTranscribing(false);
      }
    }
  };

  const startTypingDictation = async () => {
    if (openingMic || transcribing) return;

    // Stop if already dictating
    if (dictating) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
        setDictating(false);
        return;
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setDictating(false);
        return;
      }
    }

    setMicPopup(null);
    const platform = detectDevicePlatform();
    const SpeechCtor = getSpeechConstructor();

    // Open the device's microphone first so the browser/OS automatically asks permission & detects the device
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicPopup({
        message: `Microphone recording is unavailable on ${platform} in this browser context.`,
        tone: "error",
      });
      return;
    }

    setOpeningMic(true);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (!isMountedRef.current) return;
      setOpeningMic(false);
      const errName = err instanceof DOMException ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicPopup({
          message: `Microphone permission was denied on ${platform}. Allow microphone access in your browser's site authorizations.`,
          tone: "error",
        });
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setMicPopup({
          message: `No microphone was detected on ${platform}. Connect a mic or type your task.`,
          tone: "error",
        });
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setMicPopup({
          message: `Your ${platform} microphone is in use by another app. Close it and try again.`,
          tone: "error",
        });
      } else {
        setMicPopup({
          message: `Could not open the microphone on ${platform}. Please check your browser authorizations.`,
          tone: "error",
        });
      }
      return;
    }

    if (!isMountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const micLabel = await resolveActiveMicLabel(stream, platform);
    setOpeningMic(false);

    const existingPrefix = manualTitle.trim() ? `${manualTitle.trim()} ` : "";

    // Path A: Native live speech-to-text when SpeechRecognition is available on this device/browser
    if (SpeechCtor) {
      // Release the probe stream before starting SpeechRecognition so mobile devices don't lock hardware
      stream.getTracks().forEach((t) => t.stop());

      try {
        const recognition = new SpeechCtor();
        recognition.lang = navigator.language || "en-US";
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        let latestTranscript = "";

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
              message: `Microphone permission is required on ${platform}. Allow it in your browser's authorizations.`,
              tone: "error",
            });
          } else if (event.error !== "aborted") {
            setMicPopup({
              message: `Microphone (${micLabel}) stopped (${event.error}). Try again or type your task.`,
              tone: "error",
            });
          }
        };

        recognition.onend = () => {
          setDictating(false);
          recognitionRef.current = null;
          if (latestTranscript.trim()) {
            inputRef?.current?.focus();
          }
        };

        recognitionRef.current = recognition;
        setDictating(true);
        setMicPopup({
          message: `Listening on ${micLabel} (${platform})...`,
          tone: "info",
        });
        recognition.start();
        return;
      } catch {
        setDictating(false);
        setMicPopup({
          message: `Could not start voice recognition on ${platform}. Check browser authorizations.`,
          tone: "error",
        });
        return;
      }
    }

    // Path B: Universal MediaRecorder + server transcription fallback for browsers without SpeechRecognition
    if (typeof MediaRecorder === "undefined") {
      stream.getTracks().forEach((t) => t.stop());
      setMicPopup({
        message: `Audio recording is not supported on ${platform}. Please type your task directly.`,
        tone: "error",
      });
      return;
    }

    try {
      const preferredTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        const mimeType = recorder.mimeType || chosenType || "audio/webm";
        const recordedBlob = new Blob(audioChunksRef.current, { type: mimeType });
        audioChunksRef.current = [];
        if (isMountedRef.current && recordedBlob.size > 0) {
          void transcribeRecordedBlob(recordedBlob, mimeType, existingPrefix);
        }
      };

      setDictating(true);
      setMicPopup({
        message: `Recording on ${micLabel} (${platform}). Tap the mic again when finished.`,
        tone: "info",
      });
      recorder.start();
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setDictating(false);
      setMicPopup({
        message: `Could not open recording on ${platform}. Please type your task directly.`,
        tone: "error",
      });
    }
  };

  useEffect(() => {
    if (triggerVoiceSignal > 0) {
      onVoiceSignalHandled?.();
      void startTypingDictation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerVoiceSignal]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualTitle.trim();
    if (!clean) return;

    if (manualChannel !== "none" && manualTime && "Notification" in window && Notification.permission === "default") {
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
    });
    setManualTitle("");
    setManualTime("");
    onFeedback(`Added "${clean}"`);
    if (prefs.voiceReadback) {
      speakText(`Added ${clean}`);
    }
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
              transcribing
                ? "Turning your recording into text..."
                : dictating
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
              onClick={() => void startTypingDictation()}
              disabled={openingMic || transcribing}
              aria-label={dictating ? "Stop voice to text" : "Turn voice to text in task bar"}
              aria-pressed={dictating}
              title={
                transcribing
                  ? "Transcribing recording..."
                  : dictating
                  ? "Stop listening"
                  : "Speak to type task"
              }
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60 ${
                dictating
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
              }`}
            >
              {openingMic || transcribing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : dictating ? (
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
