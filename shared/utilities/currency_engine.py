"""
Centralized Multi-Country & Multi-Currency Pricing Engine (Session 7 + Session 8 Toman Fix).
- Completely decouples Language (fa/en/de/fr/ar/tr) from Country/Market and Currency.
- Supports 8 markets (DE, US, GB, FR, TR, SA, AE, IR) and 7 currencies (USD, EUR, GBP, TRY, SAR, AED, IRR).
- CRITICAL IRAN / TOMAN RULE:
  * Storage currency in DB & FX feed is IRR (Iranian Rial).
  * 1 Toman = 10 IRR (Rials).
  * Display for Iran/IRR is ALWAYS in Toman (e.g., '۱٬۲۵۰٬۰۰۰ تومان' in Persian, '1,250,000 Toman' in English)
    computed as round(irr_amount / 10) — zero 10x error.
- Fetches live exchange rates from open.er-api.com with SQLite persistence & honest fallback disclosure.
"""
from __future__ import annotations

import json
import sqlite3
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple

LIVE_FX_URL = "https://open.er-api.com/v6/latest/USD"
USER_AGENT = "Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)"


SUPPORTED_LANGUAGES = [
    {"code": "fa", "name": "Persian", "native_name": "فارسی", "dir": "rtl"},
    {"code": "en", "name": "English", "native_name": "English", "dir": "ltr"},
    {"code": "de", "name": "German", "native_name": "Deutsch", "dir": "ltr"},
    {"code": "fr", "name": "French", "native_name": "Français", "dir": "ltr"},
    {"code": "ar", "name": "Arabic", "native_name": "العربية", "dir": "rtl"},
    {"code": "tr", "name": "Turkish", "native_name": "Türkçe", "dir": "ltr"},
]

MARKETS: Dict[str, Dict[str, Any]] = {
    "IR": {
        "country_code": "IR",
        "name": "Iran",
        "name_fa": "ایران",
        "default_currency": "IRR",
        "display_unit": "TOMAN",
        "tax_rate": 0.09,
        "shipping_usd": 6.0,
        "free_shipping_usd": 80.0,
    },
    "DE": {
        "country_code": "DE",
        "name": "Germany",
        "name_fa": "آلمان",
        "default_currency": "EUR",
        "display_unit": "EUR",
        "tax_rate": 0.19,
        "shipping_usd": 12.0,
        "free_shipping_usd": 150.0,
    },
    "US": {
        "country_code": "US",
        "name": "United States",
        "name_fa": "ایالات متحده",
        "default_currency": "USD",
        "display_unit": "USD",
        "tax_rate": 0.08,
        "shipping_usd": 9.0,
        "free_shipping_usd": 120.0,
    },
    "GB": {
        "country_code": "GB",
        "name": "United Kingdom",
        "name_fa": "بریتانیا",
        "default_currency": "GBP",
        "display_unit": "GBP",
        "tax_rate": 0.20,
        "shipping_usd": 12.0,
        "free_shipping_usd": 150.0,
    },
    "FR": {
        "country_code": "FR",
        "name": "France",
        "name_fa": "فرانسه",
        "default_currency": "EUR",
        "display_unit": "EUR",
        "tax_rate": 0.20,
        "shipping_usd": 12.0,
        "free_shipping_usd": 150.0,
    },
    "TR": {
        "country_code": "TR",
        "name": "Turkey",
        "name_fa": "ترکیه",
        "default_currency": "TRY",
        "display_unit": "TRY",
        "tax_rate": 0.20,
        "shipping_usd": 10.0,
        "free_shipping_usd": 130.0,
    },
    "SA": {
        "country_code": "SA",
        "name": "Saudi Arabia",
        "name_fa": "عربستان سعودی",
        "default_currency": "SAR",
        "display_unit": "SAR",
        "tax_rate": 0.15,
        "shipping_usd": 14.0,
        "free_shipping_usd": 160.0,
    },
    "AE": {
        "country_code": "AE",
        "name": "United Arab Emirates",
        "name_fa": "امارات متحده عربی",
        "default_currency": "AED",
        "display_unit": "AED",
        "tax_rate": 0.05,
        "shipping_usd": 12.0,
        "free_shipping_usd": 150.0,
    },
}

