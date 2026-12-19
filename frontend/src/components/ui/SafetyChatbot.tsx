import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Send, X } from "lucide-react";
import { api } from "../../api/client";
import { useI18n } from "../../lib/i18n";
import type { ChatAction, ChatCaseRef } from "../../types";
import { PriorityBadge } from "../Badges";
import { DotMatrixLoader } from "./DotMatrix";
import { PagPahiyaLogo } from "./RoadSafetySymbols";

interface ChatMsg {
  id: number;
  sender: "bot" | "user";
  text: string;
  cases?: ChatCaseRef[];
  actions?: ChatAction[];
}

const INITIAL_PROMPTS = {
  en: [
    "Show high priority hazards",
    "School zone safety status",
    "Active dark spots",
    "Agency scorecard summary",
    "How does Proof of Safety work?",
  ],
  hi: [
    "उच्च प्राथमिकता वाले खतरे दिखाएं",
    "स्कूल ज़ोन की स्थिति",
    "अंधेरे क्षेत्र (Dark Spots)",
    "विभाग स्कोरकार्ड",
    "प्रूफ़ ऑफ़ सेफ्टी क्या है?",
  ],
};

function SafetyBotAvatar({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Glowing safety antenna */}
      <path d="M24 7.5V13" stroke="#93C5FD" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="6" r="2.8" fill="#FBBF24" />
      {/* Side ear sensors */}
      <rect x="6.5" y="21" width="4" height="9" rx="2" fill="#38BDF8" />
      <rect x="37.5" y="21" width="4" height="9" rx="2" fill="#38BDF8" />
      {/* Robot helmet head */}
      <rect
        x="10.5"
        y="13"
        width="27"
        height="24"
        rx="8.5"
        fill="#F8FAFC"
        stroke="#BFDBFE"
        strokeWidth="1.5"
      />
      {/* High-vis amber safety crown stripe */}
      <path d="M20 13H28L27 16.5H21L20 13Z" fill="#F59E0B" />
      {/* Dark glass visor */}
      <rect x="14.5" y="19.5" width="19" height="10.5" rx="4.5" fill="#07122B" />
      {/* Glowing cyan robot eyes */}
      <circle cx="20" cy="24.7" r="2.2" fill="#38BDF8" />
      <circle cx="28" cy="24.7" r="2.2" fill="#38BDF8" />
      <circle cx="20.7" cy="24" r="0.7" fill="#FFFFFF" />
      <circle cx="28.7" cy="24" r="0.7" fill="#FFFFFF" />
      {/* Friendly smile LED */}
      <path
        d="M20.5 33.2C21.6 34.4 26.4 34.4 27.5 33.2"
        stroke="#0B2A5B"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Live Database-Backed Road Safety Assistant ("PagPahiya Mitra").
 * Queries POST /api/assistant/chat for real ward stats, cases, school zones, dark spots, and scorecard metrics.
 */
export function SafetyChatbot() {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>(INITIAL_PROMPTS[lang]);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 1,
      sender: "bot",
      text:
        lang === "hi"
          ? "नमस्ते! मैं पगपहिया मित्र हूँ—लाइव वार्ड डेटा से जुड़ा आपका सड़क सुरक्षा सहायक। किसी भी खतरे, स्कूल ज़ोन, डार्क स्पॉट या PP-CASE आईडी के बारे में पूछें।"
          : "Hi! I'm PagPahiya Mitra, your live road-safety assistant connected directly to the ward database. Ask about high-priority hazards, school zones, dark spots, scorecards, or any PP-CASE ID.",
      actions: [
        { label: "Live Map", to: "/map" },
        { label: "Report Danger", to: "/report" },
      ],
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSuggestions(INITIAL_PROMPTS[lang]);
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 1
        ? [
            {
              ...prev[0],
              text:
                lang === "hi"
                  ? "नमस्ते! मैं पगपहिया मित्र हूँ—लाइव वार्ड डेटा से जुड़ा आपका सड़क सुरक्षा सहायक। किसी भी खतरे, स्कूल ज़ोन, डार्क स्पॉट या PP-CASE आईडी के बारे में पूछें।"
                  : "Hi! I'm PagPahiya Mitra, your live road-safety assistant connected directly to the ward database. Ask about high-priority hazards, school zones, dark spots, scorecards, or any PP-CASE ID.",
            },
          ]
        : prev
    );
  }, [lang]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMsg = { id: Date.now(), sender: "user", text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await api.assistantChat(trimmed, lang);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "bot",
          text: res.reply,
          cases: res.cases,
          actions: res.actions,
        },
      ]);
      if (res.suggestions && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "bot",
          text:
            lang === "hi"
              ? "क्षमा करें, अभी सर्वर से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।"
              : "Sorry, I couldn't reach the safety server right now. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 print:hidden">
      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="PagPahiya Mitra Road Safety Assistant"
            initial={{ opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[390px] h-[520px] max-h-[75vh] flex flex-col rounded-3xl overflow-hidden border border-slate-700/80 bg-[#071126]/95 text-slate-100 shadow-[0_24px_64px_-12px_rgba(2,6,23,0.85)] backdrop-blur-2xl"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-[#0B2A5B] via-[#133575] to-[#081a3d] border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <PagPahiyaLogo className="w-8 h-8 shrink-0" />
                <div className="leading-tight">
                  <div className="font-bold text-sm text-white flex items-center gap-1.5">
                    <span className="font-cursive text-xl font-bold leading-none">PagPahiya</span>
                    <span className="font-display text-xs uppercase tracking-wider text-amber-300">Mitra</span>
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  </div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-sky-200">
                    Live Road Safety Assistant · {lang === "hi" ? "हिंदी" : "EN"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close assistant"
                className="h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Message Thread */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed ${
                      m.sender === "user"
                        ? "bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-br-sm shadow-md"
                        : "bg-slate-900/90 border border-slate-700/80 text-slate-100 rounded-bl-sm"
                    }`}
                  >
                    <p>{m.text}</p>

                    {/* Live DB Case Cards */}
                    {m.cases && m.cases.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        {m.cases.map((c) => (
                          <Link
                            key={c.public_id}
                            to={`/cases/${c.public_id}`}
                            onClick={() => setOpen(false)}
                            className="block rounded-xl bg-slate-950/90 hover:bg-slate-800/90 border border-slate-700/80 p-2.5 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-bold text-amber-300">
                                {c.public_id}
                              </span>
                              <PriorityBadge band={c.priority_band} score={c.priority_score} />
                            </div>
                            <div className="text-xs font-semibold text-white mt-1 line-clamp-1">
                              {c.title}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}

                    {/* Action Shortcuts */}
                    {m.actions && m.actions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {m.actions.map((act) => (
                          <Link
                            key={`${act.to}-${act.label}`}
                            to={act.to}
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600/85 hover:bg-blue-500 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors"
                          >
                            <span>{act.label}</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2.5 text-xs text-slate-400">
                  <DotMatrixLoader pattern="neon-drift" tone="amber" size={4} className="p-1" />
                  <span>Querying live ward safety database...</span>
                </div>
              )}
            </div>

            {/* Quick Suggestion Pills */}
            <div className="px-3 py-2 border-t border-slate-800/90 flex gap-1.5 overflow-x-auto bg-slate-950/60">
              {suggestions.slice(0, 4).map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => sendMessage(q)}
                  className="shrink-0 rounded-full border border-slate-700/90 bg-slate-900 hover:bg-slate-800 hover:border-amber-400/60 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="p-2.5 bg-slate-950 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                aria-label="Ask PagPahiya Mitra"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  lang === "hi"
                    ? "खतरा, स्कूल ज़ोन या PP-CASE आईडी पूछें..."
                    : "Ask about hazards, schools, or PP-CASE ID..."
                }
                className="flex-1 min-h-[40px] rounded-xl bg-slate-900 border border-slate-700 px-3 text-xs sm:text-sm text-white placeholder:text-slate-400 focus:border-blue-400"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white flex items-center justify-center disabled:opacity-40 shadow-md transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating Icon-Only Robot FAB */}
      <motion.button
        type="button"
        onClick={() => setOpen((o) => !o)}
        whileHover={{ scale: 1.08, y: -2 }}
        whileTap={{ scale: 0.94 }}
        title={open ? "Close PagPahiya Mitra" : "Ask PagPahiya Mitra"}
        aria-label={open ? "Close PagPahiya Mitra chatbot" : "Open PagPahiya Mitra chatbot"}
        className="group relative ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#071636] via-[#1D4ED8] to-[#0284C7] text-white border-2 border-sky-200/60 shadow-[0_14px_34px_-6px_rgba(29,78,216,0.75)]"
      >
        {open ? (
          <X className="w-6 h-6 text-white" />
        ) : (
          <SafetyBotAvatar className="w-10 h-10 drop-shadow" />
        )}
        {!open && (
          <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 border-2 border-[#071636]" />
          </span>
        )}
      </motion.button>
    </div>
  );
}
