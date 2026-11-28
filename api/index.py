"""Balance Lab — 28-day research tracker API (Vercel Python + Postgres)."""
import os, json, secrets, hashlib, time, csv, io, datetime, urllib.request, urllib.parse
from zoneinfo import ZoneInfo
import psycopg
from psycopg.rows import dict_row
from fastapi import FastAPI, HTTPException, Header, Request

DB_URL = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
ADMIN_KEY = os.environ.get("ADMIN_KEY")
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
BACKFILL = 2
SCHEMA = """
CREATE TABLE IF NOT EXISTS participants(code TEXT PRIMARY KEY, pin_hash TEXT, salt TEXT, label TEXT, email TEXT,
  start_date TEXT, tz TEXT DEFAULT 'Asia/Karachi', status TEXT DEFAULT 'active', consent_at TEXT, created_at TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS participants_email ON participants(lower(email)) WHERE email IS NOT NULL AND email <> '';
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, code TEXT, expires DOUBLE PRECISION);
CREATE TABLE IF NOT EXISTS responses(code TEXT, kind TEXT, idx INTEGER, data TEXT, late INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT, PRIMARY KEY(code,kind,idx));
CREATE TABLE IF NOT EXISTS login_fails(code TEXT PRIMARY KEY, n INTEGER, last DOUBLE PRECISION);
"""
_ready = False

def db():
    global _ready
    if not DB_URL: raise HTTPException(500, "Database not configured")
    c = psycopg.connect(DB_URL, row_factory=dict_row, autocommit=True, connect_timeout=10)
    if not _ready:
        c.execute(SCHEMA); _ready = True
    return c

def q(sql, args=(), one=False, all=False):
    with db() as c:
        cur = c.execute(sql, args)
        if one: return cur.fetchone()
        if all: return cur.fetchall()

app = FastAPI()
def now(): return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
def h(pin, salt): return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt.encode(), 120000).hex()
def study_day(p):
    today = datetime.datetime.now(ZoneInfo(p["tz"] or "Asia/Karachi")).date()
    return (today - datetime.date.fromisoformat(p["start_date"])).days + 1

def auth(token):
    if not token: raise HTTPException(401, "Please sign in")
    r = q("SELECT code,expires FROM sessions WHERE token=%s", [token], one=True)
    if not r or r["expires"] < time.time(): raise HTTPException(401, "Session expired — please sign in again")
    p = q("SELECT * FROM participants WHERE code=%s", [r["code"]], one=True)
    if not p or p["status"] != "active": raise HTTPException(403, "This access is not active")
    return p

def admin(key):
    if not ADMIN_KEY or not key or not secrets.compare_digest(key, ADMIN_KEY): raise HTTPException(401, "Invalid researcher key")

def rows(code):
    out = {"baseline": None, "checkin": {}, "weekly": {}, "final": None}
    for r in q("SELECT * FROM responses WHERE code=%s", [code], all=True):
        d = json.loads(r["data"]); d["_late"] = bool(r["late"]); d["_updated"] = r["updated_at"]
        if r["kind"] in ("baseline", "final"): out[r["kind"]] = d
        else: out[r["kind"]][str(r["idx"])] = d
    return out

def save(code, kind, idx, data, late=0):
    data = {k: v for k, v in data.items() if not k.startswith("_")}
    s = json.dumps(data, ensure_ascii=False)
    if len(s) > 8000: raise HTTPException(413, "Entry too long")
    t = now()
    q("""INSERT INTO responses(code,kind,idx,data,late,created_at,updated_at) VALUES(%s,%s,%s,%s,%s,%s,%s)
      ON CONFLICT(code,kind,idx) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at""", [code, kind, idx, s, late, t, t])
    return {"ok": True, "saved_at": t}

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
def avg(xs):
    xs = [x for x in xs if x is not None]
    return round(sum(xs) / len(xs), 1) if xs else None

