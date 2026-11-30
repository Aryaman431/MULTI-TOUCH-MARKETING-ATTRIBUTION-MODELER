"""
Data loading, cleaning, and validation for Multi-Touch Marketing Attribution Modeler.
"""

import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd


# Channel standardization mapping
CHANNEL_MAPPING = {
    # Facebook variants
    "fb": "Facebook",
    "facebook": "Facebook",
    "face book": "Facebook",
    "face-book": "Facebook",
    # Instagram variants
    "ig": "Instagram",
    "insta": "Instagram",
    "instagram": "Instagram",
    "insta gram": "Instagram",
    # Google variants
    "google": "Google",
    "gg": "Google",
    "g": "Google",
    "googl": "Google",
    # YouTube variants
    "youtube": "YouTube",
    "yt": "YouTube",
    "you tube": "YouTube",
    "you-tube": "YouTube",
    # Email variants
    "email": "Email",
    "e-mail": "Email",
    "mail": "Email",
    # Direct variants
    "direct": "Direct",
    "direct traffic": "Direct",
    "none": "Direct",
    "organic": "Direct",
}

# Funnel stage order
FUNNEL_STAGES = [
    "Visited",
    "Product Viewed",
    "Add to Cart",
    "Checkout Started",
    "Converted",
]

FUNNEL_FLAGS = [
    "visited",
    "product_viewed",
    "added_to_cart",
    "checkout_started",
    "converted",
]

BINARY_TRUE_VALUES = {"1", "true", "yes", "y", "t", "1.0"}
BINARY_FALSE_VALUES = {"0", "false", "no", "n", "f", "0.0"}


def _normalize_channel_name(name: str) -> Tuple[str, bool]:
    """Normalize a single channel name. Returns (normalized_name, was_changed)."""
    if not isinstance(name, str):
        return "Unknown", True
    original = name.strip()
    if not original:
        return "Unknown", True
    key = original.lower()
    if key in CHANNEL_MAPPING:
        normalized = CHANNEL_MAPPING[key]
        return normalized, normalized != original
    # Title-case unknown names
    normalized = original.title()
    return normalized, normalized != original


def _parse_journey(journey_str: str) -> List[str]:
    """Parse journey string into ordered channel sequence."""
    if not isinstance(journey_str, str) or not journey_str.strip():
        return []
    # Split by >, |, or / with optional whitespace
    parts = re.split(r"\s*[>|/]\s*", journey_str.strip())
    channels = []
    for part in parts:
        part = part.strip()
        if part:
            normalized, _ = _normalize_channel_name(part)
            channels.append(normalized)
    return channels


def _standardize_binary(val: Any) -> int:
    """Convert various binary representations to 0/1."""
    if pd.isna(val):
        return 0
    if isinstance(val, (int, np.integer)):
        return 1 if val == 1 else 0
    if isinstance(val, float):
        return 1 if val == 1.0 else 0
    if isinstance(val, bool):
        return 1 if val else 0
    s = str(val).strip().lower()
    if s in BINARY_TRUE_VALUES:
        return 1
    if s in BINARY_FALSE_VALUES:
        return 0
    return 0


def _clean_currency(val: Any) -> float:
    """Convert currency strings like '₹12,499.00' or '1,234.5' to float."""
    if pd.isna(val):
        return 0.0
    if isinstance(val, (int, float, np.number)):
        return float(val)
    s = str(val).strip()
    # Remove currency symbols, commas, spaces
    s = s.replace("₹", "").replace(",", "").replace(" ", "")
    try:
        return float(s)
    except ValueError:
        return 0.0


def _parse_date(val: Any) -> Tuple[Optional[str], bool]:
    """Parse date to YYYY-MM-DD string. Returns (date_str, was_unparseable)."""
    if pd.isna(val):
        return None, True
    if isinstance(val, (datetime, pd.Timestamp)):
        return val.strftime("%Y-%m-%d"), False
    s = str(val).strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(s, fmt).strftime("%Y-%m-%d"), False
        except ValueError:
            continue
    # Try pandas parse as last resort
    try:
        return pd.to_datetime(s, errors="raise").strftime("%Y-%m-%d"), False
    except Exception:
        return None, True


