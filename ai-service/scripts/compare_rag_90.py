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
    if SOURCE.suffix == ".zip":
        # The run fingerprint covers rag_app only. The runner is archived separately.
        with ZipFile(SOURCE) as archive:
            names = sorted(n for n in archive.namelist() if re.fullmatch(r"rag_app/[\w]+\.py", n))
            assert names and len(names) == len(set(names))
            measured = hashlib.sha256(b"".join(archive.read(n) for n in names)).hexdigest()
    else:
        measured = hashlib.sha256(b"".join(p.read_bytes() for p in sorted(SOURCE.glob("*.py")))).hexdigest()
    if measured != meta["code_sha256"]:
        raise ValueError("Source hash differs from this run. Use the exact measured snapshot or a separate new run.")
    return measured


def compare():
    old_meta, before = assemble(BASE)
    new_meta, rows = assemble(OUT)
    after, unseen = rows[:len(before)], rows[len(before):]
    assert len(before) == 90 and len(unseen) in (0, 40)
    check_measured_source(new_meta)
    # The added questions are evaluated separately. Only compare the shared prefix.
    for k in MATCH:
        if unseen and k in ("questions_sha256", "review_sha256"):
            continue
        assert new_meta[k] == old_meta[k], k
    for key, value in old_meta["review_sha256"].items():
        assert new_meta["review_sha256"][key] == value, key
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
                  matched={k: old_meta[k] for k in MATCH})
    for a, b in zip(before, after, strict=True):
        assert (a["level"], a["topic"]) == (b["level"], b["topic"])
    same = [r for r in after if r["response"].get("model") and
            r["response"]["model"] == r["before"]["response"].get("model")]
    if same:
        change["same_model"] = {"before": summarize([r["before"] for r in same])["total"],
                                "after": summarize(same)["total"]}
    full = summarize(rows)
    if unseen:
        change["unseen"] = summarize(unseen)["total"]
        change["all"] = full["total"]
        write_json("summary_90.json", new)
        write_json("summary_new_40.json", summarize(unseen))
    write_json("comparison.json", change)
    write_json("summary.json", full)
    save_csv(rows, OUT)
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
    if unseen:
        version_note = ""
        if SOURCE != ROOT / "rag_app":
            version_note = ("<p><strong>Phiên bản đã đo</strong> &nbsp; Kết quả API thuộc bản "
                            f"<code>{new_meta['code_sha256'][:12]}</code>. Các thay đổi sau lượt đo "
                            "chỉ được kiểm thử ngoại tuyến. Không cộng điểm cho các bản sửa sau đó.</p>")
        fallback_count = full["engine"].get("GPT dự phòng", {}).get("n", 0)
        paired = f"""<section>{version_note}
        <p>Trong {len(rows)} câu, {fallback_count} lượt dùng GPT dự phòng. Có {full["errors"].get("gemini_generate_429",0)} lượt ghi nhận HTTP 429 khi gọi Gemini để sinh câu trả lời.
        Trên cùng 90 câu, thời gian trung bình thay đổi {fmt(-change['mean_reduction_pct'])}% và số câu không đạt thay đổi từ {t["F"]} thành {u["F"]}.</p>
        <p>Chỉ so sánh trước và sau trên cùng 90 câu. Nhóm mới được chấm riêng, chưa có kết quả trước sửa.</p></section>""" + paired
        paired += f"""<h2>40 câu mới</h2>
        {table([("Câu mới",change["unseen"])])}
        <p>Chưa có số liệu trước sửa cho nhóm này. Không tính nhóm này vào chênh lệch trên 90 câu cũ.</p>"""
        if same:
            paired += "<h2>Đối chiếu các câu dùng cùng mô hình ở hai lần</h2>" + table([
                ("Trước", change["same_model"]["before"]), ("Sau", change["same_model"]["after"])])
            paired += "<p>Đây là tập con theo mô hình thực sự trả lời. Thời gian chờ chuyển dự phòng có thể khác nhau.</p>"
    no_review = [r["id"] for r in after if not r.get("review", {}).get("attempts")]
    findings = f"""<h2>Chi tiết trên 90 câu cũ</h2>
    <p>{new["embeds"]} lượt nhúng, {new["retrievals"]} lượt gửi bằng chứng cho mô hình, {new["reviewed"]} lượt có bước kiểm chứng và {u["evidence_checked"]} lượt trả lời có trích dẫn khớp dòng. Chỉ {u["P"]} lượt đạt đủ yêu cầu về nội dung.</p>
    <p>Các lượt không có ý để kiểm chứng gồm {links(no_review)}. Đã ghi nhận {new["status"].get("needs_clarification",0)} lượt hỏi bổ sung. Mô hình có thể xuất hiện trong nhật ký dù người dùng chỉ nhận thông báo hoặc câu hỏi làm rõ.</p>
    <p>Truy xuất trung bình {new["stages"]["retrieval"]["avg_ms"]} ms. Các lượt phải sửa nháp mất trung bình {fmt(new["revised"]["True"]["avg_ms"]/1000)} giây cả lượt. Các lượt không sửa mất {fmt(new["revised"]["False"]["avg_ms"]/1000)} giây. Các câu cần sửa có thể vốn đã khó hơn.</p>
    <h2>Giới hạn phép đo</h2><p>Đây là bộ câu hỏi đã dùng khi phân tích lỗi. Mỗi câu chỉ chạy một lần cho mỗi phiên bản, với cùng chỉ mục và cùng tiêu chí. Phép đo từng câu riêng lẻ chưa đánh giá hội thoại nhiều lượt.</p>
    <p>Các câu chưa đạt được phân loại ở từng mục bên dưới. Thông báo thiếu căn cứ, lỗi kỹ thuật và câu chỉ đáp ứng một phần đều không được tính điểm đạt.</p>"""
    (OUT/"index.html").write_text(html(new_meta, rows, full, paired, findings), encoding="utf-8")
    return new_meta, rows, full, change


