import { useState } from "react";
import { Check, Download, Eye, EyeOff, KeyRound, Monitor, Moon, Share, Sun, Trash2 } from "lucide-react";
import type { AppConfig } from "../lib/api";
import type { Settings, Theme } from "../lib/storage";
import { LANGUAGES } from "../lib/format";
import { Sheet } from "./ui";

type Props = {
  open: boolean;
  onClose: () => void;
  config: AppConfig | null;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  historyCount: number;
  onClearHistory: () => void;
  installer: { canInstall: boolean; install: () => void; installed: boolean; iosHint: boolean };
};

const THEMES: { id: Theme; label: string; icon: typeof Sun }[] = [
  { id: "system", label: "Auto", icon: Monitor },
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
];

function Section({ title, children, hint }: { title: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="py-6">
      <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
      {hint && <p className="mt-1 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function SettingsSheet({ open, onClose, config, settings, update, historyCount, onClearHistory, installer }: Props) {
  const [showKey, setShowKey] = useState(false);
  const model = settings.model || config?.default_model;

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="divide-y divide-zinc-200 dark:divide-ink-700">
        <Section title="AI model" hint="If a model is busy, VidSum automatically falls back to another one.">
          <div className="grid gap-2.5">
            {config?.models.map((m) => {
              const active = model === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => update({ model: m.id })}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left ring-1 transition ${active ? "bg-brand-500/5 ring-2 ring-brand-500" : "ring-zinc-200 hover:bg-zinc-50 dark:ring-ink-700 dark:hover:bg-white/5"}`}
                >
                  <div className="flex-1">
                    <p className="text-sm font-medium">{m.label}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{m.hint}</p>
                  </div>
                  {active && <Check className="size-5 text-brand-500" />}
                </button>
              );
            })}
          </div>
        </Section>

        {(installer.canInstall || installer.iosHint) && (
          <Section title="Install VidSum" hint="Open it from your home screen like a native app, full screen and fast.">
            {installer.canInstall ? (
              <button
                onClick={installer.install}
                className="brand-gradient inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-semibold text-white shadow-lg shadow-brand-600/20"
              >
                <Download className="size-4" /> Install app
              </button>
            ) : (
              <p className="flex flex-wrap items-center gap-1 text-sm text-zinc-600 dark:text-zinc-300">
                In Safari, tap <Share className="inline size-4" /> <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
              </p>
            )}
          </Section>
        )}

        <Section title="Output language" hint="Summaries and answers are written in this language, whatever the video's language.">
          <select
            value={settings.language}
            onChange={(e) => update({ language: e.target.value })}
            className="h-11 w-full rounded-xl bg-white px-3 text-base ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-brand-500 sm:text-sm dark:bg-ink-850 dark:ring-ink-700"
          >
            {LANGUAGES.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Section>

        <Section title="Behavior">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span className="text-sm">
              Summarize automatically
              <span className="block text-xs text-zinc-500 dark:text-zinc-400">Generate key takeaways as soon as a video opens.</span>
            </span>
            <input
              type="checkbox"
              checked={settings.autoSummarize}
              onChange={(e) => update({ autoSummarize: e.target.checked })}
              className="peer sr-only"
            />
            <span className="relative h-7 w-12 shrink-0 rounded-full bg-zinc-300 transition peer-checked:bg-brand-500 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-500 after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 dark:bg-ink-700" />
          </label>
        </Section>

        <Section title="Appearance">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-zinc-100 p-1 dark:bg-ink-850">
            {THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => update({ theme: t.id })}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-medium transition ${settings.theme === t.id ? "bg-white shadow-sm dark:bg-ink-700" : "text-zinc-500"}`}
              >
                <t.icon className="size-4" /> {t.label}
              </button>
            ))}
          </div>
        </Section>

        <Section
          title="Gemini API key"
          hint={
            config?.has_server_key
              ? "The server already has a key. Add your own only if you want to use it instead."
              : "Required: the server has no key. Get one free at aistudio.google.com/apikey."
          }
        >
          <div className="flex h-11 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-zinc-200 focus-within:ring-2 focus-within:ring-brand-500 dark:bg-ink-850 dark:ring-ink-700">
            <KeyRound className="size-4 shrink-0 text-zinc-400" />
            <input
              type={showKey ? "text" : "password"}
              value={settings.apiKey}
              onChange={(e) => update({ apiKey: e.target.value.trim() })}
              placeholder="AIza…"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
            />
            <button onClick={() => setShowKey((s) => !s)} aria-label={showKey ? "Hide key" : "Show key"} className="text-zinc-400">
              {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Stored only in this browser.</p>
        </Section>

        {config?.requires_access_code && (
          <Section title="Access code" hint="Required to use this server's Gemini key. Not needed if you add your own key above.">
            <input
              type="password"
              value={settings.accessCode}
              onChange={(e) => update({ accessCode: e.target.value.trim() })}
              placeholder="Access code"
              autoComplete="off"
              className="h-11 w-full rounded-xl bg-white px-3 text-base ring-1 ring-zinc-200 outline-none focus:ring-2 focus:ring-brand-500 sm:text-sm dark:bg-ink-850 dark:ring-ink-700"
            />
          </Section>
        )}

        <Section title="History" hint={`${historyCount} saved video${historyCount === 1 ? "" : "s"}, stored on this device.`}>
          <button
            onClick={() => {
              if (confirm("Delete all saved videos, summaries and chats?")) onClearHistory();
            }}
            disabled={!historyCount}
            className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-red-600 ring-1 ring-red-200 hover:bg-red-50 disabled:opacity-40 dark:text-red-400 dark:ring-red-500/30 dark:hover:bg-red-500/10"
          >
            <Trash2 className="size-4" /> Clear history
          </button>
        </Section>
      </div>
    </Sheet>
  );
}
