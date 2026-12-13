import type { ReactNode } from "react";

const bullet = /^\s*[-*•]\s+/;
const sentences = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("vi", { granularity: "sentence" })
  : undefined;

export function AssistantText({ text, complete }: { text: string; complete: boolean }) {
  const lines = text.split(/\r?\n/);
  if (!lines.some((line) => bullet.test(line))) {
    // Older replies may contain a single dense paragraph. Keep cited passages intact.
    if (complete && lines.length === 1 && text.length >= 260 && sentences && !/\[C\d+\]/.test(text)) {
      const parts = Array.from(sentences.segment(text), ({ segment }) => segment.trim());
      if (parts.length >= 3) {
        return <><p>{parts[0]}</p><ul>{parts.slice(1).map((part, i) => <li key={i}>{part}</li>)}</ul></>;
      }
    }
    return text;
  }

  const blocks: ReactNode[] = [];
  let items: string[] = [];
  function finishList() {
    if (!items.length) return;
    blocks.push(<ul key={blocks.length}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>);
    items = [];
  }
  for (const line of lines) {
    if (!line.trim()) continue;
    if (bullet.test(line)) {
      items.push(line.replace(bullet, ""));
    } else {
      finishList();
      blocks.push(<p key={blocks.length}>{line}</p>);
    }
  }
  finishList();
  return blocks;
}
