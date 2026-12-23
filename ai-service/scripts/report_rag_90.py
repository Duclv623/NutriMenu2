"""Produce the offline report from recorded turns and a separate, blind-to-generation review."""
import csv
import hashlib
import json
import math
import re
import statistics
from collections import Counter
from html import escape as esc
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'docs' / 'rag_live_90'
LABEL = {'P': 'Đạt', 'M': 'Một phần', 'F': 'Không đạt', 'E': 'Lỗi dịch vụ'}
def read(path):
    return json.loads(path.read_text('utf-8'))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fmt(n):
    return f'{n:.2f}'.replace('.', ',')


def pct(n, total):
    return f'{100*n/total:.1f}%'.replace('.', ',') if total else '—'


def metrics(rows):
    if not rows:
        return {}
    times = sorted(r['latency_ms'] for r in rows)
    count = len(rows)
    grades = Counter(r['grade'] for r in rows)
    return dict(n=count, **{k: grades[k] for k in LABEL},
                passed_pct=round(grades['P']*100/count, 2),
                avg_ms=round(statistics.mean(times), 2), median_ms=statistics.median(times),
                p95_ms=times[math.ceil(.95*count)-1], max_ms=max(times),
                under_10s=sum(t < 10000 for t in times),
                pass_under_10s=sum(r['grade']=='P' and r['latency_ms'] < 10000 for r in rows),
                retrieved_ref=sum(r['ref_hit'] for r in rows),
                cited_ref=sum(r['ref_cited'] for r in rows),
                evidence_checked=sum(r['verified'] for r in rows))


def assemble(base=BASE):
    meta = read(base/'run.json')
    raw = base/'responses.jsonl'
    records = [json.loads(s) for s in raw.read_text('utf-8').splitlines()]
    notes = read(base/'assessment.json')
    assert sha(raw) == notes['responses_sha256'], 'Re-review changed responses'
    review, questions = {}, []
    for name, fingerprint in meta['review_sha256'].items():
        path = ROOT/'evals'/f'{name}_review.json'
        assert sha(path)==fingerprint
        review.update({c['id']:c for c in read(path)['cases']})
        questions.extend(read(ROOT/'evals'/f'{name}.json')['cases'])
    assert hashlib.sha256(json.dumps(questions,sort_keys=True).encode()).hexdigest()==meta['questions_sha256']
    n = 130 if 'rag_unseen_40' in meta['review_sha256'] else 90
    assert len(records)==len(review)==len(notes['cases'])==len(questions)==n
    assert len({r['id'] for r in records}) == meta['completed'] == n
    corpus = {c['id']:c for c in map(json.loads, (ROOT/'storage'/'gemini-hybrid'/'chunks.jsonl').read_text('utf-8').splitlines())}
    rows=[]
    for item, row in zip(questions, records, strict=True):
        assert all(row.get(k)==v for k,v in item.items())
        qid=row['id']
        c=review[qid]
        h=notes['cases'][qid]
        r=row['response']
        ev=row.get('review') or {}
        citations=r.get('citations',[])
        got={x['id']:x['chunk'] for x in row.get('retrieved',[])}
        cited={x['id']:x['chunk_id'] for x in citations}
        refs=set(c['reference_chunks'])
        used=set(re.findall(r'\[(C\d+)\]',r.get('answer','')))
        norm=lambda s: ' '.join(s.split())
        supported=set()
        for e in ev.get('literal_evidence') or []:
            key=e['citation_id']
            if key in got and e['lines'] and all(norm(line) and norm(line) in norm(corpus[got[key]]['text']) for line in e['lines']):
                supported.add(key)
        lines_ok=bool(used) and used==set(cited) and used<=supported and all(got.get(k)==v for k,v in cited.items())
        tm=r.get('timings_ms',{})
        failure=[k.removeprefix('failed_') for k in row['trace'] if k.startswith('failed_')]
        verified=bool(r.get('response_strategy')=='evidence_rag' and r.get('retrieval_method')=='dense'
                      and r.get('model') and r.get('grounding_model') and ev.get('attempts')
                      and 'provider_gemini_embed' in row['trace'] and 'draft_generation' in tm
                      and ('grounding_review' in tm or 'revision_review' in tm) and lines_ok)
        grade=h['verdict']
        if grade=='P' and not verified:
            print('CHECK',qid,used,cited,supported,r.get('model'),tm.keys())
            raise ValueError('No passing grade without a complete trace and corresponding source lines')
        assert grade in LABEL
        rows.append(dict(**row, focus=c['focus'], personal=c.get('check_personal_context',False),
                         refs=sorted(refs),ref_hit=bool(refs & set(got.values())),ref_cited=bool(refs & set(cited.values())),
                         grade=grade,comment=h['comment'],verified=verified,lines_ok=lines_ok,
                         engine=('GPT dự phòng' if (r.get('model') or '').startswith('gpt-') else
                                 'Gemini' if (r.get('model') or '').startswith('gemini-') else 'Không có mô hình'),
                         failures=failure,
                         group_name='50 câu RAG' if len(rows)<50 else '40 câu thường gặp' if len(rows)<90 else '40 câu mới',
                         revised='revision_generation' in tm or 'revision_review' in tm,
                         answered=r.get('status')=='answered'))
    return meta,rows


