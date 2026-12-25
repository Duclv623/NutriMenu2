"""Paired Gemini vs retrieval-augmented Gemini experiment (20 knowledge questions)."""
import json
import time
from pathlib import Path

from rag_app.config import Settings
from rag_app.gemini_provider import GeminiClient
from rag_app.provider import create_provider
from rag_app.retrieval import Retriever
from rag_app.store import Store

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT.parent / "outputs" / "paired_rag_20"
PROMPT = ("Trả lời câu hỏi kiến thức dinh dưỡng bằng tiếng Việt, đúng trọng tâm. "
          "Nếu có tài liệu kèm theo, ưu tiên thông tin phù hợp trong tài liệu. "
          "Nêu rõ khi chưa đủ thông tin, không bịa số liệu hay nguồn.")


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    settings = Settings()
    if not settings.has_key:
        raise RuntimeError("Missing Gemini key")
    cases = json.loads((ROOT / "evals/v2_thesis/rag_40.json").read_text(encoding="utf-8"))["cases"]
    cases = [c for c in cases if int(c["id"].split("-")[1]) in
             {*range(1, 9), *range(13, 19), *range(25, 31)}]
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "answers.json"
    store = Store.from_settings(settings)
    provider = create_provider(settings)
    client = GeminiClient(settings)
    try:
        retriever = Retriever(store, chroma_path=store.path)
        assert retriever.metadata.get("embedding_identity") == settings.embedding_identity
        meta = {"model": settings.gemini_model, "index": retriever.metadata.get("revision"),
                "embedding": settings.embedding_identity, "top_k": 5,
                "min_dense": settings.min_dense_score, "prompt": PROMPT,
                "scope": "paired generation with dense retrieval; excludes application routing and verification"}
        run = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"metadata": meta, "cases": []}
        if run["metadata"] != meta:
            raise RuntimeError("Index or configuration changed; choose a new output directory.")
        for i, case in enumerate(cases):
            row = next((r for r in run["cases"] if r["id"] == case["id"]), None)
            if row is None:
                row = {"id": case["id"], "type": case["type"], "question": case["question"],
                       "key_points": case["key_points"], "gold_spec": case["gold_spec"]}
                run["cases"].append(row)
            if "hits" not in row:
                start = time.perf_counter()
                vector = provider.embed([case["question"]])[0]
                hits = retriever.search(case["question"], top_k=5, mode="dense",
                                        query_vector=vector, min_dense=settings.min_dense_score)
                row["retrieval_ms"] = round((time.perf_counter()-start)*1000)
                row["hits"] = [{"id": h.chunk.id, "source": h.chunk.source_id,
                                "section": h.chunk.section, "text": h.chunk.text} for h in hits]
                save(path, run)
            for variant in (["baseline", "rag"] if i % 2 == 0 else ["rag", "baseline"]):
                if variant in row:
                    continue
                context = ""
                if variant == "rag":
                    context = "\n\nTài liệu:\n" + "\n\n".join(
                        f'[{j}] {h["section"]}\n{h["text"]}' for j, h in enumerate(row["hits"], 1))
                config = {"temperature": 0, "maxOutputTokens": 900}
                if settings.gemini_model.startswith("gemini-3"):
                    config["thinkingConfig"] = {"thinkingLevel": "minimal"}
                elif settings.gemini_model.startswith("gemini-2.5"):
                    config["thinkingConfig"] = {"thinkingBudget": 0}
                start = time.perf_counter()
                response = client.post(settings.gemini_model, "generateContent", {
                    "systemInstruction": {"parts": [{"text": PROMPT}]},
                    "contents": [{"role": "user", "parts": [{"text": case["question"] + context}]}],
                    "generationConfig": config, "store": False})
                elapsed = round((time.perf_counter()-start)*1000)
                candidate = (response.get("candidates") or [{}])[0]
                answer = GeminiClient.candidate_text(candidate).strip()
                row[variant] = {"answer": answer, "generation_ms": elapsed,
                                "total_ms": elapsed + (row["retrieval_ms"] if variant == "rag" else 0),
                                "finish_reason": candidate.get("finishReason"),
                                "usage": response.get("usageMetadata", {})}
                save(path, run)
            print(case["id"], "complete", flush=True)
    finally:
        client.close()
        if hasattr(provider, "close"):
            provider.close()
        store.close()


if __name__ == "__main__":
    main()
