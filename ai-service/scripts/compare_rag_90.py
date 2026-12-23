"""Build a paired offline report. Never modify source responses or compare unlike runs."""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from html import unescape
from zipfile import ZipFile, ZIP_DEFLATED

from scripts.report_rag_90 import BASE, LABEL, ROOT, assemble, fmt, html, read, save_csv, sha, summarize, table
from scripts.run_rag_90 import result_directory

OUT = BASE.with_name("rag_live_90_after")
SOURCE = ROOT / "rag_app"
MATCH = ("questions_sha256", "review_sha256", "revision", "embedding", "model",
         "top_k", "threshold", "chunks", "sources", "min_interval", "transport")
CHANGES = {(False, True): "gain", (True, False): "loss", (True, True): "kept", (False, False): "pending"}


def write_json(name, obj):
    (OUT / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf8")


def check_measured_source(meta):
    measured = hashlib.sha256(b"".join(p.read_bytes() for p in sorted(SOURCE.glob("*.py")))).hexdigest()
    if measured != meta["code_sha256"]:
        raise ValueError("Source hash differs from this run. Use the exact measured snapshot or a separate new run.")
    return measured


def compare():
    old_meta, before = assemble(BASE)
    new_meta, after = assemble(OUT)
    check_measured_source(new_meta)
    for k in MATCH:
        assert new_meta[k] == old_meta[k], k
    old = summarize(before)
    assert json.loads(json.dumps(old)) == read(BASE / "summary.json")
    new = summarize(after)
    changes = {k: [] for k in CHANGES.values()}
    matrix = Counter()
    for a, b in zip(before, after, strict=True):
        assert (a["id"], a["question"], a["focus"]) == (b["id"], b["question"], b["focus"])
        label = CHANGES[a["grade"] == "P", b["grade"] == "P"]
        changes[label].append(b["id"])
        matrix[a["grade"] + "→" + b["grade"]] += 1
        b.update(before=a, change=label)
    t, u = old["total"], new["total"]
    delta = {k: round(u[k]-t[k], 2) for k in t}
    delta["passed_pct"] = round(100*(u["P"]-t["P"])/len(after), 2)
    faster = sum(b["latency_ms"] < b["before"]["latency_ms"] for b in after)
    change = dict(before=t, after=u, delta=delta, matrix=matrix, faster=faster, cases=changes,
                  mean_reduction_pct=round(100*(t["avg_ms"]-u["avg_ms"])/t["avg_ms"], 2),
                  median_reduction_pct=round(100*(t["median_ms"]-u["median_ms"])/t["median_ms"], 2),
                  before_code=old_meta["code_sha256"], after_code=new_meta["code_sha256"],
                  matched={k: new_meta[k] for k in MATCH})
    write_json("comparison.json", change)
    write_json("summary.json", new)
    save_csv(after, OUT)
    with (OUT / "so_sanh_90.csv").open("w", newline="", encoding="utf-8-sig") as fh:
        writer = csv.writer(fh)
        writer.writerow(["Mã", "Câu hỏi", "Tiêu chí", "Trước", "Sau", "Trước (ms)", "Sau (ms)", "Sau − trước (ms)",
                         "Phản hồi cũ", "Hỏi thêm cũ", "Nhận xét cũ", "Phản hồi mới", "Hỏi thêm mới", "Nhận xét mới",
                         "Mô hình cũ", "Mô hình mới", "Lượt kiểm cũ", "Lượt kiểm mới"])
        for a, b in zip(before, after, strict=True):
            cells = [a["id"], a["question"], a["focus"], LABEL[a["grade"]], LABEL[b["grade"]],
                     a["latency_ms"], b["latency_ms"], b["latency_ms"]-a["latency_ms"]]
            for x in (a,b):
                cells.extend([x["response"].get("answer"), x["response"].get("clarification_question"), x["comment"]])
            cells.extend(x["response"].get("model") for x in (a,b))
            cells.extend(x.get("review",{}).get("attempts") for x in (a,b))
            writer.writerow(["'"+v if isinstance(v,str) and v.startswith(("=","+","-","@","\r","\t")) else v for v in cells])

    def links(ids):
        return ", ".join(f'<a href="#{qid}">{qid[4:]}</a>' for qid in ids) or "Không có"

    series = [("Lần trước", t), ("Sau khi sửa", u)]
    for key, group in old["group_name"].items():
        series.extend([(key+" · trước",group), (key+" · sau",new["group_name"][key])])
    series.extend([("Cần thêm ngữ cảnh · trước",old["personal"]["True"]), ("Cần thêm ngữ cảnh · sau",new["personal"]["True"])])
    paired = f"""
    <h2>So sánh trên cùng 90 câu</h2>
    {table(series)}
    <p>Có <b>{len(changes['gain'])} câu mới đạt</b>, {len(changes['loss'])} câu mất điểm đạt, {len(changes['kept'])} câu đạt cả hai lần và {len(changes['pending'])} câu chưa đạt ở cả hai lần. Chênh lệch tỷ lệ đạt sau trừ trước là <b>{fmt(delta["passed_pct"])} điểm phần trăm</b>.</p>
    <p>{faster}/90 câu nhanh hơn. Thời gian trung bình thay đổi {fmt(delta["avg_ms"]/1000)} giây. Có {t["pass_under_10s"]} câu vừa đạt vừa dưới 10 giây trước khi sửa và {u["pass_under_10s"]} câu sau khi sửa.</p>
    <section><details open><summary>Đối chiếu theo từng mã câu</summary>
    <p><b>Mới đạt</b> &nbsp; {links(changes["gain"])}</p>
    <p><b>Từng đạt, nay chưa đạt</b> &nbsp; {links(changes["loss"])}</p>
    <p><b>Không đạt ở lần mới</b> &nbsp; {links([x["id"] for x in after if x["grade"]=="F"])}</p>
    <p><b>Lỗi dịch vụ</b> &nbsp; {links([x["id"] for x in after if x["grade"]=="E"])}</p>
    <p>Mở mục “Trước khi sửa” dưới mỗi câu để xem lại phản hồi cũ và nhận xét. Có thể lọc theo thay đổi điểm trong ô “Mọi lượt”.</p></details></section>
    <p>Số lượt chuyển sang GPT dự phòng từ {old["engine"].get("GPT dự phòng",{}).get("n",0)} thành {new["engine"].get("GPT dự phòng",{}).get("n",0)}. Số lượt có sửa nháp từ {old["revision_count"]} thành {new["revision_count"]}. Tải dịch vụ và lỗi API thay đổi giữa hai lần nên không thể quy toàn bộ chênh lệch cho mã nguồn.</p>
    """
    no_review = [r["id"] for r in after if not r.get("review", {}).get("attempts")]
    findings = f"""<h2>Những điểm cần đọc kỹ</h2>
    <p>{new["embeds"]} lượt nhúng, {new["retrievals"]} lượt gửi bằng chứng cho mô hình, {new["reviewed"]} lượt có bước kiểm chứng và {u["evidence_checked"]} lượt trả lời có trích dẫn khớp dòng. Chỉ {u["P"]} lượt đạt đủ yêu cầu về nội dung.</p>
    <p>Các lượt không có ý để kiểm chứng gồm {links(no_review)}. Đã ghi nhận {new["status"].get("needs_clarification",0)} lượt hỏi bổ sung. Mô hình có thể xuất hiện trong nhật ký dù người dùng chỉ nhận thông báo hoặc câu hỏi làm rõ.</p>
    <p>Truy xuất trung bình {new["stages"]["retrieval"]["avg_ms"]} ms. Các lượt phải sửa nháp mất trung bình {fmt(new["revised"]["True"]["avg_ms"]/1000)} giây cả lượt. Các lượt không sửa mất {fmt(new["revised"]["False"]["avg_ms"]/1000)} giây. Các câu cần sửa có thể vốn đã khó hơn.</p>
    <h2>Giới hạn phép đo</h2><p>Đây là bộ câu hỏi đã dùng khi phân tích lỗi. Mỗi câu chỉ chạy một lần cho mỗi phiên bản, với cùng chỉ mục và cùng tiêu chí. Kết quả chưa đo hiệu quả trên tập độc lập hoặc hội thoại nhiều lượt.</p>
    <p>Các câu chưa đạt được phân loại ở từng mục bên dưới. Thông báo thiếu căn cứ, lỗi kỹ thuật và câu chỉ đáp ứng một phần đều không được tính điểm đạt.</p>"""
    (OUT/"index.html").write_text(html(new_meta, after, new, paired, findings), encoding="utf-8")
    return new_meta, after, new, change


def validate(meta, rows, summary):
    doc = (OUT / "index.html").read_text("utf8")
    articles = re.findall(r'<article id="(RAG-\d+)"(.*?)</article>', doc, re.S)
    assert len(articles) == len(rows) == 90
    def csv_data(name):
        with (OUT / name).open(encoding="utf-8-sig", newline="") as f:
            lines = list(csv.reader(f))
        assert len(lines) == 91 and all(len(l)==len(lines[0]) for l in lines)
        return lines[1:]
    for x,(qid,element),line,pair in zip(rows,articles,csv_data("ket_qua_90.csv"),csv_data("so_sanh_90.csv"),strict=True):
        assert line[0] == x["id"] == qid == pair[0] and line[4] == x["question"] == pair[1]
        assert line[5].removeprefix("'") == x["response"].get("answer","") == pair[11].removeprefix("'")
        assert line[9] == LABEL[x["grade"]] == pair[4] and line[10] == x["comment"]
        assert int(line[11]) == x["latency_ms"] == int(pair[6])
        assert all(v in unescape(element) for v in (x["response"].get("answer",""),x["question"],x["comment"],
                                                   x["before"]["response"].get("answer","")))
        if x["answered"]:
            assert x["verified"] and not x["response"]["history_saved"]
            assert not x["response"].get("meal_result") and not x["response"].get("food_result")
            assert x["response"]["timings_ms"]["embedding_cache_hit"] == 0
            assert 1 <= len(x["retrieved"]) <= 7 and x["review"]["attempts"] in (1,2)
    measured = check_measured_source(meta)
    files = ["index.html","ket_qua_90.csv","so_sanh_90.csv","responses.jsonl","assessment.json","run.json","summary.json","comparison.json"]
    if (OUT/"GHI_CHU.md").exists():
        files.append("GHI_CHU.md")
    for name in files:
        raw = (OUT/name).read_text("utf-8-sig")
        assert not re.search(r'(?i)(?:AIza[\w-]{30}|sk-(?:proj-)?[\w-]{22}|Bearer [\w.-]{20}|postgres(?:ql)?://|(?:api_key|password|client_secret|access_token)["\s]*[:=])',raw),name
    write_json("verification.json",dict(measured_code_sha256=measured, count=len(rows),
        before_responses_sha256=sha(BASE/"responses.jsonl"),before_assessment_sha256=sha(BASE/"assessment.json"),
        uncached_embeddings=summary["embeds"], reviews=summary["reviewed"], matched_citations=summary["total"]["evidence_checked"],
        provider_response_ids_count_only=sum(r.get('provider_calls',0) for r in rows), files_sha256={f:sha(OUT/f) for f in files}))
    files.append("verification.json")
    archive=OUT/"NutriGuide_RAG_90_truoc_sau.zip"
    with ZipFile(archive,"w",compression=ZIP_DEFLATED) as z:
        for name in files:
            z.write(OUT/name,name)
    with ZipFile(archive) as z:
        assert z.testzip() is None and all(z.read(fn)==(OUT/fn).read_bytes() for fn in files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=result_directory, default=OUT.name)
    parser.add_argument('--measured-snapshot', action='store_true',
                        help='Verify the preserved pre-edit Python sources against the recorded SHA-256.')
    args = parser.parse_args()
    OUT = BASE.with_name(args.output)
    if args.measured_snapshot:
        SOURCE = ROOT / '.pytest_cache' / (args.output.replace('rag_live_90_', 'bench90_', 1) + '_snapshot')
    meta, rows, summary, change = compare()
    validate(meta, rows, summary)
    print(json.dumps(change, ensure_ascii=False, indent=2))
