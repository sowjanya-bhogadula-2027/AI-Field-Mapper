# Claims Bordereaux AI Suite - Complete Project Guide

## Table of Contents
1. [Project Overview](#project-overview)
2. [Architecture](#architecture)
3. [Technology Stack](#technology-stack)
4. [Core Components](#core-components)
5. [Data Flow](#data-flow)
6. [Logic Breakdown](#logic-breakdown)
7. [How It Works](#how-it-works)
8. [Setup & Installation](#setup--installation)

---

## Project Overview

**Claims Bordereaux AI Suite** is an intelligent data processing platform designed specifically for **Lloyd's of London claims bordereaux** (claims spreadsheets/records).

### Purpose
Bordereaux are complex Excel files submitted by Third Party Administrators (TPAs), brokers, and coverholders containing hundreds or thousands of claims records. These files are:
- **Messy**: Multiple formats, merged cells, inconsistent headers
- **Complex**: Multi-sheet workbooks with metadata scattered throughout
- **Critical**: Used for underwriting, reserving, and regulatory compliance

This suite provides **three AI-powered tools** to:
1. **Map** raw Excel headers to a standardized database schema
2. **Validate** claims data for quality issues and anomalies
3. **Query** claims data conversationally with an AI assistant

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    React Frontend (localhost:3000)           │
├──────────────┬──────────────┬──────────────────────────────┤
│ File Upload  │ FieldMapper  │ Validator  │ ChatBot        │
│ & Sidebar    │ Component    │ Component  │ Component      │
└──────┬───────┴──────┬───────┴──────┬─────────────────┬─────┘
       │              │              │                 │
       │ HTTP REST API (localhost:8000/api)            │
       │              │              │                 │
┌──────▼──────────────▼──────────────▼─────────────────▼─────┐
│              FastAPI Backend (Python)                       │
├──────────────────────────────────────────────────────────────┤
│ 5 Endpoints:                                                 │
│ • POST /api/upload     → Parse Excel/CSV files             │
│ • POST /api/load-sample → Load demo file                   │
│ • POST /api/map-fields → AI semantic header mapping        │
│ • POST /api/validate   → Deterministic + AI validation     │
│ • POST /api/chat       → Conversational claims assistant   │
├──────────────────────────────────────────────────────────────┤
│ Core Logic:                                                  │
│ • bordereaux_parser.py → Parse messy Excel formats         │
│ • main.py → API routes + AI orchestration                  │
└──────────────────────────────────────────────────────────────┘
       │              │              │
       └──────────────┼──────────────┘
                      │
          ┌───────────▼──────────────┐
          │  OpenAI API (GPT-4o)     │
          │  - Field mapping         │
          │  - Anomaly detection     │
          │  - Conversational Q&A    │
          └──────────────────────────┘
```

---

## Technology Stack

### Backend
- **Framework**: FastAPI (lightweight, async Python web framework)
- **Excel Parsing**: openpyxl (read/write Excel files), pandas (data manipulation)
- **AI Integration**: OpenAI API (GPT-4o for intelligent features)
- **Environment**: Python 3.x with virtual environment
- **Server**: Uvicorn (ASGI server)

### Frontend
- **Framework**: React (component-based UI)
- **HTTP Client**: axios (API calls)
- **Icons**: lucide-react (modern icon library)
- **Build**: npm/Create React App

### Database Schema (18 Standard Fields)
```
tpa_name, unique_market_ref, claim_reference, policy_number,
insured_full_name, loss_date, notification_date, coverage_type,
country, state_province, line_of_business, incurred_amount,
paid_amount, outstanding_reserve, recovery_amount,
claim_status, adjuster_name, notes
```

---

## Core Components

### 1. Backend: bordereaux_parser.py

**Purpose**: Extract structured data from messy Excel bordereaux files

**Key Features**:
- **Metadata extraction**: Finds TPA name, UMR, reporting period, currency in top rows
- **Multi-row header detection**: Merges split headers across multiple rows
- **Sheet selection**: Picks the most likely sheet with claims data (has claim-relevant headers)
- **Data cleaning**: Removes blank rows, detects footer rows (TOTAL, SUMMARY, etc.)
- **Field normalization**: Maps raw headers to canonical field names using predefined aliases
- **CSV support**: Handles both Excel (.xlsx/.xls) and CSV files

**How It Works**:
```python
1. Load workbook with openpyxl (data_only=True for values, not formulas)
2. Extract metadata from top rows looking for patterns like:
   - "TPA Name: XYZ" → tpa_name = "XYZ"
   - "UMR: 123ABC" → umr = "123ABC"
3. Find header row by looking for claim-relevant keywords
4. Skip blank rows between headers and data
5. Extract data rows until footer signals (TOTAL, SUBTOTAL, etc.)
6. For each column, match header to canonical field name using FIELD_ALIASES dict
7. Clean and normalize values (strip whitespace, handle nulls)
8. Return: metadata dict + raw headers + canonical headers + claims list
```

**Output Structure**:
```json
{
  "metadata": {
    "tpa_name": "ABC Insurance",
    "umr": "123ABC456",
    "reporting_period": "Q1 2024",
    "currency": "USD"
  },
  "raw_headers": ["Claim ID", "Policy #", "Insured Name", ...],
  "canonical_headers": ["claim_reference", "policy_number", "insured_full_name", ...],
  "claims": [
    {
      "claim_reference": "CLM-001",
      "policy_number": "POL-2024-100",
      "insured_full_name": "John Doe LLC",
      ...
    }
  ],
  "total_claims": 150
}
```

---

### 2. Backend: main.py (FastAPI Routes)

#### Endpoint 1: `POST /api/upload`
**What it does**: Accepts file upload, parses it, returns structured data

**Flow**:
```
User selects file → POST multipart/form-data → validate file type → 
parse with bordereaux_parser → return metadata + claims
```

**Response**: Same as parser output above

---

#### Endpoint 2: `POST /api/load-sample`
**What it does**: Loads a pre-bundled sample bordereaux file for demo

**Response**: Same as upload endpoint

---

#### Endpoint 3: `POST /api/map-fields`
**What it does**: Semantically maps raw Excel headers to database schema using AI

**How It Works**:
```
1. Takes raw headers from parsed file
2. Sends to GPT-4o with this context:
   - DB schema fields (18 standard fields)
   - System prompt: "You are an expert in Lloyd's claims data"
   - User prompt: "Map these headers to our schema"
3. GPT-4o responds with JSON containing:
   - For each header: mapped DB field + confidence score (0.0-1.0) + reason
   - Overall observations about mapping quality

4. Confidence tiers:
   - ≥85%: High confidence (green badge in UI)
   - 60-84%: Medium confidence (amber badge, needs review)
   - <60%: Low confidence (red badge, manual mapping needed)
```

**Request**:
```json
{
  "headers": ["Claim ID", "Policy Number", "Insured Name", ...]
}
```

**Response**:
```json
{
  "mappings": [
    {
      "source": "Claim ID",
      "db_field": "claim_reference",
      "confidence": 0.98,
      "reason": "Direct match with common claim ID terminology"
    },
    {
      "source": "Insured Name",
      "db_field": "insured_full_name",
      "confidence": 0.92,
      "reason": "Standard insurance terminology"
    }
  ],
  "observations": "Overall mapping quality is high. 16 of 18 fields matched with >85% confidence. 'adjuster_name' and 'recovery_amount' require manual review."
}
```

---

#### Endpoint 4: `POST /api/validate`
**What it does**: Run both deterministic and AI-powered validation on claims

**Two-Stage Validation**:

**Stage 1: Deterministic Checks** (Python rules, no AI needed):
- Missing required fields (claim_reference, policy_number, insured_full_name)
- Invalid date formats (loss_date, notification_date)
- Negative amounts (incurred_amount, paid_amount, reserve should be ≥0)
- Logical inconsistencies:
  - paid_amount > incurred_amount
  - claim_status = "closed" but reserve > 0
  - notification_date before loss_date
- Data type mismatches

**Stage 2: AI Anomaly Detection** (GPT-4o contextual analysis):
```
GPT-4o analyzes the ENTIRE portfolio and identifies:
- Statistical outliers (e.g., claim amount 10x above average)
- Cross-field inconsistencies not caught by rules
- Geographic mismatches (country/state combinations)
- Unusual financial ratios:
  - Recovery vs Paid ratio suggests possible errors
  - Reserve to incurred ratio seems abnormal
- Portfolio-level patterns:
  - All claims from same adjuster? (possible bias)
  - Time-based clustering? (unusual pattern)
  - Missing documentation trails?
```

**Response**:
```json
{
  "deterministic": [
    {
      "rule": "Negative incurred amount",
      "status": "fail",
      "message": "Claim CLM-042 has negative incurred amount: -$15,000",
      "affected_claims": ["CLM-042"]
    },
    {
      "rule": "Required field check",
      "status": "pass",
      "message": "All claims have required fields"
    }
  ],
  "anomalies": [
    {
      "type": "Financial outlier",
      "severity": "warning",
      "claim_id": "CLM-089",
      "message": "Incurred amount $2.5M is 15x the median. Verify this is not a data entry error."
    },
    {
      "type": "Portfolio pattern",
      "severity": "info",
      "claim_id": null,
      "message": "89% of claims assigned to adjuster 'Smith'. Consider workload distribution."
    }
  ],
  "portfolio_insights": "Portfolio shows concentration risk with large spike in May 2024. Reserve adequacy appears reasonable but monitor Q2 notifications closely.",
  "summary": {
    "pass": 8,
    "fail": 2,
    "warning": 3
  }
}
```

---

#### Endpoint 5: `POST /api/chat`
**What it does**: Conversational Q&A assistant with full access to loaded claims data

**How It Works**:
```
1. User asks a question (e.g., "Which claim has the highest incurred amount?")
2. Frontend sends chat history + full claims data + metadata to backend
3. Backend constructs system prompt containing:
   - Portfolio metadata (TPA, UMR, period, etc.)
   - ALL claims data as context
   - Instructions: "Use only this data. Show actual values, not just %, keep under 200 words"
4. GPT-4o processes question in context of claims data
5. Returns natural language answer with specific figures from the data
```

**Request**:
```json
{
  "messages": [
    {"role": "user", "content": "Which claim has the highest incurred amount?"}
  ],
  "claims": [...],
  "metadata": {...}
}
```

**Response**:
```json
{
  "role": "assistant",
  "content": "Claim CLM-089 has the highest incurred amount at $2.5M. It's a property damage claim for Acme Corp under policy POL-2024-089, with a loss date of 2024-05-15. Currently $1.8M has been paid with $700K outstanding reserve."
}
```

**Pre-Populated Suggested Questions**:
1. Summarize all claims
2. Which claim has the highest incurred amount?
3. Show all open and pending claims
4. What is the total outstanding reserve?
5. Break down claims by coverage type
6. Which adjuster handles the most claims?
7. Are there claims where paid amount is close to incurred?
8. What is the average time between loss and notification?

---

### 3. Frontend: React Components

#### App.jsx (Main Shell)
**What it does**: Orchestrates the entire UI

**Key Features**:
- **File upload zone**: Drag-drop or click to upload .xlsx/.csv files
- **Tab navigation**: Switch between Mapper → Validator → Chat
- **Sidebar**: Shows file status, loads sample data
- **Error handling**: User-friendly error messages

**State Management**:
```javascript
- activeTab: Currently selected tool
- bordereaux: Parsed file data (metadata + claims)
- loading: Show/hide loading spinners
- error: Display error messages
- dragOver: Visual feedback for drag-drop zone
```

**Flow**:
```
1. User uploads file
2. App calls POST /api/upload
3. Sets bordereaux state with response
4. Enables tabs: FieldMapper, Validator, ChatBot
5. Shows claim count in sidebar
```

---

#### FieldMapper.jsx
**What it does**: Maps raw headers to database schema

**Features**:
```
✓ Shows raw headers from parsed file
✓ Option to input custom headers (override file headers)
✓ "Run Mapping" button calls /api/map-fields
✓ Displays results with confidence badges:
  - Green (≥85%): High confidence
  - Amber (60-84%): Medium confidence, review needed
  - Red (<60%): Low confidence, manual mapping needed
✓ Statistics: shows % match rate, high-confidence count, review-needed count
✓ Expandable "Show Raw Headers" details
✓ Clear explanations for each mapping decision
```

**Visual Feedback**:
- Match rate: "14 of 18 matched" (78%)
- High confidence: "12 fields ≥85%"
- Needs review: "2 fields need manual attention"

---

#### Validator.jsx
**What it does**: Displays validation results and anomalies

**Features**:

**Portfolio Snapshot** (top card):
```
Total Claims:         150
Total Incurred:       $45.2M
Total Paid:           $28.9M
Outstanding Reserve:  $16.3M
Open Claims:          47
```

**Validation Results Section**:
- Deterministic checks (fast Python rules)
- AI anomalies (GPT-4o contextual analysis)
- Portfolio insights (high-level summary)

**Status Badges**:
```
✓ Pass   (green)
✗ Fail   (red)
⚠ Warning (amber)
ℹ Info   (blue)
```

**Each finding shows**:
- Icon + Status badge
- Rule/Anomaly name
- Clear explanation message
- List of affected claims (if applicable)

---

#### ChatBot.jsx
**What it does**: Conversational interface for data exploration

**Features**:
- **Suggested questions**: 8 pre-populated questions user can click
- **Message history**: Shows conversation in timeline
- **User/Bot distinction**: Different styling for user vs assistant
- **Thinking indicator**: Animated dots while waiting for response
- **Input field**: Type custom questions
- **Context-aware**: Full access to loaded claims data

**Message Format**:
```
User messages:    Right-aligned, blue background, User icon
Bot messages:     Left-aligned, gray background, Bot icon
Thinking state:   Shows animated dots while processing
```

---

## Data Flow

### Complete Flow: File Upload → Validation → Chat

```
Step 1: USER UPLOADS FILE
┌──────────────────────────────────────────┐
│ Frontend: User drops file in upload zone │
└────────────┬─────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ App.jsx: handleFile()                            │
│ - Validates file type (.xlsx, .csv)              │
│ - Converts to FormData                           │
│ - POST to /api/upload                            │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Backend: POST /api/upload                        │
│ - bordereaux_parser.parse_bordereaux()           │
│ - Extract metadata from top rows                 │
│ - Find and merge headers                         │
│ - Extract claims data                            │
│ - Normalize field names                          │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Frontend: setBordereaux(result)                  │
│ - Stores parsed data in state                    │
│ - Enables all tabs                               │
│ - Shows claim count: "150 claims loaded"         │
└──────────────────────────────────────────────────┘

Step 2: USER CLICKS "FIELD MAPPER" TAB
┌──────────────────────────────────────────┐
│ Frontend: FieldMapper.jsx loads           │
│ - Shows raw headers from bordereaux       │
│ - User clicks "Run Mapping"               │
└────────────┬─────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Backend: POST /api/map-fields                    │
│ - Takes raw headers                              │
│ - Constructs prompt for GPT-4o:                  │
│   "Map these headers to DB schema"               │
│ - GPT-4o analyzes each header                    │
│ - Returns: mapping + confidence + reason         │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Frontend: setResult(mappingData)                 │
│ - Displays each mapping with badge               │
│ - Green (≥85%), Amber (60-84%), Red (<60%)       │
│ - Shows overall quality metrics                  │
└──────────────────────────────────────────────────┘

Step 3: USER CLICKS "VALIDATION" TAB
┌──────────────────────────────────────────┐
│ Frontend: Validator.jsx loads             │
│ - Shows portfolio snapshot                │
│ - User clicks "Run Validation"            │
└────────────┬─────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Backend: POST /api/validate                      │
│ Stage 1: Deterministic checks (Python)           │
│ - Check for missing fields                       │
│ - Validate date formats                          │
│ - Check for negative amounts                     │
│ - Verify logical consistency                     │
│ Stage 2: AI anomaly detection (GPT-4o)           │
│ - Analyze entire portfolio                       │
│ - Identify outliers & inconsistencies            │
│ - Generate portfolio insights                    │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Frontend: setResult(validationData)              │
│ - Show pass/fail/warning badges                  │
│ - List each finding with affected claims         │
│ - Display portfolio insights summary             │
└──────────────────────────────────────────────────┘

Step 4: USER CLICKS "CLAIMS CHAT" TAB
┌──────────────────────────────────────────┐
│ Frontend: ChatBot.jsx loads               │
│ - Shows 8 suggested questions             │
│ - User types or clicks a question         │
└────────────┬─────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Frontend: Constructs messages array              │
│ - Adds user question                             │
│ - Includes full claims data + metadata           │
│ - Sends to POST /api/chat                        │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Backend: POST /api/chat                          │
│ - Constructs system prompt with:                 │
│   - Portfolio metadata                           │
│   - ALL claims data as context                   │
│   - Instructions for response format             │
│ - Sends to GPT-4o with chat history              │
│ - GPT-4o generates context-aware answer          │
└────────────┬─────────────────────────────────────┘
             │
             ▼
┌──────────────────────────────────────────────────┐
│ Frontend: Adds bot message to chat               │
│ - Displays response with Bot icon                │
│ - User can ask follow-up questions               │
│ - Full context maintained in conversation        │
└──────────────────────────────────────────────────┘
```

---

## Logic Breakdown

### 1. How Field Mapping Works

**Problem**: Bordereaux from different TPAs use wildly different header names for the same concept:
```
Some files say: "Claim ID"
Others say:     "Claim Reference"
Others say:     "CLM Ref"
Others say:     "Clm #"
```

**Solution**: AI-powered semantic mapping

**Process**:
```
1. Parser normalizes all raw headers to lowercase
2. Looks up in FIELD_ALIASES dictionary:
   "claim_id": ["claim id", "claim reference", "claim ref", "clm id", ...]
3. If exact match → use canonical name with high confidence
4. If no exact match → send to GPT-4o for semantic analysis
5. GPT-4o uses domain knowledge:
   - "Payment_To_Date" looks like "paid_amount"
   - "Recoveries" likely matches "recovery_amount"
   - "Adjuster_Assigned" is probably "adjuster_name"
6. Returns confidence scores:
   - Obvious matches (>90%): "Claim ID" → "claim_id"
   - Reasonable inferences (70-89%): "Payment_To_Date" → "paid_amount"
   - Uncertain (50-69%): "Amount" → needs human review
```

**Why AI helps**: Dictionary-based mapping misses context. "Amount" could be:
- incurred_amount
- paid_amount
- recovery_amount
- outstanding_reserve

AI looks at surrounding headers (e.g., "Gross Amount", "Net Paid", "Reserve Amount") to disambiguate.

---

### 2. How Validation Works

**Deterministic Rules** (Python, fast):
```python
def run_deterministic_checks(claims):
    results = []
    
    for claim in claims:
        # Check 1: Required fields
        required = ["claim_reference", "policy_number", "insured_full_name"]
        if any(not claim.get(f) for f in required):
            results.append({
                "rule": "Required field missing",
                "status": "fail",
                "message": f"Missing {', '.join([f for f in required if not claim.get(f)])}",
                "affected_claims": [claim["claim_reference"]]
            })
        
        # Check 2: Date format validation
        try:
            parse_date(claim["loss_date"])
        except:
            results.append({
                "rule": "Invalid date format",
                "status": "fail",
                "message": f"loss_date '{claim['loss_date']}' is not a valid date",
                "affected_claims": [claim["claim_reference"]]
            })
        
        # Check 3: Negative amounts
        if float(claim.get("incurred_amount", 0)) < 0:
            results.append({
                "rule": "Negative amount",
                "status": "fail",
                "message": "Incurred amount cannot be negative",
                "affected_claims": [claim["claim_reference"]]
            })
        
        # Check 4: Logical consistency
        incurred = float(claim.get("incurred_amount", 0))
        paid = float(claim.get("paid_amount", 0))
        if paid > incurred:
            results.append({
                "rule": "Paid exceeds incurred",
                "status": "warning",
                "message": f"Paid ${paid:,.0f} > Incurred ${incurred:,.0f}",
                "affected_claims": [claim["claim_reference"]]
            })
    
    return results
```

**AI Anomaly Detection** (GPT-4o):
```python
# GPT-4o is sent:
# 1. Full claims data (entire portfolio)
# 2. Metadata (TPA, reporting period, etc.)
# 3. Instructions to look for:
#    - Statistical outliers
#    - Cross-field inconsistencies
#    - Geographic mismatches
#    - Unusual ratios
#    - Portfolio patterns

# Example anomalies GPT-4o detects:
{
  "type": "Financial outlier",
  "severity": "warning",
  "claim_id": "CLM-089",
  "message": "Incurred amount $2.5M is 15x the median ($167K). "
            "Verify this is not a data entry error (e.g., missing decimal point)."
}

{
  "type": "Inconsistent workflow",
  "severity": "info",
  "claim_id": "CLM-045",
  "message": "Claim marked 'closed' but has $500K outstanding reserve. "
            "Typically closed claims have $0 reserve. Verify status or reserve accuracy."
}

{
  "type": "Geographic mismatch",
  "severity": "warning",
  "claim_id": "CLM-123",
  "message": "Claim shows Country='USA' but State='London'. "
            "London is UK, not US. Verify or correct geography."
}

{
  "type": "Portfolio pattern",
  "severity": "info",
  "claim_id": null,
  "message": "89% of $45M portfolio assigned to single adjuster. "
            "Consider workload distribution or validate assignment logic."
}
```

---

### 3. How the Chat Assistant Works

**Context Window Strategy**:
```
System Prompt (permanent):
- Domain: Lloyd's claims expert
- Data: Full portfolio metadata + ALL claims
- Instructions: Use only provided data, show actual values, <200 words

User Question: "Which claim has the highest reserve?"

Processing:
1. GPT-4o reads entire claims list from system prompt
2. Scans through all incurred/paid/reserve amounts
3. Identifies CLM-089 with $700K reserve (highest)
4. Generates response: "Claim CLM-089 has the highest reserve at $700K..."
5. Response includes context from claims data
```

**Why it works**:
- Full data in context = accurate, specific answers
- No need for separate database queries
- Conversational memory preserves question history
- Portfolio-level context enables comparative analysis

**Example Conversation**:
```
User: "What's the average incurred amount?"
AI: "Average incurred amount is $301,333 (45.2M / 150 claims)."

User: "Show me all claims above that average"
AI: "19 claims exceed the average:
     • CLM-089: $2.5M (property damage)
     • CLM-034: $1.2M (liability)
     • CLM-056: $890K (workers comp)
     ..."

User: "What's the reserve on CLM-089?"
AI: "CLM-089's outstanding reserve is $700K. It's a property damage claim 
     with $2.5M incurred, $1.8M paid to date. Loss occurred 2024-05-15."
```

---

## How It Works

### Complete Walkthrough: A Real Scenario

**Scenario**: TPA submits Q1 2024 bordereaux with 150 claims

### Step 1: Parse the Messy Excel File
```
Excel file structure:
┌─────────────────────────────────────────────────────┐
│ Row 1: Spreadsheet Logo/Title (ignored)             │
│ Row 2: "Third Party Administrator: ABC Insurance"   │
│ Row 3: "UMR: 123ABC456"                             │
│ Row 4: "Reporting Period: Q1 2024"                  │
│ Row 5: "Currency: USD"                              │
│ Row 6: [blank]                                      │
│ Row 7: [blank]                                      │
│ Row 8: Headers spanning 2 rows:                     │
│         "Claim" | "Policy" | "Name of" | "Loss"     │
│ Row 9:  "ID"    | "Number" | "Insured" | "Date"    │
│ Row 10: [data row 1]                                │
│ Row 11: [data row 2]                                │
│ ...                                                 │
│ Row 159: [data row 150]                             │
│ Row 160: "TOTAL"  | ""      | ""       | ""         │
└─────────────────────────────────────────────────────┘

Parser does:
1. Detects metadata in rows 2-5
2. Skips blank rows 6-7
3. Merges split headers (rows 8-9) → "Claim ID", "Policy Number", etc.
4. Extracts data rows 10-159
5. Stops at footer row 160 (contains "TOTAL")
6. Maps headers: "Claim ID" → "claim_reference", "Policy Number" → "policy_number"
7. Normalizes values (trim whitespace, convert dates, coerce numbers)
```

**Output to Frontend**:
```json
{
  "metadata": {
    "tpa_name": "ABC Insurance",
    "umr": "123ABC456",
    "reporting_period": "Q1 2024",
    "currency": "USD"
  },
  "raw_headers": [
    "Claim ID", "Policy Number", "Name of Insured", "Loss Date", ...
  ],
  "canonical_headers": [
    "claim_reference", "policy_number", "insured_full_name", "loss_date", ...
  ],
  "claims": [150 claim objects],
  "total_claims": 150
}
```

---

### Step 2: User Maps Headers with AI
```
Frontend shows raw headers:
"Claim ID" | "Policy Number" | "Name of Insured" | "Loss Date" | ...

User clicks "Run Mapping"

Backend sends to GPT-4o:
"Map these headers to: tpa_name, unique_market_ref, claim_reference, policy_number, 
insured_full_name, loss_date, notification_date, coverage_type, country, state_province, 
line_of_business, incurred_amount, paid_amount, outstanding_reserve, recovery_amount, 
claim_status, adjuster_name, notes"

GPT-4o response:
[
  {"source": "Claim ID", "db_field": "claim_reference", "confidence": 0.98, "reason": "exact terminology match"},
  {"source": "Policy Number", "db_field": "policy_number", "confidence": 0.97, "reason": "industry standard term"},
  {"source": "Name of Insured", "db_field": "insured_full_name", "confidence": 0.95, "reason": "direct mapping"},
  {"source": "Loss Date", "db_field": "loss_date", "confidence": 0.99, "reason": "exact match"},
  ...
]

Frontend displays with color coding:
✓ Claim ID → claim_reference [98%] 🟢
✓ Policy Number → policy_number [97%] 🟢
✓ Name of Insured → insured_full_name [95%] 🟢
...

Match rate: 15/18 fields (83%)
High confidence: 13 fields
Needs review: 2 fields
```

---

### Step 3: Validate Claims Data
```
User clicks "Run Validation"

Backend runs 2 stages:

STAGE 1 - Deterministic Checks (Python):
✓ Required fields check → PASS (all 150 claims have claim_id, policy#, insured_name)
✗ Negative amounts → FAIL (CLM-042 has incurred_amount = -$15,000)
✗ Date order → FAIL (CLM-015: notification_date 2024-01-05 before loss_date 2024-02-10)
⚠ Paid exceeds incurred → WARNING (7 claims: paid > incurred, totaling $2.1M)

STAGE 2 - AI Anomaly Detection (GPT-4o):
[Reads all 150 claims in context]

⚠ Financial outlier:
  CLM-089: incurred $2.5M (15x above median $167K)
  Recommend: verify not a missing decimal point error
  
ℹ Workflow inconsistency:
  CLM-045: marked closed but reserve $500K
  Recommend: typically closed = $0 reserve, verify
  
ℹ Geographic mismatch:
  CLM-123: Country=USA, State=London
  Recommend: verify intended country
  
ℹ Adjuster workload:
  89% of $45M portfolio assigned to one adjuster
  Recommend: review workload distribution

Portfolio Insights:
"Q1 2024 portfolio shows concentration risk with spike in May claims. 
Overall incurred $45.2M, paid $28.9M with $16.3M reserve. 47 open claims 
may indicate potential for additional losses. Monitor recovery rate trend."
```

---

### Step 4: Ask the Chat Assistant
```
Loaded bordereaux: 150 claims, metadata pre-loaded

User asks: "Which adjusters handle the most claims?"

Backend constructs context:
System Prompt:
  "You are a claims analyst expert. Portfolio: ABC Insurance Q1 2024, UMR 123ABC456.
   Claims data: [all 150 claims with full details].
   Answer only from provided data. Use actual values and concise language."

User message: "Which adjusters handle the most claims?"

GPT-4o reads through all claims, counts by adjuster_name:
  Smith: 67 claims ($20M incurred)
  Jones: 45 claims ($15M incurred)
  Brown: 28 claims ($10M incurred)
  Others: 10 claims ($300K incurred)

Response:
"Smith handles the most claims with 67 (44% of portfolio, $20M incurred). 
Jones handles 45 claims ($15M), and Brown handles 28 ($10M). 
This heavy concentration on Smith suggests either a workload imbalance or 
a specific account assignment. Consider review for fair distribution."

User follow-up: "What's Smith's average claim size?"
[Chat maintains history and context]

Response: "$299K average ($20M / 67 claims). This is slightly above portfolio 
average of $301K, suggesting Smith primarily handles mid-range complexity claims."
```

---

## Setup & Installation

### Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Create .env file with your OpenAI API key
echo OPENAI_API_KEY=your_key_here > .env

# Start server
uvicorn main:app --reload --port 8000
```

### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm start
# Opens at http://localhost:3000
```

### First Use

1. **Backend running**: `http://localhost:8000`
2. **Frontend running**: `http://localhost:3000`
3. **Load sample**: Click "Load Sample" button in sidebar
4. **Explore tools**: Mapper → Validator → Chat
5. **Upload your file**: Drag-drop your bordereaux Excel/CSV file

---

## Summary

This project automates three critical tasks for Lloyd's claims bordereaux:

| Tool | Input | Process | Output |
|------|-------|---------|--------|
| **Field Mapper** | Raw Excel headers | AI semantic analysis | DB schema mappings with confidence scores |
| **Validator** | Claims data | Deterministic rules + AI analysis | Quality issues + anomalies + portfolio insights |
| **Chat Assistant** | Natural language questions | Contextual analysis of full portfolio | Specific, data-backed answers |

The architecture cleanly separates messy data parsing (Python backend) from intelligent analysis (AI APIs) and user interaction (React frontend), making it maintainable and extensible.