def summary_from(R):
    c = R["checkin"]; allc = list(c.values()); moments = {}
    for x in allc:
        if x.get("difficult") == "Yes" and x.get("when"): moments[x["when"]] = moments.get(x["when"], 0) + 1
    weeks = []
    for w in range(4):
        d = [c[str(i)] for i in range(w * 7 + 1, w * 7 + 8) if str(i) in c]
        weeks.append({"week": w + 1, "checkins": len(d), "avg_screen": avg([num(x.get("screen")) for x in d]), "avg_pickups": avg([num(x.get("pickups")) for x in d])})
    b, f = R["baseline"] or {}, R["final"] or {}
    return {"checkins": len(allc), "tried_yes": sum(x.get("tried") == "Yes" for x in allc), "tried_partly": sum(x.get("tried") == "Partly" for x in allc),
        "avg_manageable": avg([num(x.get("manageable")) for x in allc]), "difficult_days": sum(x.get("difficult") == "Yes" for x in allc),
        "avg_difficulty": avg([num(x.get("difficulty")) for x in allc if x.get("difficult") == "Yes"]),
        "adhan_away": sum(x.get("adhan") == "Yes" for x in allc), "boundary_kept": sum(x.get("boundary") == "Yes" for x in allc),
        "repairs": sum(x.get("repair") == "Yes — repaired" for x in allc), "top_moment": max(moments, key=moments.get) if moments else None,
        "weeks": weeks, "late_entries": sum(1 for x in allc if x.get("_late")), "confidence": [b.get("confidence"), f.get("confidence")]}

def new_session(code):
    tok = secrets.token_urlsafe(32)
    q("INSERT INTO sessions VALUES(%s,%s,%s)", [tok, code, time.time() + 12 * 3600]); return {"token": tok}

# ---------- public ----------
@app.get("/api/config")
def config(): return {"google_client_id": GOOGLE_CLIENT_ID}

@app.post("/api/login")
async def login(req: Request):
    j = await req.json(); code = str(j.get("code", "")).strip().upper(); pin = str(j.get("pin", "")).strip()
    f = q("SELECT * FROM login_fails WHERE code=%s", [code], one=True)
    if f and f["n"] >= 8 and time.time() - f["last"] < 900: raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
    p = q("SELECT * FROM participants WHERE code=%s", [code], one=True)
    if not p or not secrets.compare_digest(h(pin, p["salt"]), p["pin_hash"]):
        q("""INSERT INTO login_fails VALUES(%s,1,%s) ON CONFLICT(code) DO UPDATE SET n=CASE WHEN %s-login_fails.last>900 THEN 1 ELSE login_fails.n+1 END, last=excluded.last""", [code, time.time(), time.time()])
        raise HTTPException(401, "Code or PIN not recognised")
    if p["status"] != "active": raise HTTPException(403, "This access is not active")
    q("DELETE FROM login_fails WHERE code=%s", [code]); return new_session(code)

