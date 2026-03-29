"""
Chat Logger System
Backend: Flask + sqlite3 (stdlib only)
"""
from flask import Flask, request, jsonify, render_template, g
import sqlite3, os

app = Flask(__name__)
DB_PATH = os.path.join(os.path.dirname(__file__), 'chat_logger.db')

def get_db():
    if 'db' not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
    return g.db

@app.teardown_appcontext
def close_db(exc):
    db = g.pop('db', None)
    if db: db.close()

def init_db():
    with sqlite3.connect(DB_PATH) as con:
        con.execute("PRAGMA foreign_keys = ON")
        con.executescript("""
        CREATE TABLE IF NOT EXISTS sessions (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            name       TEXT    NOT NULL,
            created_at TEXT    NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS messages (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
            role       TEXT    NOT NULL CHECK(role IN ('user','assistant','system')),
            content    TEXT    NOT NULL,
            timestamp  TEXT    NOT NULL DEFAULT (datetime('now')),
            metadata   TEXT    DEFAULT ''
        );
        """)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/sessions', methods=['GET'])
def get_sessions():
    db = get_db()
    rows = db.execute("""
        SELECT s.id, s.name, s.created_at, COUNT(m.id) AS message_count
        FROM sessions s LEFT JOIN messages m ON m.session_id=s.id
        GROUP BY s.id ORDER BY s.created_at DESC
    """).fetchall()
    return jsonify([dict(r) for r in rows])

@app.route('/api/sessions', methods=['POST'])
def create_session():
    data = request.get_json(force=True)
    name = (data.get('name') or '').strip()
    if not name:
        return jsonify({'error': 'Session name is required'}), 400
    db  = get_db()
    cur = db.execute("INSERT INTO sessions (name) VALUES (?)", (name,))
    db.commit()
    row = db.execute(
        "SELECT id, name, created_at, 0 AS message_count FROM sessions WHERE id=?",
        (cur.lastrowid,)).fetchone()
    return jsonify(dict(row)), 201

@app.route('/api/sessions/<int:sid>', methods=['GET'])
def get_session(sid):
    db  = get_db()
    row = db.execute("SELECT id, name, created_at FROM sessions WHERE id=?", (sid,)).fetchone()
    if not row: return jsonify({'error': 'Not found'}), 404
    msgs = db.execute("SELECT * FROM messages WHERE session_id=? ORDER BY timestamp", (sid,)).fetchall()
    data = dict(row)
    data['messages']      = [dict(m) for m in msgs]
    data['message_count'] = len(data['messages'])
    return jsonify(data)

@app.route('/api/sessions/<int:sid>', methods=['PUT'])
def update_session(sid):
    db = get_db()
    if not db.execute("SELECT id FROM sessions WHERE id=?", (sid,)).fetchone():
        return jsonify({'error': 'Not found'}), 404
    name = (request.get_json(force=True).get('name') or '').strip()
    if not name: return jsonify({'error': 'Name required'}), 400
    db.execute("UPDATE sessions SET name=? WHERE id=?", (name, sid))
    db.commit()
    row = db.execute(
        "SELECT s.id, s.name, s.created_at, COUNT(m.id) AS message_count "
        "FROM sessions s LEFT JOIN messages m ON m.session_id=s.id WHERE s.id=? GROUP BY s.id", (sid,)
    ).fetchone()
    return jsonify(dict(row))

@app.route('/api/sessions/<int:sid>', methods=['DELETE'])
def delete_session(sid):
    db = get_db()
    db.execute("DELETE FROM sessions WHERE id=?", (sid,))
    db.commit()
    return jsonify({'message': 'Session deleted'})

@app.route('/api/sessions/<int:sid>/messages', methods=['GET'])
def get_messages(sid):
    db = get_db()
    rows = db.execute("SELECT * FROM messages WHERE session_id=? ORDER BY timestamp", (sid,)).fetchall()
    return jsonify([dict(r) for r in rows])

@app.route('/api/sessions/<int:sid>/messages', methods=['POST'])
def add_message(sid):
    db = get_db()
    if not db.execute("SELECT id FROM sessions WHERE id=?", (sid,)).fetchone():
        return jsonify({'error': 'Session not found'}), 404
    data    = request.get_json(force=True)
    role    = data.get('role', 'user')
    content = (data.get('content') or '').strip()
    meta    = data.get('metadata', '')
    if not content: return jsonify({'error': 'Content is required'}), 400
    if role not in ('user','assistant','system'): return jsonify({'error': 'Invalid role'}), 400
    cur = db.execute(
        "INSERT INTO messages (session_id, role, content, metadata) VALUES (?,?,?,?)",
        (sid, role, content, meta))
    db.commit()
    msg = db.execute("SELECT * FROM messages WHERE id=?", (cur.lastrowid,)).fetchone()
    return jsonify(dict(msg)), 201

@app.route('/api/messages/<int:mid>', methods=['DELETE'])
def delete_message(mid):
    db = get_db()
    db.execute("DELETE FROM messages WHERE id=?", (mid,))
    db.commit()
    return jsonify({'message': 'Message deleted'})

@app.route('/api/stats', methods=['GET'])
def stats():
    db = get_db()
    return jsonify({
        'total_sessions':     db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0],
        'total_messages':     db.execute("SELECT COUNT(*) FROM messages").fetchone()[0],
        'user_messages':      db.execute("SELECT COUNT(*) FROM messages WHERE role='user'").fetchone()[0],
        'assistant_messages': db.execute("SELECT COUNT(*) FROM messages WHERE role='assistant'").fetchone()[0],
        'system_messages':    db.execute("SELECT COUNT(*) FROM messages WHERE role='system'").fetchone()[0],
    })

@app.route('/api/search', methods=['GET'])
def search():
    q = (request.args.get('q') or '').strip()
    if not q: return jsonify([])
    db   = get_db()
    rows = db.execute(
        "SELECT * FROM messages WHERE content LIKE ? ORDER BY timestamp DESC LIMIT 50",
        (f'%{q}%',)).fetchall()
    return jsonify([dict(r) for r in rows])

init_db()

if __name__ == '__main__':
    app.run(debug=True, port=5000)
