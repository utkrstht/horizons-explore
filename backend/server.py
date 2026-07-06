from pathlib import Path
from datetime import datetime, timezone
from flask import Flask, request, jsonify, send_file
import json

app = Flask(__name__)
BASE = Path(__file__).parent
REPORTS_FILE = BASE / "data" / "reports.json"

if not REPORTS_FILE.exists():
    REPORTS_FILE.write_text("[]", "utf-8")

@app.route("/projects.json")
def data():
    resp = send_file(BASE / "data" / "projects.json", mimetype="application/json")
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp

@app.route("/api/report", methods=["POST", "OPTIONS"])
def report():
    if request.method == "OPTIONS":
        resp = app.make_default_options_response()
    else:
        body = request.get_json(silent=True)
        if not body or not body.get("projectId") or not body.get("reason"):
            resp = jsonify({"ok": False, "error": "projectId and reason are required"}), 400
        else:
            reports = json.loads(REPORTS_FILE.read_bytes())
            reports.append({
                "projectId": body["projectId"],
                "reason": body["reason"],
                "details": body.get("details", ""),
                "contact": body.get("contact", ""),
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
            REPORTS_FILE.write_text(json.dumps(reports, indent=2), "utf-8")
            resp = jsonify({"ok": True})
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "POST, OPTIONS"
    return resp

app.run(host="0.0.0.0", port=6767)