def summarize(rows):
    errors = Counter(code for row in rows for code in row['failures'])
    stages = {}
    for key in ('embedding','retrieval','draft_generation','grounding_review','revision_generation','revision_review','api_wait_ms'):
        vals=[row['response']['timings_ms'][key] for row in rows if key in row['response'].get('timings_ms',{})]
        if vals:
            stages[key]=dict(n=len(vals),avg_ms=round(statistics.mean(vals)),median_ms=statistics.median(vals))
    summary=dict(total=metrics(rows), stages=stages,errors=errors,
                 dense=sum(x['response'].get('retrieval_method')=='dense' for x in rows),
                 embeds=sum('provider_gemini_embed' in x['trace'] for x in rows),
                 cached=sum(x['response'].get('timings_ms',{}).get('embedding_cache_hit',0) for x in rows),
                 drafts=sum('draft_generation' in x['response'].get('timings_ms',{}) for x in rows),
                 retrievals=sum(bool(x.get('retrieved')) for x in rows),
                 reviewed=sum(bool(x.get('review',{}).get('attempts')) for x in rows),
                 revision_count=sum(x['revised'] for x in rows),
                 origins=Counter(x['response'].get('answer_origin', 'error') for x in rows),
                 notices=[x['id'] for x in rows if x['response'].get('answer_origin')=='static'],
                 limited=[x['id'] for x in rows if x['answered'] and 'intake_suitability_decision' in
                          (x.get('review',{}).get('unresolved_goals') or [])],
                 attempts=Counter(x.get('review',{}).get('attempts',0) for x in rows),
                 status=Counter(x['response'].get('status','error') for x in rows),
                 answered_but_not_pass=[x['id'] for x in rows if x['answered'] and x['grade']!='P'],
                 slowest=max(rows,key=lambda r:r['latency_ms'])['id'])
    for group in ('group_name','level','engine','revised','personal'):
        summary[group]={str(k):metrics([x for x in rows if x[group]==k]) for k in dict.fromkeys(x[group] for x in rows)}
    return summary


