import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, RotateCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "../../../components/common/ui";
import { useApp } from "../../../store/UserDataProvider";
import type { AnswerFeedback, FeedbackReason } from "../../../types";

const reasons: Record<FeedbackReason, string> = {
  inaccurate: "Thông tin chưa chính xác",
  off_topic: "Lạc đề",
  incomplete: "Thiếu ý",
  unclear: "Khó hiểu",
  sources: "Nguồn chưa phù hợp",
  slow: "Trả lời chậm",
};

type Props = {
  text: string;
  feedback?: AnswerFeedback;
  onRate?: (value: AnswerFeedback) => Promise<void>;
  onRegenerate?: () => void;
  busy: boolean;
};

export function AnswerActions({ text, feedback, onRate, onRegenerate, busy }: Props) {
  const { toast } = useApp();
  const panelId = useId();
  const dislike = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<FeedbackReason>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const helpful = feedback?.rating === "helpful";
  const unhelpful = feedback?.rating === "not_helpful";
  const disabledNote = "Chỉ có thể đánh giá câu trả lời đã lưu.";

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (open) {
      panel.current?.querySelector("input")?.focus({ preventScroll: true });
      panel.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [open]);

  function close() {
    setOpen(false);
    setReason(undefined);
    setError("");
    dislike.current?.focus({ preventScroll: true });
  }

  async function rate(value: AnswerFeedback) {
    if (!onRate || saving) return;
    setSaving(true);
    setError("");
    try {
      await onRate(value);
      if (open) close();
      toast(value.rating ? "Đã ghi nhận đánh giá của bạn." : "Đã bỏ đánh giá.");
    } catch {
      const message = "Chưa lưu được đánh giá. Bạn vui lòng thử lại.";
      if (open) setError(message);
      else toast(message);
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast("Đã sao chép câu trả lời.");
    } catch {
      toast("Không thể sao chép tự động. Bạn có thể chọn văn bản để sao chép.");
    }
  }

  return (
    <div className="answer-actions" onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        if (!saving) close();
      }
    }}>
      <div className="answer-icons" role="group" aria-label="Thao tác với câu trả lời" aria-busy={saving}>
        <button className="icon-button" type="button" aria-label="Hữu ích" aria-pressed={helpful}
          title={!onRate ? disabledNote : helpful ? "Bỏ đánh giá hữu ích" : "Hữu ích"}
          disabled={!onRate || saving} onClick={() => void rate({ rating: helpful ? null : "helpful" })}>
          <ThumbsUp size={16} aria-hidden="true" />
        </button>
        <button className="icon-button" type="button" aria-label="Chưa hữu ích" ref={dislike} aria-pressed={unhelpful}
          title={!onRate ? disabledNote : unhelpful
            ? (feedback.reason ? reasons[feedback.reason] + " · Bỏ đánh giá" : "Bỏ đánh giá chưa hữu ích")
            : "Chưa hữu ích"}
          aria-expanded={open} aria-controls={open ? panelId : undefined} disabled={!onRate || saving}
          onClick={() => {
            if (unhelpful) void rate({ rating: null });
            else if (open) close();
            else setOpen(true);
          }}>
          <ThumbsDown size={16} aria-hidden="true" />
        </button>
        <button className="icon-button" type="button" aria-label="Trả lời lại"
          title={onRegenerate ? "Trả lời lại" : "Không hỗ trợ trả lời lại cho lượt này."}
          disabled={!onRegenerate || busy || saving || open}
          onClick={onRegenerate}>
          <RotateCw size={16} aria-hidden="true" />
        </button>
        <button className="icon-button" type="button" aria-label="Sao chép" title={copied ? "Đã sao chép" : "Sao chép"}
          onClick={() => void copy()}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <form className="answer-feedback" id={panelId} ref={panel} onSubmit={event => {
          event.preventDefault();
          if (reason) void rate({ rating: "not_helpful", reason });
        }}>
          <fieldset disabled={saving}>
            <legend>Điều gì khiến câu trả lời chưa hữu ích?</legend>
            <div>
              {(Object.keys(reasons) as FeedbackReason[]).map(key => (
                <label key={key}>
                  <input type="radio" name={panelId} value={key} checked={reason === key}
                    onChange={() => setReason(key)} />
                  <span>{reasons[key]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className="answer-submit">
            <Button type="button" variant="ghost" disabled={saving} onClick={close}>Hủy</Button>
            <Button type="submit" disabled={!reason} busy={saving}>Gửi đánh giá</Button>
          </div>
        </form>
      )}
    </div>
  );
}