def validate(meta, rows, summary):
    doc = (OUT / "index.html").read_text("utf8")
    articles = re.findall(r'<article id="(RAG-\d+)"(.*?)</article>', doc, re.S)
    assert len(articles) == len(rows) and len(rows) in (90, 130)
    csv_name = f"ket_qua_{len(rows)}.csv"
    def csv_data(name):
        with (OUT / name).open(encoding="utf-8-sig", newline="") as f:
            lines = list(csv.reader(f))
        assert len(lines) == (91 if name == "so_sanh_90.csv" else len(rows)+1) and all(len(l)==len(lines[0]) for l in lines)
        return lines[1:]
    pairs = {line[0]:line for line in csv_data("so_sanh_90.csv")}
    for x,(qid,element),line in zip(rows,articles,csv_data(csv_name),strict=True):
        assert line[0] == x["id"] == qid and line[4] == x["question"]
        assert line[5].removeprefix("'") == x["response"].get("answer","")
        assert line[9] == LABEL[x["grade"]] and line[10] == x["comment"]
        assert int(line[11]) == x["latency_ms"]
        assert all(v in unescape(element) for v in (x["response"].get("answer",""),x["question"],x["comment"]))
        if "before" in x:
            pair = pairs.pop(qid)
            assert pair[1] == x["question"] and pair[11] == line[5] and pair[4] == line[9] and pair[6] == line[11]
            assert x["before"]["response"].get("answer","") in unescape(element)
        if len(rows) == 130:
            assert x["response"]["response_strategy"] == "evidence_rag"
            assert not x["response"]["history_saved"]
            assert x["response"]["timings_ms"]["embedding_cache_hit"] == 0
            assert 1 <= len(x["retrieved"]) <= 7
            if x["response"].get("answer_origin") == "static":
                assert x["response"]["status"] in ("insufficient_evidence", "needs_clarification")
                assert not x["response"]["citations"] and x["grade"] != "P"
        if x["answered"]:
            assert x["verified"] and not x["response"]["history_saved"]
            assert not x["response"].get("meal_result") and not x["response"].get("food_result")
            assert x["response"]["timings_ms"]["embedding_cache_hit"] == 0
            assert 1 <= len(x["retrieved"]) <= 7 and x["review"]["attempts"] in (1,2)
    measured = check_measured_source(meta)
    assert not pairs
    files = ["index.html",csv_name,"so_sanh_90.csv","responses.jsonl","assessment.json","run.json","summary.json","comparison.json"]
    if len(rows)>90:
        files.extend(["summary_90.json", "summary_new_40.json"])
    if (OUT/"GHI_CHU.md").exists():
        files.append("GHI_CHU.md")
    if (OUT/"checks_offline.json").exists():
        checks = read(OUT/"checks_offline.json")
        assert checks["offline_only"] and checks["measured_code_sha256"] == measured
        assert checks["responses_sha256"] == sha(OUT/"responses.jsonl")
        files.append("checks_offline.json")
    for name in files:
        raw = (OUT/name).read_text("utf-8-sig")
        assert not re.search(r'(?i)(?:AIza[\w-]{30}|sk-(?:proj-)?[\w-]{22}|Bearer [\w.-]{20}|postgres(?:ql)?://|(?:api_key|password|client_secret|access_token)["\s]*[:=])',raw),name
    write_json("verification.json",dict(measured_code_sha256=measured, count=len(rows),
        before_responses_sha256=sha(BASE/"responses.jsonl"),before_assessment_sha256=sha(BASE/"assessment.json"),
        uncached_embeddings=summary["embeds"], reviews=summary["reviewed"], matched_citations=summary["total"]["evidence_checked"],
        provider_response_ids_count_only=sum(r.get('provider_calls',0) for r in rows), files_sha256={f:sha(OUT/f) for f in files}))
    files.append("verification.json")
    archive=OUT/f"NutriGuide_RAG_{len(rows)}_truoc_sau.zip"
    with ZipFile(archive,"w",compression=ZIP_DEFLATED) as z:
        for name in files:
            z.write(OUT/name,name)
    with ZipFile(archive) as z:
        assert z.testzip() is None and all(z.read(fn)==(OUT/fn).read_bytes() for fn in files)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument('--baseline', type=result_directory, help='Earlier 90-question run')
    parser.add_argument('--output', type=result_directory, default=OUT.name)
    parser.add_argument('--measured-snapshot', action='store_true',
                        help='Verify the preserved pre-edit Python sources against the recorded SHA-256.')
    args = parser.parse_args()
    OUT = BASE.with_name(args.output)
    if args.baseline:
        BASE = BASE.with_name(args.baseline)
    if args.measured_snapshot:
        SOURCE = OUT / 'measured_code.zip'
        if not SOURCE.exists():
            SOURCE = ROOT / '.pytest_cache' / (args.output.replace('rag_live_90_', 'bench90_', 1) + '_snapshot')
    meta, rows, summary, change = compare()
    validate(meta, rows, summary)
    print(json.dumps(change, ensure_ascii=False, indent=2))
