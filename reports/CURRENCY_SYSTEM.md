# CURRENCY_SYSTEM.md — Decoupled Multi-Country & Multi-Currency Pricing Engine

- **Engine:** `shared/utilities/currency_engine.py` + `shared/utilities/global_commerce_routes.py`
- **Decoupled Architecture:** Language (`fa, en, de, fr, ar, tr`), Country/Market (`DE, US, GB, FR, TR, SA, AE, IR`), and Currency (`USD, EUR, GBP, TRY, SAR, AED, IRR`) are **strictly independent** (e.g., a user can browse in Persian `fa` while shopping in Germany `DE` and paying in `EUR`).

## Supported Markets (8) & Currencies (7)

| Country | Code | Default Currency | Tax Rate (VAT) | Base Shipping (USD) | Free Shipping Threshold (USD) |
|---|---|---|---:|---:|---:|
| Germany | `DE` | `EUR` | 19% | $12.00 | $150.00 |
| United States | `US` | `USD` | 8% | $9.00 | $120.00 |
| United Kingdom | `GB` | `GBP` | 20% | $12.00 | $150.00 |
| France | `FR` | `EUR` | 20% | $12.00 | $150.00 |
| Turkey | `TR` | `TRY` | 20% | $10.00 | $130.00 |
| Saudi Arabia | `SA` | `SAR` | 15% | $14.00 | $160.00 |
| UAE | `AE` | `AED` | 5% | $12.00 | $150.00 |
| Iran | `IR` | `IRR` | 9% | $6.00 | $80.00 |

## Live FX Rates, Caching & Offline Fallback
- **Live Provider:** `https://open.er-api.com/v6/latest/USD` (verified live on `2026-12-24`: `EUR=0.936496`, `GBP=0.784152`, `IRR=1987441.379615`).
- **Persistence:** Every live fetch is recorded in SQLite table `exchange_rate_history` (`base_currency`, `rates_json`, `source`, `fetched_at`, `is_fallback`).
- **Offline Fallback:** If the external FX API is unreachable (or `simulate_offline=true`), the engine seamlessly serves the latest cached SQLite snapshot or deterministic fallback rates and explicitly sets `is_fallback: true` — never crashing or returning `$0`.
- **Regional Price Overrides:** Table `regional_prices` allows admins (`POST /api/admin/regional-prices`) to override product price, tax rate, and shipping per `(product_id, country_code, currency_code)`. Seeded example: Product `#1` in `DE/EUR` on all 3 sites.
- **Formatting Rule:** Every rendered price always displays **both symbol and ISO code** (e.g., `€4.90 EUR`, `£12.50 GBP`, `۱٬۹۸۷٬۴۴۱ ریال IRR`).