def load_dataset(path: Optional[str] = None) -> Dict[str, Any]:
    """
    Load dataset from Excel/CSV, clean it, and return comprehensive result.
    
    Returns dict with:
    - original_df: original DataFrame (unchanged)
    - cleaned_df: cleaned DataFrame
    - cleaning_log: list of step dicts
    - validation_report: dict with validation metrics
    - source_metadata: dict with filename, sheet, original_rows, cleaned_rows
    - previews: first 12 rows of original and cleaned as list-of-dicts
    """
    cleaning_log: List[Dict[str, Any]] = []
    
    # Determine file path
    if path is None:
        path = os.getenv("DATASET_FILENAME", "data/dataset.xlsx")
    if not os.path.isabs(path):
        # Relative to backend directory
        backend_dir = os.path.dirname(os.path.abspath(__file__))
        path = os.path.join(backend_dir, path)
    
    filename = os.path.basename(path)
    
    # Load workbook - try to find Attribution_Dataset sheet
    if path.endswith(".xlsx") or path.endswith(".xls"):
        xls = pd.ExcelFile(path)
        sheet_names = xls.sheet_names
        target_sheet = "Attribution_Dataset"
        if target_sheet not in sheet_names:
            # Find sheet with required columns
            required_cols = {"journey_id", "journey", "converted"}
            for sheet in sheet_names:
                try:
                    df_test = pd.read_excel(path, sheet_name=sheet, nrows=1)
                    if required_cols.issubset(set(df_test.columns)):
                        target_sheet = sheet
                        break
                except Exception:
                    continue
        df = pd.read_excel(path, sheet_name=target_sheet)
    elif path.endswith(".csv"):
        df = pd.read_csv(path)
        target_sheet = "CSV"
    else:
        raise ValueError(f"Unsupported file format: {path}")
    
    original_df = df.copy()
    original_rows = len(original_df)
    
    # Start cleaning pipeline
    df_clean = original_df.copy()
    
    # Helper to append log
    def log_step(step: str, detail: str, affected: int):
        cleaning_log.append({
            "step": step,
            "detail": detail,
            "affected_count": affected,
        })
    
    # 1. Remove exact duplicate rows
    dup_count = df_clean.duplicated().sum()
    if dup_count > 0:
        df_clean = df_clean.drop_duplicates().reset_index(drop=True)
    log_step("remove_duplicates", f"Removed {dup_count} exact duplicate row(s)", int(dup_count))
    
    # 2. Validate journey_id
    invalid_journey_ids = 0
    duplicate_journey_ids = 0
    if "journey_id" in df_clean.columns:
        # Non-empty check
        empty_mask = df_clean["journey_id"].isna() | (df_clean["journey_id"].astype(str).str.strip() == "")
        invalid_journey_ids = int(empty_mask.sum())
        # Duplicate check (keep rows but flag)
        dup_id_mask = df_clean.duplicated(subset=["journey_id"], keep=False)
        duplicate_journey_ids = int(dup_id_mask.sum())
    log_step("validate_journey_id", f"Found {invalid_journey_ids} empty and {duplicate_journey_ids} duplicate journey_id(s); rows kept", invalid_journey_ids + duplicate_journey_ids)
    
    # 3. Detect missing values per column
    missing_report = df_clean.isnull().sum().to_dict()
    total_missing = sum(missing_report.values())
    
    # Fill missing values
    fill_count = 0
    # customer_id -> "UNKNOWN_CUSTOMER"
    if "customer_id" in df_clean.columns:
        mask = df_clean["customer_id"].isna() | (df_clean["customer_id"].astype(str).str.strip() == "")
        fill_count += int(mask.sum())
        df_clean.loc[mask, "customer_id"] = "UNKNOWN_CUSTOMER"
    
    # Categorical/text columns -> "Unknown"
    text_cols = df_clean.select_dtypes(include=["object"]).columns
    for col in text_cols:
        if col not in ["customer_id", "journey"]:  # journey handled separately
            mask = df_clean[col].isna() | (df_clean[col].astype(str).str.strip() == "")
            fill_count += int(mask.sum())
            df_clean.loc[mask, col] = "Unknown"
    
    # Numeric columns -> 0
    num_cols = df_clean.select_dtypes(include=[np.number]).columns
    for col in num_cols:
        mask = df_clean[col].isna()
        fill_count += int(mask.sum())
        df_clean.loc[mask, col] = 0
    
    log_step("fill_missing_values", f"Filled {fill_count} missing value(s) across columns", fill_count)
    
    # 4. Standardize dates
    date_unparseable = 0
    if "date" in df_clean.columns:
        parsed_dates = []
        for val in df_clean["date"]:
            date_str, unparseable = _parse_date(val)
            parsed_dates.append(date_str)
            if unparseable:
                date_unparseable += 1
        df_clean["date"] = parsed_dates
    log_step("standardize_dates", f"Standardized dates to YYYY-MM-DD; {date_unparseable} unparseable", date_unparseable)
    
    # 5. Convert currency strings
    currency_cols = ["unit_price_inr", "revenue_inr", "ad_spend_inr"]
    currency_cleaned = 0
    for col in currency_cols:
        if col in df_clean.columns:
            before = df_clean[col].copy()
            df_clean[col] = df_clean[col].apply(_clean_currency)
            currency_cleaned += int((before != df_clean[col]).sum())
    log_step("clean_currency", f"Cleaned {currency_cleaned} currency value(s)", currency_cleaned)
    
    # 6. Normalize binary flags (funnel flags)
    binary_normalized = 0
    for col in FUNNEL_FLAGS:
        if col in df_clean.columns:
            before = df_clean[col].copy()
            df_clean[col] = df_clean[col].apply(_standardize_binary)
            binary_normalized += int((before != df_clean[col]).sum())
    log_step("normalize_binary_flags", f"Normalized {binary_normalized} binary flag value(s) to 0/1", binary_normalized)
    
    # 7. Normalize funnel flags (same as step 6, keep furthest_funnel_stage trimmed)
    funnel_stage_trimmed = 0
    if "furthest_funnel_stage" in df_clean.columns:
        before = df_clean["furthest_funnel_stage"].copy()
        df_clean["furthest_funnel_stage"] = df_clean["furthest_funnel_stage"].astype(str).str.strip()
        funnel_stage_trimmed = int((before != df_clean["furthest_funnel_stage"]).sum())
    log_step("trim_funnel_stage", f"Trimmed whitespace from {funnel_stage_trimmed} furthest_funnel_stage value(s)", funnel_stage_trimmed)
    
    # 8. Trim whitespace from all text columns
    text_trimmed = 0
    for col in text_cols:
        before = df_clean[col].copy()
        df_clean[col] = df_clean[col].astype(str).str.strip()
        text_trimmed += int((before != df_clean[col]).sum())
    log_step("trim_text_columns", f"Trimmed whitespace from {text_trimmed} text value(s)", text_trimmed)
    
    # 9. Standardize channel names in journey, first_touch_channel, last_touch_channel
    channel_changes = 0
    
    # Standardize journey column and create channel_sequence
    if "journey" in df_clean.columns:
        channel_sequences = []
        journey_displays = []
        for journey_str in df_clean["journey"]:
            seq = _parse_journey(str(journey_str))
            channel_sequences.append(seq)
            journey_displays.append(" > ".join(seq))
        df_clean["channel_sequence"] = channel_sequences
        df_clean["journey_display"] = journey_displays
        
        # Count channel standardization changes within journey
        for orig, seq in zip(df_clean["journey"], channel_sequences):
            orig_parts = re.split(r"\s*[>|/]\s*", str(orig).strip())
            for o, n in zip(orig_parts, seq):
                if o.strip() and _normalize_channel_name(o.strip())[1]:
                    channel_changes += 1
    
    # Standardize first_touch_channel
    if "first_touch_channel" in df_clean.columns:
        before = df_clean["first_touch_channel"].copy()
        df_clean["first_touch_channel"] = df_clean["first_touch_channel"].apply(lambda x: _normalize_channel_name(str(x))[0])
        channel_changes += int((before != df_clean["first_touch_channel"]).sum())
    
    # Standardize last_touch_channel
    if "last_touch_channel" in df_clean.columns:
        before = df_clean["last_touch_channel"].copy()
        df_clean["last_touch_channel"] = df_clean["last_touch_channel"].apply(lambda x: _normalize_channel_name(str(x))[0])
        channel_changes += int((before != df_clean["last_touch_channel"]).sum())
    
    log_step("standardize_channels", f"Standardized {channel_changes} channel name(s) across journey/first/last touch", channel_changes)
    
    # 10. Parse journey strings (already done in step 9)
    log_step("parse_journey", f"Parsed journey strings into channel_sequence for {len(df_clean)} rows", len(df_clean))
    
    # 11. Recalculate touchpoint_count
    touchpoint_discrepancies = 0
    if "touchpoint_count" in df_clean.columns and "channel_sequence" in df_clean.columns:
        before = df_clean["touchpoint_count"].copy()
        df_clean["touchpoint_count"] = df_clean["channel_sequence"].apply(len)
        touchpoint_discrepancies = int((before != df_clean["touchpoint_count"]).sum())
    log_step("recalculate_touchpoint_count", f"Recalculated touchpoint_count; {touchpoint_discrepancies} discrepancy(ies) found", touchpoint_discrepancies)
    
    # 12. Validate first_touch_channel / last_touch_channel against sequence
    first_touch_corrections = 0
    last_touch_corrections = 0
    first_touch_flagged = 0
    last_touch_flagged = 0
    
    if all(c in df_clean.columns for c in ["channel_sequence", "first_touch_channel", "last_touch_channel"]):
        for idx, row in df_clean.iterrows():
            seq = row["channel_sequence"]
            if len(seq) > 0:
                expected_first = seq[0]
                expected_last = seq[-1]
                if row["first_touch_channel"] != expected_first:
                    df_clean.at[idx, "first_touch_channel"] = expected_first
                    first_touch_corrections += 1
                if row["last_touch_channel"] != expected_last:
                    df_clean.at[idx, "last_touch_channel"] = expected_last
                    last_touch_corrections += 1
            else:
                # Empty sequence - flag
                first_touch_flagged += 1
                last_touch_flagged += 1
    
    log_step("validate_first_last_touch", f"Corrected {first_touch_corrections} first_touch and {last_touch_corrections} last_touch; flagged {first_touch_flagged + last_touch_flagged} empty sequences", 
             first_touch_corrections + last_touch_corrections + first_touch_flagged + last_touch_flagged)
    
    # 13. Handle missing customer IDs (already done in step 3)
    unknown_customers = int((df_clean["customer_id"] == "UNKNOWN_CUSTOMER").sum()) if "customer_id" in df_clean.columns else 0
    log_step("handle_missing_customer_id", f"{unknown_customers} row(s) have UNKNOWN_CUSTOMER", unknown_customers)
    
    # 14. Missing/negative revenue_inr and ad_spend_inr -> 0
    negative_replaced = 0
    for col in ["revenue_inr", "ad_spend_inr"]:
        if col in df_clean.columns:
            mask = df_clean[col] < 0
            negative_replaced += int(mask.sum())
            df_clean.loc[mask, col] = 0
            # Also handle NaN (should be handled in step 3 but double-check)
            nan_mask = df_clean[col].isna()
            negative_replaced += int(nan_mask.sum())
            df_clean.loc[nan_mask, col] = 0
    log_step("handle_negative_revenue_spend", f"Replaced {negative_replaced} negative/missing revenue/spend value(s) with 0", negative_replaced)
    
    # 15. Validate session_duration_sec and quantity
    absurd_flags = 0
    negative_corrected = 0
    
    for col in ["session_duration_sec", "quantity"]:
        if col in df_clean.columns:
            # Negative -> 0
            mask = df_clean[col] < 0
            negative_corrected += int(mask.sum())
            df_clean.loc[mask, col] = 0
            # Absurd values: session > 24h (86400), quantity > 1000
            if col == "session_duration_sec":
                absurd_mask = df_clean[col] > 86400
            else:
                absurd_mask = df_clean[col] > 1000
            absurd_flags += int(absurd_mask.sum())
    
    log_step("validate_session_quantity", f"Corrected {negative_corrected} negative value(s); flagged {absurd_flags} absurd value(s)", negative_corrected + absurd_flags)
    
    # Validation Report
    cleaned_rows = len(df_clean)
    
    # Compute quality score
    duplicate_pct = (dup_count / original_rows * 100) if original_rows > 0 else 0
    missing_pct = (total_missing / (original_rows * len(original_df.columns)) * 100) if original_rows > 0 else 0
    validation_issues = (invalid_journey_ids + duplicate_journey_ids + date_unparseable + 
                         touchpoint_discrepancies + first_touch_corrections + last_touch_corrections +
                         first_touch_flagged + last_touch_flagged + negative_replaced + negative_corrected + absurd_flags)
    validation_issue_pct = (validation_issues / original_rows * 100) if original_rows > 0 else 0
    
    quality_score = 100 - (duplicate_pct * 2 + missing_pct * 3 + validation_issue_pct * 5)
    quality_score = max(0, min(100, quality_score))
    
    quality_formula = "100 - (duplicate_pct*2 + missing_pct*3 + validation_issue_pct*5), clamped to [0, 100]"
    
    validation_report = {
        "missing_values": missing_report,
        "total_missing": int(total_missing),
        "duplicates_removed": int(dup_count),
        "invalid_journey_ids": int(invalid_journey_ids),
        "duplicate_journey_ids": int(duplicate_journey_ids),
        "date_unparseable": int(date_unparseable),
        "funnel_flag_inconsistencies": 0,  # Will be computed in analytics
        "first_touch_corrections": int(first_touch_corrections),
        "last_touch_corrections": int(last_touch_corrections),
        "first_touch_flagged": int(first_touch_flagged),
        "last_touch_flagged": int(last_touch_flagged),
        "touchpoint_discrepancies": int(touchpoint_discrepancies),
        "channel_standardization_changes": int(channel_changes),
        "negative_values_corrected": int(negative_replaced + negative_corrected),
        "absurd_values_flagged": int(absurd_flags),
        "quality_score": round(quality_score, 2),
        "quality_score_formula": quality_formula,
    }
    
    # Previews (first 12 rows, JSON-safe)
    def df_to_json_safe(df: pd.DataFrame, n: int = 12) -> List[Dict[str, Any]]:
        preview_df = df.head(n).copy()
        # Convert numpy types to Python types
        result = []
        for _, row in preview_df.iterrows():
            record = {}
            for col, val in row.items():
                if isinstance(val, (np.integer, np.int64, np.int32)):
                    record[col] = int(val)
                elif isinstance(val, (np.floating, np.float64, np.float32)):
                    record[col] = float(val) if not np.isnan(val) else None
                elif isinstance(val, np.bool_):
                    record[col] = bool(val)
                elif isinstance(val, (list, np.ndarray)):
                    record[col] = list(val) if isinstance(val, np.ndarray) else val
                elif pd.isna(val):
                    record[col] = None
                else:
                    record[col] = val
            result.append(record)
        return result
    
    original_preview = df_to_json_safe(original_df)
    cleaned_preview = df_to_json_safe(df_clean)
    
    source_metadata = {
        "filename": filename,
        "sheet": target_sheet,
        "original_rows": original_rows,
        "cleaned_rows": cleaned_rows,
    }
    
    return {
        "original_df": original_df,
        "cleaned_df": df_clean,
        "cleaning_log": cleaning_log,
        "validation_report": validation_report,
        "source_metadata": source_metadata,
        "previews": {
            "original": original_preview,
            "cleaned": cleaned_preview,
        },
    }


if __name__ == "__main__":
    # Quick test
    result = load_dataset()
    print(f"Original rows: {result['source_metadata']['original_rows']}")
    print(f"Cleaned rows: {result['source_metadata']['cleaned_rows']}")
    print(f"Quality score: {result['validation_report']['quality_score']}")
    print(f"Cleaning log steps: {len(result['cleaning_log'])}")
    for log in result['cleaning_log']:
        print(f"  {log['step']}: {log['detail']}")