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
