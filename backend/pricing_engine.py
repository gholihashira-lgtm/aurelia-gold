"""
AURELIA GOLD — Independent Gold Pricing Engine
Implements configurable, jurisdiction-aware gold jewelry pricing with full itemized breakdown,
manual override support, and strict stale-rate / API-offline transparency guards.
"""

from datetime import datetime, timezone
from typing import Any, Dict, Optional

KARAT_PURITY = {
    24: 0.999,
    22: 0.9167,
    18: 0.750,
    14: 0.5833,
}


def compute_jewelry_price(
    *,
    weight_grams: float,
    karat: int,
    ref_rate_24k_per_gram: float,
    making_charge_type: str,
    making_charge_value: float,
    stone_cost: float,
    seller_margin_percent: float,
    tax_percent: float,
    discount_percent: float = 0.0,
    manual_price_override: Optional[float] = None,
    rate_updated_at: str = "",
    rate_source: str = "MANUAL_ADMIN",
    stale_after_minutes: int = 60,
    api_online: bool = False,
) -> Dict[str, Any]:
    """Return transparent itemized breakdown + stale-rate warning metadata."""
    purity = KARAT_PURITY.get(int(karat), round(float(karat) / 24.0, 4))
    raw_gold_value = round(weight_grams * purity * ref_rate_24k_per_gram, 2)

    if making_charge_type == "FIXED_PER_GRAM":
        making_charge = round(weight_grams * making_charge_value, 2)
    else:
        # Default: PERCENTAGE of raw gold value
        making_charge = round(raw_gold_value * (making_charge_value / 100.0), 2)

    stone_val = round(float(stone_cost), 2)
    base_cost = round(raw_gold_value + making_charge + stone_val, 2)
    seller_margin = round(base_cost * (seller_margin_percent / 100.0), 2)
    pre_discount = round(base_cost + seller_margin, 2)
    discount_amount = round(pre_discount * (discount_percent / 100.0), 2)
    taxable_base = round(max(0.0, pre_discount - discount_amount), 2)
    tax_amount = round(taxable_base * (tax_percent / 100.0), 2)
    computed_total = round(taxable_base + tax_amount, 2)

    is_manual = manual_price_override is not None and manual_price_override > 0
    final_price = round(float(manual_price_override), 2) if is_manual else computed_total

    # Evaluate staleness honestly
    is_stale = True
    age_minutes = None
    if rate_updated_at:
        try:
            dt = datetime.fromisoformat(rate_updated_at.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            age_minutes = int((datetime.now(timezone.utc) - dt).total_seconds() // 60)
            is_stale = (not api_online) or (age_minutes > stale_after_minutes)
        except Exception:
            is_stale = True

    if is_manual:
        pricing_mode = "MANUAL_ATELIER_OVERRIDE"
        rate_notice = "Fixed Atelier Price set manually by Maison Administrator."
    elif api_online and not is_stale:
        pricing_mode = "LIVE_API_FORMULA"
        rate_notice = f"Calculated from verified reference gold rate ({rate_source}) updated {age_minutes or 0}m ago."
    else:
        pricing_mode = "CACHED_OR_MANUAL_REFERENCE"
        rate_notice = (
            f"Reference Rate ({rate_source}, last updated {rate_updated_at or 'unknown'}) — "
            "Not a live market spot feed. Live API offline or rate threshold exceeded."
        )

    return {
        "pricing_mode": pricing_mode,
        "is_manual_override": is_manual,
        "is_rate_stale": is_stale,
        "rate_source": rate_source,
        "rate_updated_at": rate_updated_at,
        "rate_notice": rate_notice,
        "formula_inputs": {
            "weight_grams": weight_grams,
            "karat": karat,
            "purity_factor": purity,
            "ref_24k_rate_per_gram": ref_rate_24k_per_gram,
            "making_charge_type": making_charge_type,
            "making_charge_value": making_charge_value,
            "seller_margin_percent": seller_margin_percent,
            "tax_percent": tax_percent,
            "discount_percent": discount_percent,
        },
        "breakdown": {
            "raw_gold_value": raw_gold_value,
            "making_charge": making_charge,
            "stone_cost": stone_val,
            "seller_margin": seller_margin,
            "discount_amount": discount_amount,
            "tax_amount": tax_amount,
            "computed_total": computed_total,
            "final_price": final_price,
        },
    }
