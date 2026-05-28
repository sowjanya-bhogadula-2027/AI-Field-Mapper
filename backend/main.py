from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from openai import OpenAI
import pandas as pd
import json
import io
import os
from bordereaux_parser import parse_bordereaux
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="Claims Bordereaux AI Suite")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
MODEL = "gpt-4o"

DB_SCHEMA_FIELDS = [
    "tpa_name", "unique_market_ref", "claim_reference", "policy_number",
    "insured_full_name", "loss_date", "notification_date", "coverage_type",
    "country", "state_province", "line_of_business", "incurred_amount",
    "paid_amount", "outstanding_reserve", "recovery_amount",
    "claim_status", "adjuster_name", "notes"
]

# ─── Models ────────────────────────────────────────────────────────────────────

class MapRequest(BaseModel):
    headers: list[str]

class ValidateRequest(BaseModel):
    claims: list[dict]
    metadata: Optional[dict] = None

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    claims: list[dict]
    metadata: Optional[dict] = None

# ─── Routes ────────────────────────────────────────────────────────────────────

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    """Parse an uploaded bordereaux Excel file and return structured data."""
    if not file.filename.endswith((".xlsx", ".xls", ".csv")):
        raise HTTPException(400, "Only .xlsx, .xls, or .csv files are supported.")
    contents = await file.read()
    try:
        result = parse_bordereaux(contents, file.filename)
        return result
    except Exception as e:
        raise HTTPException(500, f"Failed to parse file: {str(e)}")


@app.post("/api/load-sample")
async def load_sample():
    """Load the bundled sample bordereaux file."""
    sample_path = os.path.join(os.path.dirname(__file__), "sample_claims_bordereaux.xlsx")
    if not os.path.exists(sample_path):
        raise HTTPException(404, "Sample file not found.")
    with open(sample_path, "rb") as f:
        contents = f.read()
    return parse_bordereaux(contents, "sample_claims_bordereaux.xlsx")


@app.post("/api/map-fields")
async def map_fields(req: MapRequest):
    """Semantically map raw bordereaux column headers to DB schema fields."""
    system_prompt = f"""You are an expert in Lloyd's of London claims bordereaux data processing.
Your job is to semantically map raw Excel column headers to a standard database schema.

Database schema fields: {', '.join(DB_SCHEMA_FIELDS)}

Respond ONLY with valid JSON — no markdown, no preamble, no explanation outside the JSON.
Format:
{{
  "mappings": [
    {{
      "source": "original header exactly as given",
      "db_field": "matched db field name, or null if no match",
      "confidence": 0.0 to 1.0,
      "reason": "brief explanation of the match"
    }}
  ],
  "observations": "2-3 sentences about overall mapping quality and any issues found"
}}"""

    user_prompt = f"Map these bordereaux column headers to the database schema:\n{json.dumps(req.headers)}"

    response = client.chat.completions.create(
        model=MODEL,
        max_tokens=1500,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user",   "content": user_prompt},
        ]
    )

    return json.loads(response.choices[0].message.content)


@app.post("/api/validate")
async def validate_claims(req: ValidateRequest):
    """Run deterministic + AI anomaly detection on claims data."""
    # Deterministic checks (run in Python, fast and reliable)
    deterministic = run_deterministic_checks(req.claims)

    # AI anomaly detection
    system_prompt = """You are a data quality expert for Lloyd's of London claims bordereaux.
Analyze the claims data and identify non-obvious anomalies and insights.

Respond ONLY with valid JSON:
{
  "anomalies": [
    {
      "type": "anomaly category name",
      "severity": "info | warning | critical",
      "claim_id": "specific claim ID or null for portfolio-level",
      "message": "clear explanation of the anomaly and why it matters"
    }
  ],
  "portfolio_insights": "2-3 sentences of overall portfolio-level observations"
}"""

    user_prompt = f"""Analyze these claims for anomalies. Focus on:
- Statistical outliers in financial amounts
- Cross-field inconsistencies (e.g. closed claim with high reserve)
- Country/state geographic mismatches
- Unusual ratios (recovery vs paid, reserve vs incurred)
- Patterns across the portfolio

Claims data:
{json.dumps(req.claims, indent=2)}

Portfolio metadata:
{json.dumps(req.metadata or {}, indent=2)}"""

    response = client.chat.completions.create(
        model=MODEL,
        max_tokens=1500,
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user",   "content": user_prompt},
        ]
    )

    ai_result = json.loads(response.choices[0].message.content)

    return {
        "deterministic": deterministic,
        "anomalies": ai_result.get("anomalies", []),
        "portfolio_insights": ai_result.get("portfolio_insights", ""),
        "summary": {
            "pass": sum(1 for r in deterministic if r["status"] == "pass"),
            "fail": sum(1 for r in deterministic if r["status"] == "fail"),
            "warning": sum(1 for r in deterministic if r["status"] == "warning"),
        }
    }


