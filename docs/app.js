
/* GitHub Pages Static API Shim — activates automatically when /api backend is not running (e.g. github.io) */
(function () {
  const isStaticHost =
    location.hostname.endsWith('github.io') ||
    location.protocol === 'file:';
  if (!isStaticHost) return;

  let _dbPromise = null;
  function loadStaticDB() {
    if (!_dbPromise) {
      _dbPromise = fetch('./static_data.json').then(r => r.json()).then(d => {
        const key = 'uwp_static_' + d.site;
        const saved = localStorage.getItem(key);
        if (saved) {
          try { return Object.assign(d, JSON.parse(saved)); } catch {}
        }
        return d;
      });
    }
    return _dbPromise;
  }

  function saveState(d) {
    try {
      localStorage.setItem('uwp_static_' + d.site, JSON.stringify({
        orders: d.orders,
        reviews: d.reviews,
        gold_rate: d.gold_rate,
        user: d.user,
      }));
    } catch {}
  }

  function calcGoldPrice(p, rateRow) {
    const kMap = { 24: 1.0, 22: 22/24, 18: 18/24, 14: 14/24 };
    const r24 = Number(rateRow.rate_24k_per_gram || 88);
    const gramRate = r24 * (kMap[p.karat] || 0.75);
    const goldVal = gramRate * Number(p.weight_grams || 0);
    const making = p.making_charge_type === 'PERCENT'
      ? goldVal * (Number(p.making_charge_value || 0) / 100)
      : Number(p.making_charge_value || 0);
    const stone = Number(p.stone_price || 0);
    const sub = goldVal + making + stone;
    const margin = sub * (Number(rateRow.seller_margin_percent || 7) / 100);
    const preTax = sub + margin - Number(p.discount_amount || 0);
    const tax = preTax * (Number(rateRow.tax_percent || 9) / 100);
    const finalPrice = p.manual_price_override ? Number(p.manual_price_override) : (preTax + tax);
    return {
      gold_value: +goldVal.toFixed(2),
      making_charge: +making.toFixed(2),
      stone_price: +stone.toFixed(2),
      seller_margin: +margin.toFixed(2),
      tax_amount: +tax.toFixed(2),
      final_price: +finalPrice.toFixed(2),
      rate_24k_used: r24,
    };
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, opts = {}) {
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    if (!urlStr.startsWith('/api/')) return origFetch(input, opts);

    const db = await loadStaticDB();
    const u = new URL(urlStr, 'http://local.invalid');
    const path = u.pathname;
    const method = (opts.method || 'GET').toUpperCase();
    let body = {};
    if (opts.body && typeof opts.body === 'string') {
      try { body = JSON.parse(opts.body); } catch {}
    }

    const jsonRes = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

    // Auth endpoints
    if (path === '/api/auth/session') {
      return jsonRes({ authenticated: !!db.user, user: db.user || null });
    }
    if (path === '/api/auth/me') {
      return db.user ? jsonRes({ user: db.user }) : jsonRes({ detail: 'Not authenticated' }, 401);
    }
    if (path === '/api/auth/login') {
      const email = (body.email || '').toLowerCase();
      const role = email.startsWith('admin@') ? 'ADMIN' : 'CUSTOMER';
      db.user = { id: 1, name: role === 'ADMIN' ? 'Executive Admin' : 'Valued Guest', email, role };
      saveState(db);
      return jsonRes({ user: db.user });
    }
    if (path === '/api/auth/register') {
      db.user = { id: Date.now(), name: body.full_name || 'Guest', email: body.email, role: 'CUSTOMER' };
      saveState(db);
      return jsonRes({ user: db.user }, 201);
    }
    if (path === '/api/auth/logout') {
      db.user = null;
      saveState(db);
      return jsonRes({ ok: true });
    }

    // Categories / Collections
    if (path === '/api/categories') return jsonRes({ categories: db.categories || [] });
    if (path === '/api/collections') return jsonRes({ collections: db.collections || [] });

    // Gold rate
    if (path === '/api/gold-rate') {
      const cur = db.gold_rate || { rate_24k_per_gram: 88, seller_margin_percent: 7, tax_percent: 9, source: 'MANUAL_ADMIN', updated_at: '2026-12-24' };
      const r24 = Number(cur.rate_24k_per_gram);
      return jsonRes({
        current: cur,
        is_stale: true,
        rate_notice: 'Static Showcase Reference Rate (GitHub Pages Demo Mode) — Run locally for live SQLite/API backend.',
        karat_rates_per_gram: {
          '24K': +(r24 * 0.999).toFixed(2),
          '22K': +(r24 * 22 / 24).toFixed(2),
          '18K': +(r24 * 18 / 24).toFixed(2),
          '14K': +(r24 * 14 / 24).toFixed(2),
        },
        history: db.gold_history || [cur],
      });
    }

    // Products list
    if (path === '/api/products') {
      let list = (db.products || []).map(p => {
        if (db.site === 'jewelry') return Object.assign({}, p, { pricing: calcGoldPrice(p, db.gold_rate) });
        return p;
      });
      const q = (u.searchParams.get('q') || '').trim().toLowerCase();
      const cat = u.searchParams.get('category') || u.searchParams.get('collection');
      if (cat && cat !== 'all') {
        list = list.filter(p => String(p.category_slug || p.collection_slug || '') === cat);
      }
      if (q) {
        list = list.filter(p => (p.name + ' ' + (p.description || '') + ' ' + (p.material || '')).toLowerCase().includes(q));
      }
      const karat = u.searchParams.get('karat');
      if (karat && karat !== 'all') list = list.filter(p => String(p.karat) === String(karat));
      const gtype = u.searchParams.get('gold_type');
      if (gtype && gtype !== 'all') list = list.filter(p => p.gold_type === gtype);
      const stone = u.searchParams.get('gemstone');
      if (stone && stone !== 'all') list = list.filter(p => (p.gemstone || '').toLowerCase() === stone.toLowerCase());
      if (u.searchParams.get('gift_only') === 'true') list = list.filter(p => p.is_gift == 1);
      return jsonRes({ products: list });
    }

    // Single product by slug
    if (path.startsWith('/api/products/')) {
      const slug = path.replace('/api/products/', '');
      let p = (db.products || []).find(x => x.slug === slug);
      if (!p) return jsonRes({ detail: 'Not found' }, 404);
      if (db.site === 'jewelry') p = Object.assign({}, p, { pricing: calcGoldPrice(p, db.gold_rate) });
      const revs = (db.reviews || []).filter(r => !r.product_id || r.product_id === p.id);
      return jsonRes({ product: p, reviews: revs });
    }

    // Reviews
    if (path === '/api/reviews' && method === 'GET') return jsonRes({ reviews: db.reviews || [] });
    if (path === '/api/reviews' && method === 'POST') {
      const nr = Object.assign({ id: Date.now(), created_at: new Date().toISOString().slice(0, 10) }, body);
      db.reviews = [nr, ...(db.reviews || [])];
      saveState(db);
      return jsonRes({ review: nr }, 201);
    }

    // Wishlist
    if (path === '/api/wishlist') return jsonRes({ items: [] });
    if (path.startsWith('/api/wishlist/')) return jsonRes({ status: 'toggled' });

    // Orders
    if (path === '/api/orders' && method === 'POST') {
      const prefix = db.site === 'coffee' ? 'NC' : (db.site === 'fashion' ? 'A09' : 'AG');
      const num = `${prefix}-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const ord = {
        id: Date.now(),
        order_number: num,
        customer_name: body.customer_name || 'Guest',
        status: 'CONFIRMED',
        fulfillment_mode: body.fulfillment_type || 'TAKEAWAY',
        shipping_method: body.shipping_method || 'STANDARD',
        total: 120.0,
        gold_rate_snapshot: db.gold_rate ? db.gold_rate.rate_24k_per_gram : 0,
        created_at: new Date().toISOString(),
      };
      db.orders = [ord, ...(db.orders || [])];
      saveState(db);
      return jsonRes({ order_number: num, order: ord, total: ord.total }, 201);
    }
    if (path === '/api/orders/my') return jsonRes({ orders: db.orders || [] });
    if (path.startsWith('/api/orders/track/')) {
      const num = decodeURIComponent(path.replace('/api/orders/track/', ''));
      const o = (db.orders || []).find(x => (x.order_number || '').toUpperCase() === num.toUpperCase());
      return o ? jsonRes({ order: o }) : jsonRes({ detail: 'Order not found' }, 404);
    }

    // Forms (reservations, newsletter, contact, custom requests, appointments)
    if (['/api/reservations', '/api/newsletter', '/api/contact', '/api/custom-requests', '/api/appointments'].includes(path)) {
      return jsonRes({ ok: true, reservation_code: 'RES-2026-8841', reference_code: 'BSP-2026-4410', booking_code: 'APT-2026-7712' }, 201);
    }

    // Admin
    if (path === '/api/admin/dashboard') {
      return jsonRes({
        metrics: {
          total_revenue: 14850,
          total_orders: (db.orders || []).length,
          total_products: (db.products || []).length,
          total_customers: 42,
        },
        orders: db.orders || [],
        products: db.products || [],
        reservations: [],
        custom_requests: [],
        appointments: [],
        gold_history: db.gold_history || [],
      });
    }
    if (path === '/api/admin/gold-rate' && method === 'POST') {
      db.gold_rate = Object.assign({}, db.gold_rate, body, { updated_at: new Date().toISOString() });
      db.gold_history = [db.gold_rate, ...(db.gold_history || [])];
      saveState(db);
      return jsonRes({ rate: db.gold_rate }, 201);
    }

    return jsonRes({ ok: true });
  };
})();

/* AURELIA GOLD — Full-Stack Luxury Gold & Dynamic Pricing Client */
const gs = {
  products: [],
  collection: 'all',
  vault: JSON.parse(localStorage.getItem('ag_vault') || '[]'),
  compare: [],
  user: null,
};
const $ = (id) => document.getElementById(id);

async function api(url, opts = {}) {
  const isForm = opts.body instanceof FormData;
  const res = await fetch(url, {
    headers: isForm ? {} : { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || 'Request failed');
  return data;
}

function saveVault() { localStorage.setItem('ag_vault', JSON.stringify(gs.vault)); renderVault(); }

async function loadGoldRate() {
  const data = await api('/api/gold-rate');
  const r = data.current;
  $('rateTickerText').textContent = `24K Reference: $${Number(r.rate_24k_per_gram).toFixed(2)}/g (${r.source}) · Updated: ${r.updated_at.slice(0, 19).replace('T', ' ')} UTC · ${data.is_stale ? 'Cached/Manual Reference (Not Live Spot)' : 'Live Feed Active'}`;
  $('rateStatusBadge').textContent = data.is_stale ? 'REFERENCE RATE (OFFLINE/MANUAL)' : 'LIVE API RATE';
  $('karatRatesGrid').innerHTML = Object.entries(data.karat_rates_per_gram).map(([k, v]) =>
    `<div><strong>$${Number(v).toFixed(2)} / g</strong><span>${k} Solid Gold Reference</span></div>`
  ).join('');
}

async function loadCollections() {
  const { collections } = await api('/api/collections');
  const wrap = $('collectionTabs');
  wrap.innerHTML = `<button class="ag-col-tab active" data-col="all">All Vault</button>` +
    collections.map(c => `<button class="ag-col-tab" data-col="${c.slug}">${c.name}</button>`).join('');
  wrap.querySelectorAll('.ag-col-tab').forEach(b => {
    b.onclick = () => {
      wrap.querySelectorAll('.ag-col-tab').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      gs.collection = b.dataset.col;
      loadProducts();
    };
  });
}

async function loadProducts() {
  const p = new URLSearchParams({ sort: $('gSort').value });
  if (gs.collection !== 'all') p.set('collection', gs.collection);
  if ($('gKarat').value) p.set('karat', $('gKarat').value);
  if ($('gType').value !== 'all') p.set('gold_type', $('gType').value);
  if ($('gStone').value !== 'all') p.set('gemstone', $('gStone').value);
  if ($('gGift').checked) p.set('gift_only', 'true');
  if ($('gSearch').value.trim()) p.set('q', $('gSearch').value.trim());
  const data = await api(`/api/products?${p}`);
  gs.products = data.products;
  renderGrid();
}

function renderGrid() {
  const grid = $('jewelryGrid');
  if (!gs.products.length) {
    grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;padding:3rem;color:var(--ag-silver);">No creations matched your technical filters.</p>`;
    return;
  }
  grid.innerHTML = gs.products.map(p => `
    <article class="ag-card">
      <div class="ag-card-media" onclick="openPiece('${p.slug}')">
        <img src="${p.image_url}" alt="${p.name}" loading="lazy" />
      </div>
      <div class="ag-card-body">
        <div class="ag-spec-line">${p.karat}K ${p.gold_type} · ${p.weight_grams}g${p.gemstone !== 'None' ? ' · ' + p.gemstone : ''}</div>
        <h3>${p.name}</h3>
        <div style="font-size:0.78rem;color:var(--ag-silver);">${p.certificate_code}</div>
        <div class="ag-price">$${Number(p.final_price).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
        <div class="ag-card-foot">
          <button class="ag-ghost" style="min-height:36px;padding:0.25rem 0.6rem;" onclick="toggleCmp(${p.id})">Compare</button>
          <button class="ag-gold-outline" style="min-height:36px;padding:0.25rem 0.85rem;" onclick="openPiece('${p.slug}')">Price Breakdown</button>
        </div>
      </div>
    </article>
  `).join('');
}

window.openPiece = async function (slug) {
  const { product: p } = await api(`/api/products/${slug}`);
  const b = p.pricing.breakdown;
  const fi = p.pricing.formula_inputs;
  $('pieceBody').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:2rem;align-items:start;">
      <div>
        <img src="${p.image_url}" alt="${p.name}" style="width:100%;aspect-ratio:4/3;object-fit:cover;cursor:zoom-in;border:1px solid var(--ag-line);" onclick="this.style.transform=this.style.transform?'':'scale(1.25)'" />
        <p style="font-size:0.72rem;color:var(--ag-silver);margin-top:0.5rem;">Click image for macro zoom · ${p.dimensions}</p>
      </div>
      <div>
        <p class="ag-eyebrow">${p.collection_name} · ${p.karat}K ${p.gold_type}</p>
        <h2 style="font-size:1.7rem;margin-bottom:0.5rem;">${p.name}</h2>
        <p style="font-size:0.84rem;color:var(--ag-silver);margin-bottom:1rem;">${p.description}</p>
        <div style="background:var(--ag-obsidian);border:1px solid var(--ag-line);padding:1rem;margin-bottom:1rem;">
          <strong style="font-size:0.74rem;letter-spacing:0.14em;color:var(--ag-champagne);display:block;margin-bottom:0.5rem;">TRANSPARENT GOLD VALUATION BREAKDOWN</strong>
          <table class="ag-table" style="margin-top:0;">
            <tr><td>Raw Gold (${fi.weight_grams}g × ${fi.purity_factor} × $${fi.ref_24k_rate_per_gram}/g)</td><td style="text-align:right;">$${b.raw_gold_value.toFixed(2)}</td></tr>
            <tr><td>Craftsmanship / Making (${fi.making_charge_type === 'FIXED_PER_GRAM' ? '$' + fi.making_charge_value + '/g' : fi.making_charge_value + '%'})</td><td style="text-align:right;">$${b.making_charge.toFixed(2)}</td></tr>
            ${b.stone_cost > 0 ? `<tr><td>Gemstone (${p.stone_specs})</td><td style="text-align:right;">$${b.stone_cost.toFixed(2)}</td></tr>` : ''}
            <tr><td>Maison Margin (${fi.seller_margin_percent}%)</td><td style="text-align:right;">$${b.seller_margin.toFixed(2)}</td></tr>
            ${b.discount_amount > 0 ? `<tr><td>Privilege Discount</td><td style="text-align:right;">-$${b.discount_amount.toFixed(2)}</td></tr>` : ''}
            <tr><td>Applicable Tax (${fi.tax_percent}%)</td><td style="text-align:right;">$${b.tax_amount.toFixed(2)}</td></tr>
            <tr><td><strong>Final Acquisition Price</strong></td><td style="text-align:right;color:var(--ag-champagne);"><strong>$${b.final_price.toFixed(2)}</strong></td></tr>
          </table>
          <p style="font-size:0.7rem;color:var(--ag-silver);margin-top:0.5rem;">${p.pricing.rate_notice}</p>
        </div>
        <button class="ag-gold-btn ag-full" id="btnAddVault" ${p.stock===0?'disabled':''}>${p.stock > 0 ? `Add to Vault (${p.stock} Available)` : 'Vault Reserved (Out of Stock)'}</button>
        <div style="margin-top:0.9rem;font-size:0.76rem;color:var(--ag-silver);">
          <p><strong>Certificate:</strong> ${p.certificate_code}</p>
          <p><strong>Warranty:</strong> ${p.warranty_info}</p>
          <p><strong>Delivery:</strong> ${p.shipping_eta} · ${p.return_policy}</p>
        </div>
      </div>
    </div>
  `;
  $('btnAddVault').onclick = () => {
    const ex = gs.vault.find(x => x.product_id === p.id);
    if (ex) ex.quantity = Math.min(p.stock, ex.quantity + 1);
    else gs.vault.push({ product_id: p.id, name: p.name, karat: p.karat, weight_grams: p.weight_grams, unit_price: p.final_price, quantity: 1, max_stock: p.stock });
    saveVault();
    $('pieceModal').classList.add('hidden');
    $('vaultDrawer').classList.remove('hidden');
  };
  $('pieceModal').classList.remove('hidden');
};

function renderVault() {
  $('vaultCount').textContent = gs.vault.reduce((s, i) => s + i.quantity, 0);
  if (!gs.vault.length) {
    $('vaultItems').innerHTML = `<p style="color:var(--ag-silver);">Your acquisition vault is empty.</p>`;
    $('vaultTotals').textContent = 'Total: $0.00';
    return;
  }
  $('vaultItems').innerHTML = gs.vault.map((i, idx) => `
    <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--ag-line);padding-bottom:0.75rem;">
      <div><strong>${i.name}</strong><div style="font-size:0.75rem;color:var(--ag-silver);">${i.karat}K · ${i.weight_grams}g × ${i.quantity}</div></div>
      <div style="text-align:right;">
        <strong>$${(i.unit_price * i.quantity).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
        <div style="margin-top:0.25rem;"><button onclick="vQty(${idx},-1)">−</button> <button onclick="vQty(${idx},1)">+</button></div>
      </div>
    </div>
  `).join('');
  const tot = gs.vault.reduce((s, i) => s + i.unit_price * i.quantity, 0);
  $('vaultTotals').innerHTML = `<strong>Estimated Total (incl. tax): $${tot.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>`;
}
window.vQty = (idx, d) => { gs.vault[idx].quantity = Math.min(gs.vault[idx].max_stock, gs.vault[idx].quantity + d); if (gs.vault[idx].quantity <= 0) gs.vault.splice(idx, 1); saveVault(); };
window.toggleCmp = (pid) => { gs.compare = gs.compare.includes(pid) ? gs.compare.filter(x => x !== pid) : (gs.compare.length < 3 ? [...gs.compare, pid] : gs.compare); $('cmpCount').textContent = gs.compare.length; };

async function checkAuth() {
  try {
    const { user } = await api('/api/auth/session');
    if (!user) throw new Error('unauthenticated');
    gs.user = user;
    $('btnAuth').textContent = `${user.name.split(' ')[0]} (Out)`;
    if (user.role === 'ADMIN' || user.role === 'STAFF') $('btnAdmin').classList.remove('hidden');
  } catch {
    gs.user = null; $('btnAuth').textContent = 'Client'; $('btnAdmin').classList.add('hidden');
  }
}

async function loadAdmin() {
  const data = await api('/api/admin/dashboard');
  $('agAdminBody').innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:1rem;margin-bottom:1.25rem;">
      <div style="border:1px solid var(--ag-line);padding:0.9rem;"><span>Vault Revenue</span><strong style="display:block;font-size:1.35rem;color:var(--ag-champagne);">$${data.kpis.total_revenue.toLocaleString('en-US',{minimumFractionDigits:2})}</strong></div>
      <div style="border:1px solid var(--ag-line);padding:0.9rem;"><span>Orders</span><strong style="display:block;font-size:1.35rem;">${data.kpis.total_orders}</strong></div>
      <div style="border:1px solid var(--ag-line);padding:0.9rem;"><span>Bespoke Briefs</span><strong style="display:block;font-size:1.35rem;">${data.kpis.bespoke_inquiries}</strong></div>
      <div style="border:1px solid var(--ag-line);padding:0.9rem;"><span>Appointments</span><strong style="display:block;font-size:1.35rem;">${data.kpis.appointments}</strong></div>
    </div>
    <h4>Gold Reference Rate History</h4>
    <table class="ag-table"><thead><tr><th>24K $/g</th><th>Source</th><th>Margin / Tax</th><th>Updated By</th><th>Timestamp</th></tr></thead>
      <tbody>${data.rate_history.map(r => `<tr><td>$${Number(r.rate_24k_per_gram).toFixed(2)}</td><td>${r.source}</td><td>${r.seller_margin_percent}% / ${r.tax_percent}%</td><td>${r.updated_by}</td><td>${r.updated_at.slice(0,19)}</td></tr>`).join('')}</tbody>
    </table>
    <h4 style="margin-top:1.25rem;">Recent Orders</h4>
    <table class="ag-table"><thead><tr><th>Order #</th><th>Client</th><th>Rate Snapshot</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>${data.recent_orders.map(o => `<tr><td>${o.order_number}</td><td>${o.customer_name}</td><td>$${Number(o.gold_rate_snapshot).toFixed(2)}/g</td><td>$${Number(o.total_amount).toFixed(2)}</td><td>${o.status}</td></tr>`).join('')}</tbody>
    </table>
  `;
}

function bind() {
  $('btnReduceMotion').onclick = () => {
    const on = document.body.classList.toggle('reduced-motion');
    $('btnReduceMotion').textContent = on ? 'Motion: Off' : 'Motion: On';
  };
  $('btnVault').onclick = () => $('vaultDrawer').classList.remove('hidden');
  $('btnAdmin').onclick = () => { $('adminModal').classList.remove('hidden'); loadAdmin(); };
  $('btnAuth').onclick = async () => {
    if (gs.user) { await api('/api/auth/logout', { method: 'POST' }); checkAuth(); }
    else $('authModal').classList.remove('hidden');
  };
  $('btnCompare').onclick = () => {
    const items = gs.products.filter(p => gs.compare.includes(p.id));
    $('cmpBody').innerHTML = items.length
      ? `<table class="ag-table"><thead><tr><th>Creation</th><th>Karat</th><th>Weight</th><th>Stone</th><th>Price</th></tr></thead><tbody>${items.map(i => `<tr><td>${i.name}</td><td>${i.karat}K</td><td>${i.weight_grams}g</td><td>${i.gemstone}</td><td>$${i.final_price.toFixed(2)}</td></tr>`).join('')}</tbody></table>`
      : '<p>Select Compare on up to 3 creations.</p>';
    $('cmpModal').classList.remove('hidden');
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => $(b.dataset.close).classList.add('hidden'));
  document.querySelectorAll('.con-btn').forEach(b => b.onclick = () => {
    document.querySelectorAll('.con-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    $('agHero').className = `ag-hero ag-concept-${b.dataset.con}`;
  });
  ['gKarat','gType','gStone','gSort','gGift'].forEach(id => $(id).onchange = loadProducts);
  $('gSearch').oninput = loadProducts;

  $('agLoginForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }) }); $('authModal').classList.add('hidden'); checkAuth(); }
    catch (err) { $('agAuthMsg').textContent = err.message; }
  };
  $('rateUpdateForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/admin/gold-rate', {
        method: 'POST',
        body: JSON.stringify({
          rate_24k_per_gram: Number(fd.get('rate_24k_per_gram')),
          seller_margin_percent: Number(fd.get('seller_margin_percent')),
          tax_percent: Number(fd.get('tax_percent')),
          source: fd.get('source'),
          api_online: fd.get('source') === 'API_FEED',
        }),
      });
      $('rateUpdMsg').textContent = 'Reference gold rate updated & all catalog valuations recalculated.';
      await Promise.all([loadGoldRate(), loadProducts(), loadAdmin()]);
    } catch (err) { $('rateUpdMsg').textContent = err.message; }
  };
  $('agCheckoutForm').onsubmit = async (e) => {
    e.preventDefault();
    if (!gs.vault.length) return;
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: fd.get('customer_name'),
          customer_email: fd.get('customer_email'),
          shipping_address: fd.get('shipping_address'),
          gift_packaging: !!fd.get('gift_packaging'),
          gift_message: fd.get('gift_message') || '',
          items: gs.vault.map(i => ({ product_id: i.product_id, quantity: i.quantity })),
        }),
      });
      $('agCheckoutMsg').textContent = `Confirmed ${res.order.order_number} · Locked Rate $${res.order.gold_rate_snapshot}/g · Total $${res.order.total_amount.toFixed(2)}`;
      gs.vault = []; saveVault(); e.target.reset(); loadProducts();
    } catch (err) { $('agCheckoutMsg').textContent = err.message; }
  };
  $('bespokeForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api('/api/custom-requests', { method: 'POST', body: new FormData(e.target) });
      $('bespokeMsg').textContent = `Bespoke Brief Registered: ${res.reference_code} (Advisor will respond within 4 business hours).`;
      e.target.reset();
    } catch (err) { $('bespokeMsg').textContent = err.message; }
  };
  $('appointmentForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/appointments', {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(fd.entries())),
      });
      $('apptMsg').textContent = `Private Salon Confirmed: ${res.booking_code}`;
      e.target.reset();
    } catch (err) { $('apptMsg').textContent = err.message; }
  };
}

