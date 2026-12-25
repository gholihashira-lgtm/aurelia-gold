# BROWSER_TEST_RESULTS.md — Session 8 Real Playwright/Chromium Execution

- **Audit Date:** 2026-12-25 00:21 UTC
- **Test Suite:** `tests/test_session8_deep_repair.py` (**2/2 test suites = 100% PASS** covering all 3 live FastAPI servers in headless Chromium)
- **Screenshots Captured (`qa-screenshots/session8-after/`):** **15 real PNG screenshots** (`coffee-shop_fa_catalog_toman_390.png, coffee-shop_fa_iran_toman_390.png, coffee-shop_fa_toman_1440px.png, coffee-shop_fa_toman_320px.png, coffee-shop_fa_toman_412px.png, fashion-store_fa_catalog_toman_390.png`, ...).
- **Mobile Viewports Verified (0px horizontal overflow on all 3 sites):** `320px`, `360px`, `390px`, `412px`, and `1440px` (**15/15 PASS**).
- **Verified Flows:**
  1. Backend `IRR -> TOMAN` exact `1/10` division & `EUR` formatting on all 3 sites.
  2. Persian + Iran (`?lang=fa&country=IR&currency=IRR`): RTL direction, Persian flagship titles, Toman prices with zero `$` leakage on cards, Category Banner visible.
  3. Market switch `IR (تومان) → DE (یورو)` live on all 3 catalogs.
  4. Language switch `fa → en` preserving `DE/EUR` and switching `rtl → ltr`.
