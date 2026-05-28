# Claims Bordereaux AI Suite

Three AI-powered tools for Lloyd's of London claims bordereaux processing.

## Tools

| Tool | Description |
|------|-------------|
| **Field Mapper** | Semantically maps raw Excel column headers to your database schema with confidence scoring |
| **Validation** | Deterministic rule checks + AI anomaly detection and portfolio insights |
| **Claims Chat** | Conversational assistant with full access to your loaded bordereaux data |

## Project Structure

```
claims-suite/
├── backend/
│   ├── main.py                     # FastAPI app — all API routes
│   ├── bordereaux_parser.py        # Excel parsing (handles messy formats)
│   ├── sample_claims_bordereaux.xlsx
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.jsx                 # Shell, file upload, sidebar
    │   ├── App.css
    │   ├── index.js
    │   ├── index.css
    │   └── components/
    │       ├── FieldMapper.jsx
    │       ├── Validator.jsx
    │       └── ChatBot.jsx
    ├── public/index.html
    └── package.json
```

## Setup

### 1. Get your Anthropic API key
Sign up at https://console.anthropic.com and create an API key.

### 2. Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set your API key
cp .env.example .env
# Edit .env and replace "your_api_key_here" with your actual key

# Start the server
uvicorn main:app --reload --port 8000
```

Backend will be running at http://localhost:8000
API docs at http://localhost:8000/docs

### 3. Frontend

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server
npm start
```

Frontend will open at http://localhost:3000

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/upload` | Upload and parse a bordereaux Excel/CSV file |
| POST | `/api/load-sample` | Load the bundled sample file |
| POST | `/api/map-fields` | AI semantic field mapping |
| POST | `/api/validate` | Deterministic + AI validation |
| POST | `/api/chat` | Conversational claims assistant |

## Bordereaux Parser

The parser (`bordereaux_parser.py`) handles real-world messy formats:

- **Metadata header sections** — extracts TPA name, UMR, period, currency etc. from top rows
- **Multi-row / merged headers** — detects and merges subheader rows
- **Blank rows** — skipped automatically
- **Footer summary rows** — stops at TOTAL/SUMMARY rows
- **Multiple sheets** — picks the sheet most likely to contain claims
- **Field aliases** — maps common variations (e.g. "Third Party Administrator" → `tpa_name`)

## Adding a New TPA Format

Edit `bordereaux_parser.py`:

1. Add new metadata key mappings to `METADATA_KEYS`
2. Add field aliases to `FIELD_ALIASES`
3. Add any new footer signals to `FOOTER_SIGNALS`

The parser will handle the rest automatically.
