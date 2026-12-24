"""
Central Multi-Currency, Market & Regional Pricing Engine (Session 7).
Strictly decouples Language, Country/Market, and Currency.
Fetches live rates from open.er-api.com with SQLite history & graceful offline fallback.
"""
from __future__ import annotations

import json
import sqlite3
import time
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

FX_API_URL = "https://open.er-api.com/v6/latest/USD"
USER_AGENT = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"

SUPPORTED_LANGUAGES = [
    {"code": "fa", "native": "فارسی", "name": "Persian", "dir": "rtl"},
    {"code": "en", "native": "English", "name": "English", "dir": "ltr"},
    {"code": "de", "native": "Deutsch", "name": "German", "dir": "ltr"},
    {"code": "fr", "native": "Français", "name": "French", "dir": "ltr"},
    {"code": "ar", "native": "العربية", "name": "Arabic", "dir": "rtl"},
    {"code": "tr", "native": "Türkçe", "name": "Turkish", "dir": "ltr"},
]

MARKETS: Dict[str, Dict[str, Any]] = {
    "DE": {"code": "DE", "name": "Germany", "name_fa": "آلمان", "suggested_lang": "de", "default_currency": "EUR", "tax_rate": 0.19, "shipping_usd": 9.50, "free_shipping_usd": 180.0},
    "US": {"code": "US", "name": "United States", "name_fa": "ایالات متحده", "suggested_lang": "en", "default_currency": "USD", "tax_rate": 0.08, "shipping_usd": 7.00, "free_shipping_usd": 150.0},
    "GB": {"code": "GB", "name": "United Kingdom", "name_fa": "بریتانیا", "suggested_lang": "en", "default_currency": "GBP", "tax_rate": 0.20, "shipping_usd": 8.50, "free_shipping_usd": 160.0},
    "FR": {"code": "FR", "name": "France", "name_fa": "فرانسه", "suggested_lang": "fr", "default_currency": "EUR", "tax_rate": 0.20, "shipping_usd": 9.50, "free_shipping_usd": 180.0},
    "TR": {"code": "TR", "name": "Turkey", "name_fa": "ترکیه", "suggested_lang": "tr", "default_currency": "TRY", "tax_rate": 0.20, "shipping_usd": 6.00, "free_shipping_usd": 120.0},
    "SA": {"code": "SA", "name": "Saudi Arabia", "name_fa": "عربستان سعودی", "suggested_lang": "ar", "default_currency": "SAR", "tax_rate": 0.15, "shipping_usd": 8.00, "free_shipping_usd": 150.0},
    "AE": {"code": "AE", "name": "United Arab Emirates", "name_fa": "امارات متحده عربی", "suggested_lang": "ar", "default_currency": "AED", "tax_rate": 0.05, "shipping_usd": 7.50, "free_shipping_usd": 150.0},
    "IR": {"code": "IR", "name": "Iran", "name_fa": "ایران", "suggested_lang": "fa", "default_currency": "IRR", "tax_rate": 0.09, "shipping_usd": 4.00, "free_shipping_usd": 80.0},
}

CURRENCIES: Dict[str, Dict[str, Any]] = {
    "USD": {"code": "USD", "symbol": "$", "decimals": 2, "name": "US Dollar", "name_fa": "دلار آمریکا"},
    "EUR": {"code": "EUR", "symbol": "€", "decimals": 2, "name": "Euro", "name_fa": "یورو"},
    "GBP": {"code": "GBP", "symbol": "£", "decimals": 2, "name": "British Pound", "name_fa": "پوند بریتانیا"},
    "TRY": {"code": "TRY", "symbol": "₺", "decimals": 2, "name": "Turkish Lira", "name_fa": "لیر ترکیه"},
    "SAR": {"code": "SAR", "symbol": "﷼", "decimals": 2, "name": "Saudi Riyal", "name_fa": "ریال عربستان"},
    "AED": {"code": "AED", "symbol": "د.إ", "decimals": 2, "name": "UAE Dirham", "name_fa": "درهم امارات"},
    "IRR": {"code": "IRR", "symbol": "ریال", "decimals": 0, "name": "Iranian Rial", "name_fa": "ریال ایران"},
}

