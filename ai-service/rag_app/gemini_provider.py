"""Gemini REST adapter. Credentials are headers to one fixed official host only."""
import hashlib
import json
import re
import threading
import time
from types import SimpleNamespace

import httpx
import numpy as np

from rag_app.config import Settings
from rag_app.provider import OpenAIProvider, ProviderFailure, redact


class GeminiClient:
    _pace_lock = threading.Lock()
    _buckets = {}

    def __init__(self, settings: Settings, transport=None):
        self.settings = settings
        self.http = httpx.Client(base_url='https://generativelanguage.googleapis.com/v1beta/',
            headers={'x-goog-api-key':settings.gemini_api_key.get_secret_value()},
            timeout=settings.gemini_timeout,follow_redirects=False,transport=transport)
        self.responses = SimpleNamespace(parse=self.parse, parse_stream=self.parse_stream)
        self._project_id = hashlib.sha256(settings.gemini_api_key.get_secret_value().encode()).hexdigest()
        self._trace = threading.local()

    def start_trace(self):
        self._trace.values = {'api_wait_ms': 0, 'api_http_ms': 0}

    def trace(self):
        return dict(getattr(self._trace, 'values', {}))

    def add_time(self, name, started):
        if hasattr(self._trace, 'values'):
            self._trace.values[name] += int((time.perf_counter() - started) * 1000)

    def close(self):
        self.http.close()

    def pace(self, model):
        interval = self.settings.gemini_request_interval
        if not interval:
            return
        started = time.perf_counter()
        capacity = self.settings.gemini_burst_requests
        key = (self._project_id, model)
        while True:
            with self._pace_lock:
                now = time.monotonic()
                credits, updated = self._buckets.get(key, (capacity, now))
                credits = min(capacity, credits + max(0, now - updated) / interval)
                if credits >= 1 - 1e-9:
                    self._buckets[key] = (max(0, credits - 1), now)
                    break
                delay = (1 - credits) * interval
            time.sleep(delay)
        self.add_time('api_wait_ms', started)

    @staticmethod
    def check_response(status):
        if status == 200:
            return
        messages = {
            429: 'Gemini đã chạm quota/hạn mức API (HTTP 429). Kiểm tra Usage/Rate limits trong Google AI Studio trước khi thử lại.',
            401: 'Gemini từ chối key hoặc quyền truy cập (HTTP 401). Kiểm tra key/project trong Google AI Studio.',
            403: 'Gemini từ chối key hoặc quyền truy cập (HTTP 403). Kiểm tra key/project trong Google AI Studio.',
            404: 'Model Gemini đang cấu hình không truy cập được (HTTP 404); kiểm tra model trong project.',
        }
        raise ProviderFailure(messages.get(status, f'Gemini chưa xử lý được yêu cầu (HTTP {status}); kiểm tra cấu hình API.'))

    @staticmethod
    def model_path(model, method):
        if not re.fullmatch(r'[A-Za-z0-9_.-]+', model):
            raise ProviderFailure('Tên model Gemini không hợp lệ.')
        return f'models/{model}:{method}'

    def post(self, model, method, body):
        path = self.model_path(model, method)
        # Only retry transient service errors once. Never loop on free quota/key errors.
        for attempt in range(2):
            if method == 'generateContent':
                self.pace(model)
            try:
                http_started = time.perf_counter()
                response = self.http.post(path, json=body)
                self.add_time('api_http_ms', http_started)
            except httpx.HTTPError as error:
                raise ProviderFailure('Không kết nối được Gemini; kiểm tra mạng hoặc thử lại.') from error
            if response.status_code in {500,502,503,504} and attempt == 0:
                time.sleep(1)
                continue
            self.check_response(response.status_code)
            try:
                return response.json()
            except ValueError as error:
                raise ProviderFailure('Gemini trả dữ liệu không hợp lệ.') from error
        raise ProviderFailure('Gemini tạm thời không khả dụng.')

    @staticmethod
    def generation_body(model, input, text_format, max_output_tokens):
        system = '\n'.join(m['content'] for m in input if m['role'] == 'system')
        content = '\n'.join(m['content'] for m in input if m['role'] != 'system')
        config = {'temperature':0,'maxOutputTokens':max_output_tokens,
                  'responseMimeType':'application/json','responseJsonSchema':text_format.model_json_schema()}
        if model.startswith('gemini-3'):
            config['thinkingConfig'] = {'thinkingLevel':'minimal'}
        elif model.startswith('gemini-2.5'):
            config['thinkingConfig'] = {'thinkingBudget':0}
        return {
            'systemInstruction':{'parts':[{'text':system}]},
            'contents':[{'role':'user','parts':[{'text':content}]}],
            'generationConfig':config,'store':False}

    @staticmethod
    def candidate_text(candidate):
        return ''.join(p.get('text', '') for p in candidate.get('content', {}).get('parts', []) if not p.get('thought'))

    def parse(self, *, model, input, text_format, max_output_tokens, **kwargs):
        data = self.post(model, 'generateContent', self.generation_body(model, input, text_format, max_output_tokens))
        candidates = data.get('candidates',[])
        candidate = candidates[0] if candidates else {}
        return self.finish_parse(text_format, self.candidate_text(candidate), candidate.get('finishReason'),
                                 data.get('responseId'), data.get('usageMetadata', {}))

    def parse_stream(self, *, model, input, text_format, max_output_tokens, on_text, **kwargs):
        path = self.model_path(model, 'streamGenerateContent')
        body = self.generation_body(model, input, text_format, max_output_tokens)
        self.pace(model)
        started = time.perf_counter()
        response_id, finish, usage, chunks = None, None, {}, []
        try:
            with self.http.stream('POST', path, params={'alt': 'sse'}, json=body) as response:
                self.check_response(response.status_code)
                for line in response.iter_lines():
                    if not line.startswith('data:'):
                        continue
                    event = json.loads(line[5:])
                    response_id = event.get('responseId') or response_id
                    usage.update(event.get('usageMetadata', {}))
                    candidates = event.get('candidates', [])
                    if not candidates:
                        continue
                    candidate = candidates[0]
                    finish = candidate.get('finishReason') or finish
                    delta = self.candidate_text(candidate)
                    if delta:
                        chunks.append(delta)
                        on_text(delta)
        except (httpx.HTTPError, ValueError) as error:
            raise ProviderFailure('Luồng phản hồi Gemini bị gián đoạn. Vui lòng thử lại.') from error
        finally:
            self.add_time('api_http_ms', started)
        return self.finish_parse(text_format, ''.join(chunks), finish, response_id, usage)

    @staticmethod
    def finish_parse(text_format, text, finish, response_id, usage):
        if finish != 'STOP':
            raise ProviderFailure('Gemini chưa hoàn thành câu trả lời hoặc đã chặn nội dung; không trả bản nháp.')
        try:
            parsed = text_format.model_validate_json(text)
        except ValueError as error:
            raise ProviderFailure('Cấu trúc phản hồi Gemini không hợp lệ; không trả bản nháp.') from error
        if not response_id:
            raise ProviderFailure('Gemini thiếu ID phản hồi để kiểm chứng lượt gọi thật.')
        return SimpleNamespace(id=response_id,status='completed',output_parsed=parsed,
            usage=SimpleNamespace(input_tokens=usage.get('promptTokenCount',0),
                output_tokens=usage.get('candidatesTokenCount',0)+usage.get('thoughtsTokenCount',0)))


