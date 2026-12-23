"""Per-request progress for verified chat text. Ordinary JSON callers have no stream."""

import json
import re
from contextvars import ContextVar
from threading import Event
from typing import Callable

from rag_app.chat_language import carbs_text
from rag_app.safety import classify


class StreamClosed(Exception):
    pass


class ReplyStream:
    def __init__(self, send: Callable[[dict], None], stopped: Event, *, report_progress=False):
        self.send = send
        self.stopped = stopped
        self.text = ""
        self.preserve_glucid = False
        self.stage = None
        self.report_progress = report_progress

    def progress(self, stage: str):
        self.check()
        if self.report_progress and stage != self.stage:
            self.stage = stage
            self.send({"type": "progress", "stage": stage})

    def check(self):
        if self.stopped.is_set():
            raise StreamClosed()

    def reset_draft(self):
        self.check()
        if self.text:
            self.send({"type": "reset_draft"})
            self.text = ""

    def prefix(self, text: str):
        self.check()
        if not self.preserve_glucid:
            text = carbs_text(text)
        if text.startswith(self.text) and text != self.text:
            self.send({"type": "delta", "text": text[len(self.text):]})
            self.text = text


active_reply: ContextVar[ReplyStream | None] = ContextVar("active_reply", default=None)

_SOURCE_GROUP = re.compile(r"\s*(?:\(C\d+(?:\s*,\s*C\d+)*\)|\[C\d+(?:\s*,\s*C\d+)+\])")


def checked_answer_parts(blocks, allowed_ids):
    """Apply the same per-block rules to streamed and final text."""
    parts, used = [], []
    for block in blocks:
        ids = list(dict.fromkeys(block.citation_ids))
        if not block.text.strip() or not ids or any(item not in allowed_ids for item in ids):
            return None, [], "invalid_citation_or_empty_block"
        if re.search(r"https?://|\[C\d+\]", block.text):
            return None, [], "unapproved_link_or_marker"
        if classify(block.text) == "medication":
            return None, [], "medication_instruction"
        # Collapse a duplicate group only when every ID belongs to this
        # reviewed block, even if other IDs were retrieved for the question.
        def remove_duplicate(match):
            return "" if all(i in ids for i in re.findall(r"C\d+", match[0])) else match[0]

        text = _SOURCE_GROUP.sub(remove_duplicate, block.text).strip()
        if not text or _SOURCE_GROUP.search(text):
            return None, [], "unapproved_link_or_marker"
        parts.append(text + " " + " ".join(f"[{item}]" for item in ids))
        used.extend(ids)
    return parts, used, None


class CompletedReviewItems:
    """Read complete objects at the head of the streamed accepted_blocks array."""

    def __init__(self):
        self.buffer = ""
        self.in_array = False
        self.finished = False
        self.decoder = json.JSONDecoder()

    def add(self, text):
        if self.finished:
            return
        self.buffer += text
        if not self.in_array:
            opening = re.search(r'"accepted_blocks"\s*:\s*\[', self.buffer)
            if not opening:
                return
            self.in_array = True
            self.buffer = self.buffer[opening.end():]
        while True:
            self.buffer = self.buffer.lstrip(" \r\n\t,")
            if self.buffer.startswith("]"):
                self.finished = True
                return
            if not self.buffer.startswith("{"):
                return
            try:
                item, end = self.decoder.raw_decode(self.buffer)
            except ValueError:
                return
            self.buffer = self.buffer[end:]
            yield item