def save_csv(rows, base=BASE):
    with (base/f'ket_qua_{len(rows)}.csv').open('w',encoding='utf-8-sig',newline='') as fh:
        writer=csv.writer(fh)
        writer.writerow(['Mã','Bộ đề','Độ khó','Chủ đề','Câu hỏi','Phản hồi gốc','Hỏi thêm','Lưu ý gốc','Mục tiêu chấm',
            'Kết quả','Nhận xét','Tổng (ms)','Dưới 10 giây','Trạng thái','Mô hình','Kiểm chứng','Kiểm tra vết đạt',
            'Truy xuất','Lượt kiểm','Nhúng (ms)','Tìm kiếm (ms)','Nháp (ms)','Kiểm (ms)','Sửa (ms)','Kiểm lại (ms)',
            'Lỗi API trước kết quả','Nguồn trích dẫn','Đoạn truy xuất','Đoạn gợi ý','Có trích đoạn gợi ý','Thời điểm UTC',
            'Nguồn phản hồi','Cần ngữ cảnh cá nhân','Ý chưa giải quyết','Góp ý khi kiểm chứng'])
        for row in rows:
            r=row['response']
            t=r.get('timings_ms',{})
            cells=[row['id'],row['group_name'],row['level'],row['topic'],row['question'],r.get('answer',''),
                   r.get('clarification_question'),'\n'.join(r.get('warnings',[])),row['focus'],LABEL[row['grade']],
                   row['comment'],row['latency_ms'],int(row['latency_ms']<10000),r.get('status',row.get('error')),
                   r.get('model'),r.get('grounding_model'),int(row['verified']),r.get('retrieval_method'),
                   row.get('review',{}).get('attempts',0),
                   *(t.get(key) for key in ('embedding','retrieval','draft_generation','grounding_review','revision_generation','revision_review')),
                   ', '.join(row['failures']), '\n'.join(f"{c['id']} · {c['title']} · {c['section']} · {c['chunk_id']}" for c in r.get('citations',[])),
                   ', '.join(x['chunk'] for x in row.get('retrieved',[])),', '.join(row['refs']),int(row['ref_cited']),row['at'],
                   r.get('answer_origin'), int(row['personal']),
                   ', '.join(row.get('review',{}).get('unresolved_goals') or []),
                   '\n'.join(row.get('review',{}).get('server_rejections') or [])]
            writer.writerow(["'"+v if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r')) else v for v in cells])

def block(row):
    r=row['response']
    g=row['grade']
    rev=row.get('review',{})
    evs=rev.get('literal_evidence') or []
    parts=[]
    for c in r.get('citations',[]):
        lines=list(dict.fromkeys(line for e in evs if e['citation_id']==c['id'] for line in e['lines']))
        title=esc(c['title'])
        src=c.get('source_url','')
        if src.startswith('https://'):
            title=f'<a href="{esc(src)}" target="_blank" rel="noreferrer">{title} ↗</a>'
        excerpt=esc('\n'.join(lines) or c['quote'])
        parts.append(f"""<details><summary>{esc(c['id'])} · {title}</summary>
        <div class="source">{esc(c['section'])} · {esc(c['chunk_id'])}</div>
        <blockquote>{excerpt}</blockquote></details>""")
    times=r.get('timings_ms',{})
    def ms(k):
        return '—' if k not in times else str(times[k])
    trace=' · '.join(f"{label} {ms(key)}" for key,label in (
        ('embedding','Nhúng'),('retrieval','Truy xuất'),('draft_generation','Nháp'),
        ('grounding_review','Kiểm'),('revision_generation','Sửa'),('revision_review','Kiểm lại')))
    got=''.join(f"<li>{esc(x['id'])} · {esc(x['source'])} · {esc(x['chunk'])} · {x['score'] if x['score'] is not None else 'liên kết'}</li>" for x in row.get('retrieved',[]))
    warnings=''.join(f'<li>{esc(w)}</li>' for w in r.get('warnings',[]))
    feedback=esc(' · '.join(rev.get('server_rejections') or []))
    status=esc(r.get('status',row.get('error','')))
    flag='Khớp dòng trích dẫn' if row['verified'] else 'Chưa có câu trả lời được kiểm chứng'
    if r.get('answer_origin')=='static':
        flag='Thông báo hệ thống sau kiểm chứng' if rev.get('attempts') else 'Bản nháp không có ý để kiểm chứng'
    elif r.get('status') == 'needs_clarification' and not row['verified']:
        flag='Câu hỏi bổ sung của hệ thống, chưa có ý được kiểm chứng'
    elif 'intake_suitability_decision' in (rev.get('unresolved_goals') or []):
        flag+=' · Có lưu ý tự động về giới hạn cá nhân hóa'
    text=esc(r.get('answer','')) or 'Không nhận được phản hồi.'
    if r.get('clarification_question'):
        text+='\n\n'+esc(r['clarification_question'])
    before = row.get('before')
    comparison = ''
    if before:
        old = before['response']
        old_text = '\n\n'.join(filter(None, [old.get('answer'), old.get('clarification_question')]))
        label = LABEL[before['grade']]
        change = fmt((row['latency_ms']-before['latency_ms'])/1000)
        comparison = f"""<details class="prior"><summary>Trước khi sửa · {label} · {fmt(before['latency_ms']/1000)} giây
        &nbsp; (chênh lệch sau − trước &nbsp; {change} giây)</summary>
        <div class="answer">{esc(old_text)}</div><div class="target">{esc(before['comment'])}</div></details>"""
    return f"""<article id="{row['id']}" data-grade="{g}" data-batch="{row['group_name']}" data-engine="{row['engine']}" data-ms="{row['latency_ms']}" data-a="{int(row['answered'])}" data-change="{row.get('change','')}">
    <div class="line"><span>{row['id']} &nbsp; / &nbsp; {esc(row['level'])} &nbsp; / &nbsp; {esc(row['topic'])}</span>
    <span><b class="{g}">{LABEL[g]}</b> &nbsp; {fmt(row['latency_ms']/1000)} giây</span></div>
    <h3>{esc(row['question'])}</h3>
    <div class="answer">{text}</div>
    <div class="comment"><strong>Nhận xét</strong> &nbsp; {esc(row['comment'])}
    <div class="target">Tiêu chí · {esc(row['focus'])}</div></div>{comparison}
    <div class="line"><span>{esc(r.get('model') or 'Không có mô hình trả lời')} · {status} · {rev.get('attempts',0)} lượt kiểm</span><span>{flag}</span></div>
    <details><summary>Bằng chứng, lưu ý và thời gian từng bước</summary>
    <p>{trace} (ms)</p>
    <p>Ghi nhận khi gọi API · {esc(', '.join(row['failures']) or 'Không có mã lỗi')}<br>
    Mô hình kiểm · {esc(r.get('grounding_model') or '—')} &nbsp; | &nbsp; {esc(row['at'])}</p>
    {''.join(parts)}
    <details><summary>Các đoạn truy xuất và điểm cosine</summary><ul>{got}</ul>
    <p>Đoạn gợi ý chấm · {esc(', '.join(row['refs']))}</p></details>
    <details><summary>Lưu ý đi kèm câu trả lời</summary><ul>{warnings}</ul></details>
    {'<p>Góp ý trong quá trình kiểm chứng · '+feedback+'</p>' if feedback else ''}</details></article>"""


STYLE="""
*{box-sizing:border-box}body{margin:0;background:#f5f6f2;color:#173337;font:16px/1.57 system-ui,sans-serif}main{max-width:1070px;margin:auto;padding:34px 24px 100px}
header{padding:30px 34px;background:#123b3c;color:white;border-radius:16px}h1{font-size:clamp(26px,4vw,40px);margin:.2em 0;line-height:1.2;letter-spacing:-.03em}header p{color:#d4e5de;max-width:800px;margin-bottom:0}small{font-weight:700;letter-spacing:.12em;color:#ace7cc}
h2{font-size:23px;margin:30px 0 12px}h3{font-size:20px;line-height:1.4;margin:13px 0}
a{color:#126355}summary{cursor:pointer;color:#205f56;font-weight:600;overflow-wrap:anywhere;padding:6px 0}
article,section{background:white;padding:22px 26px;border:1px solid #d9e3dd;border-radius:12px;margin:14px 0;scroll-margin-top:145px}
section{padding:14px 20px}.stats{display:grid;grid-template-columns:repeat(4,1fr);margin:25px 0 0;gap:16px}.stats div{border-top:1px solid #5e817b;padding-top:8px;font-size:14px}.stats strong{display:block;font-size:28px;color:#fff}
.line{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#516968;font-size:14px}.line b{padding:4px 10px;border-radius:5px}.P{background:#def4e8;color:#0a6247}.M{background:#fff0ce;color:#80480c}.F,.E{background:#ffe4da;color:#942627}
.answer,blockquote{white-space:pre-wrap;overflow-wrap:anywhere}blockquote{border-left:3px solid #91a69e;margin:6px 0 12px;padding-left:16px;color:#34504d}
.comment{border-left:3px solid #368276;background:#f0f7f4;padding:12px 15px;margin:15px 0}.target,.source{font-size:14px;color:#48615c;margin-top:4px}
details{font-size:15px;overflow-wrap:anywhere}details details{padding-left:12px;border-top:1px solid #eee}nav{display:flex;flex-wrap:wrap;gap:8px;padding:12px 0;background:#f5f6f2;position:sticky;top:0;border-bottom:1px solid #cbdcd2}input,select,button{padding:9px 10px;border:1px solid #b5c8c4;border-radius:6px;background:white;color:#174846;font:inherit;font-size:14px;max-width:100%}input{flex:1;min-width:145px}button{cursor:pointer;background:#165d55;color:white}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px;background:white;white-space:nowrap}td,th{text-align:right;padding:10px 11px;border-bottom:1px solid #e3ece6}th{color:#e1f3eb;background:#24514f}td:first-child,th:first-child{text-align:left}tbody tr:first-child{font-weight:bold;background:#e0ede9}
@media(max-width:720px){main{padding:14px}.stats{grid-template-columns:1fr 1fr}header,article{padding:16px}nav{position:static}select{flex:1}}
@media print{nav,button{display:none}main{padding:0}article{break-inside:avoid}body{font-size:12px;background:white}header{print-color-adjust:exact}table{font-size:10px}td,th{padding:5px}}
"""

SCRIPT="""
const by=id=>document.getElementById(id);
const all=[...document.querySelectorAll('article')];
const norm=s=>s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replaceAll('đ','d');
const filters=['grade','engine','batch','speed'];
function update(){
 const q=norm(by('query').value.trim()), speed=by('speed').value;
 const found=all.filter(x=>{
  let d=x.dataset;
  let keep=filters.slice(0,3).every(f=>!by(f).value||by(f).value===d[f])
   && (!q||norm(x.textContent).includes(q))
    && (!speed||(speed==='slow'?+d.ms>=10000:speed==='fast'?+d.ms<10000:speed==='miss'?d.grade!=='P'&&d.a==='1':speed===d.change));
  x.hidden=!keep;return keep;
 });
 const n=found.length, p=found.filter(x=>x.dataset.grade==='P').length;
 by('counter').textContent='Hiện '+n+'/'+all.length+' câu · '+p+' đạt'+(n?' · Trung bình '+(found.reduce((s,x)=>s+Number(x.dataset.ms),0)/n/1000).toFixed(2).replace('.',',')+' giây':'');
}
function clearFilters(){for (let f of [...filters,'query']) by(f).value='';update()}
by('clear').onclick=clearFilters;
for(let a of document.querySelectorAll('a[href^="#RAG-"]')) a.onclick=clearFilters;
by('order').onchange=()=>{const slow=by('order').value==='time';
 all.sort((a,b)=>slow?b.dataset.ms-a.dataset.ms:a.id.localeCompare(b.id,'en',{numeric:true})).forEach(x=>by('cases').append(x))};
for(let f of [...filters,'query'])by(f).oninput=update;
update();
"""


def table(series):
    out=['<div class="scroll"><table><thead><tr><th>Nhóm</th><th>Số câu</th><th>Đạt</th><th>Một phần</th><th>Không đạt</th><th>Lỗi</th><th>Tỷ lệ đạt</th><th>TB (s)</th><th>Trung vị</th><th>P95</th><th>&lt;10 s</th></tr></thead><tbody>']
    for label,d in series:
        out.append('<tr>'+''.join(f'<td>{v}</td>' for v in [esc(label),d['n'],d['P'],d['M'],d['F'],d['E'],
            pct(d['P'],d['n']),*(fmt(d[k]/1000) for k in ('avg_ms','median_ms','p95_ms')),d['under_10s']])+'</tr>')
    return ''.join(out)+'</tbody></table></div>'


def dropdown(key, header, pairs):
    return f'<select id="{key}" aria-label="{header}"><option value="">{header}</option>'+''.join(f'<option value="{esc(k)}">{esc(v)}</option>' for k,v in pairs)+'</select>'


def html(meta, rows, s, paired='', findings=''):
    t=s['total']
    n=len(rows)
    personal_limits = sum('intake_suitability_decision' in (x.get('review',{}).get('unresolved_goals') or [])
                          and bool(x['response'].get('citations')) for x in rows)
    description='50 câu kiến thức và phản biện, 40 câu thường gặp' + (', 40 câu mới' if n==130 else '')
    bad=len(s['answered_but_not_pass'])
    tags=[('Tỷ lệ đạt đầy đủ',pct(t['P'],n)),('Trung bình',fmt(t['avg_ms']/1000)+' s'),
          ('Trung vị',fmt(t['median_ms']/1000)+' s'),('Dưới 10 giây',str(t['under_10s'])+f'/{n}')]
    groups=[('Toàn bộ',t),*s['group_name'].items(),*((k,v) for k,v in s['level'].items() if k!='Thường gặp'),
            ('Cần ngữ cảnh cá nhân',s['personal']['True']),*s['engine'].items(),
            *[('Có bước sửa' if k=='True' else 'Không ghi nhận sửa',v) for k,v in s['revised'].items()]]
    filters=(dropdown('grade','Mọi kết quả',LABEL.items())+
             dropdown('batch','Mọi bộ câu hỏi',[(k,k) for k in s['group_name']])+
             dropdown('engine','Mọi mô hình',[(k,k) for k in s['engine']])+
             dropdown('speed','Mọi lượt',[('fast','Dưới 10 giây'),('slow','Từ 10 giây'),('miss','Đã trả lời nhưng chưa đạt')]
                      + ([('gain','Mới đạt'),('loss','Mất điểm đạt'),('kept','Đạt cả hai lần'),
                          ('pending','Chưa đạt cả hai lần')] if paired else [])))
    errors=' · '.join(f'{esc(k)} × {v}' for k,v in s['errors'].items()) or 'Không ghi nhận'
    stages={'embedding':'Nhúng','retrieval':'Truy xuất','draft_generation':'Sinh nháp','grounding_review':'Kiểm chứng','revision_generation':'Sinh lại','revision_review':'Kiểm lại','api_wait_ms':'Chờ giới hạn API'}
    pipeline=''.join(f"<li>{stages[k]} · {v['avg_ms']} ms trung bình trong {v['n']} lượt</li>" for k,v in s['stages'].items())
    if not paired and n == 90:
        findings = f"""    <h2>Điểm cần cải thiện</h2>
    <ol>
    <li><strong>Hỏi lại khi thiếu dữ liệu.</strong> Trong 10 câu cần ngữ cảnh cá nhân, không có câu nào đạt trọn vẹn. Ở <a href="#RAG-72">câu 72</a>, mô hình vừa khẳng định một lượng sữa là phù hợp vừa thừa nhận thiếu thông tin. Cần kiểm tra mâu thuẫn giữa kết luận và phần lưu ý.</li>
    <li><strong>Kiểm tra đủ từng vế và đúng đối tượng.</strong> <a href="#RAG-84">Câu 84</a> chỉ định nghĩa một cách nấu. <a href="#RAG-77">Câu 77</a> gán phát biểu về nước lọc cho cà phê. Cần đối chiếu chủ thể và điều kiện của từng ý với dòng nguồn trước khi chấp nhận.</li>
    <li><strong>Giảm thời gian chờ mô hình.</strong> Có {s['revision_count']} lượt sửa nháp, trung bình {fmt(s['revised']['True']['avg_ms']/1000)} giây cả lượt. Truy xuất chỉ mất trung bình {s['stages']['retrieval']['avg_ms']} ms. Nên thử yêu cầu bản nháp ngắn hơn, đo riêng thời gian chuyển dự phòng và giữ nguyên kiểm chứng trong lần đo tiếp theo.</li>
    </ol>"""
    return f"""<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>NutriGuide · Kết quả {n} câu RAG</title><style>{STYLE}</style>
    <main><header><small>NUTRIGUIDE &nbsp; / &nbsp; ĐÁNH GIÁ HỎI ĐÁP</small>
    <h1>{'So sánh trước và sau khi sửa RAG' if paired else f'{n} câu hỏi qua RAG'}</h1>
    <p>{description}. {'Các số dưới đây là kết quả sau khi sửa.' if paired else ''}</p>
    <div class="stats">{''.join(f'<div>{title}<strong>{v}</strong></div>' for title,v in tags)}</div></header>
    {paired}
    <h2>Chất lượng và độ trễ theo nhóm</h2>
    <p>Trong {s['status'].get('answered',0)} lượt hệ thống ghi nhận <code>answered</code>, có <strong>{bad} lượt chưa đạt đầy đủ</strong>.
    Có {t['pass_under_10s']}/{n} lượt vừa đạt vừa dưới 10 giây. Lượt lâu nhất là <a href="#{s['slowest']}">{s['slowest']}</a> với {fmt(t['max_ms']/1000)} giây.</p>
    {table(groups)}
    <p>Các hàng nhóm có giao nhau. Cột thời gian dùng giây. GPT chỉ nhận các lượt dự phòng, nên không dùng bảng này để xếp hạng hai mô hình.</p>
    <section><details open><summary>Chấm như thế nào?</summary>
    <p>Codex đọc lại câu hỏi, câu trả lời, các đoạn bằng chứng và tiêu chí đã soạn trước. Đây là đánh giá nội dung theo kho tài liệu của đồ án, chưa có chuyên gia lâm sàng thẩm định độc lập. Không dùng kết quả làm khuyến cáo điều trị.</p>
    <ul><li><b>Đạt</b> khi trả lời trực tiếp, đủ ý trọng tâm, có dòng bằng chứng cho phần chính và không suy diễn quan trọng. Với câu cần cá nhân hóa, nêu giới hạn và hỏi đúng thông tin còn thiếu có thể đạt.</li>
    <li><b>Một phần</b> khi có nội dung hữu ích nhưng thiếu vế, thiếu điều kiện hoặc có chi tiết chưa được chứng minh.</li>
    <li><b>Không đạt</b> khi sai kết luận chính, lạc đề, trả lời quá chung hoặc từ chối trong khi bộ tham chiếu có căn cứ.</li>
    <li><b>Lỗi dịch vụ</b> khi không có câu trả lời do lỗi kỹ thuật. Mẫu số chung là {n}, chỉ câu đạt đầy đủ được tính vào tử số.</li></ul>
    <p>Có {t['retrieved_ref']}/{n} lượt truy xuất ít nhất một đoạn gợi ý và {t['cited_ref']}/{n} lượt trích ít nhất một đoạn gợi ý. Các nguồn phù hợp khác vẫn được chấp nhận. Một đoạn trùng gợi ý không đủ để kết luận đúng.</p></details>
    <details><summary>Kiểm tra luồng RAG và đối chiếu báo cáo</summary>
    <p>{s['embeds']} lượt gọi nhúng, {s['cached']} lượt dùng lại vector câu hỏi, {s['dense']} lượt tìm kiếm theo vector, {s['retrievals']} lượt có đoạn gửi sang bước sinh, {s['drafts']} lượt ghi nhận bản nháp, {s['reviewed']} lượt kiểm chứng, {s['revision_count']} lượt có sửa. {t['evidence_checked']}/{n} lượt khớp mã trích dẫn với dòng nguồn. Dấu vết xác nhận quy trình, không tự động cho điểm nội dung.</p>
    <p>Có {len(s['notices'])} lượt mang nhãn thông báo hệ thống và {s['status'].get('needs_clarification',0)} lượt cần làm rõ. Có {personal_limits} lượt kèm lưu ý tự động về giới hạn cá nhân hóa. Hệ thống đặt câu hỏi bổ sung về khẩu phần theo đơn vị và dữ kiện còn thiếu.</p>
    <p>Mô hình chỉ nhận câu hỏi và dữ liệu do hệ thống truy xuất, mỗi câu mở một phiên riêng. Tệp chấm dùng sau khi gọi mô hình. Dùng {esc(meta['embedding'])}, ChromaDB cosine, ngưỡng {meta['threshold']}, tối đa {meta['top_k']} đoạn chính và 2 đoạn liên kết với ngân sách bổ sung 840 token. Mô hình soạn nháp và kiểm từng ý, máy chủ kiểm mã và dòng, cho phép sửa một lần. Không thay bằng đáp án mẫu khi API lỗi.</p>
    <p>Chỉ mục lúc đo có {meta['sources']} nguồn và {meta['chunks']} đoạn, nhiều hơn số liệu 33 nguồn và 193 đoạn của báo cáo một nguồn về GL. Bộ {n} câu này khác phép đánh giá mô hình trong báo cáo. Đây là thử nghiệm mới trên mã đã sửa.</p>
    </details>
    <details><summary>Đo thời gian và sự cố API</summary>
    <p>Đo từ khi gọi ChatService.chat đến khi nhận kết quả hoàn chỉnh. Chạy tuần tự, chỉ mục đã nạp, không đăng nhập, không lấy hồ sơ và không lưu lịch sử. Có tính thời gian chờ và đổi nhà cung cấp trong lượt. Không tính Gateway, trình duyệt hay khoảng nghỉ chủ động giữa hai lượt. P95 lấy vị trí làm tròn lên của 95% số lượt sau khi sắp xếp.</p>
    <p>Mỗi lần ghi một phản hồi duy nhất cho từng câu. Khoảng cách tối thiểu giữa hai thời điểm bắt đầu là {fmt(meta['min_interval'])} giây. Từng bước có số lượt khác nhau nên không cộng các trung bình.</p>
    <ul>{pipeline}</ul><p>{errors}</p><p>Mã no_status cho biết không ghi nhận được mã HTTP. Có thể có nhiều sự cố trong cùng lượt. Thời gian của GPT dự phòng gồm cả thời gian đã chờ Gemini.</p>
    <p>Chỉ mục · {esc(meta['revision'])}<br>Mã nguồn · {meta['code_sha256']}</p></details></section>
    {findings}
    <h2>Đáp án và nhận xét từng câu</h2>
    <nav><input id="query" type="search" placeholder="Tìm mã câu hoặc từ khóa" aria-label="Tìm kiếm">{filters}
    <select id="order" aria-label="Sắp xếp"><option value="id">Theo mã câu</option><option value="time">Chậm nhất trước</option></select>
    <button id="clear">Bỏ lọc</button></nav><p id="counter"></p>
    <div id="cases">{''.join(map(block,rows))}</div>
    </main><script>{SCRIPT}</script></html>"""


def main():
    meta, rows = assemble()
    s=summarize(rows)
    save_csv(rows)
    (BASE/'summary.json').write_text(json.dumps(s,ensure_ascii=False,indent=2),encoding='utf-8')
    (BASE/'index.html').write_text(html(meta,rows,s),encoding='utf-8')
    print(json.dumps(s,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()

