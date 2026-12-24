# LOCALIZATION_REPORT.md — 6-Language Localization & Full Persian RTL System

- **Audit Date:** 2026-12-24 23:44 UTC
- **Supported Languages (6):**
  1. **Persian (`fa`)** — `dir="rtl"`, `Vazirmatn` font, Persian numerals (`۰-۹`), full DB bilingual titles/descriptions (`name_fa`, `description_fa`).
  2. **English (`en`)** — `dir="ltr"`
  3. **German (`de`)** — `dir="ltr"`
  4. **French (`fr`)** — `dir="ltr"`
  5. **Arabic (`ar`)** — `dir="rtl"`, full logical-property RTL mirror.
  6. **Turkish (`tr`)** — `dir="ltr"`

## Architecture
- **External Locale Files:** `shared/locales/{fa,en,de,fr,ar,tr}.json` served via `GET /api/locales/{lang}` with graceful fallback to `en`.
- **Database Bilingual Fields:** All 30,000 products and all 67 categories/collections store `name_fa` and `description_fa`, searchable directly in Persian via `GET /api/products?q=...`.
- **State Preservation on Language Switch:** Changing language updates `document.documentElement.lang`, `document.documentElement.dir`, `?lang=` URL query parameter, and `localStorage.s7_lang` without clearing cart items, wishlist items, or the active country/currency selection.
- **Automated Verification:** Verified across all 3 sites in Playwright (`test_03_all_6_locales_and_complete_persian_keys`, `feat_rtl_persian`, `feat_arabic_rtl`, and `feat_guest_cart_lang`).
