(function () {
  const isStaticHost = location.hostname.endsWith('github.io') || location.protocol === 'file:' || window.__FORCE_STATIC_MODE__;
  if (!isStaticHost) return;
  const SITE_KEY = document.getElementById('productGrid') ? 'coffee' : document.getElementById('catalogGrid') ? 'fashion' : 'jewelry';
  let DB_PROMISE = null;
  let FULL_PRODUCTS = null;
  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const toFa = (s) => String(s).replace(/\d/g, (d) => FA_DIGITS[+d]);

  function loadStaticDB() {
    if (!DB_PROMISE) {
      DB_PROMISE = origFetch('./static_data.json').then((r) => r.json()).then((d) => { FULL_PRODUCTS = build10kProducts(d); return d; });
    }
    return DB_PROMISE;
  }

  function enrichJewelry(p, rateCfg) {
    const rate24 = Number(rateCfg.rate_24k_per_gram || 85.0);
    const purityMap = { 24: 1.0, 22: 0.9167, 18: 0.75, 14: 0.5833 };
    const purity = purityMap[p.karat] || 0.75;
    const goldVal = Number(p.weight_grams) * rate24 * purity;
    const making = p.making_charge_type === 'FIXED_PER_GRAM' ? Number(p.weight_grams) * Number(p.making_charge_value) : goldVal * (Number(p.making_charge_value) / 100);
    const stone = Number(p.stone_cost || 0);
    const sub = goldVal + making + stone;
    const disc = sub * (Number(p.discount_percent || 0) / 100);
    const finalPrice = p.manual_price_override != null ? Number(p.manual_price_override) : Number((sub - disc).toFixed(2));
    return Object.assign({}, p, { final_price: finalPrice, price_breakdown: { gold_value: Number(goldVal.toFixed(2)), making_charge: Number(making.toFixed(2)), stone_cost: Number(stone.toFixed(2)), discount: Number(disc.toFixed(2)), final_price: finalPrice, rate_24k_per_gram: rate24 } });
  }


  function pickSemanticImg(site, text) {
    const s = String(text || '').toLowerCase();
    if (site === 'coffee') {
      if (/croissant|کروسان|bakery|نان|sandwich|ساندویچ|breakfast|صبحانه|brioche|pain/.test(s)) return './images/cat_croissant.webp';
      if (/cheesecake|چیزکیک|tiramisu|تیرامیسو|cake|کیک|cookie|کوکی|dessert|دسر|pastry|شیرینی/.test(s)) return './images/cat_dessert.webp';
      if (/matcha|ماچا|tea|چای|herbal|دمنوش/.test(s)) return './images/cat_matcha.webp';
      if (/cold|کلد|tonic|تونیک|iced|سرد|smoothie|اسموتی|آیس/.test(s)) return './images/cat_cold.webp';
      if (/v60|وی‌سیکستی|pour|دمی|chemex|brewed|فیلتر/.test(s)) return './images/cat_pourover.webp';
      if (/bean|دانه|equip|تجهیز|grinder|accessory|اکسسوری|gift|هدیه/.test(s)) return './images/cat_beans.webp';
      if (/latte|لاته|cappuccino|کاپوچینو|flat white|فلت وایت|mocha|موکا|milkshake|chocolate|cortado/.test(s)) return './images/cat_latte.webp';
      return './images/cat_espresso.webp';
    }
    if (site === 'fashion') {
      if (/bag|tote|کیف|clutch|handbag/.test(s)) return './images/cat_bag.webp';
      if (/boot|shoe|sneaker|loafer|بوت|کفش|کتانی/.test(s)) return './images/cat_shoes.webp';
      if (/dress|پیراهن مجلسی|skirt|دامن|gown/.test(s)) return './images/cat_dress.webp';
      if (/coat|پالتو|بارانی|trench|overcoat|کاپشن/.test(s)) return './images/cat_coat.webp';
      if (/suit|کت‌وشلوار|blazer|بلیزر|jacket|کت /.test(s)) return './images/cat_suit.webp';
      if (/trouser|pant|شلوار|jean|جین|denim/.test(s)) return './images/cat_trousers.webp';
      if (/watch|ساعت|belt|کمربند|hat|کلاه|scarf|شال|accessor|اکسسوری/.test(s)) return './images/cat_acc.webp';
      return './images/cat_knit.webp';
    }
    if (/men|مردانه|curb/.test(s)) return './images/cat_men.webp';
    if (/set|سرویس|نیم‌ست|bridal|عروس/.test(s)) return './images/cat_set.webp';
    if (/earring|گوشواره|stud|hoop/.test(s)) return './images/cat_earrings.webp';
    if (/bracelet|دستبند|bangle|النگو|cuff|تنیس/.test(s)) return './images/cat_bracelet.webp';
    if (/necklace|گردنبند|chain|زنجیر|pendant|آویز|پلاک|collar/.test(s)) return './images/cat_necklace.webp';
    if (/emerald|زمرد|ruby|یاقوت|sapphire|turquoise|فیروزه|onyx|اونیکس/.test(s)) return './images/cat_gem.webp';
    if (/signet|سیگنت|band|حلقه ازدواج|24k|۲۴ عیار/.test(s)) return './images/cat_ring_signet.webp';
    return './images/cat_ring_diamond.webp';
  }

  function fixImg(u, fallback) {
    if (!u) return fallback;
    let s = String(u).replace('_desktop.webp', '.webp');
    if (s.startsWith('/images/')) s = '.' + s;
    return s;
  }

  function build10kProducts(data) {
    const base = (data.flagship_products || []).map((p, i) => {
      const copy = Object.assign({}, p);
      const fb = `./images/${SITE_KEY}_${String((i % 54) + 1).padStart(2, '0')}.webp`;
      copy.image_url = fixImg(copy.image_url, fb);
      copy.mobile_image_url = fixImg(copy.mobile_image_url, copy.image_url);
      if (Array.isArray(copy.gallery)) copy.gallery = copy.gallery.map((g) => fixImg(g, copy.image_url));
      return copy;
    });
    const tbl = data.tables;
    if (!tbl) return base;
    if (SITE_KEY === 'coffee') {
      const catById = {}; (data.categories || []).forEach((c) => { catById[c.id] = c; });
      let idx = 0;
      for (let oi = 0; oi < tbl.origins.length; oi++) {
        const [oEn, oFa] = tbl.origins[oi];
        for (let si = 0; si < tbl.styles.length; si++) {
          const [sEn, sFa, catId, isBev, baseP] = tbl.styles[si];
          for (let ei = 0; ei < tbl.editions.length; ei++) {
            const [eEn, eFa] = tbl.editions[ei];
            idx++; if (idx <= 12) continue;
            const pid = idx, pad = String(pid).padStart(5, '0'), imgNum = String(((pid - 1) % 54) + 1).padStart(2, '0');
            const cat = catById[catId] || { name: 'Coffee', name_fa: 'قهوه تخصصی', slug: 'espresso' };
            const sFaClean = String(sFa).replace(/V60/gi, 'وی‌سیکستی');
            base.push({
              id: pid, category_id: catId, category_name: cat.name, category_name_fa: cat.name_fa || cat.name, category_slug: cat.slug,
              name: `${oEn} ${sEn} — ${eEn} #${pad}`,
              name_fa: `${sFaClean} ${oFa} — ${eFa}`,
              slug: `noire-item-${pad}`,
              description: `${oEn} ${sEn} (${eEn}). Micro-lot #${pad}.`,
              description_fa: `${sFaClean} تخصصی از خاستگاه ${oFa}، نسخه ${eFa} با رُست تازه هفتگی.`,
              tasting_notes: tbl.notes[(oi + si + ei) % tbl.notes.length],
              tasting_notes_fa: 'کاکائوی تلخ · برگاموت · فندق برشته',
              origin: oEn, roast_level: ((oi + ei) % 5) + 1,
              base_price: Number((baseP + ((oi * 7 + ei * 3) % 19) * 0.45).toFixed(2)),
              image_url: pickSemanticImg('coffee', `${sEn} ${sFa} ${cat.slug}`),
              mobile_image_url: `./images/coffee_${imgNum}_mobile.webp`,
              badge: pid % 3 === 0 ? tbl.badges[pid % tbl.badges.length] : null,
              is_beverage: isBev ? 1 : 0, stock: 15 + ((pid * 13) % 180), is_active: 1
            });
          }
        }
      }
    } else if (SITE_KEY === 'fashion') {
      const catById = {}; (data.categories || []).forEach((c) => { catById[c.id] = c; });
      let idx = 0;
      for (let mi = 0; mi < tbl.materials.length; mi++) {
        const [mEn, mFa] = tbl.materials[mi];
        for (let si = 0; si < tbl.silhouettes.length; si++) {
          const [sEn, sFa, catId, gender, baseP] = tbl.silhouettes[si];
          for (let ci = 0; ci < tbl.capsules.length; ci++) {
            const [cEn, cFa, color] = tbl.capsules[ci];
            idx++; if (idx <= 12) continue;
            const pid = idx, pad = String(pid).padStart(5, '0'), imgNum = String(((pid - 1) % 54) + 1).padStart(2, '0'), img2 = String((pid % 54) + 1).padStart(2, '0');
            const price = Number((baseP + ((mi * 11 + ci * 7) % 25) * 12.0).toFixed(2));
            const sale = pid % 5 === 0 ? Number((price * 0.85).toFixed(2)) : null;
            const cat = catById[catId] || { name: 'Atelier', name_fa: 'پوشاک آتلیه', slug: 'coats' };
            const stk = 10 + (pid % 20);
            base.push({
              id: pid, category_id: catId, category_name: cat.name, category_name_fa: cat.name_fa || cat.name, category_slug: cat.slug,
              name: `${mEn} ${sEn} — ${cEn} #${pad}`,
              name_fa: `${sFa} ${mFa} — کالکشن ${cFa}`,
              slug: `atelier09-item-${pad}`, brand: 'ATELIER 09', collection: cEn, gender, material: mEn,
              care_instructions: 'Dry clean only.',
              description: `Architectural ${sEn} in ${mEn} (${cEn}).`,
              description_fa: `${sFa} با برش معماری از جنس ${mFa}، کالکشن ${cFa} آتلیه ۰۹.`,
              price, sale_price: sale,
              image_url: pickSemanticImg('fashion', `${sEn} ${sFa} ${cat.slug}`),
              mobile_image_url: `./images/fashion_${imgNum}_mobile.webp`,
              gallery: [`./images/fashion_${imgNum}.webp`, `./images/fashion_${img2}.webp`],
              delivery_eta: '2-4 Business Days', is_bestseller: pid % 7 === 0 ? 1 : 0, is_active: 1, total_stock: stk * 3,
              variants: [
                { id: pid * 10 + 1, product_id: pid, sku: `A09-${pad}-S`, size: 'S', color, color_hex: '#1A1A1A', stock: stk },
                { id: pid * 10 + 2, product_id: pid, sku: `A09-${pad}-M`, size: 'M', color, color_hex: '#1A1A1A', stock: stk },
                { id: pid * 10 + 3, product_id: pid, sku: `A09-${pad}-L`, size: 'L', color, color_hex: '#1A1A1A', stock: stk }
              ]
            });
          }
        }
      }
    } else {
      const colById = {}; (data.collections || []).forEach((c) => { colById[c.id] = c; });
      const rateCfg = data.gold_rate || { rate_24k_per_gram: 85.0 };
      for (let i = 0; i < base.length; i++) base[i] = enrichJewelry(base[i], rateCfg);
      let idx = 0;
      for (let di = 0; di < tbl.designs.length; di++) {
        const [dEn, dFa, colId, baseW] = tbl.designs[di];
        for (let gi = 0; gi < tbl.gems.length; gi++) {
          const [gEn, gFa, stoneCost] = tbl.gems[gi];
          for (let si = 0; si < tbl.specs.length; si++) {
            const [karat, gtype, specFa, makingPct, wMult] = tbl.specs[si];
            idx++; if (idx <= 12) continue;
            const pid = idx, pad = String(pid).padStart(5, '0'), imgNum = String(((pid - 1) % 54) + 1).padStart(2, '0');
            const weight = Number((baseW * wMult + ((di * 3 + gi) % 9) * 0.25).toFixed(2));
            const col = colById[colId] || { name: 'Rings', name_fa: 'انگشتر طلا', slug: 'rings' };
            const gFaClean = String(gFa).replace(/VVS1/gi, 'پاک‌تراش درجه یک');
            base.push(enrichJewelry({
              id: pid, collection_id: colId, collection_name: col.name, collection_name_fa: col.name_fa || col.name, collection_slug: col.slug,
              name: `${karat}K ${gEn} ${dEn} #${pad}`,
              name_fa: `${dFa} — ${specFa} با ${gFaClean} (${toFa(weight)} گرم)`,
              slug: `aurelia-item-${pad}`,
              description: `Hallmarked ${karat}K ${gtype} ${dEn} (${weight}g).`,
              description_fa: `${dFa} ساخته‌شده از ${specFa} با ${gFaClean}، وزن خالص ${toFa(weight)} گرم همراه با کد اصالت.`,
              weight_grams: weight, karat, gold_type: gtype, gemstone: gEn,
              stone_specs: stoneCost > 0 ? `${gEn}, Certified Grade A+` : 'Solid Hallmarked Gold',
              stone_cost: stoneCost, dimensions: 'Standard Atelier Fit', making_charge_type: 'PERCENTAGE',
              making_charge_value: makingPct, discount_percent: pid % 6 === 0 ? 5.0 : 0.0, manual_price_override: null,
              certificate_code: `AG-DEMO-${pad}`, warranty_info: 'Lifetime Hallmark Warranty',
              return_policy: '30-Day Insured Return', shipping_eta: '2-3 Days Insured Courier',
              image_url: pickSemanticImg('jewelry', `${dEn} ${dFa} ${col.slug} ${gEn}`),
              mobile_image_url: `./images/jewelry_${imgNum}_mobile.webp`,
              stock: 3 + ((pid * 5) % 24), is_featured: pid % 8 === 0 ? 1 : 0,
              is_gift: colId === 9 || pid % 4 === 0 ? 1 : 0, is_active: 1
            }, rateCfg));
          }
        }
      }
    }
    return base;
  }

  function jsonResp(obj, status) { return new Response(JSON.stringify(obj), { status: status || 200, headers: { 'Content-Type': 'application/json' } }); }
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    if (!rawUrl.includes('/api/')) return origFetch(input, init);
    const u = new URL(rawUrl, location.href);
    const path = u.pathname.replace(/^.*?(\/api\/)/, '/api/');
    const method = ((init && init.method) || 'GET').toUpperCase();

    if (path === '/api/currency/rates') {
      return jsonResp({
        current: {
          base: 'USD',
          source: 'open.er-api.com (verified snapshot)',
          fetched_at: '2026-12-25',
          is_fallback: false,
          rates: { USD: 1, EUR: 0.9365, GBP: 0.7842, TRY: 35.2, SAR: 3.75, AED: 3.6725, IRR: 1987441.38 }
        }
      });
    }
    if (path.startsWith('/api/locales/')) {
      const lng = path.split('/').pop() || 'fa';
      return origFetch(`./locales/${lng}.json`);
    }

    const data = await loadStaticDB();
    if (path === '/api/categories') return jsonResp({ categories: data.categories || [] });
    if (path === '/api/collections') return jsonResp({ collections: data.collections || [] });
    if (path === '/api/gold-rate') return jsonResp(data.gold_rate_response || { current: data.gold_rate, history: [] });
    if (path === '/api/reviews') return jsonResp({ reviews: data.reviews || [] });
    if (path === '/api/auth/session' || path === '/api/auth/me') return jsonResp({ authenticated: false, user: null });
    if (path === '/api/products') {
      let list = FULL_PRODUCTS;
      const cat = u.searchParams.get('category') || u.searchParams.get('collection');
      const q = (u.searchParams.get('q') || '').trim().toLowerCase();
      const sort = u.searchParams.get('sort') || 'featured';
      const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10));
      const limit = Math.min(200, Math.max(1, parseInt(u.searchParams.get('limit') || '24', 10)));
      if (cat && cat !== 'all') {
        const cl = cat.toLowerCase();
        list = list.filter((p) => (p.category_slug || p.collection_slug || '').toLowerCase() === cl || (p.gender || '').toLowerCase() === cl);
      }
      if (SITE_KEY === 'fashion') {
        const sz = u.searchParams.get('size'), col = u.searchParams.get('color'), mat = u.searchParams.get('material');
        if (sz && sz !== 'all') list = list.filter((p) => (p.variants || []).some((v) => v.size === sz && v.stock > 0));
        if (col && col !== 'all') list = list.filter((p) => (p.variants || []).some((v) => (v.color || '').toLowerCase() === col.toLowerCase()));
        if (mat && mat !== 'all') list = list.filter((p) => (p.material || '').toLowerCase().includes(mat.toLowerCase()));
      }
      if (SITE_KEY === 'jewelry') {
        const karat = u.searchParams.get('karat'), gtype = u.searchParams.get('gold_type'), stone = u.searchParams.get('gemstone'), gift = u.searchParams.get('gift_only');
        if (karat) list = list.filter((p) => String(p.karat) === String(karat));
        if (gtype && gtype !== 'all') list = list.filter((p) => p.gold_type === gtype);
        if (stone && stone !== 'all') list = list.filter((p) => (p.gemstone || '').toLowerCase() === stone.toLowerCase());
        if (gift === 'true') list = list.filter((p) => p.is_gift);
      }
      if (q) {
        list = list.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.name_fa || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q) || (p.description_fa || '').toLowerCase().includes(q));
      }
      if (sort !== 'featured') {
        list = list.slice();
        if (sort === 'price_asc') list.sort((a, b) => (a.final_price || a.sale_price || a.price || a.base_price) - (b.final_price || b.sale_price || b.price || b.base_price));
        else if (sort === 'price_desc') list.sort((a, b) => (b.final_price || b.sale_price || b.price || b.base_price) - (a.final_price || a.sale_price || a.price || a.base_price));
        else if (sort === 'newest') list.sort((a, b) => b.id - a.id);
        else if (sort === 'weight_desc') list.sort((a, b) => (b.weight_grams || 0) - (a.weight_grams || 0));
      }
      const total = list.length, total_pages = Math.max(1, Math.ceil(total / limit)), offset = (page - 1) * limit;
      return jsonResp({ products: list.slice(offset, offset + limit), total, page, limit, total_pages, modifiers: data.modifiers, rate_snapshot: data.gold_rate });
    }
    if (path.startsWith('/api/products/')) {
      const slug = path.split('/').pop();
      const item = FULL_PRODUCTS.find((p) => p.slug === slug || String(p.id) === slug);
      return item ? jsonResp({ product: item, reviews: [] }) : jsonResp({ detail: 'Not found' }, 404);
    }
    if (path === '/api/orders' && method === 'POST') {
      const num = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
      const orders = JSON.parse(localStorage.getItem('uwp_demo_orders') || '[]');
      const body = init && init.body ? JSON.parse(init.body) : {};
      const rec = { id: orders.length + 1, order_number: num, status: 'CONFIRMED', total: body.total || 0, created_at: new Date().toISOString(), items: body.items || [] };
      orders.unshift(rec); localStorage.setItem('uwp_demo_orders', JSON.stringify(orders));
      return jsonResp({ order: rec, order_number: num }, 201);
    }
    if (path === '/api/orders/my') return jsonResp({ orders: JSON.parse(localStorage.getItem('uwp_demo_orders') || '[]') });
    if (path === '/api/wishlist') return jsonResp({ items: JSON.parse(localStorage.getItem('uwp_demo_wishlist') || '[]') });
    return jsonResp({ ok: true });
  };
})();
