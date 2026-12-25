"""Export a paired review sheet; summarize human judgments when completed."""
import argparse
import csv
import json
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT.parent / "outputs" / "paired_rag_20"
FIELDS = ["id", "question", "type", "reference_points", "baseline_answer", "rag_answer",
          "baseline_correct", "rag_correct", "baseline_hallucination", "rag_hallucination",
          "baseline_total_ms", "rag_total_ms", "notes"]


def export():
    OUT.mkdir(parents=True, exist_ok=True)
    dataset = json.loads((ROOT / "evals/v2_thesis/rag_40.json").read_text(encoding="utf-8"))
    cases = [c for c in dataset["cases"] if int(c["id"].split("-")[1]) in
             {*range(1, 9), *range(13, 19), *range(25, 31)}]
    answers = json.loads((OUT / "answers.json").read_text(encoding="utf-8"))["cases"] if (OUT / "answers.json").exists() else []
    lookup = {c["id"]: c for c in answers}
    target = OUT / "review.csv"
    if target.exists():
        raise SystemExit("review.csv exists. Rename it before exporting again to preserve judgments.")
    with target.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FIELDS)
        writer.writeheader()
        for case in cases:
            result = lookup.get(case["id"], {})
            row = {"id": case["id"], "question": case["question"], "type": case["type"],
                   "reference_points": " | ".join(case["key_points"])}
            for variant in ("baseline", "rag"):
                if variant in result:
                    row[variant + "_answer"] = result[variant]["answer"]
                    row[variant + "_total_ms"] = result[variant]["total_ms"]
            writer.writerow(row)
    print(target)


def summarize():
    with (OUT / "review.csv").open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    summary = {}
    for variant in ("baseline", "rag"):
        valid = [r for r in rows if r[variant + "_answer"].strip()
                 and r[variant + "_correct"] in ("0", "1")
                 and r[variant + "_hallucination"] in ("0", "1")]
        times = [float(r[variant + "_total_ms"]) for r in valid if r[variant + "_total_ms"]]
        summary[variant] = {"reviewed_n": len(valid),
            "accuracy": sum(int(r[variant + "_correct"]) for r in valid)/len(valid) if valid else None,
            "hallucination_rate": sum(int(r[variant + "_hallucination"]) for r in valid)/len(valid) if valid else None,
            "mean_total_ms": statistics.mean(times) if times else None,
            "median_total_ms": statistics.median(times) if times else None}
    paired = sum(all(r[v + "_answer"].strip() and r[v + "_correct"] in ("0", "1")
                     and r[v + "_hallucination"] in ("0", "1") for v in ("baseline", "rag")) for r in rows)
    summary["paired_reviewed_n"] = paired
    summary["note"] = "Rates use reviewed answers per variant. Compare only after all 20 pairs are reviewed."
    (OUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["export", "summarize"])
    args = parser.parse_args()
    export() if args.action == "export" else summarize()
