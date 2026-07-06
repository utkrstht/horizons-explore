from pathlib import Path
from flask import Flask, send_file

app = Flask(__name__)
BASE = Path(__file__).parent

@app.route("/projects.json")
def data():
    resp = send_file(BASE / "data" / "projects.json", mimetype="application/json")
    resp.headers["Access-Control-Allow-Origin"] = "*"
    return resp

app.run(host="0.0.0.0", port=6767)
