from uuid import uuid4

from rag_app.document_catalog import DocumentCatalog
from rag_app.domain import MessageFeedback
from rag_app.ingestion import corpus_fingerprint, load_manifest


def test_postgres_migration_preserves_ratings_and_rag_catalog(system):
    store = system.store
    sid, mid = uuid4(), uuid4()
    store.save_message('owner', sid, mid, 'Nguồn ở đâu?', {'answer': 'Có nguồn'})
    with store.connect() as db:
        db.execute('''CREATE TABLE feedback (
            message UUID PRIMARY KEY REFERENCES messages(id), rating TEXT NOT NULL
        )''')
        db.execute('INSERT INTO feedback VALUES (%s, %s)', (mid, 'helpful'))

    store.initialize_history()
    with store.connect() as db:
        assert db.execute('SELECT rating FROM messages WHERE id=%s', (mid,)).fetchone() == ('helpful',)
        assert db.execute('SELECT rating FROM feedback WHERE message=%s', (mid,)).fetchone() == ('helpful',)
    store.set_feedback('owner', sid, mid, MessageFeedback(rating=None))
    store.initialize_history()
    assert store.history('owner', sid, include_feedback=True)[0]['rating'] is None
    with store.connect() as db:
        db.execute("UPDATE messages SET rating='not_helpful' WHERE id=%s", (mid,))
    store.history_db.initialize(retire_feedback=True)
    store.history_db.initialize(retire_feedback=True)

    with store.connect() as db:
        tables = db.execute('''SELECT table_name FROM information_schema.tables
            WHERE table_schema=current_schema() AND table_type='BASE TABLE' ''').fetchall()
        assert {row[0] for row in tables} == {'sessions', 'messages', 'documents', 'document_types'}
        assert db.execute('SELECT rating FROM messages WHERE id=%s', (mid,)).fetchone() == ('not_helpful',)
        assert db.execute('''SELECT t.code FROM documents d JOIN document_types t
            ON t.id=d.document_type_id WHERE d.id='vtn-fct-2007' ''').fetchone() == ('food_reference',)
    assert store.history('owner', sid)[0]['response'] == {'answer': 'Có nguồn'}

    catalog = DocumentCatalog(system.cfg)
    manifest = catalog.read_manifest(allow_fallback=False)
    assert manifest == load_manifest(system.cfg.source_manifest)
    assert corpus_fingerprint(system.cfg, manifest) == corpus_fingerprint(system.cfg)

    with store.connect() as db:
        db.execute("UPDATE documents SET title='Tên trong PostgreSQL' WHERE id='vtn-fct-2007'")
    catalog.initialize()
    response = system.client.get('/api/documents')
    assert response.status_code == 200
    assert next(row for row in response.json() if row['id'] == 'vtn-fct-2007')['title'] == 'Tên trong PostgreSQL'
    catalog.initialize(sync=True)
    assert catalog.read_manifest(allow_fallback=False) == manifest
