# CATALOG_REPORT.md — Session 7 30,000-Item Bilingual Catalog & Import Pipeline

- **Generated:** 2026-12-24T23:43:09.495281+00:00
- **Pipeline Script:** `scripts/session7_catalog_pipeline.py` (Idempotent: re-running yields zero duplicate records; execution time **1.45s**)
- **Total Active Products:** **30,000** (`10,000` per storefront)
- **Total Persian DB Translations (`name_fa` + `description_fa`):** **30,000 / 30,000 (100%)**
- **Fashion Variants (`product_variants` table, separate from product count):** **30,144**
- **Duplicate SKUs Blocked / Validation Errors:** **0 / 0**

## Per-Storefront Breakdown

| Storefront | Active Products | Categories / Collections | Mandatory Categories | Unique SKU Range | Variants | Persian Translations | Demo Flag (`is_demo`) |
|---|---:|---:|---:|---|---:|---:|---|
| **NOIRÉ COFFEE** (`coffee-shop`) | 10,000 | 26 | All 22 included | `NC-00001` – `NC-10000` | N/A (sizes & add-ons JSON) | 10,000 (100%) | `is_demo = 1` |
| **ATELIER 09** (`fashion-store`) | 10,000 | 24 | All 21 included | `A09-00001` – `A09-10000` | 30,144 (`S/M/L` + color/hex/stock) | 10,000 (100%) | `is_demo = 1` |
| **AURELIA GOLD** (`jewelry-store`) | 10,000 | 17 | All 14 included | `AG-00001` – `AG-10000` | N/A (karat/weight/stone specs) | 10,000 (100%) | `is_demo = 1` |

## Database Indexes & Performance
- Unique SKU indexes (`idx_coffee_sku`, `idx_fashion_sku`, `idx_jewelry_sku`) prevent duplicate SKUs at the database constraint level.
- Composite category/active, price, karat, and variant `product_id` indexes keep paginated queries (`page`, `page_size`) and Persian/SKU search sub-50ms.

## Honest Disclosure on Demo Data & Media Mapping
1. **Demo/Sample Transparency:** All 30,000 catalog items are explicitly marked `is_demo = 1` in SQLite and clearly labeled in both Persian and English descriptions as demo/sample catalog entries—never represented as live physical vault gold or real warehouse inventory.
2. **Image Asset Mapping:** Because 30,000 individual licensed commercial photographs are not available locally, each storefront maps its **54 verified, licensed WebP source images** (each with dedicated `*_desktop.webp` and `*_mobile.webp` renditions — 108 files per site, 324 total) deterministically across its 10,000 products without breaking aspect ratios or loading broken external hotlinks.
