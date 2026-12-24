"""
AURELIA GOLD — Comprehensive Automated Test Suite (22 Scenarios: Gold Pricing Formula, Rate Changes, Stale Fallback, Bespoke Upload, Security)
"""

import io
import os
import sys
import tempfile
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BASE_DIR.parent
sys.path.insert(0, str(ROOT_DIR))
sys.path.insert(0, str(BASE_DIR))

_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["JEWELRY_DB_PATH"] = _tmp_db.name

from fastapi.testclient import TestClient
from backend.main import app
from backend.pricing_engine import compute_jewelry_price


class TestAureliaGoldSuite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_01_health_and_homepage_seo(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        r = self.client.get("/")
        self.assertEqual(r.status_code, 200)
        self.assertIn("AURELIA", r.text)
        self.assertIn("JewelryStore", r.text)

    def test_02_robots_and_sitemap(self):
        self.assertEqual(self.client.get("/robots.txt").status_code, 200)
        self.assertEqual(self.client.get("/sitemap.xml").status_code, 200)

    def test_03_all_9_required_collections_seeded(self):
        cols = {c["name"] for c in self.client.get("/api/collections").json()["collections"]}
        for req in ["Gold Necklaces", "Gold Rings", "Earrings", "Bracelets", "Bangles", "Wedding Jewelry", "Diamond Jewelry", "Men's Jewelry", "Luxury Collections"]:
            self.assertIn(req, cols)

    def test_04_gold_pricing_formula_exact_math(self):
        res = compute_jewelry_price(
            weight_grams=10.0, karat=18, ref_rate_24k_per_gram=100.0,
            making_charge_type="PERCENTAGE", making_charge_value=10.0,
            stone_cost=500.0, seller_margin_percent=10.0, tax_percent=10.0,
            discount_percent=0.0, api_online=False, rate_updated_at="2026-12-24T00:00:00+00:00",
        )
        # Raw gold: 10 * 0.75 * 100 = 750.0
        # Making (10% of 750): 75.0
        # Base = 750 + 75 + 500 = 1325.0
        # Margin (10%): 132.5 => Taxable = 1457.5
        # Tax (10%): 145.75 => Final = 1603.25
        bd = res["breakdown"]
        self.assertEqual(bd["raw_gold_value"], 750.0)
        self.assertEqual(bd["making_charge"], 75.0)
        self.assertEqual(bd["seller_margin"], 132.5)
        self.assertEqual(bd["tax_amount"], 145.75)
        self.assertEqual(bd["final_price"], 1603.25)
        self.assertTrue(res["is_rate_stale"])  # api_online=False must flag stale/offline honestly

    def test_05_gold_rate_endpoint_returns_history_and_karats(self):
        r = self.client.get("/api/gold-rate")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertIn("24K", data["karat_rates_per_gram"])
        self.assertGreaterEqual(len(data["history"]), 2)
        self.assertTrue(data["is_stale"])  # seeded as MANUAL_ADMIN offline

    def test_06_filter_by_karat_24k(self):
        prods = self.client.get("/api/products?karat=24").json()["products"]
        self.assertGreaterEqual(len(prods), 2)
        self.assertTrue(all(p["karat"] == 24 for p in prods))

    def test_07_filter_by_gold_type_and_gemstone(self):
        prods = self.client.get("/api/products?gold_type=Rose+Gold&gemstone=Diamond").json()["products"]
        self.assertGreaterEqual(len(prods), 1)

    def test_08_filter_by_weight_range(self):
        prods = self.client.get("/api/products?min_weight=20&max_weight=40").json()["products"]
        self.assertTrue(all(20 <= p["weight_grams"] <= 40 for p in prods))

    def test_09_product_detail_includes_transparent_breakdown_and_404(self):
        r = self.client.get("/api/products/vendome-24k-signet")
        self.assertEqual(r.status_code, 200)
        self.assertIn("breakdown", r.json()["product"]["pricing"])
        self.assertEqual(self.client.get("/api/products/nonexistent-ring").status_code, 404)

    def test_10_admin_rate_change_recalculates_all_catalog_prices(self):
        before = self.client.get("/api/products/vendome-24k-signet").json()["product"]["final_price"]
        c_admin = TestClient(app)
        c_admin.post("/api/auth/login", json={"email": "admin@aureliagold.com", "password": "AureliaAdmin!2026"})
        upd = c_admin.post("/api/admin/gold-rate", json={
            "rate_24k_per_gram": 100.00, "currency": "USD", "source": "MANUAL_ADMIN",
            "api_online": False, "seller_margin_percent": 7.0, "tax_percent": 9.0,
        })
        self.assertEqual(upd.status_code, 201)
        after = self.client.get("/api/products/vendome-24k-signet").json()["product"]["final_price"]
        self.assertGreater(after, before)

    def test_11_admin_manual_price_override(self):
        c_admin = TestClient(app)
        c_admin.post("/api/auth/login", json={"email": "admin@aureliagold.com", "password": "AureliaAdmin!2026"})
        r = c_admin.patch("/api/admin/products/1/manual-price", json={"manual_price_override": 5500.00})
        self.assertEqual(r.status_code, 200)
        p = self.client.get("/api/products/lumiere-solitaire-ring").json()["product"]
        self.assertEqual(p["final_price"], 5500.0)
        self.assertTrue(p["pricing"]["is_manual_override"])
        # Clear override
        c_admin.patch("/api/admin/products/1/manual-price", json={"manual_price_override": None})

    def test_12_order_creation_and_tracking(self):
        r = self.client.post("/api/orders", json={
            "customer_name": "Claire Moreau", "customer_email": "claire@example.com",
            "shipping_address": "8 Rue de la Paix, Paris", "gift_packaging": True,
            "gift_message": "With eternal admiration.", "items": [{"product_id": 6, "quantity": 1}],
        })
        self.assertEqual(r.status_code, 201)
        onum = r.json()["order"]["order_number"]
        tr = self.client.get(f"/api/orders/track/{onum}")
        self.assertEqual(tr.status_code, 200)

    def test_13_order_exceeding_vault_stock_rejected(self):
        r = self.client.post("/api/orders", json={
            "customer_name": "Bulk", "customer_email": "b@example.com",
            "shipping_address": "Geneva", "items": [{"product_id": 9, "quantity": 5}],  # stock=2
        })
        self.assertEqual(r.status_code, 409)

    def test_14_custom_jewelry_request_with_valid_image_upload(self):
        fake_png = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"0" * 64)
        r = self.client.post(
            "/api/custom-requests",
            data={
                "client_name": "Nadia Mansour", "client_email": "nadia@example.com",
                "jewelry_type": "Engagement Ring", "preferred_karat": "18",
                "gold_type": "Yellow Gold", "target_budget": "$7,500",
                "description": "Custom architectural 18K bezel emerald-cut ring with brushed satin band.",
            },
            files={"reference_image": ("sketch.png", fake_png, "image/png")},
        )
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.json()["image_saved"])

    def test_15_custom_request_blocks_malicious_file_extension(self):
        bad_file = io.BytesIO(b"#!/bin/sh\nrm -rf /")
        r = self.client.post(
            "/api/custom-requests",
            data={
                "client_name": "Bad Actor", "client_email": "bad@example.com",
                "jewelry_type": "Ring", "preferred_karat": "18",
                "gold_type": "Yellow Gold", "description": "Attempting shell script upload test.",
            },
            files={"reference_image": ("exploit.sh", bad_file, "text/plain")},
        )
        self.assertEqual(r.status_code, 422)

    def test_16_boutique_appointment_booking(self):
        r = self.client.post("/api/appointments", json={
            "client_name": "Victor Hugo", "client_email": "victor@example.com",
            "boutique_location": "Place Vendôme, Paris", "appointment_type": "IN_BOUTIQUE",
            "appointment_date": "2026-12-29", "appointment_time": "15:30",
        })
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.json()["booking_code"].startswith("APT-"))

    def test_17_admin_rbac_blocks_unauthenticated_and_customer(self):
        c = TestClient(app)
        self.assertEqual(c.get("/api/admin/dashboard").status_code, 401)
        c.post("/api/auth/login", json={"email": "collector@aureliagold.com", "password": "AureliaClient!2026"})
        self.assertEqual(c.get("/api/admin/dashboard").status_code, 403)

    def test_18_admin_dashboard_returns_history_and_bespoke_requests(self):
        c = TestClient(app)
        c.post("/api/auth/login", json={"email": "admin@aureliagold.com", "password": "AureliaAdmin!2026"})
        dash = c.get("/api/admin/dashboard")
        self.assertEqual(dash.status_code, 200)
        self.assertGreaterEqual(len(dash.json()["rate_history"]), 2)

    def test_19_register_and_login_flow(self):
        c = TestClient(app)
        r = c.post("/api/auth/register", json={"full_name": "Amir K", "email": "amir.k@example.com", "password": "GoldPassword!9"})
        self.assertEqual(r.status_code, 201)
        self.assertEqual(c.get("/api/auth/me").status_code, 200)

    def test_20_empty_order_rejected(self):
        r = self.client.post("/api/orders", json={
            "customer_name": "Empty", "customer_email": "e@example.com", "shipping_address": "Paris", "items": []
        })
        self.assertEqual(r.status_code, 422)

    def test_21_gift_collection_filter(self):
        prods = self.client.get("/api/products?gift_only=true").json()["products"]
        self.assertTrue(all(p["is_gift"] == 1 for p in prods))

    def test_22_webp_images_served(self):
        r = self.client.get("/images/jewelry_01.webp")
        self.assertEqual(r.status_code, 200)
        self.assertIn("image/webp", r.headers.get("content-type", ""))



    def test_23_session2_macro_and_modals(self):
        html = self.client.get("/").text
        self.assertIn("trackModal", html)
        self.assertIn("savedModal", html)
        self.assertIn("agMobileBar", html)
        self.assertIn("jewelry_18.webp", html)

    def test_24_responsive_css_and_reduced_motion(self):
        css = self.client.get("/static/styles.css").text
        self.assertIn("@media (max-width: 768px)", css)
        self.assertIn("prefers-reduced-motion", css)
        self.assertIn(".ag-mobile-bar", css)

    def test_25_expanded_webp_library_served(self):
        for name in ("jewelry_18.webp", "jewelry_40.webp", "jewelry_40_mobile.webp", "jewelry_40_thumb.webp"):
            r = self.client.get(f"/images/{name}")
            self.assertEqual(r.status_code, 200, f"Missing {name}")

    def test_26_unknown_order_tracking_404(self):
        r = self.client.get("/api/orders/track/AG-NONEXISTENT-999")
        self.assertEqual(r.status_code, 404)

    def test_27_gold_rate_history_present(self):
        r = self.client.get("/api/gold-rate")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertIn("current", data)
        self.assertIn("rate_notice", data)
        self.assertIn("history", data)
        self.assertGreaterEqual(len(data["history"]), 1)


    def test_28_security_headers_present(self):
        r = self.client.get("/health")
        self.assertEqual(r.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(r.headers.get("x-frame-options"), "DENY")
        self.assertEqual(r.headers.get("referrer-policy"), "strict-origin-when-cross-origin")

    def test_29_full_54_source_webp_library_served(self):
        for name in ("jewelry_54.webp", "jewelry_54_mobile.webp", "jewelry_54_thumb.webp"):
            r = self.client.get(f"/images/{name}")
            self.assertEqual(r.status_code, 200, f"Missing {name}")

    def test_30_sqli_search_payload_safe(self):
        r = self.client.get("/api/products?q=' OR 1=1 --")
        self.assertEqual(r.status_code, 200)
        self.assertIsInstance(r.json().get("products"), list)

    def test_31_logout_clears_session(self):
        c = TestClient(app)
        c.post("/api/auth/login", json={"email": "collector@aureliagold.com", "password": "AureliaClient!2026"})
        self.assertEqual(c.get("/api/auth/me").status_code, 200)
        c.post("/api/auth/logout")
        self.assertEqual(c.get("/api/auth/me").status_code, 401)

    def test_32_seo_meta_and_structured_data(self):
        html = self.client.get("/").text
        self.assertIn('name="description"', html)
        self.assertIn('application/ld+json', html)

    def test_33_negative_quantity_rejected(self):
        r = self.client.post("/api/orders", json={
            "customer_name": "Neg", "customer_email": "n@example.com",
            "shipping_address": "10 Place Vendome", "items": [{"product_id": 1, "quantity": -3}]
        })
        self.assertIn(r.status_code, (400, 422))

    def test_34_honest_stale_rate_notice_present(self):
        data = self.client.get("/api/gold-rate").json()
        self.assertIn("rate_notice", data)
        self.assertTrue(len(data["rate_notice"]) > 10)

    def test_35_research_100_plus_brands_documented(self):
        txt = (Path(__file__).resolve().parents[2] / "research" / "jewelry-research.md").read_text(encoding="utf-8")
        self.assertIn("| 103 |", txt)

if __name__ == "__main__":
    unittest.main(verbosity=2)