class GeminiProvider(OpenAIProvider):
    name = 'gemini'

    def __init__(self, settings: Settings, transport=None):
        if not settings.gemini_api_key.get_secret_value().strip():
            raise ProviderFailure('Trợ lý tạm thời chưa sẵn sàng. Vui lòng thử lại sau.')
        self.settings = settings.model_copy(update={'openai_model':settings.gemini_model,
            'grounding_model':settings.gemini_grounding_model})
        self.client = GeminiClient(settings,transport)
        self._embedder = None

    def _embed(self, texts, documents=False):
        if not texts:
            return []
        model = self.settings.gemini_embedding_model
        requests = []
        for text in texts:
            if model == 'gemini-embedding-2':
                value = ('title: Nutrition education | text: ' if documents else
                         'task: search result | query: ') + redact(text)
                request = {'model':'models/'+model,'content':{'parts':[{'text':value}]},
                           'outputDimensionality':self.settings.gemini_embedding_dimensions}
            else:
                request = {'model':'models/'+model,'content':{'parts':[{'text':redact(text)}]},
                    'taskType':'RETRIEVAL_DOCUMENT' if documents else 'RETRIEVAL_QUERY',
                    'outputDimensionality':self.settings.gemini_embedding_dimensions}
            requests.append(request)
        data = self.client.post(model,'batchEmbedContents',{'requests':requests})
        embeddings = data.get('embeddings',[])
        if len(embeddings) != len(texts):
            raise ProviderFailure('Gemini embedding trả không đủ phần tử; không thay index.')
        vectors = [e.get('values',[]) for e in embeddings]
        try:
            array = np.asarray(vectors,dtype=np.float32)
        except (ValueError, TypeError) as error:
            raise ProviderFailure('Gemini embedding không hợp lệ; không thay index.') from error
        if array.shape != (len(texts),self.settings.gemini_embedding_dimensions) or not np.isfinite(array).all() or (np.linalg.norm(array,axis=1)==0).any():
            raise ProviderFailure('Gemini embedding sai kích thước/giá trị; không thay index.')
        array /= np.linalg.norm(array,axis=1,keepdims=True)
        return array.tolist()

    def embed(self, texts):
        if self.settings.embedding_mode == 'openai':
            if self._embedder is None:
                self._embedder = OpenAIProvider(self.settings)
            return self._embedder.embed(texts)
        return self._embed(texts)

    def embed_documents(self, texts):
        if self.settings.embedding_mode == 'openai':
            return self.embed(texts)
        return self._embed(texts,documents=True)
