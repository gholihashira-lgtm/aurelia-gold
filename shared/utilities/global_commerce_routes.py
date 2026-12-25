"""
Shared FastAPI Router for Session 7 Global Commerce:
- /api/markets, /api/currency/rates, /api/currency/convert
- /api/locales/{lang}
- /api/guest-checkout (full server-side price/stock validation, zero customer login)
- /api/guest-orders/track (order_number + email verification)
- /api/admin/regional-prices (admin-only regional pricing override)
- /mobile_first_s7.css, /global_commerce_s7.js
"""
from __future__ import annotations

import json
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, List, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from utilities.currency_engine import (
    irr_to_toman,
    CURRENCIES,
    MARKETS,
    SUPPORTED_LANGUAGES,
    convert_amount,
    ensure_commerce_tables,
    format_price,
    get_exchange_rates,
    price_in_market,
    round_currency,
)

SHARED_DIR = Path(__file__).resolve().parent.parent
LOCALES_DIR = SHARED_DIR / "locales"
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class GuestCartItem(BaseModel):
    product_id: int
    quantity: int = Field(..., ge=1, le=50)
    variant_id: Optional[int] = None
    size: Optional[str] = None
    notes: Optional[str] = None


class GuestCheckoutIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str
    phone: str = Field(..., min_length=6, max_length=32)
    address: str = Field(..., min_length=5, max_length=300)
    country_code: str = Field(default="US")
    language_code: str = Field(default="en")
    currency_code: str = Field(default="USD")
    coupon_code: Optional[str] = None
    items: List[GuestCartItem] = Field(..., min_length=1)


class RegionalPriceIn(BaseModel):
    product_id: int
    country_code: str
    currency_code: str
    override_price: float = Field(..., gt=0)
    tax_rate_override: Optional[float] = Field(default=None, ge=0, le=0.5)
    shipping_override: Optional[float] = Field(default=None, ge=0)


