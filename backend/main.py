"""
AURELIA GOLD — Independent Ultra-Luxury Gold & Jewelry FastAPI Backend (Port 3003)
Features dynamic transparent gold pricing engine, rate history, stale-rate guard,
custom jewelry request with secure image upload, boutique appointments, insured checkout, SEO & Admin RBAC.
"""

import json
import os
import secrets
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BASE_DIR.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from backend.pricing_engine import compute_jewelry_price
from database.db import get_connection, init_db
from shared.utilities.core_security import (
    SlidingWindowRateLimiter,
    create_token,
    decode_token,
    extract_token,
    hash_password,
    require_admin,
    require_user,
    sanitize_text,
    set_auth_cookie,
    verify_password,
)

init_db()
UPLOAD_DIR = BASE_DIR / "public" / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="AURELIA GOLD API", version="1.0.0")

@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response
rate_limiter = SlidingWindowRateLimiter(max_requests=120, window_seconds=60)

app.mount("/images", StaticFiles(directory=str(BASE_DIR / "public" / "images")), name="images")
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "frontend")), name="static")


def get_latest_gold_rate(conn) -> dict:
    row = conn.execute("SELECT * FROM gold_rate_history ORDER BY id DESC LIMIT 1").fetchone()
    if not row:
        return {
            "rate_24k_per_gram": 88.0,
            "currency": "USD",
            "source": "FALLBACK_DEFAULT",
            "api_online": 0,
            "seller_margin_percent": 7.0,
            "tax_percent": 9.0,
            "stale_after_minutes": 60,
            "updated_at": "",
        }
    return dict(row)


def enrich_product(row, rate_cfg: dict) -> dict:
    p = dict(row)
    pricing = compute_jewelry_price(
        weight_grams=float(p["weight_grams"]),
        karat=int(p["karat"]),
        ref_rate_24k_per_gram=float(rate_cfg["rate_24k_per_gram"]),
        making_charge_type=p["making_charge_type"],
        making_charge_value=float(p["making_charge_value"]),
        stone_cost=float(p["stone_cost"]),
        seller_margin_percent=float(rate_cfg["seller_margin_percent"]),
        tax_percent=float(rate_cfg["tax_percent"]),
        discount_percent=float(p["discount_percent"]),
        manual_price_override=p["manual_price_override"],
        rate_updated_at=rate_cfg["updated_at"],
        rate_source=rate_cfg["source"],
        stale_after_minutes=int(rate_cfg["stale_after_minutes"]),
        api_online=bool(rate_cfg["api_online"]),
    )
    p["pricing"] = pricing
    p["final_price"] = pricing["breakdown"]["final_price"]
    return p


class RegisterIn(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=180)
    password: str = Field(..., min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: str
    password: str


class GoldOrderItemIn(BaseModel):
    product_id: int
    quantity: int = Field(..., ge=1, le=10)


class GoldOrderIn(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=120)
    customer_email: str = Field(..., min_length=5, max_length=180)
    shipping_address: str = Field(..., min_length=5, max_length=300)
    gift_packaging: bool = True
    gift_message: str = Field("", max_length=300)
    items: List[GoldOrderItemIn] = Field(..., min_length=1)


class AppointmentIn(BaseModel):
    client_name: str = Field(..., min_length=2, max_length=120)
    client_email: str = Field(..., min_length=5, max_length=180)
    boutique_location: str = Field("Place Vendôme, Paris", max_length=120)
    appointment_type: str = Field(..., pattern="^(IN_BOUTIQUE|VIRTUAL_CONCIERGE)$")
    appointment_date: str = Field(..., min_length=8, max_length=20)
    appointment_time: str = Field(..., min_length=4, max_length=10)
    notes: str = Field("", max_length=500)


class AdminGoldRateIn(BaseModel):
    rate_24k_per_gram: float = Field(..., gt=10.0, lt=10000.0)
    currency: str = Field("USD", max_length=8)
    source: str = Field("MANUAL_ADMIN", max_length=40)
    api_online: bool = False
    seller_margin_percent: float = Field(7.0, ge=0.0, le=50.0)
    tax_percent: float = Field(9.0, ge=0.0, le=35.0)
    jurisdiction: str = Field("Configurable Reference", max_length=80)


class AdminManualOverrideIn(BaseModel):
    manual_price_override: Optional[float] = Field(None, ge=0)


# ---------------- Auth ----------------

@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterIn, request: Request, response: Response):
    rate_limiter.check(request.client.host if request.client else "local")
    email = payload.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=422, detail="Valid email required.")
    conn = get_connection()
    try:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email already registered.")
        cur = conn.execute(
            "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'CUSTOMER')",
            (sanitize_text(payload.full_name, 120), email, hash_password(payload.password)),
        )
        conn.commit()
        token = create_token({"sub": cur.lastrowid, "email": email, "role": "CUSTOMER", "name": sanitize_text(payload.full_name, 120)})
        set_auth_cookie(response, token, "aurelia_session")
        return {"user": {"id": cur.lastrowid, "full_name": sanitize_text(payload.full_name, 120), "email": email, "role": "CUSTOMER"}, "token": token}
    finally:
        conn.close()


