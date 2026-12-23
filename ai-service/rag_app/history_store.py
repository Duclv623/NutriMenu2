"""Account-scoped PostgreSQL conversation history."""

import logging
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb

logger = logging.getLogger(__name__)


def record_meal_confirmation(response, plan, receipt, additional_plans=()):
    result = response.get("meal_result") or {}
    signature = receipt.model_dump(mode="json", by_alias=True, exclude_defaults=True)
    existing = result.get("confirmation")
    if existing and {key: value for key, value in existing.items() if value not in (None, [])} == signature:
        return False
    if plan.version != receipt.version or existing:
        raise ValueError("Phiên bản thực đơn đã thay đổi.")
    context = {"plan_id": plan.id, "plan_version": plan.version}
    resolved = {"view": "applied", "confirmation": signature, "context": context}
    if receipt.item_id is None:
        draft = result.get("generation")
        if not draft:
            raise ValueError("Lượt chat không có yêu cầu tạo thực đơn.")
        plans = sorted((plan, *additional_plans), key=lambda p: p.date)
        dates = sorted([p.date for p in plans] + receipt.failed_dates)
        if (len(dates) not in {1, 7} or len(set(dates)) != len(dates)
                or len(dates) != draft.get("days") or dates[0].isoformat() != draft.get("date")
                or (dates[-1] - dates[0]).days + 1 != len(dates)):
            raise ValueError("Các thực đơn xác nhận phải thuộc cùng khoảng tạo.")
        by_day = {p.date: p.id for p in plans}
        resolved["generatedPlans"] = [{"date": day.isoformat(), **({"planId": by_day[day]} if day in by_day else {})}
                                      for day in dates]
        note = (f"Đã tạo thực đơn ngày {plan.date:%d/%m/%Y}." if len(dates) == 1
                else f"Đã lưu thực đơn cho {len(plans)}/{len(dates)} ngày.")
    else:
        editor = result.get("editor") or {}
        item = next((i for i in plan.items if i.id == receipt.item_id), None)
        if (not item or additional_plans or receipt.failed_dates or editor.get("planId") != plan.id or receipt.item_id not in editor.get("itemIds", [])
                or editor.get("baseVersion") != plan.version - 1):
            raise ValueError("Lượt chat không khớp với lần đổi món.")
        context.update(item_id=item.id)
        amount = f"{item.amount:g}".replace(".", ",")
        note = f"Đã lưu {item.name}, {amount} {dict(serving='suất', g='g', ml='ml')[item.unit]}."
    response.update(answer=note, meal_edit_cancelled=True, meal_result=resolved)
    return True


class HistoryStoreError(RuntimeError):
    pass


