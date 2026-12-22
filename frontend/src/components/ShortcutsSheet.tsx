import { Sheet } from "./ui";

const SHORTCUTS: [string[], string][] = [
  [["K"], "Play / pause"],
  [["J"], "Back 10 seconds"],
  [["L"], "Forward 10 seconds"],
  [["1"], "Summary"],
  [["2"], "Chat"],
  [["3"], "Transcript (phones and tablets)"],
  [["/"], "Search the transcript"],
  [["Esc"], "Close dialogs"],
  [["?"], "Show this help"],
];

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-zinc-100 px-1.5 font-mono text-xs font-semibold text-zinc-700 ring-1 ring-zinc-300 ring-inset dark:bg-ink-800 dark:text-zinc-200 dark:ring-ink-700">
      {children}
    </kbd>
  );
}

export function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Keyboard shortcuts">
      <ul className="divide-y divide-zinc-200 dark:divide-ink-700">
        {SHORTCUTS.map(([keys, label]) => (
          <li key={label} className="flex items-center justify-between py-3.5 text-sm">
            <span>{label}</span>
            <span className="flex gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">
        On the home screen, press <Kbd>/</Kbd> to focus the link box, or paste a YouTube link anywhere.
      </p>
    </Sheet>
  );
}
