import { useEffect, useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import { ChatPage } from "../pages/ChatPage";

export function ChatHost({ full }: { full: boolean }) {
  const { hasData } = useApp();
  const [started, setStarted] = useState(full);
  const [expanded, setExpanded] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (full) {
      setStarted(true);
      setExpanded(false);
    }
  }, [full]);
  const mode = full ? "full" : expanded ? "compact" : "hidden";
  return (
    <>
      {!full && (
        <button ref={launcher} type="button" hidden={expanded} className="chat-launcher"
          aria-expanded={expanded} aria-controls={started ? "nutrition-chat" : undefined}
          title="Mở trợ lý dinh dưỡng" aria-label="Mở trợ lý dinh dưỡng"
          onClick={() => { setStarted(true); setExpanded(true); }}>
          <MessageCircle size={23} />
        </button>
      )}
      {(full || started) && (hasData || API_MODE === "api") && (
        <ChatPage mode={mode} onMinimize={() => {
          setExpanded(false);
          requestAnimationFrame(() => launcher.current?.focus());
        }} />
      )}
    </>
  );
}
