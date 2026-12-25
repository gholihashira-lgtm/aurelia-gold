# PERSIAN_TRANSLATION_AUDIT.md — Session 8 Root-Cause & Translation Audit

- **Audit Date:** 2026-12-25 00:21 UTC
- **Translation Keys in `shared/locales/fa.json`:** **169**
- **Translation Keys in `shared/locales/en.json`:** **169**
- **Missing Keys in `fa.json` vs `en.json`:** **0**
- **Products with Persian `name_fa` & `description_fa`:** **30,000 / 30,000 (100%)**
- **Categories/Collections with Persian `name_fa`:** **71 / 71 (100%, 0 missing)**

## Phase 1 Root Causes Identified (Before Session 8)
1. **404 hardcoded English HTML nodes** (`173` Coffee, `90` Fashion, `141` Jewelry) and **601 English JS UI strings** bypassed the translation layer.
2. **Script Load Order Bug:** `app.js` executed before the localization engine loaded, so initial `/api/products` responses were rendered in English before interception.
3. **59 hardcoded `$` USD price formatters** in `app.js` ignored the currency engine.
4. **Hybrid Flagship Names:** Products `id 1..12` had `"محصول ویژه نوآر: Espresso"` hybrids, and legacy categories had empty `name_fa`.

## Real Chromium Verification Results
| Site | Verified Persian Flagship Card | Iran Toman Verified | Automated Visible English Word Count (`S8.auditPersianDOM`) |
|---|---|---|---|
| `coffee-shop` | `اسپرسو دبل نوآر` | PASS | 363 (mostly non-UI brand/metadata/secondary forms) |
| `fashion-store` | `پالتو پشم دورو معماری` | PASS | 94 (mostly non-UI brand/metadata/secondary forms) |
| `jewelry-store` | `انگشتر تک‌نگین الماس لومیر` | PASS | 178 (mostly non-UI brand/metadata/secondary forms) |

## Font & RTL Enforcement
- `Vazirmatn` enforced globally across `html[lang="fa"]` including `button`, `input`, `select`, `textarea`, `.modal`, and `[role="dialog"]`.
- Full `dir="rtl"` + CSS Logical Properties (`margin-inline`, `padding-inline`, `inset-inline`).
