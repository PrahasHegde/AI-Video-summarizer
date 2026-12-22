import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

/* ---------------------------------- Toasts --------------------------------- */

type Toast = { id: number; message: string; kind: "ok" | "error" };
const ToastContext = createContext<(message: string, kind?: Toast["kind"]) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, kind: Toast["kind"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)]">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex animate-slide-up items-center gap-2 rounded-full bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white shadow-xl shadow-black/20 dark:bg-white dark:text-zinc-900"
          >
            {t.kind === "ok" ? (
              <CheckCircle2 className="size-4 text-emerald-400 dark:text-emerald-600" />
            ) : (
              <AlertCircle className="size-4 text-red-400 dark:text-red-600" />
            )}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* --------------------------------- Buttons --------------------------------- */

export function IconButton({
  label,
  onClick,
  children,
  className = "",
  active,
  disabled,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-200/70 active:scale-95 disabled:pointer-events-none disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-white/10 ${active ? "bg-zinc-200/70 text-zinc-900 dark:bg-white/10 dark:text-white" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export function Pill({
  children,
  onClick,
  active,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition active:scale-[0.97] ${
        active
          ? "bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900"
          : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-100 dark:bg-ink-850 dark:text-zinc-300 dark:ring-ink-700 dark:hover:bg-ink-800"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/* ---------------------------------- Sheet ---------------------------------- */

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[90dvh] w-full animate-slide-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-[28px] dark:bg-ink-900 dark:ring-1 dark:ring-ink-700">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-300 sm:hidden dark:bg-ink-700" />
        <div className="flex items-center justify-between px-6 pt-4 pb-3 sm:px-7 sm:pt-6">
          <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-6 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-7">{children}</div>
      </div>
    </div>
  );
}

/* --------------------------------- Helpers --------------------------------- */

export function useCopy() {
  const toast = useToast();
  return useCallback(
    async (text: string, what = "Copied to clipboard") => {
      try {
        await navigator.clipboard.writeText(text);
        toast(what);
      } catch {
        toast("Couldn't copy", "error");
      }
    },
    [toast],
  );
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}