@app.post("/api/chat")
async def chat(req: ChatRequest):
    """Conversational claims data assistant."""
    system_prompt = f"""You are an expert claims analyst assistant for Lloyd's of London bordereaux data.
You have full access to the loaded bordereaux and must answer questions accurately using only that data.

Portfolio metadata:
{json.dumps(req.metadata or {}, indent=2)}

Claims data ({len(req.claims)} claims):
{json.dumps(req.claims, indent=2)}

Guidelines:
- Be concise but complete. Use bullet points for lists.
- Format financial figures with $ and commas (e.g. $128,450).
- When comparing, always show the actual values not just percentages.
- If asked about something not in the data, say so clearly.
- Keep responses under 200 words unless a full breakdown is explicitly requested."""

    messages = [{"role": "system", "content": system_prompt}] + \
               [{"role": m.role, "content": m.content} for m in req.messages]

    response = client.chat.completions.create(
        model=MODEL,
        max_tokens=1000,
        messages=messages,
    )

    return {"response": response.choices[0].message.content}


# ─── Deterministic validation (pure Python, no AI) ──────────────────────────

def run_deterministic_checks(claims: list[dict]) -> list[dict]:
    results = []

    # 1. Notification date after loss date
    bad = []
    for c in claims:
        try:
            loss = pd.to_datetime(c.get("loss_date"))
            notif = pd.to_datetime(c.get("notification_date"))
            if notif < loss:
                bad.append(c.get("claim_id", "?"))
        except Exception:
            pass
    results.append({
        "rule": "Notification date ≥ loss date",
        "status": "fail" if bad else "pass",
        "message": f"{len(bad)} claim(s) notified before loss date — logically impossible." if bad else "All notification dates are on or after loss date.",
        "affected_claims": bad
    })

    # 2. Paid ≤ incurred
    bad = []
    for c in claims:
        try:
            if float(c.get("paid_amount", 0)) > float(c.get("incurred_amount", 0)):
                bad.append(c.get("claim_id", "?"))
        except Exception:
            pass
    results.append({
        "rule": "Paid amount ≤ incurred amount",
        "status": "fail" if bad else "pass",
        "message": f"{len(bad)} claim(s) have paid exceeding incurred — data error." if bad else "All paid amounts are within incurred amounts.",
        "affected_claims": bad
    })

    # 3. Non-negative financials
    bad = []
    fields = ["incurred_amount", "paid_amount", "outstanding_reserve"]
    for c in claims:
        for f in fields:
            try:
                if float(c.get(f, 0)) < 0:
                    bad.append(c.get("claim_id", "?"))
                    break
            except Exception:
                pass
    results.append({
        "rule": "Non-negative financial values",
        "status": "fail" if bad else "pass",
        "message": f"{len(bad)} claim(s) have negative financial values." if bad else "All financial values are zero or positive.",
        "affected_claims": bad
    })

    # 4. Reserve math: incurred − paid ≈ reserve
    bad = []
    for c in claims:
        try:
            expected = float(c.get("incurred_amount", 0)) - float(c.get("paid_amount", 0))
            actual = float(c.get("outstanding_reserve", 0))
            if abs(expected - actual) > 1.0:
                bad.append(c.get("claim_id", "?"))
        except Exception:
            pass
    results.append({
        "rule": "Reserve integrity (incurred − paid = reserve)",
        "status": "warning" if bad else "pass",
        "message": f"{len(bad)} claim(s) have reserve ≠ incurred − paid. May indicate additional expenses or rounding." if bad else "Reserve balances match incurred − paid for all claims.",
        "affected_claims": bad
    })

    # 5. Required fields present
    required = ["claim_id", "policy_number", "insured_full_name", "loss_date", "incurred_amount"]
    bad = []
    for c in claims:
        missing = [f for f in required if not c.get(f)]
        if missing:
            bad.append(f"{c.get('claim_id','?')} (missing: {', '.join(missing)})")
    results.append({
        "rule": "Required fields populated",
        "status": "fail" if bad else "pass",
        "message": f"{len(bad)} claim(s) missing required fields." if bad else "All required fields are populated across all claims.",
        "affected_claims": bad
    })

    # 6. Closed claims should have zero reserve
    bad = []
    for c in claims:
        try:
            if str(c.get("status", "")).lower() == "closed" and float(c.get("outstanding_reserve", 0)) > 0:
                bad.append(c.get("claim_id", "?"))
        except Exception:
            pass
    results.append({
        "rule": "Closed claims have zero reserve",
        "status": "warning" if bad else "pass",
        "message": f"{len(bad)} closed claim(s) still carry outstanding reserves." if bad else "All closed claims have zero outstanding reserves.",
        "affected_claims": bad
    })

    return results
