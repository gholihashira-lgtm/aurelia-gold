"""
AURELIA GOLD — Ultra-Luxury Gold & Fine Jewelry Relational SQLite Database
Stores weight, karat, gold type, gemstone specs, making charges, reference gold rate history,
bespoke custom requests, boutique appointments, orders, and audit logs.
"""

import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from shared.utilities.core_security import hash_password

DEFAULT_DB_PATH = str(Path(__file__).resolve().parent / "aurelia_gold.db")


def get_db_path() -> str:
    return os.environ.get("JEWELRY_DB_PATH", DEFAULT_DB_PATH)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK(role IN ('CUSTOMER', 'STAFF', 'ADMIN')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS gold_rate_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rate_24k_per_gram REAL NOT NULL CHECK(rate_24k_per_gram > 0),
    currency TEXT NOT NULL DEFAULT 'USD',
    source TEXT NOT NULL DEFAULT 'MANUAL_ADMIN',
    api_online INTEGER NOT NULL DEFAULT 0,
    seller_margin_percent REAL NOT NULL DEFAULT 7.0,
    tax_percent REAL NOT NULL DEFAULT 9.0,
    jurisdiction TEXT NOT NULL DEFAULT 'International (Configurable)',
    stale_after_minutes INTEGER NOT NULL DEFAULT 60,
    updated_by TEXT NOT NULL DEFAULT 'system',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE RESTRICT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    weight_grams REAL NOT NULL CHECK(weight_grams > 0),
    karat INTEGER NOT NULL CHECK(karat IN (14, 18, 22, 24)),
    gold_type TEXT NOT NULL CHECK(gold_type IN ('Yellow Gold', 'White Gold', 'Rose Gold')),
    gemstone TEXT NOT NULL DEFAULT 'None',
    stone_specs TEXT DEFAULT '',
    stone_cost REAL NOT NULL DEFAULT 0 CHECK(stone_cost >= 0),
    dimensions TEXT NOT NULL,
    making_charge_type TEXT NOT NULL DEFAULT 'PERCENTAGE' CHECK(making_charge_type IN ('PERCENTAGE', 'FIXED_PER_GRAM')),
    making_charge_value REAL NOT NULL DEFAULT 14.0 CHECK(making_charge_value >= 0),
    discount_percent REAL NOT NULL DEFAULT 0 CHECK(discount_percent >= 0 AND discount_percent <= 50),
    manual_price_override REAL DEFAULT NULL,
    certificate_code TEXT NOT NULL,
    warranty_info TEXT NOT NULL DEFAULT 'Lifetime Maison Craftsmanship Warranty & Annual Ultrasonic Care',
    return_policy TEXT NOT NULL DEFAULT '14-Day Insured Vault Return (Unworn with Intact Hallmark)',
    shipping_eta TEXT NOT NULL DEFAULT '2–3 Days via Armored Insured Courier',
    image_url TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 5 CHECK(stock >= 0),
    is_featured INTEGER NOT NULL DEFAULT 0,
    is_gift INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    sku TEXT DEFAULT '',
    name_fa TEXT DEFAULT '',
    description_fa TEXT DEFAULT '',
    mobile_image_url TEXT DEFAULT '',
    is_demo INTEGER DEFAULT 1,
    status TEXT DEFAULT 'PUBLISHED',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    gift_packaging INTEGER NOT NULL DEFAULT 1,
    gift_message TEXT DEFAULT '',
    gold_rate_snapshot REAL NOT NULL,
    subtotal REAL NOT NULL,
    tax_total REAL NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK(status IN ('PENDING', 'CONFIRMED', 'ASSAY_CHECK', 'INSURED_SHIPPED', 'DELIVERED', 'CANCELLED')),
    tracking_code TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name TEXT NOT NULL,
    weight_grams REAL NOT NULL,
    karat INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_price REAL NOT NULL,
    line_total REAL NOT NULL,
    breakdown_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference_code TEXT NOT NULL UNIQUE,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL,
    jewelry_type TEXT NOT NULL,
    preferred_karat INTEGER NOT NULL,
    gold_type TEXT NOT NULL,
    target_budget TEXT DEFAULT '',
    description TEXT NOT NULL,
    reference_image_path TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'UNDER_REVIEW',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_code TEXT NOT NULL UNIQUE,
    client_name TEXT NOT NULL,
    client_email TEXT NOT NULL,
    boutique_location TEXT NOT NULL,
    appointment_type TEXT NOT NULL CHECK(appointment_type IN ('IN_BOUTIQUE', 'VIRTUAL_CONCIERGE')),
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    notes TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'CONFIRMED',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gold_products_col ON products(collection_id);
CREATE INDEX IF NOT EXISTS idx_gold_products_karat ON products(karat);
CREATE INDEX IF NOT EXISTS idx_gold_rate_time ON gold_rate_history(updated_at);
"""


def init_db() -> None:
    conn = get_connection()
    try:
        conn.executescript(SCHEMA_SQL)
        if not conn.execute("SELECT 1 FROM users WHERE email = ?", ("admin@aureliagold.com",)).fetchone():
            conn.execute(
                "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                ("Henri Delacroix (Admin)", "admin@aureliagold.com", hash_password("AureliaAdmin!2026"), "ADMIN"),
            )
        if not conn.execute("SELECT 1 FROM users WHERE email = ?", ("collector@aureliagold.com",)).fetchone():
            conn.execute(
                "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
                ("Sophia Al-Mansoor", "collector@aureliagold.com", hash_password("AureliaClient!2026"), "CUSTOMER"),
            )

        # Seed Reference Gold Rate History (Explicitly marked MANUAL_ADMIN reference, NOT fake live feed)
        if conn.execute("SELECT COUNT(*) FROM gold_rate_history").fetchone()[0] == 0:
            now_iso = datetime.now(timezone.utc).isoformat()
            conn.execute(
                """INSERT INTO gold_rate_history
                (rate_24k_per_gram, currency, source, api_online, seller_margin_percent, tax_percent, jurisdiction, updated_by, updated_at)
                VALUES (86.50, 'USD', 'MANUAL_ADMIN', 0, 7.0, 9.0, 'Configurable Reference', 'admin@aureliagold.com', '2026-12-23T10:00:00+00:00'),
                       (88.00, 'USD', 'MANUAL_ADMIN', 0, 7.0, 9.0, 'Configurable Reference', 'admin@aureliagold.com', ?)""",
                (now_iso,),
            )

        # All 9 required collections
        cols = [
            ("Gold Necklaces", "gold-necklaces"), ("Gold Rings", "gold-rings"),
            ("Earrings", "earrings"), ("Bracelets", "bracelets"),
            ("Bangles", "bangles"), ("Wedding Jewelry", "wedding-jewelry"),
            ("Diamond Jewelry", "diamond-jewelry"), ("Men's Jewelry", "mens-jewelry"),
            ("Luxury Collections", "luxury-collections"),
        ]
        for name, slug in cols:
            conn.execute("INSERT OR IGNORE INTO collections (name, slug) VALUES (?, ?)", (name, slug))
        cmap = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM collections").fetchall()}

        pieces = [
            ("diamond-jewelry", "Lumière Emerald-Cut Solitaire Ring", "lumiere-solitaire-ring", "Hand-forged 18K brushed yellow gold solitaire cradling an ethically sourced 1.25ct D-VVS1 emerald-cut diamond.", 6.40, 18, "Yellow Gold", "Diamond", "1.25ct · D Color · VVS1 · GIA Certified", 2850.0, "Band width 2.2mm · Height 5.8mm", "PERCENTAGE", 18.0, 0.0, None, "GIA-24891042 · Hallmark 750", "/images/jewelry_01.webp", 4, 1, 1),
            ("gold-rings", "Vendôme Sculpted 24K Signet Ring", "vendome-24k-signet", "Pure 24K (999.9) solid investment gold signet hand-burnished for a satin architectural finish.", 14.80, 24, "Yellow Gold", "None", "Pure 24K Solid Gold · LBMA Assay", 0.0, "Face 12mm × 10mm", "FIXED_PER_GRAM", 16.0, 0.0, None, "LBMA-999-4410", "/images/jewelry_02.webp", 6, 1, 1),
            ("gold-necklaces", "Sovereign Brushed Collar Necklace", "sovereign-collar-necklace", "Fluid articulated 22K gold collar crafted from 42 hand-soldered geometric links.", 34.50, 22, "Yellow Gold", "None", "Pure 22K Solid Gold", 0.0, "Length 42cm · Width 6.5mm", "PERCENTAGE", 15.0, 0.0, None, "ASSAY-916-8821", "/images/jewelry_03.webp", 3, 1, 0),
            ("bracelets", "Aurelia Pavé Tennis Bracelet", "aurelia-pave-bracelet", "18K white gold articulated tennis bracelet set with 48 brilliant-cut diamonds.", 12.20, 18, "White Gold", "Diamond", "3.20ctw · E-F Color · VS1", 3400.0, "Length 17.5cm · Clasp double-safety", "PERCENTAGE", 20.0, 5.0, None, "IGI-77319022 · Hallmark 750", "/images/jewelry_04.webp", 3, 1, 1),
            ("earrings", "Céleste Drop Gold Earrings", "celeste-drop-earrings", "Hand-hammered 18K rose gold sculptural drops engineered for whisper-light evening poise.", 8.90, 18, "Rose Gold", "Pearl", "South Sea Pearl · 9mm AAA", 420.0, "Drop 34mm × 11mm", "PERCENTAGE", 16.0, 0.0, None, "ASSAY-750-3319", "/images/jewelry_05.webp", 7, 1, 1),
            ("wedding-jewelry", "Éternité 18K Knife-Edge Wedding Band", "eternite-wedding-band", "Timeless comfort-fit 18K yellow gold ceremonial band with interior micro-engraving.", 5.60, 18, "Yellow Gold", "None", "Solid 18K Recycled Gold", 0.0, "Width 3.5mm · Depth 1.9mm", "FIXED_PER_GRAM", 14.0, 0.0, None, "ASSAY-750-5501", "/images/jewelry_06.webp", 12, 0, 1),
            ("bangles", "Maison Rigato Engraved Gold Bangle", "maison-rigato-bangle", "Italian hand-engraved silk-texture hinged oval bangle in solid 22K yellow gold.", 26.40, 22, "Yellow Gold", "None", "Hand-Engraved Rigato Finish", 0.0, "Inner 58mm × 48mm · Width 8mm", "PERCENTAGE", 17.0, 0.0, None, "ASSAY-916-9012", "/images/jewelry_07.webp", 4, 1, 0),
            ("mens-jewelry", "Obsidian Inlay 18K Men's Cuff", "obsidian-mens-cuff", "Architectural brushed 18K yellow gold open cuff inlaid with hand-cut black onyx.", 28.00, 18, "Yellow Gold", "Onyx", "Natural Black Onyx · Matte Cut", 260.0, "Width 7mm · Thickness 3.2mm", "FIXED_PER_GRAM", 18.0, 0.0, None, "ASSAY-750-6612", "/images/jewelry_08.webp", 5, 0, 1),
            ("luxury-collections", "Soleil Sapphire & Gold Pendant", "soleil-sapphire-pendant", "One-of-a-kind 18K gold medallion framing a velvety 1.8ct Ceylon blue sapphire.", 11.40, 18, "Yellow Gold", "Sapphire", "1.80ct Ceylon Blue · Unheated", 1950.0, "Pendant 22mm · Chain 45cm", "PERCENTAGE", 19.0, 0.0, None, "GIA-88912044", "/images/jewelry_09.webp", 2, 1, 1),
            ("gold-necklaces", "Atelier Fine 14K Box Chain", "atelier-14k-box-chain", "Everyday solid 14K yellow gold Italian box chain engineered for effortless pendant layering.", 7.20, 14, "Yellow Gold", "None", "Solid 14K Gold", 0.0, "Length 50cm · Gauge 1.4mm", "FIXED_PER_GRAM", 11.0, 0.0, None, "ASSAY-585-1029", "/images/jewelry_10.webp", 15, 0, 1),
            ("gold-rings", "Imperial Rose Gold Eternity Band", "imperial-rose-eternity", "Full-circle 18K rose gold pavé diamond eternity ring crafted to heirloom standards.", 4.80, 18, "Rose Gold", "Diamond", "1.60ctw · F Color · VVS2", 1680.0, "Width 2.6mm", "PERCENTAGE", 18.0, 0.0, None, "GIA-77102938", "/images/jewelry_11.webp", 5, 0, 1),
            ("luxury-collections", "Heritage 24K Investment Bar Pendant", "heritage-24k-bar", "Minimalist 24K pure gold stamped heirloom ingot suspended on a 24K anchor link.", 10.00, 24, "Yellow Gold", "None", "Pure 999.9 Gold · Assay Stamped", 0.0, "Ingot 24mm × 14mm", "FIXED_PER_GRAM", 12.0, 0.0, None, "LBMA-999-8840", "/images/jewelry_12.webp", 8, 1, 1),
        ]

        for col_slug, name, slug, desc, wt, karat, gtype, gem, sspecs, scost, dim, mtype, mval, disc, moverride, cert, img, stock, feat, gift in pieces:
            conn.execute(
                """INSERT OR IGNORE INTO products
                (collection_id, name, slug, description, weight_grams, karat, gold_type, gemstone, stone_specs, stone_cost,
                 dimensions, making_charge_type, making_charge_value, discount_percent, manual_price_override, certificate_code,
                 image_url, stock, is_featured, is_gift)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (cmap[col_slug], name, slug, desc, wt, karat, gtype, gem, sspecs, scost, dim, mtype, mval, disc, moverride, cert, img, stock, feat, gift),
            )

        if conn.execute("SELECT COUNT(*) FROM orders").fetchone()[0] == 0:
            conn.execute(
                """INSERT INTO orders (order_number, user_id, customer_name, customer_email, shipping_address, gift_packaging, gold_rate_snapshot, subtotal, tax_total, total_amount, status, tracking_code)
                VALUES ('AG-2026-9001', 2, 'Sophia Al-Mansoor', 'collector@aureliagold.com', '14 Place Vendôme, Paris', 1, 88.00, 1647.18, 148.25, 1795.43, 'INSURED_SHIPPED', 'BRINKS-7741')"""
            )
        conn.commit()
    finally:
        conn.close()