_MEMORY_CACHE: Dict[str, Any] = {"fetched_mono": 0.0, "snapshot": None}
_CACHE_TTL_SEC = 900.0


def ensure_commerce_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS exchange_rate_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            base_currency TEXT NOT NULL DEFAULT 'USD',
            rates_json TEXT NOT NULL,
            source TEXT NOT NULL,
            fetched_at TEXT NOT NULL,
            is_fallback INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS regional_prices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            country_code TEXT NOT NULL,
            currency_code TEXT NOT NULL,
            override_price REAL NOT NULL,
            tax_rate_override REAL,
            shipping_override REAL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            UNIQUE(product_id, country_code, currency_code)
        );
        CREATE INDEX IF NOT EXISTS idx_reg_price_lookup ON regional_prices(product_id, country_code, currency_code);
        CREATE TABLE IF NOT EXISTS import_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            site_name TEXT NOT NULL,
            total_products INTEGER NOT NULL,
            total_categories INTEGER NOT NULL,
            fa_translated INTEGER NOT NULL,
            duplicate_skus_blocked INTEGER NOT NULL DEFAULT 0,
            validation_errors INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        """
    )
    # Add Session 7 order metadata columns safely if missing
    existing_cols = {r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
    order_additions = [
        ("country_code", "TEXT DEFAULT 'US'"),
        ("language_code", "TEXT DEFAULT 'en'"),
        ("currency_code", "TEXT DEFAULT 'USD'"),
        ("exchange_rate_used", "REAL DEFAULT 1.0"),
        ("exchange_rate_timestamp", "TEXT DEFAULT ''"),
        ("base_subtotal_usd", "REAL DEFAULT 0.0"),
        ("final_total_local", "REAL DEFAULT 0.0"),
        ("shipping_local", "REAL DEFAULT 0.0"),
        ("tax_local", "REAL DEFAULT 0.0"),
        ("discount_local", "REAL DEFAULT 0.0"),
        ("is_guest", "INTEGER DEFAULT 1"),
    ]
    for col, col_def in order_additions:
        if col not in existing_cols:
            conn.execute(f"ALTER TABLE orders ADD COLUMN {col} {col_def}")
    conn.commit()


def fetch_live_rates_from_api(timeout: float = 6.0) -> Optional[Dict[str, Any]]:
    try:
        req = urllib.request.Request(FX_API_URL, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        if payload.get("result") != "success" or "rates" not in payload:
            return None
        raw = payload["rates"]
        filtered = {code: float(raw[code]) for code in CURRENCIES if code in raw}
        filtered["USD"] = 1.0
        return {
            "base_currency": "USD",
            "rates": filtered,
            "source": "open.er-api.com (Live ExchangeRate-API)",
            "fetched_at": payload.get("time_last_update_utc") or datetime.now(timezone.utc).isoformat(),
            "is_fallback": False,
        }
    except Exception:
        return None


def get_exchange_rates(conn: sqlite3.Connection, force_refresh: bool = False, simulate_offline: bool = False) -> Dict[str, Any]:
    ensure_commerce_tables(conn)
    now_mono = time.monotonic()

    if not force_refresh and not simulate_offline and _MEMORY_CACHE["snapshot"] and (now_mono - _MEMORY_CACHE["fetched_mono"]) < _CACHE_TTL_SEC:
        return _MEMORY_CACHE["snapshot"]

    live = None if simulate_offline else fetch_live_rates_from_api()
    if live:
        conn.execute(
            "INSERT INTO exchange_rate_history (base_currency, rates_json, source, fetched_at, is_fallback) VALUES (?, ?, ?, ?, 0)",
            (live["base_currency"], json.dumps(live["rates"]), live["source"], live["fetched_at"]),
        )
        conn.commit()
        _MEMORY_CACHE["snapshot"] = live
        _MEMORY_CACHE["fetched_mono"] = now_mono
        return live

    # Graceful fallback to latest verified DB rate snapshot (never random/fabricated!)
    row = conn.execute(
        "SELECT base_currency, rates_json, source, fetched_at FROM exchange_rate_history ORDER BY id DESC LIMIT 1"
    ).fetchone()
    if row:
        snap = {
            "base_currency": row[0],
            "rates": json.loads(row[1]),
            "source": f"{row[2]} (Cached Fallback)",
            "fetched_at": row[3],
            "is_fallback": True,
        }
        return snap

    raise RuntimeError("No live or cached exchange rates available in database.")


def round_currency(amount: float, currency_code: str) -> float:
    code = currency_code.upper()
    if code == "IRR":
        return float(round(amount / 1000.0) * 1000)
    return round(float(amount), 2)


def convert_amount(amount: float, from_currency: str, to_currency: str, rates: Dict[str, float]) -> Tuple[float, float]:
    """Converts amount from any supported currency to any other via USD base. Returns (converted, effective_rate)."""
    fc = from_currency.upper()
    tc = to_currency.upper()
    if fc not in rates or tc not in rates:
        raise ValueError(f"Unsupported currency pair: {fc} -> {tc}")
    if fc == tc:
        return round_currency(amount, tc), 1.0
    usd_val = float(amount) / float(rates[fc])
    effective_rate = float(rates[tc]) / float(rates[fc])
    converted = round_currency(usd_val * float(rates[tc]), tc)
    return converted, round(effective_rate, 6)


def get_regional_price_override(conn: sqlite3.Connection, product_id: int, country_code: str, currency_code: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(
        "SELECT override_price, tax_rate_override, shipping_override FROM regional_prices WHERE product_id=? AND country_code=? AND currency_code=?",
        (product_id, country_code.upper(), currency_code.upper()),
    ).fetchone()
    if not row:
        return None
    return {"override_price": float(row[0]), "tax_rate_override": row[1], "shipping_override": row[2]}


def price_in_market(
    conn: sqlite3.Connection,
    product_id: int,
    base_usd_price: float,
    country_code: str,
    currency_code: str,
    rates: Dict[str, float],
) -> Dict[str, Any]:
    cc = country_code.upper() if country_code and country_code.upper() in MARKETS else "US"
    cur = currency_code.upper() if currency_code and currency_code.upper() in CURRENCIES else MARKETS[cc]["default_currency"]
    override = get_regional_price_override(conn, product_id, cc, cur)
    if override:
        return {
            "amount": round_currency(override["override_price"], cur),
            "currency": cur,
            "country": cc,
            "is_regional_override": True,
            "exchange_rate": float(rates.get(cur, 1.0)),
        }
    converted, rate = convert_amount(base_usd_price, "USD", cur, rates)
    return {
        "amount": converted,
        "currency": cur,
        "country": cc,
        "is_regional_override": False,
        "exchange_rate": rate,
    }


def format_price(amount: float, currency_code: str, lang_code: str = "en") -> str:
    code = currency_code.upper()
    meta = CURRENCIES.get(code, CURRENCIES["USD"])
    sym = meta["symbol"]
    dec = meta["decimals"]
    if dec == 0:
        num = f"{int(round(amount)):,}"
    else:
        num = f"{float(amount):,.2f}"
    if lang_code == "de":
        num = num.replace(",", "_").replace(".", ",").replace("_", ".")
        return f"{num} {sym} {code}"
    if lang_code == "fr":
        num = num.replace(",", " ").replace(".", ",")
        return f"{num} {sym} {code}"
    if lang_code == "fa":
        fa_num = num.translate(str.maketrans("0123456789,", "۰۱۲۳۴۵۶۷۸۹٬"))
        return f"{fa_num} {sym} ({code})"
    return f"{sym}{num} {code}"