@app.post("/api/login/google")
async def login_google(req: Request):
    cred = (await req.json()).get("credential", "")
    if not GOOGLE_CLIENT_ID or not cred: raise HTTPException(400, "Google sign-in is not available")
    try:
        with urllib.request.urlopen("https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(cred), timeout=8) as r:
            info = json.loads(r.read())
    except Exception: raise HTTPException(401, "Google sign-in could not be verified")
    if info.get("aud") != GOOGLE_CLIENT_ID or info.get("iss") not in ("accounts.google.com", "https://accounts.google.com") \
       or str(info.get("email_verified")).lower() != "true" or int(info.get("exp", 0)) < time.time():
        raise HTTPException(401, "Google sign-in could not be verified")
    email = info["email"].lower()
    p = q("SELECT * FROM participants WHERE lower(email)=%s", [email], one=True)
    if not p: raise HTTPException(403, f"{email} has not been invited. Please ask the research team to add this Gmail address.")
    if p["status"] != "active": raise HTTPException(403, "This access is not active")
    return new_session(p["code"])

@app.post("/api/logout")
def logout(x_session: str = Header(None)):
    q("DELETE FROM sessions WHERE token=%s", [x_session]); return {"ok": True}

@app.get("/api/me")
def me(x_session: str = Header(None)):
    p = auth(x_session); R = rows(p["code"])
    return {"code": p["code"], "email": p["email"], "start_date": p["start_date"], "day": study_day(p), "consent": bool(p["consent_at"]),
            "backfill": BACKFILL, "data": R, "summary": summary_from(R)}

@app.post("/api/consent")
def consent(x_session: str = Header(None)):
    p = auth(x_session); q("UPDATE participants SET consent_at=%s WHERE code=%s", [now(), p["code"]]); return {"ok": True}

def need_consent(p):
    if not p["consent_at"]: raise HTTPException(403, "Please give consent first")

@app.put("/api/baseline")
async def baseline(req: Request, x_session: str = Header(None)):
    p = auth(x_session); need_consent(p); return save(p["code"], "baseline", 0, await req.json())

@app.put("/api/checkin/{day}")
async def checkin(day: int, req: Request, x_session: str = Header(None)):
    p = auth(x_session); need_consent(p); cur = study_day(p)
    if not 1 <= day <= 28: raise HTTPException(400, "Day must be 1–28")
    if day > cur: raise HTTPException(400, "This day hasn't started yet")
    ex = q("SELECT 1 FROM responses WHERE code=%s AND kind='checkin' AND idx=%s", [p["code"], day], one=True)
    if day < cur - BACKFILL: raise HTTPException(400, "This day is now closed for edits" if ex else f"Entries can be added up to {BACKFILL} days late")
    return save(p["code"], "checkin", day, await req.json(), late=int(day != cur))

@app.put("/api/weekly/{week}")
async def weekly(week: int, req: Request, x_session: str = Header(None)):
    p = auth(x_session); need_consent(p)
    if not 1 <= week <= 4 or study_day(p) < week * 7: raise HTTPException(400, "This weekly review opens on day " + str(week * 7))
    return save(p["code"], "weekly", week, await req.json())

@app.put("/api/final")
async def final(req: Request, x_session: str = Header(None)):
    p = auth(x_session); need_consent(p)
    if study_day(p) < 28: raise HTTPException(400, "The final reflection opens on day 28")
    return save(p["code"], "final", 0, await req.json())

# ---------- researcher ----------
def clean_email(e):
    e = str(e or "").strip().lower()
    if e and ("@" not in e or " " in e or len(e) > 200): raise HTTPException(400, "Please enter a valid email address")
    return e or None

@app.post("/api/admin/participants")
async def create(req: Request, x_admin_key: str = Header(None)):
    admin(x_admin_key); j = await req.json()
    try: sd = datetime.date.fromisoformat(j.get("start_date", "")).isoformat()
    except ValueError: raise HTTPException(400, "Start date required (YYYY-MM-DD)")
    email = clean_email(j.get("email"))
    if email and q("SELECT 1 FROM participants WHERE lower(email)=%s", [email], one=True): raise HTTPException(409, "This email is already invited")
    n = q("SELECT COUNT(*) AS n FROM participants", one=True)["n"] + 1
    code = f"PH-{n:03d}-{secrets.token_hex(1).upper()}"; pin = f"{secrets.randbelow(10**6):06d}"; salt = secrets.token_hex(8)
    q("INSERT INTO participants(code,pin_hash,salt,label,email,start_date,created_at) VALUES(%s,%s,%s,%s,%s,%s,%s)",
      [code, h(pin, salt), salt, str(j.get("label", ""))[:60], email, sd, now()])
    return {"code": code, "pin": pin, "start_date": sd, "email": email}

@app.post("/api/admin/participants/{code}/email")
async def set_email(code: str, req: Request, x_admin_key: str = Header(None)):
    admin(x_admin_key); email = clean_email((await req.json()).get("email"))
    if email and q("SELECT 1 FROM participants WHERE lower(email)=%s AND code<>%s", [email, code], one=True): raise HTTPException(409, "This email is already invited")
    q("UPDATE participants SET email=%s WHERE code=%s", [email, code]); return {"ok": True}

@app.get("/api/admin/participants")
def plist(x_admin_key: str = Header(None)):
    admin(x_admin_key); out = []
    for p in q("SELECT * FROM participants ORDER BY created_at, code", all=True):
        R = rows(p["code"])
        out.append({"code": p["code"], "label": p["label"], "email": p["email"], "start_date": p["start_date"], "status": p["status"],
                    "consent": bool(p["consent_at"]), "day": study_day(p), "summary": summary_from(R), "has_baseline": R["baseline"] is not None})
    return out

@app.get("/api/admin/participant/{code}")
def pdetail(code: str, x_admin_key: str = Header(None)):
    admin(x_admin_key); R = rows(code); return {"data": R, "summary": summary_from(R)}

@app.post("/api/admin/participants/{code}/status")
async def pstatus(code: str, req: Request, x_admin_key: str = Header(None)):
    admin(x_admin_key); st = (await req.json()).get("status")
    if st not in ("active", "withdrawn", "paused"): raise HTTPException(400, "Bad status")
    q("UPDATE participants SET status=%s WHERE code=%s", [st, code])
    if st != "active": q("DELETE FROM sessions WHERE code=%s", [code])
    return {"ok": True}

@app.post("/api/admin/participants/{code}/reset-pin")
def resetpin(code: str, x_admin_key: str = Header(None)):
    admin(x_admin_key); pin = f"{secrets.randbelow(10**6):06d}"; salt = secrets.token_hex(8)
    q("UPDATE participants SET pin_hash=%s,salt=%s WHERE code=%s", [h(pin, salt), salt, code])
    q("DELETE FROM sessions WHERE code=%s", [code]); return {"code": code, "pin": pin}

@app.get("/api/admin/export")
def export(x_admin_key: str = Header(None)):
    admin(x_admin_key); buf = io.StringIO(); keys = set(); recs = []
    for r in q("""SELECT r.*, p.start_date FROM responses r JOIN participants p USING(code)
                  WHERE p.status='active' ORDER BY code,kind,idx""", all=True):
        d = json.loads(r["data"]); keys |= set(d); recs.append((r, d))
    keys = sorted(keys); w = csv.writer(buf)
    w.writerow(["participant", "start_date", "form", "day_or_week", "late", "updated_at"] + keys)
    for r, d in recs: w.writerow([r["code"], r["start_date"], r["kind"], r["idx"], r["late"], r["updated_at"]] + [d.get(k, "") for k in keys])
    return {"csv": buf.getvalue()}

@app.post("/api/admin/import")
async def import_(req: Request, x_admin_key: str = Header(None)):
    """One-time migration: participants (with pin hashes) and responses."""
    admin(x_admin_key); j = await req.json(); n = 0
    for p in j.get("participants", []):
        q("""INSERT INTO participants(code,pin_hash,salt,label,email,start_date,tz,status,consent_at,created_at)
             VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT(code) DO NOTHING""",
          [p["code"], p["pin_hash"], p["salt"], p.get("label"), p.get("email"), p["start_date"], p.get("tz") or "Asia/Karachi", p["status"], p.get("consent_at"), p.get("created_at")]); n += 1
    for r in j.get("responses", []):
        q("""INSERT INTO responses VALUES(%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING""",
          [r["code"], r["kind"], r["idx"], r["data"], r.get("late", 0), r.get("created_at"), r.get("updated_at")])
    return {"participants": n, "responses": len(j.get("responses", []))}

@app.get("/api/health")
def health():
    q("SELECT 1", one=True); return {"ok": True, "google": bool(GOOGLE_CLIENT_ID)}