CURRENCIES: Dict[str, Dict[str, Any]] = {
    "USD": {"code": "USD", "symbol": "$", "name": "US Dollar", "name_fa": "دلار آمریکا", "decimals": 2, "display_divisor": 1},
    "EUR": {"code": "EUR", "symbol": "€", "name": "Euro", "name_fa": "یورو", "decimals": 2, "display_divisor": 1},
    "GBP": {"code": "GBP", "symbol": "£", "name": "British Pound", "name_fa": "پوند بریتانیا", "decimals": 2, "display_divisor": 1},
    "TRY": {"code": "TRY", "symbol": "₺", "name": "Turkish Lira", "name_fa": "لیر ترکیه", "decimals": 2, "display_divisor": 1},
    "SAR": {"code": "SAR", "symbol": "﷼", "name": "Saudi Riyal", "name_fa": "ریال عربستان", "decimals": 2, "display_divisor": 1},
    "AED": {"code": "AED", "symbol": "د.إ", "name": "UAE Dirham", "name_fa": "درهم امارات", "decimals": 2, "display_divisor": 1},
    "IRR": {"code": "IRR", "symbol": "تومان", "name": "Iranian Toman (1 Toman = 10 IRR)", "name_fa": "تومان", "decimals": 0, "display_divisor": 10},
}

# Offline emergency fallback snapshot (only used when live FX API & SQLite cache are both unavailable;
# explicitly flagged with is_fallback=True so the UI never pretends it is live).
FALLBACK_RATES_USD: Dict[str, float] = {
    "USD": 1.0,
    "EUR": 0.9365,
    "GBP": 0.7842,
    "TRY": 35.20,
    "SAR": 3.75,
    "AED": 3.6725,
    "IRR": 700000.0,  # 70,000 Toman per USD conservative cached reference if offline
}

FA_DIGITS = str.maketrans("0123456789,", "۰۱۲۳۴۵۶۷۸۹٬")


def to_persian_digits(text: str) -> str:
    return text.translate(FA_DIGITS)


