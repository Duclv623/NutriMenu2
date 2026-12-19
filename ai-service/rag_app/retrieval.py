import re
import unicodedata
from collections import Counter
from functools import cached_property
from math import log1p
from pathlib import Path

import numpy as np

from rag_app.chroma_index import ChromaIndexError, ChromaVectorIndex
from rag_app.domain import Hit
from rag_app.store import Store

STOPWORDS = set(
    "toi ban minh la va cua co cho thi voi duoc nen nhu nao gi nhung cac mot ve trong khi hay khong the nay ay lam sao bao nhieu nguoi benh tieu duong dai thao duong".split()
)

# Explicitly curated qualifications supplement, rather than displace, top-k hits.
MAX_RELATED_CHUNKS = 2
MAX_RELATED_TOKENS = 840

# Request boilerplate must not qualify a passage for display during an outage.
GENERIC_TERMS = STOPWORDS | set(
    "theo bo y te vien dinh duong tai lieu nguon hoi giai thich toi biet xin vui long "
    "hay noi ve tu van giup can tac dung vai tro loi ich nen the nao an uong hay "
    "what how is the a on of for and do does are in to i should can please tell me".split()
)

# Cross-language terms used only to retrieve candidates for the evidence
# reviewer. They cannot qualify an excerpt when generation is unavailable.
KEYWORD_ALIASES = (
    ("chỉ số đường huyết", "glycemic index", "đo GI"),
    ("thành phần", "nguyên liệu", "ingredients"),
    ("nhà hàng", "restaurant", "eating out", "order wisely"),
    ("siêu thị", "mua thực phẩm", "grocery shopping"),
    ("ca đêm", "làm ca", "shift workers"),
    ("ăn chay", "đạm thực vật", "vegetarian", "plant protein"),
    ("bớt mặn", "ít muối", "nêm món ăn", "seasoning", "sodium"),
    ("giảm cân", "cân nặng", "weight loss"),
    ("tráng miệng", "dessert"),
    ("bữa ăn", "đều bữa", "meal timing"),
    ("chia đĩa", "đĩa ăn", "plate method", "non starchy vegetables"),
    ("vận động", "hoạt động thể chất", "physical activity"),
    ("đếm carb", "đếm carbohydrate", "carb counting", "carbs measured"),
    ("loại carb", "loại carbohydrate", "kinds of carbs"),
    ("chất xơ", "fiber"), ("trái cây", "fruits"), ("rau", "vegetables"),
)


def substantial_match(terms: set[str], matched) -> bool:
    """An exact subject phrase or distinctive single term, before query expansion."""
    subject = {t for t in terms if "_" not in t} - GENERIC_TERMS
    if not subject:
        return False
    if len(subject) == 1:
        term = next(iter(subject))
        return len(term) >= 4 and term in matched
    return (len(subject & matched) >= len(subject) / 2
            and any(t in matched and "_" in t and set(t.split("_")) <= subject
                    for t in terms))

# Equivalent names only: sugar and starch are not synonyms for all carbohydrate.
NUTRIENT_SYNONYMS = (
    ("carb", "carbs", "carbohydrate", "carbohydrates", "glucid", "chất bột đường"),
    ("đạm", "chất đạm", "protein", "protid"),
    ("mỡ", "chất béo", "lipid"),
)


