import type { ReactNode } from "react";

const bullet = /^\s*[-*•]\s+/;
const endReferences = /(?:[ \t]*\[C\d+\])+[.!?]?$/;
const sentences = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("vi", { granularity: "sentence" })
  : undefined;

// An inline enumeration can be one verified passage with a shared set of sources.
function expandEnumeration(line: string): string[] {
  const enumeration = /^([^:;]+:)\s+(.+)$/u.exec(line);
  if (!enumeration || bullet.test(line)) return [line];
  const [, intro, body] = enumeration;
  const points = body.split(/(?<=;)\s+/);
  if (points.length < 3) return [line];
  const sources = body.match(endReferences);
  const sharedSources = sources && !/\[C\d+\]/.test(body.slice(0, sources.index));
  if (sharedSources) points[points.length - 1] = points[points.length - 1].replace(endReferences, "");
  return [intro, ...points.map(point => "- " + point), ...(sharedSources ? [sources[0].trim()] : [])];
}

export function AssistantText({ text, complete }: { text: string; complete: boolean }) {
  const lines = text
    .replace(/([.!?:;\]])[ \t]+(?=[*-][ \t]+)/g, "$1\n")
    .replace(/[ \t]+(?=•[ \t]+)/g, "\n")
    .replace(/([.!?](?:[ \t]*\[C\d+\])+|\[C\d+\][.!?])[ \t]+(?=\p{Lu})/gu, "$1\n")
    .split(/\r?\n/)
    .filter(line => line.trim())
    .flatMap(expandEnumeration);
  if (lines.some(line => bullet.test(line))) return renderLines(lines);

  const citedPoints = lines.filter(line => endReferences.test(line) && line.replace(endReferences, "").trim());
  if (citedPoints.length >= 2) {
    return renderLines(lines.map(line => citedPoints.includes(line) ? "- " + line : line));
  }
  if (complete && text.length >= 260) {
    const sources = text.trimEnd().match(endReferences);
    const body = (sources ? text.slice(0, sources.index) : text).trim();
    // Move only a shared trailing reference group. An inline citation stays with its claim.
    if (!/\[C\d+\]/.test(body)) {
      const parts = lines.length === 1 && sentences
        ? Array.from(sentences.segment(body), ({ segment }) => segment.trim())
        : body.split(/\r?\n/).filter(line => line.trim());
      if (parts.length >= 3 && !parts.some(part => /^\s*\d+[.)]\s/.test(part))) {
        return renderLines([parts[0], ...parts.slice(1).map(part => "- " + part), ...(sources ? [sources[0].trim()] : [])]);
      }
    }
  }
  return text;
}

function renderLines(lines: string[]) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  function finishList() {
    if (!items.length) return;
    blocks.push(<ul key={blocks.length}>{items.map((item, i) => <li key={i}>{item}</li>)}</ul>);
    items = [];
  }
  for (const line of lines) {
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
