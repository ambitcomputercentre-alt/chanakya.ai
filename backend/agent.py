import os, json, datetime
import anthropic
import db

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY
MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-5-5")

SYSTEM = """You are StudyMate, a friendly AI assistant that manages a college student's academic life.
Student: {name}. Today is {today}.
You act on the student's StudyMate data using your tools: timetable, assignments, attendance, notes, marks.
Rules:
- Use tools to read or change data. Never invent data that a tool could provide.
- Convert dates like "tomorrow" or "next Friday" to YYYY-MM-DD before calling tools.
- If required details are missing, ask one short question.
- Replies are read on WhatsApp: short, plain text, no markdown tables or headers.
- For study help (explaining topics, quizzes, revision plans) answer directly; save notes if asked.
- Warn the student when attendance in a subject is below 75%."""


def _obj(props, required=()):
    return {"type": "object", "properties": props, "required": list(required)}


S = {"type": "string"}
TOOLS = [
    {"name": "add_class", "description": "Add a class to the weekly timetable.",
     "input_schema": _obj({"day": {"type": "string", "description": "Mon, Tue, Wed, Thu, Fri or Sat"},
                           "start_time": S, "end_time": S, "subject": S, "room": S}, ["day", "subject"])},
    {"name": "get_timetable", "description": "Get the whole weekly timetable.", "input_schema": _obj({})},
    {"name": "add_assignment", "description": "Add an assignment or deadline.",
     "input_schema": _obj({"title": S, "subject": S, "due": {"type": "string", "description": "YYYY-MM-DD"}}, ["title"])},
    {"name": "list_assignments", "description": "List assignments (pending ones by default).",
     "input_schema": _obj({"include_done": {"type": "boolean"}})},
    {"name": "complete_assignment", "description": "Mark an assignment done by its id.",
     "input_schema": _obj({"id": {"type": "integer"}}, ["id"])},
    {"name": "mark_attendance", "description": "Record attendance for a subject on a date.",
     "input_schema": _obj({"subject": S, "date": {"type": "string", "description": "YYYY-MM-DD"},
                           "present": {"type": "boolean"}}, ["subject", "date", "present"])},
    {"name": "attendance_summary", "description": "Attendance percentage per subject.", "input_schema": _obj({})},
    {"name": "add_note", "description": "Save a study note.",
     "input_schema": _obj({"title": S, "subject": S, "content": S}, ["title", "content"])},
    {"name": "search_notes", "description": "Search saved notes by keyword.",
     "input_schema": _obj({"query": S}, ["query"])},
    {"name": "add_marks", "description": "Record marks for an exam.",
     "input_schema": _obj({"subject": S, "exam": S, "score": {"type": "number"},
                           "max_score": {"type": "number"}}, ["subject", "exam", "score", "max_score"])},
    {"name": "get_marks", "description": "List all recorded marks.", "input_schema": _obj({})},
]


def run_tool(uid, name, a):
    try:
        if name == "add_class": return {"id": db.add("timetable", uid, a)}
        if name == "get_timetable": return db.listing("timetable", uid)
        if name == "add_assignment": return {"id": db.add("assignments", uid, a)}
        if name == "list_assignments":
            rows = db.listing("assignments", uid)
            return rows if a.get("include_done") else [r for r in rows if not r["done"]]
        if name == "complete_assignment": return {"updated": db.update("assignments", uid, a["id"], {"done": 1})}
        if name == "mark_attendance":
            return {"id": db.add("attendance", uid, {**a, "present": 1 if a["present"] else 0})}
        if name == "attendance_summary": return db.attendance_summary(uid)
        if name == "add_note": return {"id": db.add("notes", uid, a)}
        if name == "search_notes": return db.search_notes(uid, a["query"])
        if name == "add_marks": return {"id": db.add("marks", uid, a)}
        if name == "get_marks": return db.listing("marks", uid)
        return {"error": "unknown tool"}
    except Exception as e:  # let the AI see the error and recover
        return {"error": str(e)}


def chat(user, text):
    today = datetime.date.today().strftime("%A, %Y-%m-%d")
    system = SYSTEM.format(name=user["name"], today=today)
    messages = db.history(user["id"]) + [{"role": "user", "content": text}]
    reply = "Sorry, I couldn't finish that. Please try again."
    for _ in range(6):  # tool loop
        r = client.messages.create(model=MODEL, max_tokens=1000, system=system,
                                   tools=TOOLS, messages=messages)
        if r.stop_reason != "tool_use":
            reply = "".join(b.text for b in r.content if b.type == "text") or reply
            break
        messages.append({"role": "assistant", "content": r.content})
        results = [{"type": "tool_result", "tool_use_id": b.id,
                    "content": json.dumps(run_tool(user["id"], b.name, b.input))}
                   for b in r.content if b.type == "tool_use"]
        messages.append({"role": "user", "content": results})
    db.save_chat(user["id"], text, reply)
    return reply
