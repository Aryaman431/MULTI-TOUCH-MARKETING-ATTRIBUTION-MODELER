"""
FastAPI application for Multi-Touch Marketing Attribution Modeler.
"""

import os
import io
from datetime import datetime
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from cleaning import load_dataset
from analytics import compute_all


# In-memory state
STATE: Dict[str, Any] = {
    "original_df": None,
    "cleaned_df": None,
    "cleaning_log": [],
    "validation_report": {},
    "source_metadata": {},
    "previews": {},
    "analytics": None,
    "last_processed": None,
    "error": None,
    "dataset_filename": None,
}


def _load_and_process(path: Optional[str] = None) -> Dict[str, Any]:
    """Load dataset, clean, compute analytics, and update STATE."""
    try:
        result = load_dataset(path)
        STATE["original_df"] = result["original_df"]
        STATE["cleaned_df"] = result["cleaned_df"]
        STATE["cleaning_log"] = result["cleaning_log"]
        STATE["validation_report"] = result["validation_report"]
        STATE["source_metadata"] = result["source_metadata"]
        STATE["previews"] = result["previews"]
        STATE["dataset_filename"] = result["source_metadata"]["filename"]
        
        # Compute analytics
        analytics = compute_all(
            result["cleaned_df"],
            result["original_df"],
            {
                "cleaning_log": result["cleaning_log"],
                "validation_report": result["validation_report"],
                "previews": result["previews"],
            }
        )
        STATE["analytics"] = analytics
        STATE["last_processed"] = datetime.now().isoformat()
        STATE["error"] = None
        
        return {"status": "ok", "message": "Dataset loaded and processed successfully"}
    except Exception as e:
        STATE["error"] = str(e)
        STATE["last_processed"] = datetime.now().isoformat()
        raise


# Initialize on import
try:
    _load_and_process()
except Exception as e:
    STATE["error"] = str(e)


# FastAPI app
app = FastAPI(
    title="Multi-Touch Marketing Attribution Modeler API",
    version="1.0.0",
)
from fastapi.middleware.cors import CORSMiddleware

cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS",
        "https://multi-touch-marketing-attribution-modeler-gdh1o22r4.vercel.app,https://multi-touch-marketing-attribution-m.vercel.app,http://localhost:3000"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# CORS
cors_origins = os.getenv("CORS_ORIGINS", "*").split(",")
cors_origins = [o.strip() for o in cors_origins if o.strip()]
if cors_origins == ["*"]:
    cors_origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class HealthResponse(BaseModel):
    status: str
    dataset_loaded: bool
    dataset_filename: Optional[str]
    rows: int
    last_processed: Optional[str]
    error: Optional[str]