def fold(text: str) -> str:
    text = text.lower().replace("đ", "d")
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def tokens(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", fold(text))
    unigrams = [w for w in words if w not in STOPWORDS]
    bigrams = [
        a + "_" + b
        for a, b in zip(words, words[1:], strict=False)
        if a not in STOPWORDS or b not in STOPWORDS
    ]
    return unigrams + bigrams


def _keyword_tokens(text):
    # Accent folding would otherwise discard the acronym GI as Vietnamese "gì".
    return tokens(re.sub(r"\bGI\b", "glycemicindex", text))


def is_noodle_meal_advice(query: str) -> bool:
    q = fold(query)
    return bool(
        re.search(r'\b(?:an|bua sang|sang)\b.*\b(?:pho|bun|(?<!banh )mi|mien|hu tieu)\b', q)
        and not re.search(r'\b(?:so sanh|nhanh hon|chi so duong huyet|calo|kcal|thanh phan|thuc don|bang)\b', q)
        and not re.search(r'\bGI\b', query)
    )


def expand_query(query: str) -> str:
    terms = {
        "calo": "năng lượng kcal",
        "tiểu đường": "đái tháo đường",
        "ăn vặt": "bữa phụ",
        "chất xơ": "rau ngũ cốc",
        "không thêm đường": "no added sugar",
        "không đường": "sugar free sugar substitutes moderation",
        "zero sugar": "sugar free sugar substitutes moderation",
        "đường ăn kiêng": "sugar substitutes sugar alcohols",
        "chất tạo ngọt": "sugar substitutes sugar alcohols",
        "polyol": "sugar alcohols",
        "đọc nhãn": "food labels serving size total carbs added sugars",
        "khẩu phần": "serving size servings per container",
        "ngũ cốc": "cereals whole grain fiber added sugar",
        "nêm": "seasoning herbs spices sodium",
        "sữa chua": "yogurt dairy carbohydrates",
        "sữa không đường": "unsweetened dairy carbohydrates nutrition facts label",
    }
    q = fold(query)
    if re.search(r'\b(?:ca nhan hoa|nhu cau)\b', q) and "nang luong" in q:
        terms.pop("khẩu phần")
        terms["năng lượng"] = "cân nặng thói quen ăn uống tình trạng sức khỏe mức năng lượng cá nhân hóa"
    if "protein" in q and re.search(r'\b(?:ty le|phan tram|tong nang luong)\b', q):
        terms["protein"] = "chất đạm protein nhu cầu tổng năng lượng"
    if re.search(r'\b(?:natri|sodium)\b', q) and "muoi" in q:
        terms["muối"] = "mg Na natri muối ăn nhạt chứa nhiều muối"
    expanded = query + " " + " ".join(v for k, v in terms.items() if re.search(r'\b' + fold(k) + r'\b', q))
    for aliases in NUTRIENT_SYNONYMS:
        present = [alias for alias in aliases if re.search(r'\b' + fold(alias) + r'\b', q)]
        if present:
            expanded += " " + " ".join(alias for alias in aliases if alias not in present)
    if re.search(r'\b(?:an|bua sang|sang)\b.*\b(?:pho|bun|mi|mien|hu tieu)\b', fold(query)):
        # Everyday dish questions still need meal/portion principles when the
        # approved sources cannot prescribe a particular bowl of that dish.
        expanded += " meal planning portion size eating out carbohydrate"
        if is_noodle_meal_advice(query):
            expanded += " noodle dishes less noodles more vegetables clear soup lean meat"
    return expanded


class Retriever:
    def __init__(self, store: Store, *, chroma_path: Path | None = None):
        self.chunks, self.vectors, self.metadata = (
            store.load_index() if chroma_path is None else store.load_index(include_vectors=False)
        )
        self.chroma = None
        if chroma_path is not None and self.chunks and self.metadata.get('mode') == 'dense':
            self.chroma = ChromaVectorIndex(chroma_path, self.metadata, len(self.chunks), client=store.client)
            self.chunk_positions = {chunk.id: position for position, chunk in enumerate(self.chunks)}

    @cached_property
    def _bm25(self):
        # This snapshot is replaced with the Retriever on every corpus revision.
        documents = [Counter(_keyword_tokens(f"{c.section} {c.text}")) for c in self.chunks]
        frequency = Counter(term for doc in documents for term in doc)
        n = len(documents)
        idf = {term: log1p((n - count + .5) / (count + .5)) for term, count in frequency.items()}
        average = sum(doc.total() for doc in documents) / n or 1
        return documents, idf, average

    def _keyword_scores(self, query, allowed):
        documents, idf, average = self._bm25
        original = set(_keyword_tokens(query))
        expanded = set(_keyword_tokens(expand_query(query)))
        folded = fold(query)
        for aliases in KEYWORD_ALIASES:
            if any(re.search(r"\b" + fold(alias) + r"\b", folded) for alias in aliases):
                for alias in aliases:
                    expanded.update(_keyword_tokens(alias))
        terms = expanded & idf.keys()
        # A distinctive term or phrase can retrieve a translated or short
        # passage even when the rest of a long question is absent. Exclude
        # conversational filler and weakly discriminating corpus-wide words.
        anchors = {term for term in terms if idf[term] >= 2.0
                   and (set(term.split("_")) - GENERIC_TERMS)
                   and ("_" in term or len(term) >= 4 and not term.isnumeric())}
        scores = {}
        k1, b = 1.5, .75
        for i in sorted(allowed):
            doc = documents[i]
            if anchors.isdisjoint(doc) and not substantial_match(original, doc.keys()):
                continue
            norm = k1 * (1 - b + b * doc.total() / average)
            scores[i] = sum(
                (1 if t in original else .65) * idf[t] * (k1 + 1) * doc[t] / (doc[t] + norm)
                for t in sorted(terms & doc.keys())
            )
        return scores

    def search(
        self,
        query: str,
        top_k: int = 5,
        query_vector=None,
        min_dense: float = 0.3,
        mode: str = "dense",
    ) -> list[Hit]:
        if mode not in {"dense", "bm25"}:
            raise ValueError("Phương thức truy xuất không hợp lệ.")
        if (mode == "dense" and query_vector is None) or not self.chunks or not tokens(query):
            return []
        named = []
        query_folded = fold(query)
        for source, aliases in {
            "byt5481-nutrition": ("bo y te", "5481"),
            "nin-healthy-meals": ("vien dinh duong",),
            "endocrine-diet": ("benh vien noi tiet",),
            "niddk-healthy-living": ("niddk",),
            "vtn-fct-2007": ("2007", "fct", "bang thanh phan"),
        }.items():
            if any(alias in query_folded for alias in aliases):
                named.append(source)
        allowed = {i for i, c in enumerate(self.chunks) if not named or c.source_id in named
                   or 'nin-healthy-meals' in named and (c.source_id.startswith('nin-') or 'dinh duong' in fold(c.title))}
        # Requested intake quantities need portion evidence; a plate-area diagram
        # cannot determine how much of a named mixed dish somebody should eat.
        from rag_app.safety import is_intake_quantity_request
        current_question = query.rsplit('\nCâu hỏi tiếp: ', 1)[-1]
        if is_intake_quantity_request(current_question) and not re.search(r'\bdia\b|\bplate\b', query_folded):
            allowed = {i for i in allowed if not re.search(
                r'phuong phap dia|the plate method|chia dia', fold(self.chunks[i].section))}
        if named == ['nin-healthy-meals']:
            allowed={i for i,c in enumerate(self.chunks) if c.source_id.startswith('nin-')}
        # Snack-specific evidence cannot decide a breakfast/general-food query.
        snack_question = re.search(r"\b(?:bua phu|an vat|giua (?:cac )?bua|ha duong huyet|truoc khi (?:di )?ngu)\b", fold(expand_query(query)))
        if not snack_question:
            allowed = {i for i in allowed if 'b) su dung bua phu' not in fold(self.chunks[i].section)}
        # A sugar claim on a food label asks how to account for that food,
        # not whether insulin users should start counting carbohydrates.
        label_carb_question = (
            re.search(r'\b(?:tinh|dem)\b.*\b(?:carb|carbohydrate)\b', query_folded)
            and re.search(r'\b(?:khong duong|khong them duong|zero sugar|nhan)\b', query_folded)
            and 'insulin' not in query_folded
        )
        if label_carb_question:
            allowed = {i for i in allowed if not (
                re.search(r'\bdem (?:luong )?(?:carbohydrate|carb)\b', fold(self.chunks[i].section))
                and 'insulin' in fold(self.chunks[i].text)
            )}
        table_request = re.search(r"\b(?:bang|thuc don|tham khao|mau|thu [2-7]|chu nhat)\b", query_folded)
        meal_slot = re.search(r"\b(?:bua|buoi) (?:sang|trua|toi)\b", query_folded)
        suitability = re.search(r"\b(?:an|uong)\b.*\b(?:duoc (?:khong|ko)|nhu the nao|the nao|co on)\b", query_folded)
        if meal_slot and not suitability:
            table_request = True
        # Naming breakfast while asking suitability is not a request for a
        # sample menu. Menu quantities cannot establish personal suitability.
        if not table_request:
            # A sample menu lists foods but does not prove their biochemical
            # classification or recommendations. Keep it for explicit table asks.
            allowed = {i for i in allowed if not any(loc.startswith('t') for loc in self.chunks[i].locators)}
        # Explicit narrow subjects should retain their own evidence, rather than
        # generic energy paragraphs that share many words with the follow-up.
        subjects = [term for term in ("bua phu", "can bang nang luong", "can nang ly tuong") if term in query_folded]
        if subjects:
            matching = {i for i in allowed if any(term in fold(self.chunks[i].text) for term in subjects)}
            if matching:
                allowed = matching
        # A request naming a subsection needs evidence from that subsection.
        # This preserves distinctions when overview and detail give different ranges.
        heading = re.search(r"\bmuc (chat beo|nang luong|chat dam|glucid|carbs?|protein|protid|lipid|chat xo)\b", query_folded)
        # "Mức năng lượng" describes an amount; only "mục" names a heading.
        level_request = re.search(r'\bmức\s+', unicodedata.normalize('NFC', query).lower())
        if heading and not level_request:
            label = heading.group(1)
            aliases = {"lipid": "chat beo", "protein": "chat dam", "protid": "chat dam", "carb": "glucid", "carbs": "glucid"}
            matching = {i for i in allowed if aliases.get(label, label) in fold(self.chunks[i].section)}
            if matching:
                allowed = matching
        noodle_advice = is_noodle_meal_advice(query)
        # Fetch portion and ordering guidance as distinct evidence for mixed dishes.
        # Score each candidate with the same query vector and similarity threshold.
        guidance = []
        if noodle_advice:
            for source, section in (("singhealth-noodle-choices", None),
                                    ("niddk-healthy-living", "Lên kế hoạch lượng thức ăn hoặc đồ uống cần tiêu thụ.")):
                guidance.append([i for i in sorted(allowed) if self.chunks[i].source_id == source
                                 and (section is None or self.chunks[i].section == section)])
        if mode == "bm25":
            dense = None
            scores = self._keyword_scores(query, allowed)
        elif self.chroma is not None:
            dense = np.full(len(self.chunks), np.nan)
            ids = [self.chunks[i].id for i in sorted(allowed)]
            results = self.chroma.search(query_vector, ids, limit=30)
            for group in guidance:
                group_ids = [self.chunks[i].id for i in group]
                if group_ids and not any(chunk_id in results for chunk_id in group_ids):
                    results.update(self.chroma.search(query_vector, group_ids, limit=1))
            for chunk_id, score in results.items():
                position = self.chunk_positions.get(chunk_id)
                if position not in allowed or not np.isfinite(score):
                    raise ChromaIndexError("Kết quả ChromaDB không khớp các đoạn nguồn đang tìm.")
                dense[position] = score
        elif self.vectors is not None:
            q = np.asarray(query_vector, dtype=np.float32)
            if q.ndim != 1 or len(q) != self.vectors.shape[1] or not np.isfinite(q).all():
                raise ValueError("Embedding model/dimension mismatch; cần index lại")
            norms = np.maximum(np.linalg.norm(self.vectors, axis=1) * np.linalg.norm(q), 1e-10)
            dense = (self.vectors @ q) / norms
        else:
            return []
        if dense is not None:
            scores = {i: float(dense[i]) for i in sorted(allowed) if dense[i] >= min_dense}
        selected = sorted(scores, key=lambda i: (-scores[i], self.chunks[i].id))[:top_k]
        if len(named) > 1:
            representatives = []
            for source in named:
                candidates = [i for i in scores if self.chunks[i].source_id == source]
                if candidates:
                    representative = max(candidates, key=scores.__getitem__)
                    representatives.append(representative)
            selected = list(dict.fromkeys(representatives + selected))[:top_k]
        if guidance and top_k >= 2:
            required = [max(matches, key=scores.__getitem__) for group in guidance
                        if (matches := [i for i in group if i in scores])]
            selected = list(dict.fromkeys(required + selected))[:top_k]
            selected.sort(key=lambda i: (-scores[i], self.chunks[i].id))
        # Keep a source's explicitly linked qualification with its definition.
        # Example: "no added sugar" needs the same handout's moderation caveat.
        # Never use arbitrary neighbouring chunks or cross-source assumptions.
        companions = []
        seen_ids = {self.chunks[i].id for i in selected}
        remaining_tokens = MAX_RELATED_TOKENS
        for i in selected:
            chunk = self.chunks[i]
            for j in sorted(allowed):
                other = self.chunks[j]
                related = (other.source_id == chunk.source_id and other.section in chunk.related_sections
                           or f'{other.source_id}::{other.section}' in chunk.related_sections)
                if (related and other.id not in seen_ids
                        and 0 < other.token_count <= remaining_tokens
                        and len(companions) < MAX_RELATED_CHUNKS):
                    companions.append(j)
                    seen_ids.add(other.id)
                    remaining_tokens -= other.token_count
        # Expand only the original primary hits: no recursive neighbour traversal.
        selected.extend(companions)
        return [
            Hit(
                chunk=self.chunks[i],
                score=scores.get(i, 0),
                dense_score=None if dense is None or not np.isfinite(dense[i]) else float(dense[i]),
            )
            for i in selected
        ]
