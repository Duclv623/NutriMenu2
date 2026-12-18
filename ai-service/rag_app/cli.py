import argparse
import json
import sys
from pathlib import Path

from rag_app.config import Settings
from rag_app.document_catalog import DocumentCatalog
from rag_app.ingestion import build_chunks
from rag_app.provider import create_provider, embed_chunks
from rag_app.store import Store


def main():
    parser = argparse.ArgumentParser(
        description="Quản lý corpus đã duyệt; không index PDF tùy tiện"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    ingest = sub.add_parser("ingest")
    ingest.add_argument("--mode", choices=["dense"], default="dense")
    migration = sub.add_parser("migrate-sqlite", aliases=["import-chroma"], help="Nhập kho SQLite cũ một lần")
    migration.add_argument("--source", type=Path)
    init = sub.add_parser("init-postgres", help="Khởi tạo các bảng PostgreSQL và nhập danh mục tài liệu")
    init.add_argument("--retire-feedback", action="store_true",
                      help="Bỏ bảng feedback cũ sau khi chuyển đánh giá và dừng phiên bản service cũ")
    sub.add_parser("sync-documents", help="Đồng bộ danh mục PostgreSQL từ bản nguồn đã duyệt")
    sub.add_parser("inspect")
    sub.add_parser("purge-history")
    args = parser.parse_args()
    settings = Settings()
    store = Store.from_settings(settings)
    catalog = DocumentCatalog(settings)
    if args.command == "ingest":
        if catalog.database.dsn:
            store.initialize_history()
            catalog.initialize()
        chunks, report = build_chunks(settings, catalog.read_manifest(allow_fallback=False))
        provider = create_provider(settings)
        try:
            vectors = embed_chunks(provider, store, chunks, settings.embedding_identity)
        finally:
            provider.close()
        metadata = {
            **report,
            "mode": args.mode,
            "embedding_model": settings.active_embedding_model,
            "embedding_identity": settings.embedding_identity,
            "embedding_provider": settings.embedding_mode,
        }
        store.replace_index(chunks, metadata, vectors)
        # Public document text only. No credentials or chat messages in this export.
        (settings.storage_dir / "chunks.jsonl").write_text(
            "\n".join(c.model_dump_json() for c in chunks) + "\n", encoding="utf-8"
        )
        (settings.storage_dir / "ingestion_report.json").write_text(
            json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(json.dumps(metadata, ensure_ascii=False, indent=2))
    elif args.command in {"migrate-sqlite", "import-chroma"}:
        from rag_app.legacy_migration import migrate_sqlite

        print(json.dumps(migrate_sqlite(args.source or settings.storage_dir / 'rag.sqlite3', store)))
    elif args.command in {'init-postgres', 'sync-documents'}:
        store.history_db.initialize()
        catalog.initialize(sync=args.command == 'sync-documents')
        if args.command == 'init-postgres' and args.retire_feedback:
            store.history_db.initialize(retire_feedback=True)
        print('Đã chuẩn bị lịch sử và danh mục tài liệu trong PostgreSQL.')
    elif args.command == "inspect":
        chunks, _, metadata = store.load_index(include_vectors=False)
        print(
            json.dumps(
                {
                    "chunk_count": len(chunks),
                    "vector_backend": settings.vector_backend,
                    "metadata": metadata,
                    "provider_configured": settings.has_key,
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    else:
        store.purge_history(settings.history_retention_days)
        print("Đã xóa lịch sử quá hạn theo cấu hình")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Errors in the app are sanitized before reaching this boundary.
        print(f"Không hoàn thành: {error}", file=sys.stderr)
        sys.exit(1)
