import os
from html import escape
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, request, jsonify, url_for
from flask_cors import CORS
from google import genai

load_dotenv()  # reads .env from project root

api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
  raise RuntimeError("Missing GOOGLE_API_KEY in your .env")

client = genai.Client(api_key=api_key)

app = Flask(__name__)
CORS(app)  # dev-only convenience: allows your Vite/HTML app to call this server

@app.get("/")
def home():
  page = Path(app.root_path, "index.html").read_text(encoding="utf-8")
  hint_url = escape(url_for("hint"))
  return page.replace(
    "<!-- Flask hint endpoint -->",
    f'<meta name="hint-api" content="{hint_url}">',
    1
  )


@app.get("/api/hint")
def hint_info():
  return jsonify({
    "ok": True,
    "message": "POST JSON to /api/hint to receive {equation: ...}",
    "example_body": {
      "goalX": 5,
      "goalY": 12,
      "obstacles": [],
      "xMin": -2,
      "xMax": 10,
      "yMin": -2,
      "yMax": 20
    }
  }), 200

@app.post("/api/hint")
def hint():
  data = request.get_json(silent=True) or {}

  goalX = data.get("goalX")
  goalY = data.get("goalY")
  if goalX is None or goalY is None:
    return jsonify({"error": "Missing goalX or goalY in request body"}), 400

  obstacles = data.get("obstacles", [])
  xMin = data.get("xMin", -2)
  xMax = data.get("xMax", 10)
  yMin = data.get("yMin", -2)
  yMax = data.get("yMax", 20)

  prompt = f"""
You are helping a graphing game. Return ONLY an equation in terms of x.
No explanation. No markdown. No extra text.

Grid: x in [{xMin}, {xMax}], y in [{yMin}, {yMax}]
Goal point: ({goalX}, {goalY})
Obstacles are circles given by center coordinates x, y and a radius:
{obstacles}

Requirements:
- The equation must be compatible with math.js syntax used in the game.
- Use only: numbers, x, + - * / ^, parentheses, sin cos tan sqrt abs log ln exp, pi, e.
- Prefer something simple (linear / quadratic / cubic / sinusoid).
- The graph of the equation must not pass through the obstacles.
Return one line: the equation.
"""

  try:
    resp = client.models.generate_content(
      model="gemini-2.5-flash",
      contents=prompt.strip()
    )

    eq = (resp.text or "").strip()

    # tiny cleanup: remove surrounding code fences if the model disobeys
    eq = eq.replace("```", "").strip()

    return jsonify({"equation": eq})
  except Exception as e:
    return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
  app.run(port=5174, debug=True)
