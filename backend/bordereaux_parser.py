"""
bordereaux_parser.py
Handles the messy reality of Lloyd's bordereaux Excel files:
  - Metadata header sections (TPA name, UMR, etc. in top rows)
  - Multi-row / merged column headers
  - Blank rows between header and data
  - Footer summary rows (TOTAL, SUMMARY, etc.)
  - Multiple sheets (picks the one with claims)
"""

import io
import re
import datetime
import pandas as pd
from openpyxl import load_workbook


METADATA_KEYS = {
    "tpa name": "tpa_name",
    "third party administrator": "tpa_name",
    "coverholder name": "coverholder_name",
    "coverholder": "coverholder_name",
    "umr": "umr",
    "unique market reference": "umr",
    "reporting period": "reporting_period",
    "currency": "currency",
    "class of business": "class_of_business",
    "treaty type": "treaty_type",
    "broker": "broker",
    "submission date": "submission_date",
    "file reference": "file_reference",
}

CLAIM_HEADER_SIGNALS = [
    "claim", "clm", "policy", "insured", "loss", "incurred",
    "paid", "reserve", "status", "adjuster", "coverage", "umr",
]

FOOTER_SIGNALS = [
    "total", "summary", "subtotal", "grand total", "totals",
]

FIELD_ALIASES = {
    "claim_id":            ["claim id", "claim reference", "claim ref", "clm id", "clm ref", "claimid"],
    "policy_number":       ["policy number", "policy no", "policy #", "pol no", "pol number"],
    "insured_full_name":   ["insured", "insured name", "insured full name", "name of insured", "policyholder"],
    "loss_date":           ["loss date", "date of loss", "date of loss occurrence", "loss dt", "incident date"],
    "notification_date":   ["notification date", "date notified", "notif date", "report date", "reported date"],
    "coverage_type":       ["coverage type", "type of coverage", "coverage", "peril", "cause of loss"],
    "country":             ["country", "country of risk", "country code", "risk country"],
    "state_province":      ["state", "province", "state/province", "us state", "state code"],
    "line_of_business":    ["line of business", "lob", "business line", "class", "class of business"],
    "incurred_amount":     ["incurred amount", "total incurred", "gross incurred", "incurred", "total claim"],
    "paid_amount":         ["paid amount", "amount paid", "total paid", "payments", "paid to date"],
    "outstanding_reserve": ["outstanding reserve", "reserve", "open reserve", "case reserve", "ibnr"],
    "recovery_amount":     ["recovery amount", "recoveries", "salvage", "subrogation", "salvage & subrogation"],
    "status":              ["claim status", "status", "open/closed", "claim open/closed", "state of claim"],
    "adjuster":            ["adjuster", "loss adjuster", "assigned adjuster", "adjuster name", "handler"],
    "notes":               ["notes", "comments", "remarks", "description", "narrative"],
    "tpa_name":            ["tpa name", "tpa", "third party administrator"],
    "umr":                 ["umr", "unique market reference", "unique market ref"],
}


def parse_bordereaux(file_bytes: bytes, filename: str) -> dict:
    """Main entry point. Returns metadata + claims list."""

    if filename.endswith(".csv"):
        return _parse_csv(file_bytes)

    wb = load_workbook(io.BytesIO(file_bytes), data_only=True)
    claims_sheet = _pick_claims_sheet(wb)
    ws = wb[claims_sheet]

    # values_only=True → each cell is already a plain Python value, never a Cell object
    rows = list(ws.iter_rows(values_only=True))

    metadata = _extract_metadata(rows)
    header_row_idx, headers = _find_header_row(rows)
    data_rows = _extract_data_rows(rows, header_row_idx)

    canonical_headers = _canonicalize_headers(headers)
    raw_headers = [str(h).strip() if h is not None else "" for h in headers]

    claims = []
    for row in data_rows:
        row = list(row)
        if len(row) < len(canonical_headers):
            row += [None] * (len(canonical_headers) - len(row))
        claim = {}
        for col_idx, field in enumerate(canonical_headers):
            if col_idx < len(row):
                claim[field] = _clean_value(row[col_idx])
        if any(v for v in claim.values() if v not in (None, "", 0)):
            claims.append(claim)

    return {
        "metadata": metadata,
        "raw_headers": raw_headers,
        "canonical_headers": canonical_headers,
        "claims": claims,
        "sheet_name": claims_sheet,
        "total_claims": len(claims),
    }


