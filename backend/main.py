import os, json, hmac, hashlib, sqlite3
from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

from fastapi import FastAPI, Depends, Header, HTTPException, Request, BackgroundTasks
from fastapi.responses import PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import db, agent, whatsapp

app = FastAPI(title="StudyMate AI")
db.init()


def current_user(authorization: str = Header("")):
    u = db.user_by_token(authorization.replace("Bearer ", "").strip())
    if not u:
        raise HTTPException(401, "Please log in again")
    return u


def section(table: str):
    if table not in db.COLS:
        raise HTTPException(404, "Unknown section")
    return table


# ---------- auth ----------
class Reg(BaseModel):
    name: str
    email: str
    phone: str  # with country code, e.g. 919876543210
    password: str


class Login(BaseModel):
    email: str
    password: str


@app.post("/api/register")
def register(b: Reg):
    if len(db.clean_phone(b.phone)) < 10 or len(b.password) < 6:
        raise HTTPException(400, "Enter a phone number with country code and a password of 6+ characters")
    try:
        return {"token": db.register(b.name, b.email, b.phone, b.password)}
    except sqlite3.IntegrityError:
        raise HTTPException(400, "That email or phone number is already registered")


@app.post("/api/login")
def login(b: Login):
    t = db.login(b.email, b.password)
    if not t:
        raise HTTPException(401, "Wrong email or password")
    return {"token": t}


@app.get("/api/me")
def me(u=Depends(current_user)):
    return {"name": u["name"], "phone": u["phone"]}


# ---------- sections ----------
@app.get("/api/attendance-summary")
def att_summary(u=Depends(current_user)):
    return db.attendance_summary(u["id"])


@app.get("/api/data/{table}")
def list_rows(table: str, u=Depends(current_user)):
    return db.listing(section(table), u["id"])


@app.post("/api/data/{table}")
def add_row(table: str, body: dict, u=Depends(current_user)):
    return {"id": db.add(section(table), u["id"], body)}


@app.patch("/api/data/{table}/{rid}")
def update_row(table: str, rid: int, body: dict, u=Depends(current_user)):
    return {"updated": db.update(section(table), u["id"], rid, body)}


@app.delete("/api/data/{table}/{rid}")
def delete_row(table: str, rid: int, u=Depends(current_user)):
    return {"deleted": db.delete(section(table), u["id"], rid)}


# ---------- AI chat (web) ----------
class ChatIn(BaseModel):
    message: str


@app.post("/api/chat")
def chat(b: ChatIn, u=Depends(current_user)):
    return {"reply": agent.chat(u, b.message)}


# ---------- WhatsApp ----------
@app.get("/webhook")
def verify(request: Request):
    q = request.query_params
    if q.get("hub.mode") == "subscribe" and q.get("hub.verify_token") == os.getenv("WHATSAPP_VERIFY_TOKEN"):
        return PlainTextResponse(q.get("hub.challenge", ""))
    raise HTTPException(403, "Bad verify token")


def valid_signature(raw: bytes, header: str) -> bool:
    secret = os.getenv("WHATSAPP_APP_SECRET")
    if not secret:
        return True  # set WHATSAPP_APP_SECRET in production
    expected = "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header or "")


def handle_whatsapp(body: dict):
    for entry in body.get("entry", []):
        for change in entry.get("changes", []):
            for m in change.get("value", {}).get("messages", []):
                if m.get("type") != "text":
                    continue
                phone, text = m["from"], m["text"]["body"]
                user = db.user_by_phone(phone)
                if not user:
                    whatsapp.send_text(phone, "Hi! I'm StudyMate. Sign up on the StudyMate website with this "
                                              "WhatsApp number first, then message me again.")
                    continue
                try:
                    reply = agent.chat(user, text)
                except Exception as e:
                    print("agent error:", e)
                    reply = "Something went wrong on my side. Please try again in a moment."
                whatsapp.send_text(phone, reply)


@app.post("/webhook")
async def incoming(request: Request, tasks: BackgroundTasks):
    raw = await request.body()
    if not valid_signature(raw, request.headers.get("X-Hub-Signature-256")):
        raise HTTPException(403, "Bad signature")
    tasks.add_task(handle_whatsapp, json.loads(raw))
    return {"ok": True}  # reply fast; Meta retries if we are slow


# ---------- website (must be last) ----------
app.mount("/", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "..", "frontend"), html=True))