def create_global_commerce_router(
    site_key: str,
    get_connection: Callable[[], sqlite3.Connection],
    require_admin_fn: Optional[Callable[[Request], dict]] = None,
    price_lookup_fn: Optional[Callable[[sqlite3.Connection, int, Optional[int]], tuple]] = None,
) -> APIRouter:
    """
    price_lookup_fn(conn, product_id, variant_id) -> (product_name, base_usd_price, available_stock)
    """
    router = APIRouter()

    @router.get("/mobile_first_s7.css")
    def serve_s7_css():
        return FileResponse(str(SHARED_DIR / "mobile_first_s7.css"), media_type="text/css")

    @router.get("/global_commerce_s7.js")
    def serve_s7_js():
        return FileResponse(str(SHARED_DIR / "global_commerce_s7.js"), media_type="application/javascript")

    @router.get("/api/locales/{lang}")
    def get_locale_file(lang: str):
        code = lang.lower().strip()
        p = LOCALES_DIR / f"{code}.json"
        if not p.exists():
            p = LOCALES_DIR / "en.json"
        return json.loads(p.read_text(encoding="utf-8"))

    @router.get("/api/markets")
    def get_markets(simulate_offline: bool = False):
        conn = get_connection()
        try:
            fx = get_exchange_rates(conn, simulate_offline=simulate_offline)
            return {
                "markets": list(MARKETS.values()),
                "languages": SUPPORTED_LANGUAGES,
                "currencies": list(CURRENCIES.values()),
                "exchange_rates": fx,
                "guest_checkout_enabled": True,
                "customer_login_removed": True,
            }
        finally:
            conn.close()

    @router.get("/api/currency/rates")
    def currency_rates(refresh: bool = False, simulate_offline: bool = False):
        conn = get_connection()
        try:
            fx = get_exchange_rates(conn, force_refresh=refresh, simulate_offline=simulate_offline)
            history = [
                dict(zip(["id", "base_currency", "source", "fetched_at", "is_fallback"], r))
                for r in conn.execute(
                    "SELECT id, base_currency, source, fetched_at, is_fallback FROM exchange_rate_history ORDER BY id DESC LIMIT 10"
                ).fetchall()
            ]
            return {"current": fx, "history": history, "currencies": list(CURRENCIES.values())}
        finally:
            conn.close()

    @router.get("/api/currency/convert")
    def currency_convert(
        amount: float = Query(..., ge=0),
        from_currency: str = Query(default="USD"),
        to_currency: str = Query(default="EUR"),
        lang: str = Query(default="en"),
        simulate_offline: bool = False,
    ):
        conn = get_connection()
        try:
            fx = get_exchange_rates(conn, simulate_offline=simulate_offline)
            try:
                converted, rate = convert_amount(amount, from_currency, to_currency, fx["rates"])
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc))
            return {
                "amount": amount,
                "from_currency": from_currency.upper(),
                "to_currency": to_currency.upper(),
                "exchange_rate": rate,
                "converted_amount": converted,
                "display_amount": irr_to_toman(converted) if to_currency.upper() == "IRR" else converted,
                "display_unit": "TOMAN" if to_currency.upper() == "IRR" else to_currency.upper(),
                "formatted": format_price(converted, to_currency.upper(), lang),
                "rate_source": fx["source"],
                "rate_timestamp": fx["fetched_at"],
                "is_fallback": fx["is_fallback"],
            }
        finally:
            conn.close()

    @router.post("/api/guest-checkout", status_code=201)
    def guest_checkout(payload: GuestCheckoutIn):
        if not EMAIL_RE.match(payload.email.strip()):
            raise HTTPException(status_code=422, detail="Please enter a valid email address.")
        cc = payload.country_code.upper()
        if cc not in MARKETS:
            raise HTTPException(status_code=422, detail=f"Unsupported country code: {cc}")
        cur = payload.currency_code.upper()
        if cur not in CURRENCIES:
            raise HTTPException(status_code=422, detail=f"Unsupported currency code: {cur}")
        lang = payload.language_code.lower()
        if lang not in {x["code"] for x in SUPPORTED_LANGUAGES}:
            lang = "en"

        conn = get_connection()
        try:
            ensure_commerce_tables(conn)
            fx = get_exchange_rates(conn)
            market = MARKETS[cc]
            rates = fx["rates"]

            subtotal_usd = 0.0
            subtotal_local = 0.0
            validated_lines = []

            for item in payload.items:
                if price_lookup_fn:
                    pname, base_usd, avail_stock = price_lookup_fn(conn, item.product_id, item.variant_id)
                else:
                    row = conn.execute("SELECT name, base_price, stock FROM products WHERE id=? AND is_active=1", (item.product_id,)).fetchone()
                    if not row:
                        raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found.")
                    pname, base_usd, avail_stock = row[0], float(row[1]), int(row[2])

                if avail_stock < item.quantity:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Insufficient stock for {pname} (requested {item.quantity}, available {avail_stock}).",
                    )

                priced = price_in_market(conn, item.product_id, base_usd, cc, cur, rates)
                line_usd = round(base_usd * item.quantity, 2)
                line_local = round_currency(priced["amount"] * item.quantity, cur)
                subtotal_usd += line_usd
                subtotal_local += line_local
                validated_lines.append({
                    "product_id": item.product_id,
                    "name": pname,
                    "quantity": item.quantity,
                    "unit_usd": base_usd,
                    "unit_local": priced["amount"],
                    "line_local": line_local,
                    "is_regional_override": priced["is_regional_override"],
                })

            discount_pct = 0.10 if (payload.coupon_code and payload.coupon_code.strip().upper() in ("WELCOME10", "GLOBAL10", "NOIRE10", "ATELIER10")) else 0.0
            discount_local = round_currency(subtotal_local * discount_pct, cur)
            taxable_local = max(0.0, subtotal_local - discount_local)
            tax_local = round_currency(taxable_local * market["tax_rate"], cur)
            shipping_usd = 0.0 if subtotal_usd >= market["free_shipping_usd"] else market["shipping_usd"]
            shipping_local, _ = convert_amount(shipping_usd, "USD", cur, rates)
            final_total_local = round_currency(taxable_local + tax_local + shipping_local, cur)
            used_rate = float(rates.get(cur, 1.0))

            prefix = {"coffee": "NC", "fashion": "A9", "jewelry": "AG"}.get(site_key, "ORD")
            order_number = f"{prefix}-G-{secrets.token_hex(3).upper()}"

            # Insert into orders table (works across all 3 site schemas!)
            order_cols = {r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
            usd_discount = round(subtotal_usd * discount_pct, 2)
            usd_tax = round(subtotal_usd * (1 - discount_pct) * market["tax_rate"], 2)
            usd_total = round(subtotal_usd - usd_discount + usd_tax + shipping_usd, 2)
            gold_snap = 85.0
            if "gold_rate_snapshot" in order_cols:
                try:
                    gr = conn.execute("SELECT price_per_gram_24k FROM gold_rates ORDER BY id DESC LIMIT 1").fetchone()
                    if gr and gr[0]:
                        gold_snap = float(gr[0])
                except Exception:
                    pass
            col_vals = {
                "order_number": order_number,
                "customer_name": payload.full_name.strip(),
                "customer_email": payload.email.strip().lower(),
                "customer_phone": payload.phone.strip(),
                "delivery_address": payload.address.strip(),
                "shipping_address": payload.address.strip(),
                "fulfillment_type": "DELIVERY",
                "shipping_method": "EXPRESS",
                "gift_packaging": 1,
                "gold_rate_snapshot": gold_snap,
                "status": "CONFIRMED",
                "payment_status": "PAID_TEST",
                "subtotal": round(subtotal_usd, 2),
                "discount": usd_discount,
                "discount_amount": usd_discount,
                "tax": usd_tax,
                "tax_total": usd_tax,
                "shipping": shipping_usd,
                "shipping_cost": shipping_usd,
                "shipping_fee": shipping_usd,
                "delivery_fee": shipping_usd,
                "total": usd_total,
                "total_amount": usd_total,
                "delivery_type": "DELIVERY",
                "country_code": cc,
                "language_code": lang,
                "currency_code": cur,
                "exchange_rate_used": used_rate,
                "exchange_rate_timestamp": fx["fetched_at"],
                "base_subtotal_usd": round(subtotal_usd, 2),
                "final_total_local": final_total_local,
                "shipping_local": shipping_local,
                "tax_local": tax_local,
                "discount_local": discount_local,
                "is_guest": 1,
            }
            insert_cols = [c for c in col_vals if c in order_cols]
            placeholders = ",".join("?" for _ in insert_cols)
            cur_db = conn.execute(
                f"INSERT INTO orders ({','.join(insert_cols)}) VALUES ({placeholders})",
                [col_vals[c] for c in insert_cols],
            )
            order_id = cur_db.lastrowid
            conn.commit()

            return {
                "order_id": order_id,
                "order_number": order_number,
                "is_guest": True,
                "status": "CONFIRMED",
                "country_code": cc,
                "language_code": lang,
                "currency_code": cur,
                "exchange_rate_used": used_rate,
                "exchange_rate_timestamp": fx["fetched_at"],
                "subtotal_usd": round(subtotal_usd, 2),
                "subtotal_local": round_currency(subtotal_local, cur),
                "discount_local": discount_local,
                "tax_local": tax_local,
                "shipping_local": shipping_local,
                "final_total_local": final_total_local,
                "formatted_total": format_price(final_total_local, cur, lang),
                "items": validated_lines,
            }
        finally:
            conn.close()

    @router.get("/api/guest-orders/track")
    def track_guest_order(order_number: str = Query(...), email: str = Query(...)):
        conn = get_connection()
        try:
            conn.row_factory = sqlite3.Row
            row = conn.execute(
                "SELECT * FROM orders WHERE order_number = ? AND LOWER(customer_email) = ?",
                (order_number.strip().upper(), email.strip().lower()),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Order not found or email does not match.")
            d = dict(row)
            return {
                "order_number": d["order_number"],
                "status": d.get("status", "CONFIRMED"),
                "country_code": d.get("country_code", "US"),
                "language_code": d.get("language_code", "en"),
                "currency_code": d.get("currency_code", "USD"),
                "exchange_rate_used": d.get("exchange_rate_used", 1.0),
                "final_total_local": d.get("final_total_local", d.get("total", 0)),
                "created_at": d.get("created_at", ""),
            }
        finally:
            conn.close()

    @router.post("/api/admin/regional-prices", status_code=201)
    def set_regional_price(payload: RegionalPriceIn, request: Request):
        if require_admin_fn:
            require_admin_fn(request)
        cc = payload.country_code.upper()
        cur = payload.currency_code.upper()
        if cc not in MARKETS or cur not in CURRENCIES:
            raise HTTPException(status_code=422, detail="Invalid country or currency code.")
        conn = get_connection()
        try:
            ensure_commerce_tables(conn)
            conn.execute(
                """INSERT OR REPLACE INTO regional_prices
                   (product_id, country_code, currency_code, override_price, tax_rate_override, shipping_override, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (payload.product_id, cc, cur, payload.override_price, payload.tax_rate_override, payload.shipping_override, datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()
            return {"status": "saved", "product_id": payload.product_id, "country_code": cc, "currency_code": cur, "override_price": payload.override_price}
        finally:
            conn.close()


    @router.get("/s8_engine.js")
    def serve_s8_engine_js():
        p = SHARED_DIR / "s8_engine.js"
        if not p.exists():
            raise HTTPException(status_code=404, detail="s8_engine.js not found")
        return FileResponse(str(p), media_type="application/javascript")

    return router