(async function init() {
  bind();
  renderVault();
  await Promise.all([loadGoldRate(), loadCollections(), loadProducts(), checkAuth()]);
})();

// Session 2: Order Tracking Modal, Saved Creations Wishlist & Mobile Quick-Vault Bar
const agSaved = JSON.parse(localStorage.getItem('ag_saved') || '[]');

function renderSavedCount() {
  if ($('savedCount')) $('savedCount').textContent = String(agSaved.length);
}

window.toggleSavedPiece = function (productId) {
  const idx = agSaved.indexOf(productId);
  if (idx >= 0) agSaved.splice(idx, 1);
  else agSaved.push(productId);
  localStorage.setItem('ag_saved', JSON.stringify(agSaved));
  renderSavedCount();
  renderSavedModal();
};

function renderSavedModal() {
  const box = $('agSavedBody');
  if (!box) return;
  const items = (gs.products || []).filter(p => agSaved.includes(p.id));
  if (!items.length) {
    box.innerHTML = '<p style="font-size:0.85rem;color:#666;">No creations saved yet. Open any piece to bookmark it to your private list.</p>';
    return;
  }
  box.innerHTML = items.map(p => `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #eee;padding:0.65rem 0;">
      <div>
        <strong>${p.name}</strong>
        <div style="font-size:0.78rem;color:#666;">${p.karat}K · ${p.weight_grams}g · $${Number(p.pricing?.final_price || 0).toFixed(2)}</div>
      </div>
      <div style="display:flex;gap:0.4rem;">
        <button class="ag-gold-btn" onclick="$('savedModal').classList.add('hidden');openPiece('${p.slug}')">View</button>
        <button class="ag-ghost" onclick="toggleSavedPiece(${p.id})">Remove</button>
      </div>
    </div>
  `).join('');
}

