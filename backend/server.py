from pathlib import Path
from datetime import datetime, timezone
from flask import Flask, request, jsonify, send_file
import json
import re

app = Flask(__name__)

BASE = Path(__file__).parent
REPORTS_FILE = BASE / "data" / "reports.json"
COMMENTS_FILE = BASE / "data" / "comments.json"
COMMENT_REPORTS_FILE = BASE / "data" / "comment-reports.json"

if not REPORTS_FILE.exists():
    REPORTS_FILE.write_text("[]", "utf-8")

if not COMMENTS_FILE.exists():
    COMMENTS_FILE.write_text("[]", "utf-8")

if not COMMENT_REPORTS_FILE.exists():
    COMMENT_REPORTS_FILE.write_text("[]", "utf-8")
    COMMENTS_FILE.write_text("[]", "utf-8")

BAD_WORDS = [
    "shit", "ass", "bitch", "crap", "dick", "bastard",
    "piss", "slut", "whore", "cock", "cunt", "douche", "fag", "nigger",
    "nigga", "chink", "spic", "kike", "gook", "tranny", "retard",
    "motherfucker", "twat", "wanker", "porn", "sex",
]

def contains_bad_words(text):
    text_lower = text.lower()
    for word in BAD_WORDS:
        if word in text_lower:
            return True
    return False

def sanitize(text):
    result = text
    for word in BAD_WORDS:
        result = re.sub(re.escape(word), "*" * len(word), result, flags=re.IGNORECASE)
    return result

@app.route("/projects.json")
def data():
    resp = send_file(BASE / "data" / "projects.json", mimetype="application/json")
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp

@app.route("/api/report", methods=["POST", "OPTIONS"])
def report():
    if request.method == "OPTIONS":
        return app.make_default_options_response()
    
    body = request.get_json(silent=True)

    if not body or not body.get("projectId") or not body.get("reason"):
        return jsonify({"ok": False, "error": "projectId and reason are required"}), 400
    
    reports = json.loads(REPORTS_FILE.read_bytes())
    reports.append({
        "projectId": body["projectId"],
        "reason": body["reason"],
        "details": body.get("details", ""),
        "contact": body.get("contact", ""),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    REPORTS_FILE.write_text(json.dumps(reports, indent=2), "utf-8")
    return jsonify({"ok": True})

@app.after_request
def cors(resp):
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return resp

@app.route("/api/comments/<int:project_id>")
def get_comments(project_id):
    comments = json.loads(COMMENTS_FILE.read_bytes())

    project_comments = [c for c in comments if c["projectId"] == project_id]

    return jsonify(project_comments)

@app.route("/api/comments", methods=["POST", "OPTIONS"])
def add_comment():
    if request.method == "OPTIONS":
        return app.make_default_options_response()
    
    body = request.get_json(silent=True)

    if not body or not body.get("projectId"):
        return jsonify({"ok": False, "error": "projectId is required"}), 400
    
    text = (body.get("text") or "").strip()
    username = (body.get("username") or "Anonymous").strip()

    if not text:
        return jsonify({"ok": False, "error": "Comment cannot be empty"}), 400
    if contains_bad_words(text) or contains_bad_words(username):
        return jsonify({"ok": False, "error": "Comment contains inappropriate language"}), 400
    
    comments = json.loads(COMMENTS_FILE.read_bytes())
    comments.append({
        "id": len(comments) + 1,
        "projectId": body["projectId"],
        "username": username or "Anonymous",
        "text": sanitize(text),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    COMMENTS_FILE.write_text(json.dumps(comments, indent=2), "utf-8")
    return jsonify({"ok": True})

@app.route("/api/comment-report", methods=["POST", "OPTIONS"])
def report_comment():
    if request.method == "OPTIONS":
        return app.make_default_options_response()
    body = request.get_json(silent=True)
    if not body or not body.get("commentId") or not body.get("projectId"):
        return jsonify({"ok": False, "error": "commentId and projectId are required"}), 400
    reports = json.loads(COMMENT_REPORTS_FILE.read_bytes())
    reports.append({
        "commentId": body["commentId"],
        "projectId": body["projectId"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    COMMENT_REPORTS_FILE.write_text(json.dumps(reports, indent=2), "utf-8")
    return jsonify({"ok": True})

app.run(host="0.0.0.0", port=6767)