class PostgresHistory:
    def __init__(self, dsn, schema):
        self.dsn = dsn
        self.schema = schema

    @contextmanager
    def connect(self):
        if not self.dsn:
            raise HistoryStoreError('Cần cấu hình POSTGRES_DSN cho lịch sử chatbot.')
        try:
            with psycopg.connect(self.dsn, connect_timeout=5) as db:
                db.execute(sql.SQL('SET LOCAL search_path TO {}, pg_catalog').format(sql.Identifier(self.schema)))
                yield db
        except psycopg.Error as error:
            logger.warning('postgres_history_failed error_type=%s', type(error).__name__)
            raise HistoryStoreError('Không truy cập được lịch sử PostgreSQL của chatbot.') from None

    def initialize(self, *, retire_feedback=False):
        with self.connect() as db:
            db.execute('SELECT pg_advisory_xact_lock(hashtext(%s))', ('nutriguide-history:' + self.schema,))
            db.execute(sql.SQL('CREATE SCHEMA IF NOT EXISTS {}').format(sql.Identifier(self.schema)))
            db.execute('''CREATE TABLE IF NOT EXISTS sessions (
                id UUID PRIMARY KEY, owner TEXT NOT NULL, created TIMESTAMPTZ NOT NULL DEFAULT now()
            )''')
            db.execute('''CREATE TABLE IF NOT EXISTS messages (
                id UUID PRIMARY KEY, session UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                question TEXT NOT NULL, response JSONB NOT NULL, created TIMESTAMPTZ NOT NULL DEFAULT now()
            )''')
            db.execute('''ALTER TABLE messages ADD COLUMN IF NOT EXISTS rating TEXT
                CHECK (rating IN ('helpful', 'not_helpful'))''')
            db.execute('''ALTER TABLE messages
                ADD COLUMN IF NOT EXISTS rating_reason TEXT,
                ADD COLUMN IF NOT EXISTS rating_updated_at TIMESTAMPTZ''')
            if db.execute("SELECT to_regclass('feedback') IS NOT NULL").fetchone()[0]:
                if retire_feedback:
                    db.execute('LOCK TABLE feedback IN ACCESS EXCLUSIVE MODE')
                db.execute('''UPDATE messages m SET rating = f.rating FROM feedback f
                    WHERE m.id = f.message AND m.rating IS NULL AND m.rating_updated_at IS NULL''')
                if retire_feedback:
                    db.execute('DROP TABLE feedback')
            db.execute('CREATE INDEX IF NOT EXISTS messages_session ON messages(session, created, id)')
            db.execute('CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(owner, created)')

    def save_message(self, owner, session, message, question, response, *, existing_only=False):
        with self.connect() as db:
            # An in-flight reply must not recreate a saved session after deletion.
            if not existing_only:
                db.execute('INSERT INTO sessions(id,owner) VALUES (%s,%s) ON CONFLICT (id) DO NOTHING', (session, owner))
            existing = db.execute('SELECT owner FROM sessions WHERE id=%s FOR UPDATE', (session,)).fetchone()
            if not existing or existing[0] != owner:
                raise PermissionError('Session không thuộc người dùng')
            db.execute('INSERT INTO messages(id,session,question,response) VALUES (%s,%s,%s,%s)',
                       (message, session, question, Jsonb(response)))

    def set_feedback(self, owner, session, message, feedback):
        with self.connect() as db:
            # Keep the timestamp on undo so a legacy rating cannot reappear at startup.
            updated = db.execute("""
                UPDATE messages m SET rating=%s, rating_reason=%s, rating_updated_at=now()
                FROM sessions s WHERE m.session=s.id AND s.owner=%s AND s.id=%s AND m.id=%s
            """, (feedback.rating, feedback.reason, owner, session, message))
            if not updated.rowcount:
                raise PermissionError("Không tìm thấy lượt chat đã lưu.")

    def regeneration_source(self, owner, session, message):
        with self.connect() as db:
            row = db.execute("""
                SELECT m.question, m.response FROM messages m JOIN sessions s ON s.id=m.session
                WHERE s.owner=%s AND s.id=%s AND m.id=%s
            """, (owner, session, message)).fetchone()
            if not row:
                raise PermissionError("Không tìm thấy lượt chat đã lưu.")
            return row

    def confirm_meal(self, owner, session, message, plan, receipt, additional_plans=()):
        with self.connect() as db:
            row = db.execute("""
                SELECT m.response FROM messages m JOIN sessions s ON s.id=m.session
                WHERE s.owner=%s AND s.id=%s AND m.id=%s FOR UPDATE OF m
            """, (owner, session, message)).fetchone()
            if not row:
                raise PermissionError("Không tìm thấy lượt chat đã lưu.")
            response = row[0]
            if record_meal_confirmation(response, plan, receipt, additional_plans):
                db.execute("UPDATE messages SET response=%s WHERE id=%s AND session=%s",
                           (Jsonb(response), message, session))

    def session_exists(self, owner, session):
        with self.connect() as db:
            return bool(db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (session, owner)).fetchone())

    def history(self, owner, session, limit=50, before=None, *, include_feedback=False):
        with self.connect() as db:
            if not db.execute('SELECT 1 FROM sessions WHERE id=%s AND owner=%s', (session, owner)).fetchone():
                raise PermissionError('Session không tồn tại hoặc không thuộc người dùng')
            cursor = None
            if before:
                cursor = db.execute("SELECT created,id FROM messages WHERE session=%s AND id=%s",
                                    (session, before)).fetchone()
                if not cursor:
                    raise PermissionError("Không tìm thấy lượt chat trong hội thoại")
            boundary = " AND (m.created,m.id)<(%s,%s)" if cursor else ""
            rows = db.execute('''SELECT m.id,m.question,m.response,m.created,m.rating,m.rating_reason FROM messages m
                JOIN sessions s ON s.id=m.session WHERE s.id=%s AND s.owner=%s''' + boundary +
                ' ORDER BY m.created DESC,m.id DESC LIMIT %s', (session, owner, *(cursor or ()), limit)).fetchall()
        return [{'id': str(mid), 'question': question, 'response': response,
                 'created_at': created.astimezone(UTC).isoformat(),
                 **({'rating': rating, 'rating_reason': reason} if include_feedback else {})}
                for mid, question, response, created, rating, reason in reversed(rows)]

    def sessions(self, owner):
        with self.connect() as db:
            rows = db.execute('''SELECT s.id,s.created,MAX(m.created),COUNT(m.id),
                (SELECT initial_message.question FROM messages initial_message WHERE initial_message.session=s.id
                 ORDER BY initial_message.created,initial_message.id LIMIT 1)
                FROM sessions s JOIN messages m
                ON m.session=s.id WHERE s.owner=%s GROUP BY s.id ORDER BY MAX(m.created) DESC,s.id DESC''',
                              (owner,)).fetchall()
        return [{'id': str(sid), 'created_at': created.astimezone(UTC).isoformat(), 'message_count': count,
                 'updated_at': updated.astimezone(UTC).isoformat(),
                 'title': question[:50]} for sid, created, updated, count, question in rows]

    def delete_session(self, owner, session):
        with self.connect() as db:
            return bool(db.execute('DELETE FROM sessions WHERE id=%s AND owner=%s', (session, owner)).rowcount)

    def purge_history(self, days):
        cutoff = datetime.now(UTC) - timedelta(days=days)
        with self.connect() as db:
            messages = db.execute('DELETE FROM messages WHERE created<%s', (cutoff,)).rowcount
            empty = db.execute('''SELECT id FROM sessions s WHERE NOT EXISTS
                (SELECT 1 FROM messages m WHERE m.session=s.id) FOR UPDATE SKIP LOCKED''').fetchall()
            sessions = db.execute('''DELETE FROM sessions s WHERE id=ANY(%s) AND NOT EXISTS
                (SELECT 1 FROM messages m WHERE m.session=s.id)''', ([row[0] for row in empty],)).rowcount if empty else 0
        logger.info('history_purged messages_deleted=%d sessions_deleted=%d', messages, sessions)