(function wireSession2Jewelry() {
  renderSavedCount();
  if ($('btnTrackOrder')) {
    $('btnTrackOrder').onclick = () => $('trackModal').classList.remove('hidden');
  }
  if ($('btnSaved')) {
    $('btnSaved').onclick = () => {
      renderSavedModal();
      $('savedModal').classList.remove('hidden');
    };
  }
  if ($('agTrackForm')) {
    $('agTrackForm').onsubmit = async (e) => {
      e.preventDefault();
      const num = new FormData(e.target).get('order_number').trim();
      const out = $('agTrackResult');
      out.textContent = 'Checking insured vault registry...';
      try {
        const res = await api(`/api/orders/track/${encodeURIComponent(num)}`);
        const o = res.order || res;
        out.innerHTML = `<strong>${o.order_number}</strong><br/>Status: ${o.status}<br/>Total: $${Number(o.total).toFixed(2)} · Gold Lock: $${Number(o.gold_rate_snapshot || 0).toFixed(2)}/g`;
      } catch (err) {
        out.textContent = err.message;
      }
    };
  }
  if (typeof openPiece === 'function') {
    const _op = openPiece;
    window.openPiece = async function (slug) {
      await _op(slug);
      const p = (gs.products || []).find(x => x.slug === slug);
      const body = $('pieceBody');
      if (p && body && !$('btnSavePieceInModal')) {
        const btn = document.createElement('button');
        btn.id = 'btnSavePieceInModal';
        btn.className = 'ag-gold-outline';
        btn.style.marginTop = '0.75rem';
        const refreshLabel = () => {
          btn.textContent = agSaved.includes(p.id) ? '♥ Saved to Private List' : '♡ Save to Private List';
        };
        refreshLabel();
        btn.onclick = () => { toggleSavedPiece(p.id); refreshLabel(); };
        body.appendChild(btn);
      }
    };
  }
  if (typeof renderVault === 'function') {
    const _rv = renderVault;
    renderVault = function () {
      _rv();
      const cnt = (gs.vault || []).reduce((s, i) => s + i.quantity, 0);
      if ($('agMobCount')) $('agMobCount').textContent = `Vault (${cnt})`;
    };
    renderVault();
  }
  if ($('btnAgMobVault')) {
    $('btnAgMobVault').onclick = () => $('vaultDrawer').classList.remove('hidden');
  }
})();

// Session 6: Wire Jewelry Registration Tab & Form
(function wireJewelryRegister() {
  const tL = $('agTabLogin'), tR = $('agTabReg'), fL = $('agLoginForm'), fR = $('agRegisterForm');
  if (tL && tR && fL && fR) {
    tL.onclick = () => { fL.classList.remove('hidden'); fR.classList.add('hidden'); };
    tR.onclick = () => { fR.classList.remove('hidden'); fL.classList.add('hidden'); };
    fR.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/auth/register', { method: 'POST', body: JSON.stringify(Object.fromEntries(fd.entries())) });
        $('agAuthMsg').textContent = 'Account created & signed in.';
        await checkAuth();
        setTimeout(() => $('authModal').classList.add('hidden'), 500);
      } catch (err) { $('agAuthMsg').textContent = err.message; }
    };
  }
})();
