"""PostgreSQL catalog for approved RAG sources, seeded from the packaged manifest."""

import logging

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from rag_app.history_store import HistoryStoreError, PostgresHistory
from rag_app.ingestion import load_manifest, validate_manifest

logger = logging.getLogger(__name__)

DOCUMENT_TYPES = (
    ('clinical_guideline', 'Hướng dẫn chuyên môn', 'Hướng dẫn và khuyến cáo chuyên môn.'),
    ('food_reference', 'Bảng tra cứu thực phẩm', 'Thành phần, hệ số và dữ liệu tra cứu thực phẩm.'),
    ('health_education', 'Tài liệu giáo dục sức khỏe', 'Hướng dẫn thực hành dành cho người đọc phổ thông.'),
    ('research', 'Nghiên cứu khoa học', 'Công trình nghiên cứu được dùng làm nguồn tham khảo.'),
)
SOURCE_TYPES = {
    'byt5481-nutrition': 'clinical_guideline',
    'byt2879': 'clinical_guideline',
    'byt1353': 'clinical_guideline',
    'ada2026-reference': 'clinical_guideline',
    'vtn-fct-2007': 'food_reference',
    'nin-cooked-weight-reference-2017': 'food_reference',
    'usda-cooking-yields': 'food_reference',
    'usda-retention': 'food_reference',
    'gi-vietnam-paper-2001': 'research',
}
REQUIRED_FIELDS = ('id', 'filename', 'title', 'enabled', 'role')
OPTIONAL_FIELDS = ('url', 'year', 'version', 'sha256')


def source_values(source, position, type_ids):
    # Preserve the distinction between missing fields and explicit nulls in the manifest.
    metadata = {key: value for key, value in source.items()
                if key not in REQUIRED_FIELDS and (key not in OPTIONAL_FIELDS or value is None)}
    type_code = SOURCE_TYPES.get(source['id'], 'health_education')
    return (source['id'], type_ids[type_code], position,
            *(source[key] for key in REQUIRED_FIELDS[1:]),
            *(source.get(key) for key in OPTIONAL_FIELDS), Jsonb(metadata))


class DocumentCatalog:
    def __init__(self, settings):
        self.path = settings.source_manifest
        self.database = PostgresHistory(settings.postgres_dsn.get_secret_value(), settings.postgres_schema)

    def initialize(self, *, sync=False):
        """Seed an empty catalog or explicitly publish a new manifest in one transaction."""
        with self.database.connect() as db:
            db.execute('SELECT pg_advisory_xact_lock(hashtext(%s))',
                       ('nutriguide-documents:' + self.database.schema,))
            db.execute('''CREATE TABLE IF NOT EXISTS document_types (
                id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, description TEXT
            )''')
            db.execute('''CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                document_type_id INTEGER NOT NULL REFERENCES document_types(id),
                position INTEGER NOT NULL,
                filename TEXT NOT NULL, title TEXT NOT NULL, enabled BOOLEAN NOT NULL, role TEXT NOT NULL,
                source_url TEXT, year INTEGER, version TEXT, sha256 TEXT,
                metadata JSONB NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )''')
            if not sync and db.execute('SELECT 1 FROM document_types LIMIT 1').fetchone():
                return
            sources = load_manifest(self.path)['sources']
            with db.cursor() as cursor:
                cursor.executemany('''INSERT INTO document_types (code, name, description)
                    VALUES (%s, %s, %s) ON CONFLICT (code) DO NOTHING''', DOCUMENT_TYPES)
                type_ids = dict(db.execute('SELECT code, id FROM document_types'))
                cursor.executemany('''INSERT INTO documents
                    (id, document_type_id, position, filename, title, enabled, role,
                     source_url, year, version, sha256, metadata)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (id) DO UPDATE SET document_type_id=EXCLUDED.document_type_id,
                        position=EXCLUDED.position, filename=EXCLUDED.filename, title=EXCLUDED.title,
                        enabled=EXCLUDED.enabled, role=EXCLUDED.role, source_url=EXCLUDED.source_url,
                        year=EXCLUDED.year, version=EXCLUDED.version, sha256=EXCLUDED.sha256,
                        metadata=EXCLUDED.metadata, updated_at=now()''',
                    [source_values(source, position, type_ids) for position, source in enumerate(sources)])
            if sync:
                db.execute('DELETE FROM documents WHERE NOT (id = ANY(%s))',
                           ([source['id'] for source in sources],))

    def read_manifest(self, *, allow_fallback=True):
        if not self.database.dsn:
            return load_manifest(self.path)
        try:
            with self.database.connect() as db, db.cursor(row_factory=dict_row) as cursor:
                rows = cursor.execute('''SELECT id, filename, title, enabled, role,
                    source_url AS url, year, version, sha256, metadata
                    FROM documents ORDER BY position, id''').fetchall()
        except HistoryStoreError:
            if not allow_fallback:
                raise
            logger.warning('document_catalog_using_packaged_manifest')
            return load_manifest(self.path)
        sources = []
        for row in rows:
            metadata = row.pop('metadata')
            optional = {key: row[key] for key in OPTIONAL_FIELDS if row[key] is not None}
            sources.append({**metadata, **optional, **{key: row[key] for key in REQUIRED_FIELDS}})
        return validate_manifest({'schema_version': 1, 'sources': sources})
