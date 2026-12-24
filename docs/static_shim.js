(function () {
  const isStaticHost = location.hostname.endsWith('github.io') || location.protocol === 'file:' || window.__FORCE_STATIC_MODE__;
  if (!isStaticHost) return;
  const SITE_KEY = document.getElementById('productGrid') ? 'coffee' : document.getElementById('catalogGrid') ? 'fashion' : 'jewelry';
  let DB_PROMISE = null;
  let FULL_PRODUCTS = null;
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
  function build10kProducts(data) {
    const base = (data.flagship_products || []).map((p) => {
      const copy = Object.assign({}, p);
      if (copy.image_url && copy.image_url.startsWith('/images/')) copy.image_url = '.' + copy.image_url;
      if (Array.isArray(copy.gallery)) copy.gallery = copy.gallery.map((g) => (g.startsWith('/images/') ? '.' + g : g));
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
            const cat = catById[catId] || { name: 'Coffee', slug: 'espresso' };
            base.push({ id: pid, category_id: catId, category_name: cat.name, category_slug: cat.slug, name: `${oEn} ${sEn} — ${eEn} #${pad}`, slug: `noire-item-${pad}`, description: `${oEn} ${sEn} (${eEn}). Micro-lot #${pad}. فارسی: ${sFa} از خاستگاه ${oFa} — ${eFa}.`, tasting_notes: tbl.notes[(oi + si + ei) % tbl.notes.length], origin: oEn, roast_level: ((oi + ei) % 5) + 1, base_price: Number((baseP + ((oi * 7 + ei * 3) % 19) * 0.45).toFixed(2)), image_url: `./images/coffee_${imgNum}_desktop.webp`, badge: pid % 3 === 0 ? tbl.badges[pid % tbl.badges.length] : null, is_beverage: isBev ? 1 : 0, stock: 15 + ((pid * 13) % 180), is_active: 1 });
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
            const cat = catById[catId] || { name: 'Atelier', slug: 'coats' };
            const stk = 10 + (pid % 20);
            base.push({ id: pid, category_id: catId, category_name: cat.name, category_slug: cat.slug, name: `${mEn} ${sEn} — ${cEn} #${pad}`, slug: `atelier09-item-${pad}`, brand: 'ATELIER 09', collection: cEn, gender, material: mEn, care_instructions: 'Dry clean only.', description: `Architectural ${sEn} in ${mEn} (${cEn}). فارسی: ${sFa} با پارچه ${mFa} — کالکشن ${cFa}.`, price, sale_price: sale, image_url: `./images/fashion_${imgNum}_desktop.webp`, gallery: [`./images/fashion_${imgNum}_desktop.webp`, `./images/fashion_${img2}_desktop.webp`], delivery_eta: '2-4 Business Days', is_bestseller: pid % 7 === 0 ? 1 : 0, is_active: 1, total_stock: stk * 3, variants: [{ id: pid * 10 + 1, product_id: pid, sku: `A09-${pad}-S`, size: 'S', color, color_hex: '#1A1A1A', stock: stk }, { id: pid * 10 + 2, product_id: pid, sku: `A09-${pad}-M`, size: 'M', color, color_hex: '#1A1A1A', stock: stk }, { id: pid * 10 + 3, product_id: pid, sku: `A09-${pad}-L`, size: 'L', color, color_hex: '#1A1A1A', stock: stk }] });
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
            const col = colById[colId] || { name: 'Rings', slug: 'rings' };
            base.push(enrichJewelry({ id: pid, collection_id: colId, collection_name: col.name, collection_slug: col.slug, name: `${karat}K ${gEn} ${dEn} #${pad}`, slug: `aurelia-item-${pad}`, description: `Hallmarked ${karat}K ${gtype} ${dEn} (${weight}g). فارسی: ${dFa} با ${specFa} و نگین ${gFa} — وزن ${weight} گرم.`, weight_grams: weight, karat, gold_type: gtype, gemstone: gEn, stone_specs: stoneCost > 0 ? `${gEn}, Certified Grade A+` : 'Solid Hallmarked Gold', stone_cost: stoneCost, dimensions: 'Standard Atelier Fit', making_charge_type: 'PERCENTAGE', making_charge_value: makingPct, discount_percent: pid % 6 === 0 ? 5.0 : 0.0, manual_price_override: null, certificate_code: `AG-CERT-${pad}`, warranty_info: 'Lifetime Hallmark Warranty', return_policy: '30-Day Insured Return', shipping_eta: '2-3 Days Insured Courier', image_url: `./images/jewelry_${imgNum}_desktop.webp`, stock: 3 + ((pid * 5) % 24), is_featured: pid % 8 === 0 ? 1 : 0, is_gift: colId === 9 || pid % 4 === 0 ? 1 : 0, is_active: 1 }, rateCfg));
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
    const data = await loadStaticDB();
    if (path === '/api/categories') return jsonResp({ categories: data.categories || [] });
    if (path === '/api/collections') return jsonResp({ collections: data.collections || [] });
    if (path === '/api/gold-rate') return jsonResp(data.gold_rate_response || { current: data.gold_rate, history: [] });
    if (path === '/api/reviews') return jsonResp({ reviews: data.reviews || [] });
    if (path === '/api/auth/session' || path === '/api/auth/me') {
      const saved = JSON.parse(localStorage.getItem('uwp_demo_user') || 'null');
      return jsonResp(saved ? { authenticated: true, user: saved } : { authenticated: false, user: null });
    }
    if (path === '/api/auth/login' || path === '/api/auth/register') {
      const body = init && init.body ? JSON.parse(init.body) : {};
      const user = { id: 1, full_name: body.full_name || 'Guest VIP', email: body.email || 'vip@store.demo', role: (body.email || '').includes('admin') ? 'admin' : 'customer' };
      localStorage.setItem('uwp_demo_user', JSON.stringify(user));
      return jsonResp({ user, authenticated: true }, 200);
    }
    if (path === '/api/auth/logout') { localStorage.removeItem('uwp_demo_user'); return jsonResp({ ok: true }); }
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
        list = list.filter((p) => (p.name || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q) || (p.origin || '').toLowerCase().includes(q) || (p.material || '').toLowerCase().includes(q) || (p.gemstone || '').toLowerCase().includes(q) || (p.certificate_code || '').toLowerCase().includes(q));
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
    if (path.startsWith('/api/wishlist/')) {
      const pid = Number(path.split('/').pop());
      let wl = JSON.parse(localStorage.getItem('uwp_demo_wishlist') || '[]');
      wl = wl.includes(pid) ? wl.filter((x) => x !== pid) : wl.concat([pid]);
      localStorage.setItem('uwp_demo_wishlist', JSON.stringify(wl));
      return jsonResp({ items: wl, wishlisted: wl.includes(pid) });
    }
    if (path === '/api/admin/dashboard') {
      return jsonResp({ stats: { total_products: FULL_PRODUCTS.length, total_orders: JSON.parse(localStorage.getItem('uwp_demo_orders') || '[]').length, revenue: 148920 }, orders: JSON.parse(localStorage.getItem('uwp_demo_orders') || '[]'), products: FULL_PRODUCTS.slice(0, 24), gold_rate: data.gold_rate });
    }
    return jsonResp({ ok: true });
  };
})();
