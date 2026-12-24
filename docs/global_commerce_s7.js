/* ==========================================================================
   SESSION 7 — GLOBAL COMMERCE CONTROLLER (Mobile-First, 6 Languages,
   Decoupled Country/Currency Engine, Live FX, Guest Checkout & Local Wishlist)
   ========================================================================== */
(function () {
  if (window.__S7_GLOBAL_LOADED__) return;
  window.__S7_GLOBAL_LOADED__ = true;

  const SITE_KEY = document.getElementById('productGrid')
    ? 'coffee'
    : document.getElementById('catalogGrid')
    ? 'fashion'
    : 'jewelry';

  const BRAND_MAP = { coffee: 'NOIRÉ COFFEE', fashion: 'ATELIER 09', jewelry: 'AURELIA GOLD' };
  const GRID_ID = SITE_KEY === 'coffee' ? 'productGrid' : SITE_KEY === 'fashion' ? 'catalogGrid' : 'jewelryGrid';
  const SEARCH_ID = SITE_KEY === 'coffee' ? 'menuSearch' : SITE_KEY === 'fashion' ? 'fSearch' : 'gSearch';
  const SORT_ID = SITE_KEY === 'coffee' ? 'menuSort' : SITE_KEY === 'fashion' ? 'fSort' : 'gSort';

  const urlParams = new URLSearchParams(location.search);
  const state = {
    lang: urlParams.get('lang') || localStorage.getItem('s7_lang') || localStorage.getItem('uwp_lang') || 'fa',
    country: urlParams.get('country') || localStorage.getItem('s7_country') || 'IR',
    currency: urlParams.get('currency') || localStorage.getItem('s7_currency') || 'IRR',
    locale: null,
    markets: [],
    languages: [],
    currencies: [],
    rates: { USD: 1, EUR: 0.936, GBP: 0.784, TRY: 35.0, SAR: 3.75, AED: 3.67, IRR: 1987000 },
    rateSource: 'Cached',
    rateTimestamp: '',
    categories: [],
    guestCart: JSON.parse(localStorage.getItem('s7_guest_cart_' + SITE_KEY) || '[]'),
    wishlist: JSON.parse(localStorage.getItem('s7_wishlist_' + SITE_KEY) || '[]'),
    lastProducts: [],
  };

  window.__S7_STATE = state;

  function toFaDigits(str) {
    return String(str).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]).replace(/,/g, '٬');
  }

  function roundCur(amount, cur) {
    if (cur === 'IRR') return Math.round(amount / 1000) * 1000;
    return Math.round(amount * 100) / 100;
  }

  function convertUsdTo(usdAmount, cur) {
    const r = Number(state.rates[cur] || 1);
    return roundCur(Number(usdAmount || 0) * r, cur);
  }

  function formatMoney(usdAmount, curOverride, langOverride) {
    const cur = (curOverride || state.currency || 'USD').toUpperCase();
    const lang = langOverride || state.lang || 'en';
    const val = convertUsdTo(usdAmount, cur);
    const meta = state.currencies.find((c) => c.code === cur) || { code: cur, symbol: cur, decimals: cur === 'IRR' ? 0 : 2 };
    const dec = meta.decimals;
    let num = dec === 0 ? Math.round(val).toLocaleString('en-US') : val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (lang === 'de') {
      num = num.replace(/,/g, '_').replace(/\./g, ',').replace(/_/g, '.');
      return `${num} ${meta.symbol} ${cur}`;
    }
    if (lang === 'fr') {
      num = num.replace(/,/g, ' ').replace(/\./g, ',');
      return `${num} ${meta.symbol} ${cur}`;
    }
    if (lang === 'fa') {
      return `${toFaDigits(num)} ${meta.symbol} (${cur})`;
    }
    return `${meta.symbol}${num} ${cur}`;
  }

  window.__S7_FORMAT_MONEY = formatMoney;

  function saveGuestCart() {
    localStorage.setItem('s7_guest_cart_' + SITE_KEY, JSON.stringify(state.guestCart));
    updateCartBadges();
  }

  function saveWishlist() {
    localStorage.setItem('s7_wishlist_' + SITE_KEY, JSON.stringify(state.wishlist));
  }

  function updateCartBadges() {
    const count = state.guestCart.reduce((s, x) => s + Number(x.quantity || 1), 0);
    document.querySelectorAll('.s7-cart-cnt').forEach((el) => { el.textContent = state.lang === 'fa' ? toFaDigits(count) : String(count); });
  }

  // Intercept /api/products to capture product list & apply mobile images + localized text + multi-currency prices
  const prevFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const resp = await prevFetch(input, init);
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.includes('/api/products') && !url.match(/\/api\/products\/[^?]+/)) {
      try {
        const data = await resp.clone().json();
        if (data && Array.isArray(data.products)) {
          state.lastProducts = data.products;
          setTimeout(enhanceProductCards, 60);
        }
      } catch (_) {}
    }
    return resp;
  };

  function removePublicCustomerAuth() {
    // Remove public customer login/register triggers while keeping protected Admin console
    const selectors = ['#btnLogin', '#btnRegister', '#btnAuth', '#btnOpenAuth', '#btnAccount', '.auth-btn', '[data-open-auth]'];
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!/admin/i.test(el.textContent || '')) el.remove();
      });
    });
    document.querySelectorAll('header a, header button, nav a, nav button').forEach((el) => {
      const txt = (el.textContent || '').trim();
      if (/^(sign in|login|register|sign up|account|ورود|ثبت‌نام|ورود \/ ثبت‌نام)$/i.test(txt)) {
        el.style.display = 'none';
      }
    });
  }

  function enhanceProductCards() {
    const grid = document.getElementById(GRID_ID);
    if (!grid || !state.locale) return;
    const isMobile = window.innerWidth < 768;
    const cards = Array.from(grid.children);
    const loc = state.locale.catalog;

    cards.forEach((card, i) => {
      const prod = state.lastProducts[i];
      if (!prod) return;

      // 1. Mobile-optimized image (never load desktop image unnecessarily on phone!)
      const img = card.querySelector('img');
      if (img && isMobile && prod.mobile_image_url) {
        const mobSrc = location.hostname.endsWith('github.io') ? '.' + prod.mobile_image_url : prod.mobile_image_url;
        if (img.getAttribute('src') !== mobSrc) img.setAttribute('src', mobSrc);
        img.setAttribute('loading', 'lazy');
      }

      // 2. Bilingual DB title & description when Persian is active
      if (state.lang === 'fa' && prod.name_fa) {
        const h = card.querySelector('h3, h4, .product-title, .card-title');
        if (h) h.textContent = prod.name_fa;
      }
      if (state.lang === 'fa' && prod.description_fa) {
        const p = card.querySelector('p, .product-desc, .card-desc');
        if (p) p.textContent = prod.description_fa;
      }

      // 3. Multi-currency price with explicit ISO code + Demo transparency badge
      const baseUsd = Number(prod.final_price || prod.sale_price || prod.price || prod.base_price || 10);
      let priceEl = card.querySelector('.s7-price-local');
      if (!priceEl) {
        priceEl = document.createElement('div');
        priceEl.className = 's7-price-local';
        const demoPill = document.createElement('div');
        demoPill.className = 's7-demo-pill';
        demoPill.textContent = loc.demo_tag;
        card.appendChild(demoPill);
        card.appendChild(priceEl);
      }
      priceEl.textContent = formatMoney(baseUsd);

      // 4. Mobile-friendly Guest Add-to-Cart & Local Wishlist buttons
      let act = card.querySelector('.s7-card-actions');
      if (!act) {
        act = document.createElement('div');
        act.className = 's7-card-actions';
        card.appendChild(act);
      }
      const inWl = state.wishlist.includes(prod.id);
      act.innerHTML = `
        <button type="button" class="s7-card-btn" data-s7-add="${prod.id}">${loc.add_to_cart}</button>
        <button type="button" class="s7-card-btn" style="flex:0 0 42px;" data-s7-wl="${prod.id}" aria-label="Wishlist">${inWl ? '♥' : '♡'}</button>
      `;
      act.querySelector('[data-s7-add]').onclick = (e) => {
        e.stopPropagation();
        const existing = state.guestCart.find((x) => x.product_id === prod.id);
        if (existing) existing.quantity += 1;
        else state.guestCart.push({ product_id: prod.id, name: state.lang === 'fa' && prod.name_fa ? prod.name_fa : prod.name, base_usd: baseUsd, quantity: 1 });
        saveGuestCart();
      };
      act.querySelector('[data-s7-wl]').onclick = (e) => {
        e.stopPropagation();
        if (state.wishlist.includes(prod.id)) state.wishlist = state.wishlist.filter((id) => id !== prod.id);
        else state.wishlist.push(prod.id);
        saveWishlist();
        enhanceProductCards();
      };
    });
  }

  function buildGlobalChrome() {
    if (document.getElementById('s7TopBar')) return;
    const bar = document.createElement('div');
    bar.id = 's7TopBar';
    bar.className = 's7-topbar';
    document.body.prepend(bar);

    const drawerBg = document.createElement('div');
    drawerBg.id = 's7DrawerBackdrop';
    drawerBg.className = 's7-drawer-backdrop s7-hidden';
    drawerBg.innerHTML = `<aside class="s7-drawer" id="s7DrawerContent" role="dialog" aria-label="Mobile Menu"></aside>`;
    drawerBg.onclick = (e) => { if (e.target === drawerBg) drawerBg.classList.add('s7-hidden'); };
    document.body.appendChild(drawerBg);

    const bbar = document.createElement('nav');
    bbar.id = 's7BottomBar';
    bbar.className = 's7-bottom-bar';
    bbar.setAttribute('aria-label', 'Mobile Navigation');
    document.body.appendChild(bbar);

    const modalBg = document.createElement('div');
    modalBg.id = 's7ModalBackdrop';
    modalBg.className = 's7-modal-backdrop s7-hidden';
    modalBg.innerHTML = `<div class="s7-modal-box" id="s7ModalBox" role="dialog" aria-modal="true"></div>`;
    modalBg.onclick = (e) => { if (e.target === modalBg) modalBg.classList.add('s7-hidden'); };
    document.body.appendChild(modalBg);
  }

  function renderGlobalChrome() {
    if (!state.locale) return;
    const L = state.locale;
    const bar = document.getElementById('s7TopBar');
    if (bar) {
      bar.innerHTML = `
        <div class="s7-topbar-group">
          <button type="button" class="s7-pill-btn" id="s7OpenDrawer" aria-label="Menu">☰ ${L.nav.categories}</button>
          <strong style="font-size:13px;color:#d4af37;white-space:nowrap;">${BRAND_MAP[SITE_KEY]}</strong>
        </div>
        <div class="s7-topbar-group">
          <button type="button" class="s7-pill-btn" id="s7OpenMarket">🌍 ${state.country} · ${state.currency}</button>
          <button type="button" class="s7-pill-btn" id="s7OpenLang">🌐 ${state.lang.toUpperCase()}</button>
          <button type="button" class="s7-pill-btn s7-pill-accent" id="s7OpenCheckout">🛒 <span class="s7-cart-cnt">0</span></button>
        </div>
      `;
      document.getElementById('s7OpenDrawer').onclick = openMobileDrawer;
      document.getElementById('s7OpenMarket').onclick = openMarketModal;
      document.getElementById('s7OpenLang').onclick = openMarketModal;
      document.getElementById('s7OpenCheckout').onclick = openGuestCheckoutModal;
    }

    const bbar = document.getElementById('s7BottomBar');
    if (bbar) {
      bbar.innerHTML = `
        <button type="button" class="s7-bottom-btn" id="s7BotCats"><span class="s7-ico">☰</span><span>${L.nav.categories}</span></button>
        <button type="button" class="s7-bottom-btn" id="s7BotSearch"><span class="s7-ico">🔍</span><span>${L.nav.search}</span></button>
        <button type="button" class="s7-bottom-btn" id="s7BotMarket"><span class="s7-ico">💱</span><span>${state.currency}</span></button>
        <button type="button" class="s7-bottom-btn" id="s7BotTrack"><span class="s7-ico">📦</span><span>${L.nav.track}</span></button>
        <button type="button" class="s7-bottom-btn" id="s7BotCart"><span class="s7-ico">🛒</span><span>${L.nav.cart} (<b class="s7-cart-cnt">0</b>)</span></button>
      `;
      document.getElementById('s7BotCats').onclick = openMobileDrawer;
      document.getElementById('s7BotSearch').onclick = () => {
        const s = document.getElementById(SEARCH_ID);
        if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'center' }); s.focus(); }
      };
      document.getElementById('s7BotMarket').onclick = openMarketModal;
      document.getElementById('s7BotTrack').onclick = openTrackModal;
      document.getElementById('s7BotCart').onclick = openGuestCheckoutModal;
    }

    // Localize hero title & subtitle
    const h1 = document.querySelector('h1');
    if (h1 && L.hero[SITE_KEY + '_title']) h1.textContent = L.hero[SITE_KEY + '_title'];
    const searchEl = document.getElementById(SEARCH_ID);
    if (searchEl) searchEl.placeholder = L.catalog.search_ph;

    // Ensure demo transparency notice in footer
    const footer = document.querySelector('footer');
    if (footer) {
      let notice = document.getElementById('s7DemoFooterNotice');
      if (!notice) {
        notice = document.createElement('div');
        notice.id = 's7DemoFooterNotice';
        notice.style.cssText = 'margin-top:16px;padding:12px;border-radius:10px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.3);font-size:12.5px;text-align:center;';
        footer.appendChild(notice);
      }
      notice.textContent = L.footer.demo_notice;
    }

    updateCartBadges();
    enhanceProductCards();
  }

  function openMobileDrawer() {
    const L = state.locale;
    const bg = document.getElementById('s7DrawerBackdrop');
    const box = document.getElementById('s7DrawerContent');
    box.innerHTML = `
      <div class="s7-drawer-head">
        <span class="s7-drawer-title">${BRAND_MAP[SITE_KEY]}</span>
        <button type="button" class="s7-close-btn" id="s7CloseDrawer">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <button type="button" class="s7-pill-btn" id="s7DrwMarket">🌍 ${state.country} / ${state.currency}</button>
        <button type="button" class="s7-pill-btn" id="s7DrwTrack">📦 ${L.nav.track}</button>
      </div>
      <div style="font-size:13px;font-weight:700;color:#d4af37;">${L.nav.categories} (${state.categories.length})</div>
      <div class="s7-cat-list">
        <button type="button" class="s7-cat-btn" data-cat-slug="all"><span>${L.catalog.all_cats}</span><span class="s7-arrow-flip">→</span></button>
        ${state.categories.map((c) => `
          <button type="button" class="s7-cat-btn" data-cat-slug="${c.slug}">
            <span>${state.lang === 'fa' && c.name_fa ? c.name_fa : c.name}</span>
            <span class="s7-arrow-flip">→</span>
          </button>
        `).join('')}
      </div>
    `;
    bg.classList.remove('s7-hidden');
    document.getElementById('s7CloseDrawer').onclick = () => bg.classList.add('s7-hidden');
    document.getElementById('s7DrwMarket').onclick = () => { bg.classList.add('s7-hidden'); openMarketModal(); };
    document.getElementById('s7DrwTrack').onclick = () => { bg.classList.add('s7-hidden'); openTrackModal(); };
    box.querySelectorAll('[data-cat-slug]').forEach((b) => {
      b.onclick = () => {
        const slug = b.getAttribute('data-cat-slug');
        bg.classList.add('s7-hidden');
        const btn = document.querySelector(`[data-category="${slug}"], [data-collection="${slug}"]`);
        if (btn) btn.click();
        const grid = document.getElementById(GRID_ID);
        if (grid) grid.scrollIntoView({ behavior: 'smooth' });
      };
    });
  }

  function openMarketModal() {
    const L = state.locale;
    const bg = document.getElementById('s7ModalBackdrop');
    const box = document.getElementById('s7ModalBox');
    box.innerHTML = `
      <div class="s7-drawer-head" style="margin-bottom:14px;">
        <span class="s7-drawer-title">${L.market.title}</span>
        <button type="button" class="s7-close-btn" id="s7CloseModal">✕</button>
      </div>
      <p style="font-size:12.5px;color:#b8b2a6;margin:0 0 14px;">${L.market.decoupled_note}</p>
      <div class="s7-field">
        <label for="s7SelLang">${L.market.language_label}</label>
        <select id="s7SelLang">
          ${state.languages.map((l) => `<option value="${l.code}" ${l.code === state.lang ? 'selected' : ''}>${l.native} (${l.name})</option>`).join('')}
        </select>
      </div>
      <div class="s7-field">
        <label for="s7SelCountry">${L.market.country_label}</label>
        <select id="s7SelCountry">
          ${state.markets.map((m) => `<option value="${m.code}" ${m.code === state.country ? 'selected' : ''}>${state.lang === 'fa' ? m.name_fa : m.name} (${m.code})</option>`).join('')}
        </select>
      </div>
      <div class="s7-field">
        <label for="s7SelCurrency">${L.market.currency_label}</label>
        <select id="s7SelCurrency">
          ${state.currencies.map((c) => `<option value="${c.code}" ${c.code === state.currency ? 'selected' : ''}>${c.symbol} ${c.code} — ${state.lang === 'fa' ? c.name_fa : c.name}</option>`).join('')}
        </select>
      </div>
      <div style="font-size:12px;color:#9e988c;margin-bottom:14px;">
        ${L.market.rate_source}: ${state.rateSource} ${state.rateTimestamp ? '· ' + state.rateTimestamp : ''}
      </div>
      <button type="button" class="s7-primary-btn" id="s7ApplyMarket">${L.market.apply}</button>
    `;
    bg.classList.remove('s7-hidden');
    document.getElementById('s7CloseModal').onclick = () => bg.classList.add('s7-hidden');
    document.getElementById('s7ApplyMarket').onclick = async () => {
      const newLang = document.getElementById('s7SelLang').value;
      const newCountry = document.getElementById('s7SelCountry').value;
      const newCurrency = document.getElementById('s7SelCurrency').value;
      await applyGlobalSettings(newLang, newCountry, newCurrency);
      bg.classList.add('s7-hidden');
    };
  }

  function openGuestCheckoutModal() {
    const L = state.locale;
    const bg = document.getElementById('s7ModalBackdrop');
    const box = document.getElementById('s7ModalBox');
    const subtotalUsd = state.guestCart.reduce((s, x) => s + Number(x.base_usd) * Number(x.quantity), 0);
    const market = state.markets.find((m) => m.code === state.country) || { tax_rate: 0.09, shipping_usd: 7, free_shipping_usd: 150 };
    const shipUsd = subtotalUsd >= market.free_shipping_usd || subtotalUsd === 0 ? 0 : market.shipping_usd;
    const taxUsd = subtotalUsd * market.tax_rate;
    const totalUsd = subtotalUsd + taxUsd + shipUsd;

    box.innerHTML = `
      <div class="s7-drawer-head" style="margin-bottom:14px;">
        <span class="s7-drawer-title">${L.checkout.title}</span>
        <button type="button" class="s7-close-btn" id="s7CloseModal">✕</button>
      </div>
      <div id="s7CheckoutMsg"></div>
      ${state.guestCart.length === 0 ? `<p style="padding:16px 0;text-align:center;">${L.checkout.empty_cart}</p>` : `
        <div style="margin-bottom:14px;max-height:170px;overflow-y:auto;">
          ${state.guestCart.map((it, idx) => `
            <div class="s7-summary-row">
              <span>${it.name} × ${it.quantity}</span>
              <span>
                ${formatMoney(it.base_usd * it.quantity)}
                <button type="button" data-rm-idx="${idx}" style="margin-inline-start:6px;background:none;border:none;color:#f87171;cursor:pointer;">✕</button>
              </span>
            </div>
          `).join('')}
        </div>
        <div style="margin-bottom:14px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.04);">
          <div class="s7-summary-row"><span>${L.checkout.subtotal}</span><span>${formatMoney(subtotalUsd)}</span></div>
          <div class="s7-summary-row"><span>${L.checkout.tax}</span><span>${formatMoney(taxUsd)}</span></div>
          <div class="s7-summary-row"><span>${L.checkout.shipping}</span><span>${formatMoney(shipUsd)}</span></div>
          <div class="s7-summary-row s7-summary-total"><span>${L.checkout.total}</span><span>${formatMoney(totalUsd)}</span></div>
        </div>
        <form id="s7GuestForm">
          <div class="s7-field"><label>${L.checkout.full_name}</label><input name="full_name" required minlength="2" /></div>
          <div class="s7-field"><label>${L.checkout.email}</label><input name="email" type="email" required /></div>
          <div class="s7-field"><label>${L.checkout.phone}</label><input name="phone" required minlength="6" /></div>
          <div class="s7-field"><label>${L.checkout.address}</label><input name="address" required minlength="5" /></div>
          <div class="s7-field"><label>${L.checkout.coupon}</label><input name="coupon_code" /></div>
          <button type="submit" class="s7-primary-btn">${L.checkout.submit}</button>
        </form>
      `}
    `;
    bg.classList.remove('s7-hidden');
    document.getElementById('s7CloseModal').onclick = () => bg.classList.add('s7-hidden');
    box.querySelectorAll('[data-rm-idx]').forEach((b) => {
      b.onclick = () => {
        state.guestCart.splice(Number(b.getAttribute('data-rm-idx')), 1);
        saveGuestCart();
        openGuestCheckoutModal();
      };
    });
    const form = document.getElementById('s7GuestForm');
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const msg = document.getElementById('s7CheckoutMsg');
        const payload = {
          full_name: String(fd.get('full_name') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          address: String(fd.get('address') || '').trim(),
          coupon_code: String(fd.get('coupon_code') || '').trim() || null,
          country_code: state.country,
          language_code: state.lang,
          currency_code: state.currency,
          items: state.guestCart.map((x) => ({ product_id: x.product_id, quantity: x.quantity })),
        };
        try {
          const r = await fetch('/api/guest-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          const res = await r.json();
          if (!r.ok) {
            msg.innerHTML = `<div class="s7-alert-err">${res.detail || L.checkout.err_required}</div>`;
            return;
          }
          state.guestCart = [];
          saveGuestCart();
          msg.innerHTML = `<div class="s7-alert-ok"><strong>${L.checkout.success_title}</strong><br>${L.checkout.order_code}: <code>${res.order_number}</code><br>${L.checkout.total}: <strong>${res.formatted_total}</strong></div>`;
          form.style.display = 'none';
        } catch (err) {
          msg.innerHTML = `<div class="s7-alert-err">${L.checkout.err_required}</div>`;
        }
      };
    }
  }

  function openTrackModal() {
    const L = state.locale;
    const bg = document.getElementById('s7ModalBackdrop');
    const box = document.getElementById('s7ModalBox');
    box.innerHTML = `
      <div class="s7-drawer-head" style="margin-bottom:14px;">
        <span class="s7-drawer-title">${L.track.title}</span>
        <button type="button" class="s7-close-btn" id="s7CloseModal">✕</button>
      </div>
      <div id="s7TrackRes"></div>
      <form id="s7TrackForm">
        <div class="s7-field"><input name="order_number" placeholder="${L.track.order_ph}" required /></div>
        <div class="s7-field"><input name="email" type="email" placeholder="${L.track.email_ph}" required /></div>
        <button type="submit" class="s7-primary-btn">${L.track.btn}</button>
      </form>
    `;
    bg.classList.remove('s7-hidden');
    document.getElementById('s7CloseModal').onclick = () => bg.classList.add('s7-hidden');
    document.getElementById('s7TrackForm').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const q = new URLSearchParams({ order_number: fd.get('order_number'), email: fd.get('email') });
      const r = await fetch('/api/guest-orders/track?' + q.toString());
      const res = await r.json();
      const out = document.getElementById('s7TrackRes');
      if (!r.ok) out.innerHTML = `<div class="s7-alert-err">${res.detail || L.track.not_found}</div>`;
      else out.innerHTML = `<div class="s7-alert-ok"><strong>${res.order_number}</strong> — ${res.status}<br>${res.country_code} · ${res.currency_code} · ${res.final_total_local}</div>`;
    };
  }

  async function applyGlobalSettings(lang, country, currency) {
    state.lang = lang;
    state.country = country;
    state.currency = currency;
    localStorage.setItem('s7_lang', lang);
    localStorage.setItem('uwp_lang', lang);
    localStorage.setItem('s7_country', country);
    localStorage.setItem('s7_currency', currency);

    // Update URL without losing current page or product or cart!
    try {
      const u = new URL(location.href);
      u.searchParams.set('lang', lang);
      u.searchParams.set('country', country);
      u.searchParams.set('currency', currency);
      history.replaceState({}, '', u.toString());
    } catch (_) {}

    try {
      const r = await fetch(`/api/locales/${lang}`).then(r => r.ok ? r : fetch(`./locales/${lang}.json`)).catch(() => fetch(`./locales/${lang}.json`));
      state.locale = await r.json();
    } catch (_) {
      state.locale = state.locale || { code: lang, dir: lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr', nav: {}, hero: {}, catalog: {}, market: {}, checkout: {}, track: {}, footer: {} };
    }
    document.documentElement.lang = state.locale.code || lang;
    document.documentElement.dir = state.locale.dir || (lang === 'fa' || lang === 'ar' ? 'rtl' : 'ltr');
    renderGlobalChrome();
  }

  async function init() {
    removePublicCustomerAuth();
    buildGlobalChrome();
    try {
      const [mRes, cRes] = await Promise.all([
        fetch('/api/markets').then((r) => r.json()),
        fetch(SITE_KEY === 'jewelry' ? '/api/collections' : '/api/categories').then((r) => r.json()),
      ]);
      state.markets = mRes.markets || [];
      state.languages = mRes.languages || [];
      state.currencies = mRes.currencies || [];
      if (mRes.exchange_rates && mRes.exchange_rates.rates) {
        state.rates = mRes.exchange_rates.rates;
        state.rateSource = mRes.exchange_rates.source || 'Live FX';
        state.rateTimestamp = mRes.exchange_rates.fetched_at || '';
      }
      state.categories = cRes.categories || cRes.collections || [];
    } catch (_) {}

    await applyGlobalSettings(state.lang, state.country, state.currency);
    window.addEventListener('resize', () => { clearTimeout(window.__s7rz); window.__s7rz = setTimeout(enhanceProductCards, 150); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
