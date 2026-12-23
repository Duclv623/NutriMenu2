"""Read aggregate feedback counts only. Run locally with python -m scripts.chat_feedback_summary --days 30."""
import argparse
import json

from rag_app.config import Settings
from rag_app.history_store import PostgresHistory


def summarize_feedback(history: PostgresHistory, days: int = 30):
    """One current vote per message, by date of last update. No account or message data."""
    if not 1 <= days <= 3650:
        raise ValueError("Khoảng thống kê phải từ 1 đến 3650 ngày.")
    with history.connect() as db:
        db.execute("SET TRANSACTION READ ONLY")
        rows = db.execute("""
            SELECT rating, CASE WHEN rating = 'not_helpful' THEN
                CASE WHEN rating_reason IN ('inaccurate','off_topic','incomplete','unclear','sources','slow')
                     THEN rating_reason ELSE 'unspecified' END END AS reason,
                COUNT(*)
            FROM messages
            WHERE rating IN ('helpful', 'not_helpful')
              AND COALESCE(rating_updated_at, created) >= now() - make_interval(days => %s)
            GROUP BY 1, 2 ORDER BY 3 DESC, 1, 2
        """, (days,)).fetchall()
    counts = {"helpful": 0, "not_helpful": 0}
    reasons = {}
    for rating, reason, count in rows:
        counts[rating] += count
        if reason:
            reasons[reason] = count
    return {"days": days, "total": sum(counts.values()), **counts, "reasons": reasons}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, default=30)
    args = parser.parse_args()
    settings = Settings()
    history = PostgresHistory(settings.postgres_dsn.get_secret_value(), settings.postgres_schema)
    print(json.dumps(summarize_feedback(history, args.days), indent=2))
