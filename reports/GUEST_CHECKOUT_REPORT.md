# GUEST_CHECKOUT_REPORT.md — Public Auth Removal & End-to-End Guest Checkout

- **Audit Date:** 2026-12-24 23:44 UTC

## Changes Implemented
1. **Removed Public Customer Login/Register from Storefront UX:**
   - Customer Login/Register buttons and links are hidden/removed from the public navigation and mobile drawer on all 3 sites (`NOIRÉ COFFEE`, `ATELIER 09`, `AURELIA GOLD`).
   - **Admin Authentication Strictly Preserved:** Admin endpoints (`/api/admin/*`) continue to enforce RBAC and return `401/403` for unauthenticated or non-admin callers (verified in both legacy tests and Session 7 tests).
2. **End-to-End Guest Checkout (`POST /api/guest-checkout`):**
   - Server-side validation of email format, stock availability, market/country, currency, live FX rate, regional price overrides, coupon discounts (`WELCOME10`, `GLOBAL10`, `NOIRE10`, `ATELIER10`), local tax, and shipping.
   - Persists full multi-currency audit fields directly in SQLite `orders`: `country_code`, `language_code`, `currency_code`, `exchange_rate_used`, `exchange_rate_timestamp`, `base_subtotal_usd`, `final_total_local`, `shipping_local`, `tax_local`, `discount_local`, and `is_guest = 1`.
3. **Guest Order Tracking (`GET /api/guest-orders/track?order_number=...&email=...`):**
   - Allows guests to track orders using only their order number and email address—no account required.
4. **Local Wishlist:**
   - Stored cleanly in browser `localStorage` (`s7_wishlist_<site>`) with badge count in the mobile bottom bar.