def _parse_csv(file_bytes: bytes) -> dict:
    df = pd.read_csv(io.BytesIO(file_bytes))
    raw_headers = df.columns.tolist()
    canonical = _canonicalize_headers(raw_headers)
    df.columns = canonical
    return {
        "metadata": {},
        "raw_headers": raw_headers,
        "canonical_headers": canonical,
        "claims": df.where(pd.notnull(df), None).to_dict(orient="records"),
        "sheet_name": "CSV",
        "total_claims": len(df),
    }


def _pick_claims_sheet(wb) -> str:
    """Pick the sheet most likely to contain claims data.
    
    Uses values_only=True so each item in a row is a plain Python value,
    NOT a Cell object — never call .value on these.
    """
    best_name = wb.sheetnames[0]
    best_hits = 0

    for name in wb.sheetnames:
        ws = wb[name]
        text_parts = []
        for row in ws.iter_rows(max_row=20, values_only=True):
            for val in row:
                if val is not None:
                    text_parts.append(str(val).lower())
        text = " ".join(text_parts)
        hits = sum(1 for sig in CLAIM_HEADER_SIGNALS if sig in text)
        if hits > best_hits:
            best_hits = hits
            best_name = name

    return best_name


def _extract_metadata(rows: list) -> dict:
    """Extract key-value metadata from the top header section."""
    meta = {}
    for row in rows[:20]:
        non_empty = [c for c in row if c is not None and str(c).strip()]
        if len(non_empty) >= 2:
            key = str(non_empty[0]).strip().lower()
            canonical = METADATA_KEYS.get(key)
            if canonical:
                meta[canonical] = _clean_value(non_empty[1])
    return meta


def _find_header_row(rows: list) -> tuple:
    """Find the row index and header values of the column header row."""
    best_idx = 0
    best_score = 0
    best_headers = list(rows[0]) if rows else []

    for i, row in enumerate(rows):
        if i > 30:
            break
        non_empty = [str(c).strip().lower() for c in row if c is not None and str(c).strip()]
        score = sum(1 for sig in CLAIM_HEADER_SIGNALS if any(sig in cell for cell in non_empty))
        if score > best_score:
            best_score = score
            best_idx = i
            best_headers = list(row)

    # Handle merged multi-row headers (subheader pattern)
    if best_idx + 1 < len(rows):
        next_row = rows[best_idx + 1]
        merged = []
        for h, n in zip(best_headers, next_row):
            h_str = str(h).strip() if h is not None else ""
            n_str = str(n).strip() if n is not None else ""
            if h_str and n_str and h_str != n_str:
                merged.append(f"{h_str} {n_str}")
            elif h_str:
                merged.append(h_str)
            elif n_str:
                merged.append(n_str)
            else:
                merged.append(None)

        merged_signals = sum(
            1 for sig in CLAIM_HEADER_SIGNALS
            if any(sig in str(v).lower() for v in merged if v)
        )
        if merged_signals >= best_score:
            best_headers = merged
            best_idx += 1  # data starts after the merged header row

    return best_idx, best_headers


def _extract_data_rows(rows: list, header_row_idx: int) -> list:
    """Return data rows, skipping blanks and stopping at footer rows."""
    data = []
    for row in rows[header_row_idx + 1:]:
        non_empty = [c for c in row if c is not None and str(c).strip()]
        if not non_empty:
            continue
        first = str(row[0]).strip().lower() if row[0] is not None else ""
        if any(sig in first for sig in FOOTER_SIGNALS):
            break
        data.append(row)
    return data


def _canonicalize_headers(headers: list) -> list:
    """Map raw headers to canonical field names."""
    canonical = []
    for h in headers:
        if h is None or str(h).strip() == "":
            canonical.append(f"col_{len(canonical)}")
            continue
        h_lower = str(h).strip().lower()
        matched = None
        for field, aliases in FIELD_ALIASES.items():
            if any(alias in h_lower or h_lower in alias for alias in aliases):
                matched = field
                break
        canonical.append(matched or _slugify(str(h)))
    return canonical


def _slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9]+", "_", text)
    return text.strip("_")


def _clean_value(val):
    """Normalise a cell value to a JSON-safe Python type."""
    if val is None:
        return None
    # NaN float
    if isinstance(val, float) and val != val:
        return None
    # openpyxl returns datetime/date objects for date cells
    if isinstance(val, (datetime.datetime, datetime.date)):
        return val.isoformat()
    if isinstance(val, str):
        cleaned = val.strip()
        return cleaned if cleaned else None
    return val