@app.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Health check endpoint."""
    df = STATE["cleaned_df"]
    return HealthResponse(
        status="ok" if df is not None and STATE["error"] is None else "error",
        dataset_loaded=df is not None,
        dataset_filename=STATE["dataset_filename"],
        rows=len(df) if df is not None else 0,
        last_processed=STATE["last_processed"],
        error=STATE["error"],
    )


def _normalize_payload(payload: dict) -> dict:
    """Return a contract-compliant *copy* of the analytics payload.

    Never mutates STATE["analytics"]: the payload and every nested dict that
    gets modified are shallow-copied first.
    """
    out = dict(payload)

    source_meta = STATE.get("source_metadata") or {}
    validation = STATE.get("validation_report") or {}

    def _num(value: Any) -> Any:
        return value if isinstance(value, (int, float)) and not isinstance(value, bool) else 0

    # --- dataset: add source/quality/date fields the frontend expects ---
    dataset = dict(out.get("dataset") or {})
    date_range = dataset.get("date_range") or {}
    dataset["filename"] = source_meta.get("filename")
    dataset["sheet"] = source_meta.get("sheet")
    dataset["original_rows"] = source_meta.get("original_rows")
    dataset["cleaned_rows"] = source_meta.get("cleaned_rows")
    dataset["duplicates_removed"] = int(_num(validation.get("duplicates_removed")))
    dataset["missing_values"] = int(_num(validation.get("total_missing")))
    dataset["corrected_values"] = int(
        _num(validation.get("first_touch_corrections"))
        + _num(validation.get("last_touch_corrections"))
        + _num(validation.get("touchpoint_discrepancies"))
        + _num(validation.get("negative_values_corrected"))
        + _num(validation.get("channel_standardization_changes"))
        + _num(validation.get("date_unparseable"))
    )
    dataset["validation_issues"] = int(
        _num(validation.get("invalid_journey_ids"))
        + _num(validation.get("duplicate_journey_ids"))
        + _num(validation.get("date_unparseable"))
        + _num(validation.get("funnel_flag_inconsistencies"))
        + _num(validation.get("first_touch_flagged"))
        + _num(validation.get("last_touch_flagged"))
        + _num(validation.get("touchpoint_discrepancies"))
        + _num(validation.get("negative_values_corrected"))
        + _num(validation.get("absurd_values_flagged"))
    )
    dataset["quality_score"] = _num(validation.get("quality_score"))
    dataset["quality_score_formula"] = validation.get("quality_score_formula") or ""
    dataset["date_min"] = date_range.get("start")
    dataset["date_max"] = date_range.get("end")
    out["dataset"] = dataset

    # --- comparison: expose the channel list as `channels` too ---
    comparison = dict(out.get("comparison") or {})
    comparison["channels"] = comparison.get("comparison") or []
    out["comparison"] = comparison

    # --- funnel: numeric `inconsistent_journeys` alias ---
    funnel = dict(out.get("funnel") or {})
    funnel["inconsistent_journeys"] = int(
        _num(funnel.get("inconsistent_journeys_count"))
    )
    out["funnel"] = funnel

    # --- cleaning.validation_report: add inconsistent_journey_ids array ---
    cleaning = dict(out.get("cleaning") or {})
    cleaning_report = dict(cleaning.get("validation_report") or {})
    cleaning_report["inconsistent_journey_ids"] = (
        funnel.get("inconsistent_journey_ids_examples") or []
    )
    cleaning["validation_report"] = cleaning_report
    out["cleaning"] = cleaning

    return out


@app.get("/api/analytics")
def get_analytics() -> Dict[str, Any]:
    """Return full analytics payload."""
    if STATE["cleaned_df"] is None or STATE["analytics"] is None:
        raise HTTPException(
            status_code=503,
            detail="Dataset not loaded. Check /api/health for details.",
        )
    return _normalize_payload(STATE["analytics"])


@app.get("/api/data")
def get_data(
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    search: str = Query(""),
    channel: str = Query(""),
    city: str = Query(""),
    device: str = Query(""),
    converted: str = Query(""),
    date_from: str = Query(""),
    date_to: str = Query(""),
) -> Dict[str, Any]:
    """Paginated, filtered access to cleaned dataset."""
    df = STATE["cleaned_df"]
    if df is None:
        raise HTTPException(status_code=503, detail="Dataset not loaded")
    
    filtered = df.copy()
    
    # Search across journey_id, customer_id, product_name
    if search:
        search_lower = search.lower()
        mask = (
            filtered["journey_id"].astype(str).str.lower().str.contains(search_lower, na=False) |
            filtered["customer_id"].astype(str).str.lower().str.contains(search_lower, na=False) |
            filtered["product_name"].astype(str).str.lower().str.contains(search_lower, na=False)
        )
        filtered = filtered[mask]
    
    # Channel filter: matches any channel in sequence
    if channel:
        channel_lower = channel.lower()
        def has_channel(seq):
            return any(channel_lower == ch.lower() for ch in seq)
        filtered = filtered[filtered["channel_sequence"].apply(has_channel)]
    
    # City filter
    if city:
        filtered = filtered[filtered["city"].astype(str).str.lower() == city.lower()]
    
    # Device filter
    if device:
        filtered = filtered[filtered["device_type"].astype(str).str.lower() == device.lower()]
    
    # Converted filter
    if converted:
        conv_val = converted.lower()
        if conv_val in ("1", "true", "yes", "y"):
            filtered = filtered[filtered["converted"] == 1]
        elif conv_val in ("0", "false", "no", "n"):
            filtered = filtered[filtered["converted"] == 0]
    
    # Date range filter
    if date_from:
        filtered = filtered[filtered["date"] >= date_from]
    if date_to:
        filtered = filtered[filtered["date"] <= date_to]
    
    total = len(filtered)
    pages = (total + page_size - 1) // page_size
    page = min(page, pages) if pages > 0 else 1
    
    start = (page - 1) * page_size
    end = start + page_size
    page_df = filtered.iloc[start:end]
    
    # Convert to records with channel_sequence and journey_display
    records = []
    for _, row in page_df.iterrows():
        record = {}
        for col, val in row.items():
            if isinstance(val, (pd.Timestamp,)):
                record[col] = val.strftime("%Y-%m-%d")
            elif isinstance(val, (list,)):
                record[col] = val
            elif pd.isna(val):
                record[col] = None
            else:
                record[col] = val
        records.append(record)
    
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": pages,
        "records": records,
    }


@app.post("/api/upload")
async def upload_dataset(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Upload and process a new dataset (in-memory only)."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")
    
    # Check file extension
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in (".xlsx", ".xls", ".csv"):
        raise HTTPException(status_code=400, detail="Only .xlsx, .xls, or .csv files allowed")
    
    # Read file content
    content = await file.read()
    
    # Save to temporary file for processing
    import tempfile
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name
    
    try:
        result = load_dataset(tmp_path)
        # Preserve the user-supplied filename instead of the temp file name
        result["source_metadata"]["filename"] = file.filename
        
        # Validate required columns
        required = {"journey_id", "journey", "converted"}
        missing = required - set(result["cleaned_df"].columns)
        if missing:
            raise HTTPException(status_code=400, detail=f"Missing required columns: {missing}")
        
        # Update state
        STATE["original_df"] = result["original_df"]
        STATE["cleaned_df"] = result["cleaned_df"]
        STATE["cleaning_log"] = result["cleaning_log"]
        STATE["validation_report"] = result["validation_report"]
        STATE["source_metadata"] = result["source_metadata"]
        STATE["previews"] = result["previews"]
        STATE["dataset_filename"] = result["source_metadata"]["filename"]
        
        # Recompute analytics
        analytics = compute_all(
            result["cleaned_df"],
            result["original_df"],
            {
                "cleaning_log": result["cleaning_log"],
                "validation_report": result["validation_report"],
                "previews": result["previews"],
            }
        )
        STATE["analytics"] = analytics
        STATE["last_processed"] = datetime.now().isoformat()
        STATE["error"] = None
        
        return {
            "status": "ok",
            "dataset_filename": result["source_metadata"]["filename"],
            "rows": result["source_metadata"]["cleaned_rows"],
            "quality_score": result["validation_report"]["quality_score"],
            "note": "processed in memory only",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Processing failed: {str(e)}")
    finally:
        # Clean up temp file
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


@app.get("/api/export/cleaned")
def export_cleaned() -> StreamingResponse:
    """Download cleaned dataset as CSV."""
    df = STATE["cleaned_df"]
    if df is None:
        raise HTTPException(status_code=503, detail="Dataset not loaded")
    
    # Prepare CSV - convert channel_sequence to string
    export_df = df.copy()
    if "channel_sequence" in export_df.columns:
        export_df["channel_sequence"] = export_df["channel_sequence"].apply(lambda x: " > ".join(x) if isinstance(x, list) else str(x))
    
    csv_buffer = io.StringIO()
    export_df.to_csv(csv_buffer, index=False)
    csv_buffer.seek(0)
    
    return StreamingResponse(
        io.BytesIO(csv_buffer.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=cleaned_dataset.csv"},
    )


@app.post("/api/recalculate")
def recalculate() -> Dict[str, Any]:
    """Recalculate analytics for active dataset."""
    if STATE["cleaned_df"] is None:
        raise HTTPException(status_code=503, detail="Dataset not loaded")
    
    analytics = compute_all(
        STATE["cleaned_df"],
        STATE["original_df"],
        {
            "cleaning_log": STATE["cleaning_log"],
            "validation_report": STATE["validation_report"],
            "previews": STATE["previews"],
        }
    )
    STATE["analytics"] = analytics
    STATE["last_processed"] = datetime.now().isoformat()
    
    return {
        "status": "ok",
        "generated_at": STATE["last_processed"],
        "dataset_filename": STATE["dataset_filename"],
        "rows": len(STATE["cleaned_df"]),
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