@app.post("/api/auth/login")
def login(payload: LoginIn, request: Request, response: Response):
    rate_limiter.check(request.client.host if request.client else "local")
    conn = get_connection()
    try:
        u = conn.execute("SELECT * FROM users WHERE email = ?", (payload.email.strip().lower(),)).fetchone()
        if not u or not verify_password(payload.password, u["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid credentials.")
        token = create_token({"sub": u["id"], "email": u["email"], "role": u["role"], "name": u["full_name"]})
        set_auth_cookie(response, token, "aurelia_session")
        return {"user": {"id": u["id"], "full_name": u["full_name"], "email": u["email"], "role": u["role"]}, "token": token}
    finally:
        conn.close()


@app.post("/api/auth/logout")
def logout(response: Response):
    response.delete_cookie("aurelia_session", path="/")
    return {"status": "logged_out"}



@app.get("/api/auth/session")
def get_session(request: Request):
    try:
        user = require_user(request, "aurelia_session")
        return {"authenticated": True, "user": user}
    except HTTPException:
        return {"authenticated": False, "user": None}

@app.get("/api/auth/me")
def me(request: Request):
    return {"user": require_user(request, "aurelia_session")}


# ---------------- Gold Reference Rate & History ----------------

@app.get("/api/gold-rate")
def current_gold_rate():
    conn = get_connection()
    try:
        latest = get_latest_gold_rate(conn)
        history = [dict(r) for r in conn.execute("SELECT * FROM gold_rate_history ORDER BY id DESC LIMIT 15").fetchall()]
        sample = compute_jewelry_price(
            weight_grams=1.0, karat=24, ref_rate_24k_per_gram=float(latest["rate_24k_per_gram"]),
            making_charge_type="FIXED_PER_GRAM", making_charge_value=0, stone_cost=0,
            seller_margin_percent=0, tax_percent=0, rate_updated_at=latest["updated_at"],
            rate_source=latest["source"], stale_after_minutes=int(latest["stale_after_minutes"]),
            api_online=bool(latest["api_online"]),
        )
        return {
            "current": latest,
            "is_stale": sample["is_rate_stale"],
            "rate_notice": sample["rate_notice"],
            "karat_rates_per_gram": {
                "24K": round(float(latest["rate_24k_per_gram"]) * 0.999, 2),
                "22K": round(float(latest["rate_24k_per_gram"]) * 0.9167, 2),
                "18K": round(float(latest["rate_24k_per_gram"]) * 0.750, 2),
                "14K": round(float(latest["rate_24k_per_gram"]) * 0.5833, 2),
            },
            "history": history,
        }
    finally:
        conn.close()


# ---------------- Catalog & Technical Gold Filters ----------------

@app.get("/api/collections")
def list_collections():
    conn = get_connection()
    try:
        return {"collections": [dict(r) for r in conn.execute("SELECT * FROM collections ORDER BY id").fetchall()]}
    finally:
        conn.close()


@app.get("/api/products")
def list_products(
    collection: Optional[str] = None,
    karat: Optional[int] = None,
    gold_type: Optional[str] = None,
    gemstone: Optional[str] = None,
    min_weight: Optional[float] = None,
    max_weight: Optional[float] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    gift_only: Optional[bool] = None,
    q: Optional[str] = None,
    sort: str = Query(default="featured"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=24, ge=1, le=200),
):
    conn = get_connection()
    try:
        rate_cfg = get_latest_gold_rate(conn)
        where_sql = """
            FROM products p JOIN collections c ON c.id = p.collection_id
            WHERE p.is_active = 1
        """
        params = []
        if collection and collection != "all":
            where_sql += " AND c.slug = ?"
            params.append(collection)
        if karat:
            where_sql += " AND p.karat = ?"
            params.append(karat)
        if gold_type and gold_type != "all":
            where_sql += " AND p.gold_type = ?"
            params.append(gold_type)
        if gemstone and gemstone != "all":
            where_sql += " AND LOWER(p.gemstone) = ?"
            params.append(gemstone.lower())
        if min_weight is not None:
            where_sql += " AND p.weight_grams >= ?"
            params.append(min_weight)
        if max_weight is not None:
            where_sql += " AND p.weight_grams <= ?"
            params.append(max_weight)
        if gift_only:
            where_sql += " AND p.is_gift = 1"
        if q:
            like = f"%{q.strip()}%"
            where_sql += " AND (p.name LIKE ? OR p.name_fa LIKE ? OR p.description LIKE ? OR p.description_fa LIKE ? OR p.gemstone LIKE ? OR p.certificate_code LIKE ? OR p.sku LIKE ?)"
            params.extend([like, like, like, like, like, like, like])

        offset = (page - 1) * limit
        if min_price is None and max_price is None and sort in ("featured", "weight_desc"):
            total = conn.execute("SELECT COUNT(*) " + where_sql, params).fetchone()[0]
            order_sql = "p.weight_grams DESC, p.id ASC" if sort == "weight_desc" else "p.id <= 12 DESC, p.is_featured DESC, p.id ASC"
            rows = conn.execute(
                f"SELECT p.*, c.name AS collection_name, c.slug AS collection_slug {where_sql} ORDER BY {order_sql} LIMIT ? OFFSET ?",
                params + [limit, offset],
            ).fetchall()
            page_items = [enrich_product(r, rate_cfg) for r in rows]
        else:
            rows = conn.execute(f"SELECT p.*, c.name AS collection_name, c.slug AS collection_slug {where_sql}", params).fetchall()
            enriched = [enrich_product(r, rate_cfg) for r in rows]
            if min_price is not None:
                enriched = [p for p in enriched if p["final_price"] >= min_price]
            if max_price is not None:
                enriched = [p for p in enriched if p["final_price"] <= max_price]
            if sort == "price_asc":
                enriched.sort(key=lambda x: x["final_price"])
            elif sort == "price_desc":
                enriched.sort(key=lambda x: x["final_price"], reverse=True)
            elif sort == "weight_desc":
                enriched.sort(key=lambda x: x["weight_grams"], reverse=True)
            else:
                enriched.sort(key=lambda x: (0 if x["id"] <= 12 else 1, -x["is_featured"], x["id"]))
            total = len(enriched)
            page_items = enriched[offset:offset + limit]

        total_pages = max(1, (total + limit - 1) // limit)
        return {
            "products": page_items,
            "total": total,
            "page": page,
            "limit": limit,
            "total_pages": total_pages,
            "rate_snapshot": rate_cfg,
        }
    finally:
        conn.close()


@app.get("/api/products/{slug}")
def get_product(slug: str):
    conn = get_connection()
    try:
        rate_cfg = get_latest_gold_rate(conn)
        row = conn.execute(
            "SELECT p.*, c.name AS collection_name, c.slug AS collection_slug FROM products p JOIN collections c ON c.id = p.collection_id WHERE p.slug = ? AND p.is_active = 1",
            (slug,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Jewelry piece not found.")
        return {"product": enrich_product(row, rate_cfg)}
    finally:
        conn.close()


# ---------------- Orders, Bespoke Requests & Appointments ----------------

@app.post("/api/orders", status_code=201)
def create_order(payload: GoldOrderIn, request: Request):
    rate_limiter.check(request.client.host if request.client else "local")
    if "@" not in payload.customer_email:
        raise HTTPException(status_code=422, detail="Valid email required.")
    token = extract_token(request, "aurelia_session")
    u = decode_token(token) if token else None

    conn = get_connection()
    try:
        conn.execute("BEGIN IMMEDIATE")
        rate_cfg = get_latest_gold_rate(conn)
        subtotal = 0.0
        tax_total = 0.0
        total_amount = 0.0
        resolved = []

        for item in payload.items:
            row = conn.execute("SELECT * FROM products WHERE id = ? AND is_active = 1", (item.product_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail=f"Piece ID {item.product_id} not found.")
            if row["stock"] < item.quantity:
                raise HTTPException(status_code=409, detail=f"Insufficient vault stock for {row['name']}. Available: {row['stock']}.")
            p = enrich_product(row, rate_cfg)
            bd = p["pricing"]["breakdown"]
            unit_price = bd["final_price"]
            line_total = round(unit_price * item.quantity, 2)
            subtotal = round(subtotal + (unit_price - bd["tax_amount"]) * item.quantity, 2)
            tax_total = round(tax_total + bd["tax_amount"] * item.quantity, 2)
            total_amount = round(total_amount + line_total, 2)
            resolved.append((row, item.quantity, unit_price, line_total, p["pricing"]))

        order_number = f"AG-2026-{secrets.randbelow(9000) + 1000}"
        tracking_code = f"BRINKS-{secrets.token_hex(3).upper()}"
        cur = conn.execute(
            """INSERT INTO orders
            (order_number, user_id, customer_name, customer_email, shipping_address, gift_packaging, gift_message,
             gold_rate_snapshot, subtotal, tax_total, total_amount, status, tracking_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?)""",
            (
                order_number, u.get("sub") if u else None, sanitize_text(payload.customer_name, 120),
                payload.customer_email.strip().lower(), sanitize_text(payload.shipping_address, 300),
                1 if payload.gift_packaging else 0, sanitize_text(payload.gift_message, 300),
                float(rate_cfg["rate_24k_per_gram"]), subtotal, tax_total, total_amount, tracking_code,
            ),
        )
        oid = cur.lastrowid
        for row, qty, unit_price, line_total, pricing in resolved:
            conn.execute(
                """INSERT INTO order_items (order_id, product_id, product_name, weight_grams, karat, quantity, unit_price, line_total, breakdown_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (oid, row["id"], row["name"], row["weight_grams"], row["karat"], qty, unit_price, line_total, json.dumps(pricing)),
            )
            conn.execute("UPDATE products SET stock = stock - ? WHERE id = ?", (qty, row["id"]))
        conn.commit()
        return {
            "order": {
                "id": oid, "order_number": order_number, "tracking_code": tracking_code,
                "gold_rate_snapshot": float(rate_cfg["rate_24k_per_gram"]),
                "subtotal": subtotal, "tax_total": tax_total, "total_amount": total_amount, "status": "CONFIRMED",
            }
        }
    except HTTPException:
        conn.rollback()
        raise
    finally:
        conn.close()


@app.get("/api/orders/track/{order_number}")
def track_order(order_number: str):
    conn = get_connection()
    try:
        o = conn.execute("SELECT * FROM orders WHERE UPPER(order_number) = ?", (order_number.strip().upper(),)).fetchone()
        if not o:
            raise HTTPException(status_code=404, detail="Order not found.")
        return {"order": dict(o)}
    finally:
        conn.close()


@app.post("/api/custom-requests", status_code=201)
async def create_custom_request(
    client_name: str = Form(...),
    client_email: str = Form(...),
    jewelry_type: str = Form(...),
    preferred_karat: int = Form(18),
    gold_type: str = Form("Yellow Gold"),
    target_budget: str = Form(""),
    description: str = Form(...),
    reference_image: Optional[UploadFile] = File(None),
):
    if "@" not in client_email or len(description.strip()) < 10:
        raise HTTPException(status_code=422, detail="Valid email and detailed bespoke description (10+ chars) required.")
    saved_path = ""
    if reference_image and reference_image.filename:
        ext = Path(reference_image.filename).suffix.lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp", ".pdf"):
            raise HTTPException(status_code=422, detail="Only JPG, PNG, WEBP, or PDF reference files are permitted.")
        content = await reference_image.read()
        if len(content) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Reference file exceeds 5MB limit.")
        fname = f"bespoke_{secrets.token_hex(6)}{ext}"
        with open(UPLOAD_DIR / fname, "wb") as f:
            f.write(content)
        saved_path = f"/uploads/{fname}"

    ref_code = f"BSP-{secrets.randbelow(9000) + 1000}"
    conn = get_connection()
    try:
        cur = conn.execute(
            """INSERT INTO custom_requests
            (reference_code, client_name, client_email, jewelry_type, preferred_karat, gold_type, target_budget, description, reference_image_path)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                ref_code, sanitize_text(client_name, 120), client_email.strip().lower(),
                sanitize_text(jewelry_type, 80), preferred_karat, sanitize_text(gold_type, 40),
                sanitize_text(target_budget, 60), sanitize_text(description, 1500), saved_path,
            ),
        )
        conn.commit()
        return {"request_id": cur.lastrowid, "reference_code": ref_code, "image_saved": bool(saved_path), "status": "UNDER_REVIEW"}
    finally:
        conn.close()


@app.post("/api/appointments", status_code=201)
def create_appointment(payload: AppointmentIn):
    if "@" not in payload.client_email:
        raise HTTPException(status_code=422, detail="Valid email required.")
    code = f"APT-{secrets.randbelow(9000) + 1000}"
    conn = get_connection()
    try:
        cur = conn.execute(
            """INSERT INTO appointments (booking_code, client_name, client_email, boutique_location, appointment_type, appointment_date, appointment_time, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                code, sanitize_text(payload.client_name, 120), payload.client_email.strip().lower(),
                sanitize_text(payload.boutique_location, 120), payload.appointment_type,
                sanitize_text(payload.appointment_date, 20), sanitize_text(payload.appointment_time, 10),
                sanitize_text(payload.notes, 500),
            ),
        )
        conn.commit()
        return {"appointment_id": cur.lastrowid, "booking_code": code, "status": "CONFIRMED"}
    finally:
        conn.close()


# ---------------- Admin Gold Rate & Maison Console ----------------

@app.get("/api/admin/dashboard")
def admin_dashboard(request: Request):
    require_admin(request, "aurelia_session")
    conn = get_connection()
    try:
        rev = conn.execute("SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status != 'CANCELLED'").fetchone()[0]
        orders = [dict(r) for r in conn.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 15").fetchall()]
        customs = [dict(r) for r in conn.execute("SELECT * FROM custom_requests ORDER BY id DESC LIMIT 15").fetchall()]
        appts = [dict(r) for r in conn.execute("SELECT * FROM appointments ORDER BY id DESC LIMIT 15").fetchall()]
        rates = [dict(r) for r in conn.execute("SELECT * FROM gold_rate_history ORDER BY id DESC LIMIT 10").fetchall()]
        return {
            "kpis": {"total_revenue": round(float(rev), 2), "total_orders": len(orders), "bespoke_inquiries": len(customs), "appointments": len(appts)},
            "recent_orders": orders,
            "custom_requests": customs,
            "appointments": appts,
            "rate_history": rates,
        }
    finally:
        conn.close()


@app.post("/api/admin/gold-rate", status_code=201)
def admin_update_gold_rate(payload: AdminGoldRateIn, request: Request):
    admin = require_admin(request, "aurelia_session")
    now_iso = datetime.now(timezone.utc).isoformat()
    conn = get_connection()
    try:
        cur = conn.execute(
            """INSERT INTO gold_rate_history
            (rate_24k_per_gram, currency, source, api_online, seller_margin_percent, tax_percent, jurisdiction, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                payload.rate_24k_per_gram, sanitize_text(payload.currency, 8), sanitize_text(payload.source, 40),
                1 if payload.api_online else 0, payload.seller_margin_percent, payload.tax_percent,
                sanitize_text(payload.jurisdiction, 80), admin["email"], now_iso,
            ),
        )
        conn.execute(
            "INSERT INTO audit_logs (actor_email, action, entity, details) VALUES (?, 'UPDATE_GOLD_RATE', 'GOLD_RATE', ?)",
            (admin["email"], f"24K rate -> {payload.rate_24k_per_gram} {payload.currency}/g"),
        )
        conn.commit()
        return {"rate_id": cur.lastrowid, "rate_24k_per_gram": payload.rate_24k_per_gram, "updated_at": now_iso}
    finally:
        conn.close()


@app.patch("/api/admin/products/{product_id}/manual-price")
def admin_manual_price_override(product_id: int, payload: AdminManualOverrideIn, request: Request):
    admin = require_admin(request, "aurelia_session")
    conn = get_connection()
    try:
        if not conn.execute("SELECT 1 FROM products WHERE id = ?", (product_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Product not found.")
        conn.execute("UPDATE products SET manual_price_override = ? WHERE id = ?", (payload.manual_price_override, product_id))
        conn.execute("INSERT INTO audit_logs (actor_email, action, entity, details) VALUES (?, 'MANUAL_PRICE', 'PRODUCT', ?)", (admin["email"], f"Product #{product_id} -> {payload.manual_price_override}"))
        conn.commit()
        return {"status": "updated", "product_id": product_id, "manual_price_override": payload.manual_price_override}
    finally:
        conn.close()


# ---------------- SEO & Frontend ----------------

@app.get("/robots.txt", response_class=PlainTextResponse)
def robots():
    return "User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: http://localhost:3003/sitemap.xml\n"


@app.get("/sitemap.xml", response_class=Response)
def sitemap():
    return Response(
        content='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>http://localhost:3003/</loc></url></urlset>',
        media_type="application/xml",
    )


@app.get("/i18n_boost.css")
def serve_i18n_css():
    return FileResponse(str(BASE_DIR / "frontend" / "i18n_boost.css"), media_type="text/css")


@app.get("/i18n_boost.js")
def serve_i18n_js():
    return FileResponse(str(BASE_DIR / "frontend" / "i18n_boost.js"), media_type="application/javascript")


@app.get("/health")
def health():
    return {"status": "ok", "service": "aurelia-gold", "port": 3003}


@app.get("/", response_class=HTMLResponse)
def serve_home():
    return FileResponse(str(BASE_DIR / "frontend" / "index.html"))

def _s7_jewelry_price_lookup(conn, product_id, variant_id):
    rate_cfg = get_latest_gold_rate(conn)
    row = conn.execute("SELECT p.*, c.name AS collection_name, c.slug AS collection_slug FROM products p JOIN collections c ON c.id=p.collection_id WHERE p.id=? AND p.is_active=1", (product_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Product {product_id} not found.")
    enr = enrich_product(row, rate_cfg)
    return enr["name"], float(enr["final_price"]), int(row["stock"])

import sys as _s7_sys
for _s7_shared_cand in (Path(__file__).resolve().parents[1] / "shared", Path(__file__).resolve().parents[2] / "shared"):
    if _s7_shared_cand.exists() and str(_s7_shared_cand) not in _s7_sys.path:
        _s7_sys.path.insert(0, str(_s7_shared_cand))
from utilities.global_commerce_routes import create_global_commerce_router as _create_gc_router
app.include_router(_create_gc_router("jewelry", get_connection, require_admin, _s7_jewelry_price_lookup))
