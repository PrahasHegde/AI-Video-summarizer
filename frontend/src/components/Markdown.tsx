import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { Play } from "lucide-react";
import { usePlayer } from "../lib/player";
import { parseTime, TS, TS_BRACKET } from "../lib/format";

/** Turn timestamp citations into special links the renderer can make clickable. */
export function linkTimestamps(md: string): string {
  return md.replace(TS_BRACKET, (_m, inner: string) =>
    inner.replace(new RegExp(TS, "g"), (ts) => `[${normalize(ts)}](#t=${parseTime(ts)})`).trim(),
  );
}

/** "0:1" -> "0:01" so labels look right even when the model slips. */
function normalize(ts: string): string {
  const parts = ts.split(":");
  parts[parts.length - 1] = parts[parts.length - 1].padStart(2, "0");
  return parts.join(":");
}

function TimeChip({ seconds, label }: { seconds: number; label: string }) {
  const { seek } = usePlayer();
  return (
    <button
      type="button"
      onClick={() => seek(seconds)}
      className="mx-0.5 inline-flex translate-y-[-1px] items-center gap-1 rounded-md bg-brand-500/10 px-1.5 py-0.5 align-middle font-mono text-[0.78em] font-semibold text-brand-600 no-underline ring-1 ring-brand-500/20 transition hover:bg-brand-500/20 active:scale-95 dark:text-brand-400"
      title={`Jump to ${label}`}
    >
      <Play className="size-2.5 fill-current" />
      {label}
    </button>
  );
}

const components: Components = {
  a({ href, children, ...rest }) {
    const m = href?.match(/^#(?:user-content-)?t=(\d+)$/);
    if (m) return <TimeChip seconds={Number(m[1])} label={String(children)} />;
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" {...rest}>
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="-mx-1 overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
};

type Props = { children: string; streaming?: boolean; className?: string };

export const Markdown = memo(function Markdown({ children, streaming, className = "" }: Props) {
  return (
    <div
      className={`md prose prose-zinc max-w-none dark:prose-invert prose-headings:scroll-mt-4 prose-headings:font-semibold prose-headings:tracking-tight prose-h1:text-xl prose-h2:mt-10 prose-h2:mb-4 prose-h2:text-lg prose-h3:mt-8 prose-h3:mb-3 prose-h3:text-base prose-p:leading-[1.75] prose-p:text-zinc-700 dark:prose-p:text-zinc-300 prose-ul:my-5 prose-ol:my-5 prose-li:leading-[1.7] prose-li:text-zinc-700 dark:prose-li:text-zinc-300 prose-hr:my-10 prose-table:text-sm prose-a:text-brand-600 dark:prose-a:text-brand-400 prose-li:my-2 prose-li:marker:text-zinc-400 prose-blockquote:border-brand-500/60 prose-blockquote:font-normal prose-blockquote:not-italic prose-strong:font-semibold prose-code:before:content-none prose-code:after:content-none ${streaming ? "streaming" : ""} ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={components}
      >
        {linkTimestamps(children)}
      </ReactMarkdown>
    </div>
  );
});
