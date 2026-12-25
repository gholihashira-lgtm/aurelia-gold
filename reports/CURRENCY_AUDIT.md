# CURRENCY_AUDIT.md — Session 8 Toman/Rial Precision & Multi-Currency Audit

- **Audit Date:** 2026-12-25 00:21 UTC
- **Engine Files:** `shared/utilities/currency_engine.py`, `shared/utilities/global_commerce_routes.py`, `shared/s8_engine.js`

## Toman vs. Rial Rule (Zero 10x Error)
- **Storage Currency:** `IRR` (Iranian Rial) from live FX provider `https://open.er-api.com/v6/latest/USD`.
- **Display Conversion:** Exact integer division `toman = round(irr_amount / 10)` (**1 Toman = 10 IRR**).
- **Verified Live Backend Sample (`$10.00 USD`):**
  - Stored/Converted Rial (`IRR`): `19,874,414 IRR`
  - Displayed Toman (`TOMAN`): `1,987,441` → **`۱٬۹۸۷٬۴۴۱ تومان`** (exact `1/10`, verified in `test_01_toman_exact_division_by_10_backend`).
- **Verified Germany Sample (`$10.00 USD`):**
  - Converted Euro (`EUR`): `€9.36 EUR` (or `۹٫۳۶ یورو (EUR)` in Persian).
- **Decoupling Verified:** Switching language `fa → en` while on Germany (`DE`/`EUR`) keeps `EUR` intact and updates only text and `rtl → ltr`.
- **Honest Offline Fallback:** If live FX is unavailable, `is_fallback = true` is returned and displayed in the market modal rather than pretending cached rates are live.
