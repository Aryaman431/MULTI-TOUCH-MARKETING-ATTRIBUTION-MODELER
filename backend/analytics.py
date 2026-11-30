"""
Analytics computations for Multi-Touch Marketing Attribution Modeler.
Includes Markov absorbing chain, Shapley-style attribution, ROAS, funnel analysis, etc.
"""

import json
from collections import Counter, defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd


def _json_safe(obj: Any) -> Any:
    """Convert numpy/pandas types to JSON-serializable Python types."""
    if isinstance(obj, (np.integer, np.int64, np.int32, np.int8, np.int16)):
        return int(obj)
    if isinstance(obj, (np.floating, np.float64, np.float32, np.float16)):
        return float(obj) if not np.isnan(obj) else None
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.ndarray):
        return obj.tolist()
    if isinstance(obj, pd.Timestamp):
        return obj.strftime("%Y-%m-%d")
    if isinstance(obj, dict):
        return {k: _json_safe(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_json_safe(v) for v in obj]
    if pd.isna(obj):
        return None
    return obj


def _get_all_channels(df: pd.DataFrame) -> List[str]:
    """Get sorted list of all unique channels from channel_sequence."""
    channels = set()
    for seq in df["channel_sequence"]:
        channels.update(seq)
    return sorted(channels)


def compute_markov_attribution(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Compute Markov chain attribution with removal effects.
    
    States: START, each channel, CONVERSION, NULL
    Transitions: START->first, consecutive pairs, last->CONVERSION (if converted) else NULL
    """
    channels = _get_all_channels(df)
    if not channels:
        return {
            "baseline_conversion_probability": 0.0,
            "attribution": [],
            "transition_states": ["START", "CONVERSION", "NULL"],
            "transition_matrix": [],
            "transitions": [],
            "network": {"nodes": [], "links": []},
        }
    
    # State mapping
    states = ["START"] + channels + ["CONVERSION", "NULL"]
    state_to_idx = {s: i for i, s in enumerate(states)}
    n_states = len(states)
    
    # Count transitions
    trans_counts = np.zeros((n_states, n_states), dtype=float)
    
    for _, row in df.iterrows():
        seq = row["channel_sequence"]
        converted = row["converted"]
        
        if len(seq) == 0:
            # Empty journey: START -> NULL
            trans_counts[state_to_idx["START"], state_to_idx["NULL"]] += 1
            continue
        
        # START -> first channel
        trans_counts[state_to_idx["START"], state_to_idx[seq[0]]] += 1
        
        # Consecutive pairs
        for i in range(len(seq) - 1):
            trans_counts[state_to_idx[seq[i]], state_to_idx[seq[i + 1]]] += 1
        
        # Last channel -> CONVERSION or NULL
        last_channel = seq[-1]
        if converted == 1:
            trans_counts[state_to_idx[last_channel], state_to_idx["CONVERSION"]] += 1
        else:
            trans_counts[state_to_idx[last_channel], state_to_idx["NULL"]] += 1
    
    # Build transition matrix (row-normalized)
    trans_matrix = np.zeros((n_states, n_states), dtype=float)
    for i in range(n_states):
        row_sum = trans_counts[i].sum()
        if row_sum > 0:
            trans_matrix[i] = trans_counts[i] / row_sum
        else:
            # Absorbing states (CONVERSION, NULL) - stay in place
            if states[i] in ("CONVERSION", "NULL"):
                trans_matrix[i, i] = 1.0
    
    # Identify transient and absorbing states
    # Transient: START + channels
    # Absorbing: CONVERSION, NULL
    transient_states = ["START"] + channels
    absorbing_states = ["CONVERSION", "NULL"]
    
    transient_idx = [state_to_idx[s] for s in transient_states]
    absorbing_idx = [state_to_idx[s] for s in absorbing_states]
    
    n_transient = len(transient_idx)
    n_absorbing = len(absorbing_idx)
    
    # Q matrix (transient -> transient)
    Q = trans_matrix[np.ix_(transient_idx, transient_idx)]
    # R matrix (transient -> absorbing)
    R = trans_matrix[np.ix_(transient_idx, absorbing_idx)]
    
    # Fundamental matrix N = (I - Q)^-1
    I = np.eye(n_transient)
    try:
        N = np.linalg.inv(I - Q)
    except np.linalg.LinAlgError:
        # Fallback: use pseudo-inverse
        N = np.linalg.pinv(I - Q)
    
    # Absorption probabilities B = N @ R
    B = N @ R
    
    # Baseline conversion probability from START
    start_idx = transient_idx.index(state_to_idx["START"])
    conversion_absorbing_idx = absorbing_idx.index(state_to_idx["CONVERSION"])
    baseline = B[start_idx, conversion_absorbing_idx]
    
    # Removal effects for each channel
    removal_effects = {}
    for channel in channels:
        # Copy transition counts
        mod_counts = trans_counts.copy()
        ch_idx = state_to_idx[channel]
        
        # Redirect all edges INTO this channel to NULL
        # For each state that transitions to this channel, move that probability mass to NULL
        null_idx = state_to_idx["NULL"]
        for from_idx in range(n_states):
            if from_idx != ch_idx and mod_counts[from_idx, ch_idx] > 0:
                mod_counts[from_idx, null_idx] += mod_counts[from_idx, ch_idx]
                mod_counts[from_idx, ch_idx] = 0
        
        # Also redirect FROM this channel to NULL (channel becomes NULL)
        if mod_counts[ch_idx].sum() > 0:
            mod_counts[null_idx, null_idx] += mod_counts[ch_idx].sum()
            mod_counts[ch_idx, :] = 0
            mod_counts[ch_idx, null_idx] = 1.0  # Channel becomes absorbing NULL
        
        # Recompute transition matrix
        mod_matrix = np.zeros((n_states, n_states), dtype=float)
        for i in range(n_states):
            row_sum = mod_counts[i].sum()
            if row_sum > 0:
                mod_matrix[i] = mod_counts[i] / row_sum
            else:
                if states[i] in ("CONVERSION", "NULL"):
                    mod_matrix[i, i] = 1.0
        
        # Recompute Q, R, N, B
        mod_Q = mod_matrix[np.ix_(transient_idx, transient_idx)]
        mod_R = mod_matrix[np.ix_(transient_idx, absorbing_idx)]
        
        try:
            mod_N = np.linalg.inv(np.eye(n_transient) - mod_Q)
        except np.linalg.LinAlgError:
            mod_N = np.linalg.pinv(np.eye(n_transient) - mod_Q)
        
        mod_B = mod_N @ mod_R
        new_prob = mod_B[start_idx, conversion_absorbing_idx]
        removal_effect = max(0.0, baseline - new_prob)
        removal_effects[channel] = removal_effect
    
    # Normalize attribution percentages
    total_effect = sum(removal_effects.values())
    attribution = []
    for channel in channels:
        effect = removal_effects[channel]
        if total_effect > 0:
            pct = (effect / total_effect) * 100
        else:
            pct = 100.0 / len(channels)  # Equal split if all zero
        attribution.append({
            "channel": channel,
            "removal_effect": round(effect, 4),
            "attribution_pct": round(pct, 2),
        })
    
    # Sort by attribution_pct descending
    attribution.sort(key=lambda x: x["attribution_pct"], reverse=True)
    
    # Build transitions list for output (top ~60)
    transitions_list = []
    for i, from_state in enumerate(states):
        for j, to_state in enumerate(states):
            count = trans_counts[i, j]
            if count > 0:
                prob = trans_matrix[i, j] if trans_counts[i].sum() > 0 else 0
                transitions_list.append({
                    "from": from_state,
                    "to": to_state,
                    "count": int(count),
                    "probability": round(float(prob), 4),
                })
    # Sort by count descending, take top 60
    transitions_list.sort(key=lambda x: x["count"], reverse=True)
    transitions_list = transitions_list[:60]
    
    # Network for Sankey-ish chart
    network_nodes = [{"id": s, "name": s} for s in states]
    network_links = []
    for t in transitions_list:
        network_links.append({
            "source": t["from"],
            "target": t["to"],
            "value": t["count"],
        })
    
    return {
        "baseline_conversion_probability": round(float(baseline), 4),
        "attribution": attribution,
        "transition_states": states,
        "transition_matrix": _json_safe(trans_matrix.tolist()),
        "transitions": transitions_list,
        "network": {
            "nodes": network_nodes,
            "links": network_links,
        },
    }


def compute_shapley_attribution(df: pd.DataFrame) -> Dict[str, Any]:
    """
    Compute equal-split Shapley-style attribution.
    For each converted journey, each distinct channel gets 1/len(distinct_channels).
    This is an approximation, not exact game-theoretic Shapley.
    """
    channel_credit = defaultdict(float)
    converted_journeys = 0
    
    for _, row in df.iterrows():
        if row["converted"] == 1:
            converted_journeys += 1
            seq = row["channel_sequence"]
            if len(seq) > 0:
                distinct_channels = set(seq)
                credit_per_channel = 1.0 / len(distinct_channels)
                for ch in distinct_channels:
                    channel_credit[ch] += credit_per_channel
    
    total_credit = sum(channel_credit.values())
    attribution = []
    for channel, credit in sorted(channel_credit.items(), key=lambda x: x[1], reverse=True):
        pct = (credit / total_credit * 100) if total_credit > 0 else 0
        attribution.append({
            "channel": channel,
            "credit": round(credit, 2),
            "attribution_pct": round(pct, 2),
        })
    
    return {
        "method": "equal-split Shapley-style (each distinct channel in a converted journey receives equal credit; not exact game-theoretic Shapley)",
        "attribution": attribution,
        "total_credit": round(total_credit, 2),
        "note": "This approximates Shapley value by splitting credit equally among distinct channels per converted journey. Exact Shapley would require evaluating all channel subsets.",
    }


def compute_comparison(markov_result: Dict[str, Any], shapley_result: Dict[str, Any]) -> Dict[str, Any]:
    """Compare Markov and Shapley attribution results."""
    markov_map = {item["channel"]: item["attribution_pct"] for item in markov_result["attribution"]}
    shapley_map = {item["channel"]: item["attribution_pct"] for item in shapley_result["attribution"]}
    
    all_channels = set(markov_map.keys()) | set(shapley_map.keys())
    
    comparison = []
    for channel in sorted(all_channels, key=lambda c: markov_map.get(c, 0), reverse=True):
        m_pct = markov_map.get(channel, 0.0)
        s_pct = shapley_map.get(channel, 0.0)
        comparison.append({
            "channel": channel,
            "markov_pct": round(m_pct, 2),
            "shapley_pct": round(s_pct, 2),
            "diff_pp": round(m_pct - s_pct, 2),
        })
    
    # Largest disagreement
    largest_disagreement = max(comparison, key=lambda x: abs(x["diff_pp"])) if comparison else {}
    
    # Explanations
    explanations = []
    if comparison:
        # Channel where Markov > Shapley most
        markov_higher = max(comparison, key=lambda x: x["diff_pp"])
        if markov_higher["diff_pp"] > 1:
            explanations.append(
                f"{markov_higher['channel']}: Markov attributes {markov_higher['diff_pp']:.1f}pp more than Shapley. "
                f"Markov captures sequence/position effects; Shapley treats all distinct channels equally per journey."
            )
        # Channel where Shapley > Markov most
        shapley_higher = min(comparison, key=lambda x: x["diff_pp"])
        if shapley_higher["diff_pp"] < -1:
            explanations.append(
                f"{shapley_higher['channel']}: Shapley attributes {abs(shapley_higher['diff_pp']):.1f}pp more than Markov. "
                f"Shapley gives equal weight to all distinct channels in converted journeys; "
                f"Markov may downweight channels that often appear in non-converting paths."
            )
        # Overall correlation
        m_vals = [markov_map.get(c, 0) for c in all_channels]
        s_vals = [shapley_map.get(c, 0) for c in all_channels]
        if len(m_vals) > 1:
            corr = np.corrcoef(m_vals, s_vals)[0, 1]
            explanations.append(
                f"Overall rank correlation between Markov and Shapley: {corr:.3f}. "
                f"High correlation suggests both methods agree on relative channel importance; "
                f"low correlation indicates methodological differences in handling sequence vs. presence."
            )
    
    return {
        "comparison": comparison,
        "largest_disagreement": largest_disagreement,
        "explanations": explanations,
    }


def compute_roas(df: pd.DataFrame) -> Dict[str, Any]:
    """Compute ROAS overall and per channel (with allocation assumption)."""
    total_revenue = df["revenue_inr"].sum()
    total_spend = df["ad_spend_inr"].sum()
    overall_roas = total_revenue / total_spend if total_spend > 0 else 0
    
    # Per-channel allocation: split journey revenue/spend equally across distinct channels
    channel_revenue = defaultdict(float)
    channel_spend = defaultdict(float)
    channel_journeys = defaultdict(int)
    
    for _, row in df.iterrows():
        seq = row["channel_sequence"]
        if len(seq) == 0:
            continue
        distinct = set(seq)
        n = len(distinct)
        rev_share = row["revenue_inr"] / n
        spend_share = row["ad_spend_inr"] / n
        for ch in distinct:
            channel_revenue[ch] += rev_share
            channel_spend[ch] += spend_share
            channel_journeys[ch] += 1
    
    channels_list = []
    for ch in sorted(channel_revenue.keys(), key=lambda c: channel_revenue[c] / channel_spend[c] if channel_spend[c] > 0 else 0, reverse=True):
        rev = channel_revenue[ch]
        spend = channel_spend[ch]
        roas = rev / spend if spend > 0 else 0
        channels_list.append({
            "channel": ch,
            "revenue_inr": round(rev, 2),
            "ad_spend_inr": round(spend, 2),
            "roas": round(roas, 2),
            "journeys": channel_journeys[ch],
        })
    
    # Monthly ROAS
    df_dated = df.copy()
    df_dated["date_parsed"] = pd.to_datetime(df_dated["date"], errors="coerce")
    df_dated = df_dated.dropna(subset=["date_parsed"])
    df_dated["month"] = df_dated["date_parsed"].dt.to_period("M")
    
    monthly = []
    max_date = df_dated["date_parsed"].max()
    for period, group in df_dated.groupby("month"):
        month_str = str(period)
        rev = group["revenue_inr"].sum()
        spend = group["ad_spend_inr"].sum()
        roas = rev / spend if spend > 0 else 0
        # Check if partial month (not ending on last day of month based on max date)
        period_end = period.to_timestamp(how="end")
        partial = period_end > max_date
        monthly.append({
            "month": month_str,
            "revenue_inr": round(rev, 2),
            "ad_spend_inr": round(spend, 2),
            "roas": round(roas, 2),
            "partial": bool(partial),
        })
    monthly.sort(key=lambda x: x["month"])
    
    highest_roas = channels_list[0]["channel"] if channels_list else None
    lowest_roas = channels_list[-1]["channel"] if channels_list else None
    avg_order_value = df[df["converted"] == 1]["revenue_inr"].mean() if (df["converted"] == 1).any() else 0
    
    return {
        "overall_roas": round(overall_roas, 2),
        "total_revenue_inr": round(total_revenue, 2),
        "total_ad_spend_inr": round(total_spend, 2),
        "allocation_note": "Journey revenue and spend are split equally across distinct channels in each journey; this is an allocation assumption, not observed channel-level spend.",
        "channels": channels_list,
        "monthly": monthly,
        "highest_roas_channel": highest_roas,
        "lowest_roas_channel": lowest_roas,
        "avg_order_value_inr": round(avg_order_value, 2),
    }


def compute_funnel(df: pd.DataFrame) -> Dict[str, Any]:
    """Compute funnel analysis from binary flags."""
    total_journeys = len(df)
    
    stage_data = [
        ("Visited", "visited"),
        ("Product Viewed", "product_viewed"),
        ("Add to Cart", "added_to_cart"),
        ("Checkout Started", "checkout_started"),
        ("Converted", "converted"),
    ]
    
    stages = []
    prev_count = total_journeys
    for i, (stage_name, col) in enumerate(stage_data):
        count = int(df[col].sum())
        pct_of_total = (count / total_journeys * 100) if total_journeys > 0 else 0
        
        if i == 0:
            step_conversion_pct = pct_of_total
        else:
            step_conversion_pct = (count / prev_count * 100) if prev_count > 0 else 0
        
        drop_off = prev_count - count
        drop_off_pct = (drop_off / prev_count * 100) if prev_count > 0 else 0
        
        stages.append({
            "stage": stage_name,
            "key": col,
            "count": count,
            "pct_of_total": round(pct_of_total, 2),
            "step_conversion_pct": round(step_conversion_pct, 2),
            "drop_off": drop_off,
            "drop_off_pct": round(drop_off_pct, 2),
        })
        prev_count = count
    
    overall_conversion_rate = stages[-1]["pct_of_total"] if stages else 0
    
    # Inconsistent journeys: later flag=1 while earlier flag=0
    inconsistent = []
    for _, row in df.iterrows():
        flags = [row[col] for _, col in stage_data]
        for i in range(1, len(flags)):
            if flags[i] == 1 and flags[i-1] == 0:
                inconsistent.append(row["journey_id"])
                break
    
    inconsistent_count = len(inconsistent)
    example_ids = inconsistent[:5]
    
    return {
        "stages": stages,
        "overall_conversion_rate": round(overall_conversion_rate, 2),
        "inconsistent_journeys_count": inconsistent_count,
        "inconsistent_journey_ids_examples": example_ids,
    }


def compute_journey_distribution(df: pd.DataFrame) -> Dict[str, Any]:
    """Compute journey distribution statistics."""
    total_converting = int(df["converted"].sum())
    total_non_converting = len(df) - total_converting
    avg_touchpoints = df["touchpoint_count"].mean()
    
    # Top paths
    path_counts = Counter()
    path_conversions = Counter()
    for _, row in df.iterrows():
        path = " > ".join(row["channel_sequence"])
        path_counts[path] += 1
        if row["converted"] == 1:
            path_conversions[path] += 1
    
    top_paths = []
    for path, count in path_counts.most_common(10):
        conversions = path_conversions.get(path, 0)
        conv_rate = (conversions / count * 100) if count > 0 else 0
        top_paths.append({
            "path": path,
            "count": count,
            "conversions": conversions,
            "conversion_rate": round(conv_rate, 2),
        })
    
    # Channel touchpoints
    channel_appearances = Counter()
    channel_journeys = Counter()
    channel_conversions = Counter()
    for _, row in df.iterrows():
        seq = row["channel_sequence"]
        distinct = set(seq)
        for ch in distinct:
            channel_journeys[ch] += 1
            if row["converted"] == 1:
                channel_conversions[ch] += 1
        for ch in seq:
            channel_appearances[ch] += 1
    
    all_channels = set(channel_appearances.keys()) | set(channel_journeys.keys())
    channel_touchpoints = []
    for ch in sorted(all_channels, key=lambda c: channel_appearances.get(c, 0), reverse=True):
        channel_touchpoints.append({
            "channel": ch,
            "appearances": channel_appearances.get(ch, 0),
            "journeys": channel_journeys.get(ch, 0),
            "conversions": channel_conversions.get(ch, 0),
        })
    
    # Touchpoint distribution
    tp_dist = Counter(df["touchpoint_count"])
    touchpoint_distribution = [
        {"touchpoints": tp, "journeys": count}
        for tp, count in sorted(tp_dist.items())
    ]
    
    return {
        "total_converting": total_converting,
        "total_non_converting": total_non_converting,
        "avg_touchpoints": round(avg_touchpoints, 2),
        "top_paths": top_paths,
        "channel_touchpoints": channel_touchpoints,
        "touchpoint_distribution": touchpoint_distribution,
    }


def compute_insights(
    df: pd.DataFrame,
    markov_result: Dict[str, Any],
    shapley_result: Dict[str, Any],
    comparison_result: Dict[str, Any],
    roas_result: Dict[str, Any],
    funnel_result: Dict[str, Any],
    journey_dist_result: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Generate 5 dynamic insights from the data."""
    insights = []
    
    # 1. Top attribution channel (Markov)
    if markov_result["attribution"]:
        top_markov = markov_result["attribution"][0]
        insights.append({
            "id": "insight_1",
            "title": "Top Attribution Channel (Markov)",
            "finding": f"{top_markov['channel']} receives the highest Markov attribution at {top_markov['attribution_pct']:.1f}% (removal effect: {top_markov['removal_effect']:.4f}).",
            "recommendation": f"Prioritize investment in {top_markov['channel']} but validate with incrementality tests since attribution ≠ causation.",
            "confidence": "high",
            "category": "attribution",
        })
    
    # 2. Highest ROAS channel (with caveat)
    if roas_result["channels"]:
        top_roas = roas_result["channels"][0]
        insights.append({
            "id": "insight_2",
            "title": "Highest ROAS Channel",
            "finding": f"{top_roas['channel']} shows the highest ROAS at {top_roas['roas']:.2f}x (revenue: ₹{top_roas['revenue_inr']:,.0f}, spend: ₹{top_roas['ad_spend_inr']:,.0f}).",
            "recommendation": "Note: ROAS uses equal-split allocation of journey spend/revenue across channels, not observed channel-level spend. Validate with channel-level spend data before budget shifts.",
            "confidence": "medium",
            "category": "roas",
        })
    
    # 3. Biggest Markov vs Shapley disagreement
    largest_disagree = comparison_result.get("largest_disagreement", {})
    if largest_disagree:
        ch = largest_disagree.get("channel", "")
        diff = largest_disagree.get("diff_pp", 0)
        insights.append({
            "id": "insight_3",
            "title": "Biggest Markov vs Shapley Disagreement",
            "finding": f"{ch} shows the largest divergence: Markov {largest_disagree.get('markov_pct', 0):.1f}% vs Shapley {largest_disagree.get('shapley_pct', 0):.1f}% ({diff:+.1f}pp).",
            "recommendation": "Markov captures sequence/position effects; Shapley treats all distinct channels equally per journey. Investigate if this channel appears early/late in journeys disproportionately.",
            "confidence": "high",
            "category": "methodology",
        })
    
    # 4. Largest funnel drop-off
    if funnel_result["stages"]:
        # Find stage with largest drop_off_pct (excluding first stage)
        drop_stages = funnel_result["stages"][1:]  # Skip Visited
        if drop_stages:
            worst_stage = max(drop_stages, key=lambda s: s["drop_off_pct"])
            insights.append({
                "id": "insight_4",
                "title": "Largest Funnel Drop-off",
                "finding": f"Biggest drop-off at '{worst_stage['stage']}': {worst_stage['drop_off']:,} journeys lost ({worst_stage['drop_off_pct']:.1f}% of previous stage).",
                "recommendation": f"Optimize {worst_stage['stage']} experience — check page load times, form friction, or channel-specific landing page relevance.",
                "confidence": "high",
                "category": "funnel",
            })
    
    # 5. Monthly performance change
    monthly = roas_result["monthly"]
    if len(monthly) >= 2:
        # Compare last two non-partial months
        non_partial = [m for m in monthly if not m["partial"]]
        if len(non_partial) >= 2:
            prev = non_partial[-2]
            curr = non_partial[-1]
            roas_change = curr["roas"] - prev["roas"]
            rev_change = curr["revenue_inr"] - prev["revenue_inr"]
            insights.append({
                "id": "insight_5",
                "title": "Monthly Performance Change",
                "finding": f"ROAS changed from {prev['roas']:.2f}x to {curr['roas']:.2f}x ({roas_change:+.2f}x) from {prev['month']} to {curr['month']}; revenue {rev_change:+,.0f} INR.",
                "recommendation": "Correlation ≠ causation. Seasonality, campaign changes, or external factors may drive this. Use controlled experiments to isolate channel impact.",
                "confidence": "medium",
                "category": "trend",
            })
        elif len(monthly) >= 2:
            # Use last two months even if partial
            prev = monthly[-2]
            curr = monthly[-1]
            roas_change = curr["roas"] - prev["roas"]
            insights.append({
                "id": "insight_5",
                "title": "Monthly Performance Change",
                "finding": f"ROAS changed from {prev['roas']:.2f}x to {curr['roas']:.2f}x ({roas_change:+.2f}x) from {prev['month']} to {curr['month']} (latest month may be partial).",
                "recommendation": "Latest month may be incomplete. Wait for full month data before drawing conclusions.",
                "confidence": "low",
                "category": "trend",
            })
    
    # Ensure we have at least 5 insights
    if len(insights) < 5:
        insights.append({
            "id": f"insight_{len(insights)+1}",
            "title": "Attribution vs Causation Note",
            "finding": "All attribution models (Markov, Shapley) estimate correlation-based contribution, not proven causal impact.",
            "recommendation": "Run geo-experiments or holdout tests to validate incremental lift before major budget reallocation.",
            "confidence": "high",
            "category": "methodology",
        })
    
    return insights[:5]


def compute_all(cleaned_df: pd.DataFrame, original_df: pd.DataFrame, cleaning_info: Dict[str, Any]) -> Dict[str, Any]:
    """Compute all analytics and return complete payload."""
    
    # Overview
    total_journeys = len(cleaned_df)
    total_conversions = int(cleaned_df["converted"].sum())
    conversion_rate = (total_conversions / total_journeys * 100) if total_journeys > 0 else 0
    total_revenue = cleaned_df["revenue_inr"].sum()
    total_ad_spend = cleaned_df["ad_spend_inr"].sum()
    overall_roas = total_revenue / total_ad_spend if total_ad_spend > 0 else 0
    unique_customers = cleaned_df["customer_id"].nunique()
    avg_touchpoints = cleaned_df["touchpoint_count"].mean()
    avg_session_duration = cleaned_df["session_duration_sec"].mean()
    avg_order_value = cleaned_df[cleaned_df["converted"] == 1]["revenue_inr"].mean() if total_conversions > 0 else 0
    
    overview = {
        "total_journeys": total_journeys,
        "total_conversions": total_conversions,
        "conversion_rate": round(conversion_rate, 2),
        "total_revenue_inr": round(total_revenue, 2),
        "total_ad_spend_inr": round(total_ad_spend, 2),
        "overall_roas": round(overall_roas, 2),
        "unique_customers": int(unique_customers),
        "avg_touchpoints": round(avg_touchpoints, 2),
        "avg_session_duration_sec": round(avg_session_duration, 1),
        "avg_order_value_inr": round(avg_order_value, 2),
    }
    
    # Compute all modules
    markov = compute_markov_attribution(cleaned_df)
    shapley = compute_shapley_attribution(cleaned_df)
    comparison = compute_comparison(markov, shapley)
    roas = compute_roas(cleaned_df)
    funnel = compute_funnel(cleaned_df)
    journey_dist = compute_journey_distribution(cleaned_df)
    insights = compute_insights(cleaned_df, markov, shapley, comparison, roas, funnel, journey_dist)
    
    # Dataset metadata
    dataset_meta = {
        "rows": len(cleaned_df),
        "columns": len(cleaned_df.columns),
        "date_range": {
            "start": cleaned_df["date"].min() if "date" in cleaned_df.columns else None,
            "end": cleaned_df["date"].max() if "date" in cleaned_df.columns else None,
        },
        "channels": _get_all_channels(cleaned_df),
    }
    
    return _json_safe({
        "dataset": dataset_meta,
        "overview": overview,
        "markov": markov,
        "shapley": shapley,
        "comparison": comparison,
        "roas": roas,
        "funnel": funnel,
        "journey_distribution": journey_dist,
        "insights": insights,
        "cleaning": {
            "log": cleaning_info.get("cleaning_log", []),
            "validation_report": cleaning_info.get("validation_report", {}),
            "quality_score": cleaning_info.get("validation_report", {}).get("quality_score", 0),
            "quality_score_formula": cleaning_info.get("validation_report", {}).get("quality_score_formula", ""),
            "previews": cleaning_info.get("previews", {}),
        },
        "generated_at": datetime.now().isoformat(),
    })


if __name__ == "__main__":
    # Quick test with cleaning
    from cleaning import load_dataset
    result = load_dataset()
    analytics = compute_all(result["cleaned_df"], result["original_df"], {
        "cleaning_log": result["cleaning_log"],
        "validation_report": result["validation_report"],
        "previews": result["previews"],
    })
    print(json.dumps(analytics, indent=2, default=str)[:5000])