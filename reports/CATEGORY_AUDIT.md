# CATEGORY_AUDIT.md — Session 8 Persian Taxonomy & Hierarchy Repair

- **Audit Date:** 2026-12-25 00:21 UTC
- **Pipeline Script:** `scripts/session8_deep_catalog_fix.py`

## Database Verification Summary
| Storefront | Active Products | Products with Persian Title & Desc | Total Categories / Collections | With Persian `name_fa` | Missing Persian |
|---|---:|---:|---:|---:|---:|
| `coffee-shop` | 10,000 | 10,000 | 29 | 29 | 0 |
| `fashion-store` | 10,000 | 10,000 | 24 | 24 | 0 |
| `jewelry-store` | 10,000 | 10,000 | 18 | 18 | 0 |

## Structured Session 8 Persian Categories Implemented
- **NOIRÉ COFFEE (20 core + legacy translated, with `parent_id`, `slug_fa`, `description_fa`, `image_url`, `sort_order`):** قهوه گرم، قهوه سرد، اسپرسو، قهوه دمی، قهوه تخصصی، چای و دمنوش، ماچا، نوشیدنی‌های ترکیبی، اسموتی، شیک، کیک و شیرینی، کروسان، چیزکیک، دسر، صبحانه، ساندویچ، دانه قهوه، تجهیزات قهوه، لوازم جانبی، محصولات فصلی.
- **ATELIER 09 (20 hierarchical categories):** پوشاک زنانه، پوشاک مردانه، تیشرت و پولوشرت، پیراهن، هودی و سویشرت، کت و ژاکت، پالتو، شلوار جین، شلوار پارچه‌ای، لباس مجلسی، دامن، لباس ورزشی، کفش، کتانی، بوت، کیف، کمربند، کلاه، اکسسوری، کالکشن‌های فصلی.
- **AURELIA GOLD (15 authentic Persian gold/jewelry categories):** انگشتر طلا، گردنبند طلا، زنجیر طلا، دستبند طلا، النگو، گوشواره طلا، آویز و پلاک، سرویس طلا، حلقه ازدواج، حلقه نامزدی، جواهرات مردانه، جواهرات زنانه، جواهرات الماس، کالکشن‌های لوکس، هدیه.
