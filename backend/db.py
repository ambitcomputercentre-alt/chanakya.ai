import os, re, sqlite3, hashlib, secrets

DB_PATH = os.getenv("DB_PATH", "studymate.db")

COLS = {
    "timetable": ["day", "start_time", "end_time", "subject", "room"],
    "assignments": ["title", "subject", "due", "done"],
    "attendance": ["subject", "date", "present"],
    "notes": ["title", "subject", "content"],
    "marks": ["subject", "exam", "score", "max_score"],
}


def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    return c


def init():
    with conn() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, email TEXT UNIQUE,
            phone TEXT UNIQUE, pw TEXT, token TEXT);
        CREATE TABLE IF NOT EXISTS timetable(id INTEGER PRIMARY KEY, user_id INT, day TEXT,
            start_time TEXT, end_time TEXT, subject TEXT, room TEXT);
        CREATE TABLE IF NOT EXISTS assignments(id INTEGER PRIMARY KEY, user_id INT, title TEXT,
            subject TEXT, due TEXT, done INT DEFAULT 0);
        CREATE TABLE IF NOT EXISTS attendance(id INTEGER PRIMARY KEY, user_id INT, subject TEXT,
            date TEXT, present INT);
        CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY, user_id INT, title TEXT,
            subject TEXT, content TEXT);
        CREATE TABLE IF NOT EXISTS marks(id INTEGER PRIMARY KEY, user_id INT, subject TEXT,
            exam TEXT, score REAL, max_score REAL);
        CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY, user_id INT, role TEXT, content TEXT);
        """)


# ---------- generic CRUD (used by both the REST API and the AI tools) ----------
def _check(table):
    if table not in COLS:
        raise ValueError("Unknown section")


def add(table, uid, data):
    _check(table)
    cols = [k for k in COLS[table] if k in data]
    sql = f"INSERT INTO {table}(user_id{''.join(',' + k for k in cols)}) VALUES(?{',?' * len(cols)})"
    with conn() as c:
        return c.execute(sql, [uid] + [data[k] for k in cols]).lastrowid


def listing(table, uid):
    _check(table)
    with conn() as c:
        return [dict(r) for r in c.execute(
            f"SELECT * FROM {table} WHERE user_id=? ORDER BY id", (uid,))]


def update(table, uid, rid, data):
    _check(table)
    cols = [k for k in COLS[table] if k in data]
    if not cols:
        return 0
    sql = f"UPDATE {table} SET {','.join(k + '=?' for k in cols)} WHERE id=? AND user_id=?"
    with conn() as c:
        return c.execute(sql, [data[k] for k in cols] + [rid, uid]).rowcount


def delete(table, uid, rid):
    _check(table)
    with conn() as c:
        return c.execute(f"DELETE FROM {table} WHERE id=? AND user_id=?", (rid, uid)).rowcount


def attendance_summary(uid):
    with conn() as c:
        rows = c.execute("""SELECT subject, COUNT(*) total, SUM(present) attended
                            FROM attendance WHERE user_id=? GROUP BY subject""", (uid,))
        return [{"subject": r["subject"], "total": r["total"], "attended": r["attended"],
                 "percent": round(100 * r["attended"] / r["total"], 1)} for r in rows]


def search_notes(uid, query):
    q = f"%{query}%"
    with conn() as c:
        return [dict(r) for r in c.execute(
            """SELECT * FROM notes WHERE user_id=? AND
               (title LIKE ? OR content LIKE ? OR subject LIKE ?) ORDER BY id DESC LIMIT 10""",
            (uid, q, q, q))]


# ---------- users ----------
def clean_phone(p):
    return re.sub(r"\D", "", p or "")


def _hash(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 100_000).hex()


def register(name, email, phone, password):
    salt, token = secrets.token_hex(8), secrets.token_hex(24)
    with conn() as c:  # raises sqlite3.IntegrityError if email/phone already used
        c.execute("INSERT INTO users(name,email,phone,pw,token) VALUES(?,?,?,?,?)",
                  (name, email.lower().strip(), clean_phone(phone), salt + ":" + _hash(password, salt), token))
    return token


def login(email, password):
    with conn() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (email.lower().strip(),)).fetchone()
    if not u:
        return None
    salt, h = u["pw"].split(":")
    return u["token"] if secrets.compare_digest(h, _hash(password, salt)) else None


def _user(sql, arg):
    with conn() as c:
        r = c.execute(sql, (arg,)).fetchone()
        return dict(r) if r else None


def user_by_token(t):
    return _user("SELECT * FROM users WHERE token=?", t) if t else None


def user_by_phone(p):
    return _user("SELECT * FROM users WHERE phone=?", clean_phone(p))


# ---------- chat memory ----------
def history(uid, n=20):
    with conn() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT role, content FROM chat WHERE user_id=? ORDER BY id DESC LIMIT ?", (uid, n))][::-1]
    while rows and rows[0]["role"] != "user":
        rows.pop(0)
    return rows


def save_chat(uid, user_text, reply):
    with conn() as c:
        c.executemany("INSERT INTO chat(user_id,role,content) VALUES(?,?,?)",
                      [(uid, "user", user_text), (uid, "assistant", reply)])