def ensure_commerce_tables(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS exchange_rate_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            base_currency TEXT NOT NULL DEFAULT 'USD',
            rates_json TEXT NOT NULL,
            source TEXT NOT NULL,
            fetched_at TEXT NOT NULL,
            is_fallback INTEGER NOT NULL DEFAULT 0
        )
        """
    )
    conn.execute(
        """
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
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS import_reports (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            site_name TEXT NOT NULL,
            total_products INTEGER NOT NULL,
            total_categories INTEGER NOT NULL,
            fa_translated INTEGER NOT NULL,
            duplicate_skus_blocked INTEGER NOT NULL DEFAULT 0,
            validation_errors INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
        """
    )
    order_cols = {r[1] for r in conn.execute("PRAGMA table_info(orders)").fetchall()}
    additions = [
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
    for col, col_def in additions:
        if col not in order_cols:
            conn.execute(f"ALTER TABLE orders ADD COLUMN {col} {col_def}")
    conn.commit()


def fetch_live_rates_from_api(timeout: float = 5.0) -> Optional[Dict[str, Any]]:
    try:
        req = urllib.request.Request(LIVE_FX_URL, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        raw = payload.get("rates") or {}
        filtered = {code: float(raw[code]) for code in CURRENCIES if code in raw}
        if "USD" not in filtered or len(filtered) < 5:
            return None
        return {
            "base_currency": "USD",
            "rates": filtered,
            "source": "open.er-api.com",
            "fetched_at": payload.get("time_last_update_utc") or datetime.now(timezone.utc).isoformat(),
            "is_fallback": False,
        }
    except Exception:
        return None


def get_exchange_rates(
    conn: sqlite3.Connection,
    force_refresh: bool = False,
    simulate_offline: bool = False,
) -> Dict[str, Any]:
    ensure_commerce_tables(conn)
    row = conn.execute(
        "SELECT base_currency, rates_json, source, fetched_at, is_fallback FROM exchange_rate_history ORDER BY id DESC LIMIT 1"
    ).fetchone()

    if not simulate_offline and (force_refresh or row is None):
        live = fetch_live_rates_from_api()
        if live:
            conn.execute(
                "INSERT INTO exchange_rate_history (base_currency, rates_json, source, fetched_at, is_fallback) VALUES (?, ?, ?, ?, 0)",
                (live["base_currency"], json.dumps(live["rates"]), live["source"], live["fetched_at"]),
            )
            conn.commit()
            return live

    if row is not None:
        return {
            "base_currency": row[0],
            "rates": json.loads(row[1]),
            "source": f"{row[2]} (cached)" if simulate_offline else row[2],
            "fetched_at": row[3],
            "is_fallback": bool(row[4]) or simulate_offline,
        }

    now_iso = datetime.now(timezone.utc).isoformat()
    conn.execute(
        "INSERT INTO exchange_rate_history (base_currency, rates_json, source, fetched_at, is_fallback) VALUES ('USD', ?, 'offline-fallback', ?, 1)",
        (json.dumps(FALLBACK_RATES_USD), now_iso),
    )
    conn.commit()
    return {
        "base_currency": "USD",
        "rates": dict(FALLBACK_RATES_USD),
        "source": "offline-fallback",
        "fetched_at": now_iso,
        "is_fallback": True,
    }


def round_currency(amount: float, currency_code: str) -> float:
    meta = CURRENCIES.get(currency_code, CURRENCIES["USD"])
    if meta["decimals"] == 0:
        return float(round(amount))
    return round(float(amount), meta["decimals"])


def irr_to_toman(amount_irr: float) -> int:
    """Exact conversion: 1 Toman = 10 IRR (Rials). Zero 10x error."""
    return int(round(float(amount_irr) / 10.0))


def convert_amount(
    amount: float,
    from_currency: str,
    to_currency: str,
    rates: Dict[str, float],
) -> Tuple[float, float]:
    fc = from_currency.upper()
    tc = to_currency.upper()
    if fc not in rates or tc not in rates:
        raise ValueError(f"Unsupported currency conversion: {fc} -> {tc}")
    usd_val = float(amount) / float(rates[fc])
    converted = usd_val * float(rates[tc])
    effective_rate = float(rates[tc]) / float(rates[fc])
    return round_currency(converted, tc), round(effective_rate, 6)


def format_price(amount: float, currency_code: str, lang: str = "en") -> str:
    """
    Locale-aware formatting:
    - For IRR (Iran): ALWAYS converts stored Rial (IRR) to Toman (1 Toman = 10 IRR)
      and displays '۱٬۲۵۰٬۰۰۰ تومان' in Persian or '1,250,000 Toman' in English.
    - For other currencies: displays localized symbol + ISO code (or Persian currency name in fa).
    """
    code = currency_code.upper()
    meta = CURRENCIES.get(code, CURRENCIES["USD"])
    if code == "IRR":
        toman_val = irr_to_toman(amount)
        num_str = f"{toman_val:,}"
        if lang == "fa":
            return f"{to_persian_digits(num_str)} تومان"
        return f"{num_str} Toman"

    if meta["decimals"] == 0:
        num_str = f"{int(round(amount)):,}"
    else:
        num_str = f"{amount:,.{meta['decimals']}f}"

    if lang == "fa":
        fa_num = to_persian_digits(num_str)
        return f"{fa_num} {meta['name_fa']} ({code})"
    return f"{meta['symbol']}{num_str} {code}"


def price_in_market(
    conn: sqlite3.Connection,
    product_id: int,
    base_usd: float,
    country_code: str,
    currency_code: str,
    rates: Dict[str, float],
    lang: str = "en",
) -> Dict[str, Any]:
    cc = country_code.upper()
    cur = currency_code.upper()
    ov = conn.execute(
        "SELECT override_price, tax_rate_override, shipping_override FROM regional_prices WHERE product_id=? AND country_code=? AND currency_code=?",
        (product_id, cc, cur),
    ).fetchone()
    if ov:
        amt = round_currency(float(ov[0]), cur)
        return {
            "amount": amt,
            "display_amount": irr_to_toman(amt) if cur == "IRR" else amt,
            "display_unit": "TOMAN" if cur == "IRR" else cur,
            "currency_code": cur,
            "formatted": format_price(amt, cur, lang),
            "is_regional_override": True,
            "tax_rate_override": ov[1],
            "shipping_override": ov[2],
        }
    converted, rate = convert_amount(base_usd, "USD", cur, rates)
    return {
        "amount": converted,
        "display_amount": irr_to_toman(converted) if cur == "IRR" else converted,
        "display_unit": "TOMAN" if cur == "IRR" else cur,
        "currency_code": cur,
        "exchange_rate": rate,
        "formatted": format_price(converted, cur, lang),
        "is_regional_override": False,
        "tax_rate_override": None,
        "shipping_override": None,
    }
