/* ==========================================================================
   ULTIMATE-WEB-PROJECT — SESSION 8 DEEP LOCALIZATION, TOMAN CURRENCY &
   CATEGORY BANNER ENGINE (NOIRÉ COFFEE · ATELIER 09 · AURELIA GOLD)
   ========================================================================== */
(function () {
  if (window.__S8_ENGINE_LOADED__) return;
  window.__S8_ENGINE_LOADED__ = true;
  // Prevent opening scrolled to the middle of the page
  if (!location.hash) {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (_) {}
    window.scrollTo(0, 0);
    window.addEventListener('load', () => { if (!location.hash) window.scrollTo(0, 0); }, { once: true });
  }


  const SITE_TYPE = document.getElementById('productGrid')
    ? 'coffee'
    : document.getElementById('catalogGrid')
    ? 'fashion'
    : 'jewelry';
  document.documentElement.dataset.site = SITE_TYPE;

  const GRID_ID = SITE_TYPE === 'coffee' ? 'productGrid' : SITE_TYPE === 'fashion' ? 'catalogGrid' : 'jewelryGrid';

  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  function toFaDigits(str) {
    return String(str).replace(/\d/g, (d) => FA_DIGITS[+d]).replace(/,/g, '٬');
  }

  // Markets & Currencies (Decoupled from Language; IR defaults to IRR displayed as Toman = IRR / 10)
  const MARKETS = {
    IR: { code: 'IR', name: 'Iran', name_fa: 'ایران', currency: 'IRR', tax: 0.09, shipping_usd: 6, free_usd: 80 },
    DE: { code: 'DE', name: 'Germany', name_fa: 'آلمان', currency: 'EUR', tax: 0.19, shipping_usd: 12, free_usd: 150 },
    US: { code: 'US', name: 'United States', name_fa: 'آمریکا', currency: 'USD', tax: 0.08, shipping_usd: 9, free_usd: 120 },
    GB: { code: 'GB', name: 'United Kingdom', name_fa: 'بریتانیا', currency: 'GBP', tax: 0.20, shipping_usd: 12, free_usd: 150 },
    FR: { code: 'FR', name: 'France', name_fa: 'فرانسه', currency: 'EUR', tax: 0.20, shipping_usd: 12, free_usd: 150 },
    TR: { code: 'TR', name: 'Turkey', name_fa: 'ترکیه', currency: 'TRY', tax: 0.20, shipping_usd: 10, free_usd: 130 },
    SA: { code: 'SA', name: 'Saudi Arabia', name_fa: 'عربستان', currency: 'SAR', tax: 0.15, shipping_usd: 14, free_usd: 160 },
    AE: { code: 'AE', name: 'UAE', name_fa: 'امارات', currency: 'AED', tax: 0.05, shipping_usd: 12, free_usd: 150 },
  };

  const CURRENCIES = {
    USD: { code: 'USD', sym: '$', fa: 'دلار', dec: 2 },
    EUR: { code: 'EUR', sym: '€', fa: 'یورو', dec: 2 },
    GBP: { code: 'GBP', sym: '£', fa: 'پوند', dec: 2 },
    TRY: { code: 'TRY', sym: '₺', fa: 'لیر', dec: 2 },
    SAR: { code: 'SAR', sym: '﷼', fa: 'ریال عربستان', dec: 2 },
    AED: { code: 'AED', sym: 'د.إ', fa: 'درهم', dec: 2 },
    IRR: { code: 'IRR', sym: 'تومان', fa: 'تومان', dec: 0, divisor: 10 },
  };

  // State initialized from URL params -> localStorage -> sensible defaults
  const urlParams = new URLSearchParams(location.search);
  const state = {
    lang: urlParams.get('lang') || localStorage.getItem('s8_lang') || localStorage.getItem('s7_lang') || localStorage.getItem('uwp_lang') || 'fa',
    country: (urlParams.get('country') || localStorage.getItem('s8_country') || localStorage.getItem('s7_country') || '').toUpperCase(),
    currency: (urlParams.get('currency') || localStorage.getItem('s8_currency') || localStorage.getItem('s7_currency') || '').toUpperCase(),
    rates: { USD: 1, EUR: 0.9365, GBP: 0.7842, TRY: 35.2, SAR: 3.75, AED: 3.6725, IRR: 1987441.38 },
    rateSource: 'pending',
    rateTimestamp: '',
    isFallback: true,
    dict: {},
    productsById: {},
    productsByName: {},
    categoriesBySlug: {},
    categoriesByName: {},
    activeCategorySlug: '',
    activeTotalCount: 10000,
    activeProductId: null,
  };

  // Default market suggestion: if user has no saved country yet and language is fa, default to IR (Toman)
  if (!state.country || !MARKETS[state.country]) {
    state.country = state.lang === 'fa' ? 'IR' : 'US';
  }
  if (!state.currency || !CURRENCIES[state.currency]) {
    state.currency = MARKETS[state.country].currency;
  }

  // Persist synchronized keys for full interoperability with s7 / i18n_boost
  function persistState() {
    localStorage.setItem('s8_lang', state.lang);
    localStorage.setItem('s7_lang', state.lang);
    localStorage.setItem('uwp_lang', state.lang);
    localStorage.setItem('s8_country', state.country);
    localStorage.setItem('s7_country', state.country);
    localStorage.setItem('s8_currency', state.currency);
    localStorage.setItem('s7_currency', state.currency);
    try {
      const u = new URL(location.href);
      u.searchParams.set('lang', state.lang);
      u.searchParams.set('country', state.country);
      u.searchParams.set('currency', state.currency);
      history.replaceState(null, '', u.toString());
    } catch (_) {}
  }

  // ==========================================================================
  // 1. EXACT PRICE CONVERSION & TOMAN FORMATTER (1 Toman = 10 IRR, zero 10x error)
  // ==========================================================================
  function convertFromUsd(usdAmount, curCode) {
    const code = (curCode || state.currency || 'USD').toUpperCase();
    const rate = Number(state.rates[code] || 1);
    const raw = Number(usdAmount || 0) * rate;
    if (code === 'IRR') {
      return {
        amountIrr: Math.round(raw),
        displayAmount: Math.round(raw / 10), // EXACT: 1 Toman = 10 IRR
        unit: 'TOMAN',
      };
    }
    const dec = (CURRENCIES[code] || CURRENCIES.USD).dec;
    const rounded = dec === 0 ? Math.round(raw) : Math.round(raw * 100) / 100;
    return { amountIrr: null, displayAmount: rounded, unit: code };
  }

  function formatPrice(usdAmount, overrideCurrency, overrideLang) {
    const code = (overrideCurrency || state.currency || 'USD').toUpperCase();
    const lang = overrideLang || state.lang || 'fa';
    const meta = CURRENCIES[code] || CURRENCIES.USD;
    const conv = convertFromUsd(usdAmount, code);

    if (code === 'IRR') {
      const n = conv.displayAmount.toLocaleString('en-US');
      return lang === 'fa' ? `${toFaDigits(n)} تومان` : `${n} Toman`;
    }
    const n = conv.displayAmount.toLocaleString('en-US', {
      minimumFractionDigits: meta.dec,
      maximumFractionDigits: meta.dec,
    });
    if (lang === 'fa') {
      return `${toFaDigits(n)} ${meta.fa} (${code})`;
    }
    return `${meta.sym}${n} ${code}`;
  }

  // ==========================================================================
  // 2. COMPREHENSIVE PHRASE MAP FOR STATIC HTML & DYNAMIC APP.JS ELEMENTS
  // ==========================================================================
  const EXACT_FA = {
    // Navigation & Header
    'QUICK VIEW & SIZES': 'مشاهده سریع و سایزها',
    'Quick View & Sizes': 'مشاهده سریع و سایزها',
    '100% Virgin Wool': '۱۰۰٪ پشم خالص ویرجین',
    '96% Super 130s Wool, 4% Elastane': '۹۶٪ پشم سوپر ۱۳۰، ۴٪ الاستین',
    '100% Full-Grain Calfskin': '۱۰۰٪ چرم طبیعی گوساله',
    '100% Mulberry Silk (22 Momme)': '۱۰۰٪ ابریشم طبیعی توت',
    '85% Wool, 15% Mongolian Cashmere': '۸۵٪ پشم، ۱۵٪ کشمیر مغولی',
    '100% Grade-A Cashmere': '۱۰۰٪ کشمیر درجه یک',
    '100% Box Calf Leather': '۱۰۰٪ چرم طبیعی باکس',
    '100% Organic Supima Cotton (280gsm)': '۱۰۰٪ پنبه سوپیما ارگانیک',
    '100% Japanese 14oz Cotton Selvedge': '۱۰۰٪ جین سلوج ۱۴ اونس ژاپنی',
    '100% Cool Wool': '۱۰۰٪ پشم چهارفصل خنک',
    '100% Recycled Cashmere': '۱۰۰٪ کشمیر بازیافتی لطیف',
    '100% Compact Organic Cotton Poplin': '۱۰۰٪ پاپلین پنبه ارگانیک',
    'Italian Cashmere': 'کشمیری ایتالیایی',
    'Japanese Selvedge': 'جین سلوج ژاپنی',
    'Mulberry Silk': 'ابریشم توت خالص',
    'Merino Wool': 'پشم مرینوس',
    'Belgian Linen': 'کتان بلژیکی',
    'Organic Poplin': 'پاپلین ارگانیک',
    'Full-Grain Leather': 'چرم طبیعی',
    'Technical Gabardine': 'گاباردین فنی',
    'Brushed Alpaca': 'آلپاکا براش',
    'Double-Faced Wool': 'پشم دورو',
    'Structured Crepe': 'کرپ ساختاریافته',
    'Suede Nubuck': 'جیر نبوک',
    'Heavyweight Terry': 'دورس سنگین',
    'Boucle Tweed': 'تویید بوکله',
    'Egyptian Supima': 'پنبه سوپیما مصری',
    'Customize & Add': 'انتخاب و افزودن',
    'PRICE BREAKDOWN': 'جزئیات قیمت',
    'Price Breakdown': 'جزئیات قیمت',
    'COMPARE': 'مقایسه',
    'Compare': 'مقایسه',
    'Demo Pick': 'نمونه ویژه',
    'Cocoa, bergamot, caramel finish': 'کاکائو، برگاموت و کارامل ملایم',
    'Menu & Order': 'منو و سفارش',
    'Our Story': 'داستان ما',
    'Our Coffee': 'قهوه ما',
    'Gallery': 'گالری',
    'Reserve': 'رزرو میز',
    'Locations': 'شعبه‌ها',
    'Contact': 'تماس با ما',
    'Track': 'پیگیری سفارش',
    'Track Order': 'پیگیری سفارش',
    'My Orders': 'سفارش‌های من',
    'Bag': 'سبد خرید',
    'Women': 'زنانه',
    'Men': 'مردانه',
    'Seasonal': 'فصلی',
    'Bags': 'کیف',
    'Editorial': 'ژورنال مد',
    'Collections': 'کالکشن‌ها',
    'Craftsmanship': 'هنر ساخت',
    'Bespoke': 'سفارش اختصاصی',
    'Appointments': 'رزرو مشاوره',
    'Care & Assay': 'عیارسنجی و نگهداری',
    'Motion: On': 'انیمیشن: فعال',
    'Motion: Off': 'انیمیشن: خاموش',
    'REFERENCE RATE': 'نرخ مرجع طلا',
    'Loading reference gold rate...': 'در حال دریافت نرخ مرجع طلا...',
    // Hero CTAs & Texts (Coffee)
    'SOHO · KYOTO · MILAN — ESTABLISHED IN ARCHITECTURE': 'سوهو · کیوتو · میلان — معماری قهوه تخصصی',
    'The Quiet Architecture of Precision Espresso': 'معماری آرام اسپرسوی دقیق و تخصصی',
    'Order Online': 'سفارش آنلاین',
    'Explore Menu': 'مشاهده منو',
    'Reserve a Table': 'رزرو میز در کافه',
    '→ Reserve a Table': '← رزرو میز در کافه',
    'Reserve a Table →': 'رزرو میز در کافه ←',
    'View Order': 'مشاهده سبد',
    'OPEN VAULT': 'باز کردن سبد خزانه',
    'Open Vault': 'باز کردن سبد خزانه',
    'Insured Checkout': 'تسویه بیمه‌شده',
    'Checkout': 'تسویه حساب',
    // Filters & Sort Options
    'All': 'همه',
    'All Categories': 'همه دسته‌بندی‌ها',
    'All Collections': 'همه کالکشن‌ها',
    'All Gemstones': 'همه سنگ‌های قیمتی',
    'All Gold Types': 'همه انواع طلا',
    'All Karats': 'همه عیارها',
    'All Sizes': 'همه سایزها',
    'All Colors': 'همه رنگ‌ها',
    'All Materials': 'همه جنس‌ها',
    'Gift Collection': 'کالکشن هدیه',
    'In Stock Only': 'فقط کالاهای موجود',
    'Featured': 'پیشنهاد ویژه',
    'Featured Creations': 'آثار برگزیده',
    'Price: Low to High': 'قیمت: ارزان‌ترین',
    'Price: High to Low': 'قیمت: گران‌ترین',
    'Weight: Low to High': 'وزن: سبک‌ترین',
    'Weight: High to Low': 'وزن: سنگین‌ترین',
    'Newest': 'جدیدترین',
    'Newest Arrivals': 'جدیدترین‌ها',
    'Most Popular': 'محبوب‌ترین',
    'Bestsellers': 'پرفروش‌ترین‌ها',
    // Badges & Card Labels
    'NEW': 'جدید',
    'MOST POPULAR': 'پرفروش‌ترین',
    'BESTSELLER': 'محبوب‌ترین',
    'SIGNATURE': 'امضای کافه',
    'SEASONAL': 'فصلی',
    'LIMITED': 'محدود',
    'Roast': 'درجه رُست',
    'Add to Bag': 'افزودن به سبد',
    'Quick Add': 'افزودن سریع',
    'Customize': 'شخصی‌سازی',
    'View Details': 'مشاهده جزئیات',
    'Inspect': 'مشاهده جزئیات',
    'In Stock': 'موجود',
    'Out of Stock': 'ناموجود',
    'Yellow Gold': 'طلای زرد',
    'White Gold': 'طلای سفید',
    'Rose Gold': 'رزگلد',
    'Diamond': 'الماس',
    'Emerald': 'زمرد',
    'Ruby': 'یاقوت سرخ',
    'Sapphire': 'یاقوت کبود',
    'Pearl': 'مروارید',
    'Turquoise': 'فیروزه نیشابور',
    'Onyx': 'اونیکس سیاه',
    'Solid Gold': 'طلای خالص',
    // Section Headings & Footers
    'Signature Menu': 'منوی تخصصی',
    'Curated Collection': 'کالکشن منتخب',
    'The Vault Collection': 'مجموعه خزانه طلا',
    'Book a Table': 'رزرو میز',
    'Private Consultation': 'مشاوره اختصاصی',
    'Commission a Bespoke Piece': 'ثبت سفارش ساخت اختصاصی',
    'Newsletter': 'خبرنامه',
    'Subscribe': 'عضویت',
    'Send Message': 'ارسال پیام',
    'Submit Request': 'ثبت درخواست',
    'Close': 'بستن',
    'Remove': 'حذف',
    'Apply': 'اعمال',
    'Total': 'مبلغ کل',
    'Subtotal': 'جمع جزء',
    'Shipping': 'هزینه ارسال',
    'Discount': 'تخفیف',
    'Tax': 'مالیات',
        'Sign In': 'ورود',
    'Client': 'حساب مشتری',
    'Limited Lot': 'برداشت محدود',
    'Signature': 'امضای کافه',
    'LIVE API RATE': 'نرخ زنده بازار',
    'Dark chocolate, bergamot, toasted hazelnut': 'شکلات تلخ، برگاموت و فندق برشته',
    'Jasmine blossom, blood orange, raw honey': 'شکوفه یاس، پرتقال خونی و عسل طبیعی',
    'Blackcurrant, silky caramel, cocoa nibs': 'انگور فرنگی سیاه، کارامل نرم و دانه کاکائو',
    'Roasted pistachio, cardamom, brown sugar': 'پسته برشته، هل و شکر قهوه‌ای',
    'Wild blueberry, vanilla bean, velvet finish': 'بلوبری وحشی، دانه وانیل و طعم پایانی مخملی',
    'Toffee, red plum, sweet almond, crisp acidity': 'تافی، آلو قرمز، بادام شیرین و اسیدیته متعادل',
    'Free': 'رایگان',
    // Brand Names (Persian mode must localize brand names too)
    'NOIRÉ': 'نوآر',
    'COFFEE': 'قهوه',
    'NOIRÉ COFFEE': 'قهوه نوآر',
    'ATELIER 09': 'آتلیه ۰۹',
    'ATELIER': 'آتلیه',
    'AURELIA': 'اورلیا',
    'GOLD': 'طلا',
    'AURELIA GOLD': 'طلای اورلیا',
    // Coffee Hero, Concepts, Metrics, Tabs, Gallery, Reviews, Forms, Footer
    'Hero Concept:': 'طرح صفحه:',
    'Concept:': 'طرح نمایش:',
    'V1 Split': 'طرح ۱ دوتایی',
    'V2 Parallax ★': 'طرح ۲ پارالاکس ★',
    'V3 Manifesto': 'طرح ۳ مانیفست',
    'V4 Spotlight': 'طرح ۴ کانونی',
    'V5 Framed': 'طرح ۵ قاب‌دار',
    '13 of 1,000+': '۱۳ از ۱٬۰۰۰+',
    'Micro-lots selected annually': 'میکرولات منتخب سالانه',
    '72-Hour': '۷۲ ساعته',
    'Normandy butter lamination': 'تخمیر و لایه‌گذاری کره نرماندی',
    'Direct Trade': 'تجارت مستقیم',
    '100% farm-gate transparency': '۱۰۰٪ شفافیت مستقیم از مزرعه',
    'SoHo Flagship Live Time': 'ساعت زنده شعبه مرکزی',
    'CURATED MENU & ONLINE ORDERING': 'منوی تخصصی و سفارش آنلاین',
    'Signature Espresso & Patisserie': 'اسپرسوهای تخصصی و شیرینی‌سرا',
    'Takeaway': 'بیرون‌بر',
    'Dine In': 'سرو در کافه',
    'Delivery': 'ارسال پیک',
    'All Items': 'همه محصولات',
    'Espresso Bar': 'بار اسپرسو',
    'Cold & Signature': 'نوشیدنی سرد و ویژه',
    'Artisanal Patisserie': 'شیرینی و نان دست‌ساز',
    'Reserve Beans': 'دانه‌های رزرو',
    'Espresso': 'اسپرسو',
    'Coffee': 'قهوه',
    'Cold Coffee': 'قهوه سرد',
    'Specialty Coffee': 'قهوه تخصصی',
    'Tea & Herbal': 'چای و دمنوش',
    'Matcha': 'ماچا',
    'Smoothies': 'اسموتی',
    'Milkshakes': 'میلک‌شیک',
    'Hot Chocolate': 'هات چاکلت',
    'Bakery': 'بیکری و نان',
    'Croissants': 'کروسان',
    'Cakes & Pastries': 'کیک و شیرینی',
    'Cheesecake': 'چیزکیک',
    'Cookies': 'کوکی',
    'Desserts': 'دسرها',
    'Sandwiches': 'ساندویچ',
    'Breakfast': 'صبحانه',
    'Seasonal Products': 'محصولات فصلی',
    'Coffee Beans': 'دانه‌های قهوه',
    'Coffee Equipment': 'تجهیزات دم‌آوری',
    'Accessories': 'اکسسوری',
    'Gift Cards': 'کارت هدیه',
    'Hot Coffee': 'قهوه داغ',
    'Brewed Coffee': 'قهوه دمی',
    'Signature Blends': 'ترکیب‌های اختصاصی',
    'RESERVE': 'رزرو ویژه',
    'Dark Cocoa · Bergamot · Roasted Hazelnut': 'کاکائو تلخ · برگاموت · فندق برشته',
    'Toasted Almond · Caramel · Velvety Cream': 'بادام برشته · کارامل · کرمای مخملی',
    'Sweet Cream · Milk Chocolate · Brown Sugar': 'خامه شیرین · شکلات شیری · شکر قهوه‌ای',
    'Molasses · Dark Fig · Crisp Cocoa': 'ملاس · انجیر سیاه · کاکائو تلخ',
    'Black Cherry · Cacao Nib · Smooth Finish': 'گیلاس سیاه · دانه کاکائو · طعم پایانی نرم',
    'Valrhona Dark Chocolate · Espresso · Vanilla': 'شکلات تلخ والرونا · اسپرسو · وانیل',
    'Sweet Umami · Fresh Grass · White Chocolate': 'اومامی شیرین · برگ تازه · شکلات سفید',
    'Cultured Butter · Honeyed Crust · Flaky Layers': 'کره طبیعی · رویه عسلی · لایه‌های ترد',
    'Caramelized Sugar · Madagascar Vanilla · Cultured Cream': 'شکر کاراملی · وانیل ماداگاسکار · خامه تازه',
    'Espresso Soak · Mascarpone · Valrhona Cocoa': 'اسپرسو · پنیر ماسکارپونه · کاکائو تلخ',
    'Jasmine Blossom · White Peach · Honey': 'شکوفه یاس · هلوی سفید · عسل',
    'Roasted Hazelnut · Praline · Plum': 'فندق برشته · پرالین · آلو',
    'VISUAL ARCHIVE': 'گالری تصویری',
    'Interior, Espresso Bar & Viennoiserie': 'فضای داخلی، بار اسپرسو و شیرینی‌سرا',
    'Double Ristretto': 'دبل ریسترتو',
    'Microfoam Cappuccino': 'کاپوچینو با فوم مخملی',
    'Architectural Lounge': 'سالن معماری کافه',
    'Uji Ceremonial Matcha': 'ماچای تشریفاتی اوجی',
    '72h Butter Croissant': 'کروسان کره‌ای ۷۲ ساعته',
    'House Tiramisu': 'تیرامیسو اختصاصی',
    'Single-Origin Pour-Over': 'قهوه دمی تک‌خاستگاه',
    'Velvet Flat White': 'فلت وایت مخملی',
    'Micro-Lot Roasting': 'برشته‌کاری میکرولات',
    '18h Kyoto Cold Brew': 'کلد برو ۱۸ ساعته کیوتو',
    'Morning Viennoiserie': 'نان و شیرینی صبحانه',
    'Brass & Travertine Bar': 'بار برنجی و تراورتن',
    'VERIFIED GUEST IMPRESSIONS': 'دیدگاه مشتریان تاییدشده',
    'Customer Reviews': 'نظرات مشتریان',
    'Write a Review': 'ثبت دیدگاه جدید',
    'Daniel Alvarez': 'دانیال آلوارز',
    'Hana Sato': 'هانا ساتو',
    'Marcus Sterling': 'مارکوس استرلینگ',
    'Claire Beaumont': 'کلر بومونت',
    'PRIVATE TASTING & LOUNGE': 'تست تخصصی و سالن کافه',
    'Reserve Your Table': 'رزرو میز در کافه',
    'Monday – Friday': 'دوشنبه تا جمعه',
    'Saturday – Sunday': 'شنبه و یکشنبه',
    'Omakase Tasting Bar': 'بار تست تخصصی قهوه',
    'Instant Table Booking': 'رزرو آنی میز',
    'Full Name *': 'نام و نام خانوادگی *',
    'Email *': 'ایمیل *',
    'Date *': 'تاریخ *',
    'Time *': 'ساعت *',
    'Guests *': 'تعداد نفرات *',
    'Seating Area': 'محل نشستن',
    'Special Requests': 'درخواست‌های ویژه',
    'Confirm Reservation': 'تایید رزرو میز',
    'DIRECT CONCIERGE': 'ارتباط مستقیم با ما',
    'Contact Us': 'تماس با ما',
    'Name *': 'نام *',
    'Subject *': 'موضوع *',
    'Message *': 'پیام *',
    'Send Inquiry': 'ارسال پیام',
    'PRIVATE DISPATCH': 'خبرنامه اختصاصی',
    'Join the NOIRÉ Journal': 'عضویت در مجله قهوه نوآر',
    'NOIRE10': 'کد تخفیف نوآر۱۰',
    'for 10% off your first online order.': 'برای ۱۰٪ تخفیف در اولین سفارش آنلاین.',
    'Modern architectural luxury coffee house & direct-trade specialty roaster.': 'خانه قهوه تخصصی با طراحی معماری مدرن و برشته‌کاری مستقیم از مزرعه.',
    'Explore': 'کاوش',
    'Menu & Ordering': 'منو و سفارش آنلاین',
    'Table Reservations': 'رزرو میز',
    'Flagship Locations': 'شعبه‌های اصلی',
    'Legal': 'قوانین و مقررات',
    'Privacy Policy': 'حریم خصوصی',
    'Terms & Conditions': 'شرایط و ضوابط',
    'Sitemap': 'نقشه سایت',
    '© 2026 NOIRÉ COFFEE. All rights reserved.': '© ۲۰۲۶ قهوه نوآر. تمامی حقوق محفوظ است.',
    // Fashion Store UI
    'ATELIER10': 'آتلیه۱۰',
    'Account': 'حساب کاربری',
    'CHAPTER 01 · AUTUMN / WINTER 2026': 'فصل اول · کالکشن پاییز و زمستان ۲۰۲۶',
    'Double-faced Italian virgin wool, sculptural shoulders, and quiet Parisian restraint.': 'پشم خالص دورو ایتالیایی، برش‌های معماری و ظرافت مینیمال پاریسی.',
    'Read Journal': 'مطالعه ژورنال',
    '01 AW26 Tailoring': '۰۱ خیاطی پاییز و زمستان',
    '02 Raw Sand Monolith': '۰۲ کالکشن شن خام',
    '03 Nocturne Evening': '۰۳ پوشاک شبانه',
    'Shoes': 'کفش',
    'Jackets & Blazers': 'کت و بلیزر',
    'Shirts': 'پیراهن',
    'T-Shirts & Polos': 'تیشرت و پولوشرت',
    'Trousers': 'شلوار پارچه‌ای',
    'Jeans': 'شلوار جین',
    'Evening & Day Dresses': 'پیراهن مجلسی و روزمره',
    'Seasonal Collection': 'کالکشن فصلی',
    'Seasonal Collections': 'کالکشن‌های فصلی',
    "Men's Clothing": 'پوشاک مردانه',
    "Women's Clothing": 'پوشاک زنانه',
    'Hoodies & Sweatshirts': 'هودی و دورس',
    'Coats': 'پالتو و بارانی',
    'Skirts': 'دامن',
    'Sportswear': 'پوشاک ورزشی',
    'Sneakers': 'کتانی',
    'Boots': 'بوت و نیم‌بوت',
    'Watches': 'ساعت',
    'Belts': 'کمربند',
    'Hats': 'کلاه',
    'COMPLETE CATALOG': 'کاتالوگ کامل',
    'Ready-to-Wear & Objects': 'پوشاک آماده و اکسسوری',
    'Parisian contemporary fashion house. Complimentary 30-day returns and global express courier.': 'خانه مد معاصر با طراحی مینیمال، ارسال سریع و ضمانت بازگشت ۳۰ روزه.',
    'Client Services': 'خدمات مشتریان',
    'Size & Fit Guide': 'راهنمای سایز و اندازه',
    'Shipping & Returns': 'ارسال و بازگشت کالا',
    'Dev Access': 'دسترسی مدیریت',
    'Coupons: ATELIER10 · VIP20': 'کدهای تخفیف: آتلیه۱۰ · ویژه۲۰',
    '© 2026 ATELIER 09. Independent Editorial E-Commerce.': '© ۲۰۲۶ آتلیه ۰۹. فروشگاه تخصصی پوشاک و مد.',
    // Jewelry Store UI
    'REFERENCE RATE (OFFLINE/MANUAL)': 'نرخ مرجع طلا (آفلاین)',
    'PLACE VENDÔME · GENEVA · DUBAI': 'پاریس · ژنو · دبی · تهران',
    'Commission Bespoke': 'سفارش ساخت اختصاصی',
    '01 Obsidian Vault': '۰۱ خزانه ابسیدین',
    '02 Ivory Travertine': '۰۲ تراورتن عاجی',
    '03 Goldsmith Macro': '۰۳ کلوزآپ زرگری',
    'FINE JEWELRY & SOLID GOLD': 'جواهرات فاخر و طلای خالص',
    'The Maison Vault': 'خزانه جواهرات اورلیا',
    'All Vault': 'همه جواهرات',
    'Gold Necklaces': 'گردنبند طلا',
    'Gold Rings': 'انگشتر طلا',
    'Earrings': 'گوشواره',
    'Bracelets': 'دستبند',
    'Bangles': 'النگو',
    'Wedding Jewelry': 'جواهرات عروس',
    'Diamond Jewelry': 'جواهرات الماس',
    "Men's Jewelry": 'جواهرات مردانه',
    'Luxury Collections': 'کالکشن‌های لوکس',
    'Gold Bracelets': 'دستبند طلا',
    'Gold Earrings': 'گوشواره طلا',
    'Wedding Rings': 'حلقه ازدواج',
    'Engagement Rings': 'حلقه نامزدی',
    "Women's Jewelry": 'جواهرات زنانه',
    'Gold Chains': 'زنجیر طلا',
    'Pendants & Charms': 'آویز و پلاک طلا',
    'Gifts': 'هدایا',
    'Gold Sets': 'سرویس و نیم‌ست طلا',
    'ATELIER COMMISSIONING': 'سفارش ساخت اختصاصی',
    'Custom Jewelry Request': 'درخواست طراحی جواهر اختصاصی',
    'Share your vision and optionally attach a reference sketch or photograph (JPG/PNG/WEBP/PDF, max 5MB).': 'طرح دلخواه خود را توضیح دهید و در صورت تمایل تصویر نمونه ارسال کنید (حداکثر ۵ مگابایت).',
    'Client Name *': 'نام مشتری *',
    'Piece Type': 'نوع جواهر',
    'Preferred Karat': 'عیار دلخواه',
    'Gold Tone': 'رنگ طلا',
    'Target Budget': 'بودجه پیشنهادی',
    'Design Brief *': 'توضیحات طراحی *',
    'Reference Image (Optional)': 'تصویر نمونه (اختیاری)',
    'Submit Bespoke Inquiry': 'ثبت درخواست ساخت اختصاصی',
    'PRIVATE SALON': 'سالن مشاوره خصوصی',
    'Book Boutique Appointment': 'رزرو وقت مشاوره حضوری',
    'Schedule a private in-boutique viewing or live video consultation with a senior gemologist.': 'برای بازدید حضوری یا مشاوره آنلاین با کارشناس ارشد جواهرسازی وقت رزرو کنید.',
    'Format': 'نوع مشاوره',
    'Salon': 'شعبه / سالن',
    'Notes': 'یادداشت',
    'Confirm Appointment': 'تایید رزرو وقت',
    'Ultra-luxury fine gold & transparent valuation maison.': 'گالری جواهرات طلای اصیل با قیمت‌گذاری شفاف بر اساس وزن و عیار.',
    '© 2026 AURELIA GOLD ·': '© ۲۰۲۶ طلای اورلیا ·',
  };

  function translateInlineTextFa(text) {
    if (!text) return text;
    let t = text.trim();
    if (!t) return text;
    if (EXACT_FA[t]) return EXACT_FA[t];

    // Pattern translations for dynamic strings (VAULT (0), items 0, 24K YELLOW GOLD · 14.8G, Hallmark 750, etc.)
    let out = t;
    out = out.replace(/^VAULT\s*\((\d+)\)$/i, (_, n) => `سبد خزانه (${toFaDigits(n)})`);
    out = out.replace(/^Vault\s*\((\d+)\)$/i, (_, n) => `سبد خزانه (${toFaDigits(n)})`);
    out = out.replace(/^Compare\s*\((\d+)\)$/i, (_, n) => `مقایسه (${toFaDigits(n)})`);
    out = out.replace(/^Wishlist\s*\((\d+)\)$/i, (_, n) => `علاقه‌مندی (${toFaDigits(n)})`);
    out = out.replace(/^Bag\s*\((\d+)\)$/i, (_, n) => `سبد خرید (${toFaDigits(n)})`);
    out = out.replace(/^(\d+)\s*items?$/i, (_, n) => `${toFaDigits(n)} کالا`);
    out = out.replace(/^items?\s*(\d+)$/i, (_, n) => `${toFaDigits(n)} کالا`);

    // Jewelry card meta line: "24K YELLOW GOLD · 14.8G · DIAMOND"
    if (/\b\d+K\b/i.test(out) || /\bYELLOW GOLD\b|\bWHITE GOLD\b|\bROSE GOLD\b/i.test(out)) {
      out = out
        .replace(/(\d+)\s*K\s+YELLOW\s+GOLD/gi, (_, k) => `طلای زرد ${toFaDigits(k)} عیار`)
        .replace(/(\d+)\s*K\s+WHITE\s+GOLD/gi, (_, k) => `طلای سفید ${toFaDigits(k)} عیار`)
        .replace(/(\d+)\s*K\s+ROSE\s+GOLD/gi, (_, k) => `رزگلد ${toFaDigits(k)} عیار`)
        .replace(/(\d+)\s*K/gi, (_, k) => `${toFaDigits(k)} عیار`)
        .replace(/(\d+(?:\.\d+)?)\s*G\b/gi, (_, g) => `${toFaDigits(g)} گرم`)
        .replace(/\bDIAMOND\b/gi, 'الماس')
        .replace(/\bEMERALD\b/gi, 'زمرد')
        .replace(/\bRUBY\b/gi, 'یاقوت سرخ')
        .replace(/\bSAPPHIRE\b/gi, 'یاقوت کبود')
        .replace(/\bPEARL\b/gi, 'مروارید')
        .replace(/\bTURQUOISE\b/gi, 'فیروزه')
        .replace(/\bONYX\b/gi, 'اونیکس').replace(/\bBURMESE\b/gi, 'برمه').replace(/\bCOLOMBIAN\b/gi, 'کلمبیا').replace(/\bCEYLON\b/gi, 'سیلان').replace(/\bSOUTH SEA\b/gi, 'دریای جنوب').replace(/\bNISHAPUR\b/gi, 'نیشابور');
    }
    if (/Hallmark/i.test(out)) {
      out = out.replace(/Hallmark\s*(\d+)/gi, (_, h) => `کد عیار ${toFaDigits(h)}`);
    }
    if (/Direct-trade micro-lots roasted weekly/i.test(out)) {
      return state.dict.hero_coffee_sub || 'میکرولات‌های مستقیم از مزرعه با رُست هفتگی، عصاره‌گیری ۹ بار و شیرینی‌های کره‌ای تخمیر ۷۲ ساعته.';
    }
    if (/COMPLIMENTARY EXPRESS SHIPPING/i.test(out)) {
      return 'ارسال سریع رایگان برای سفارش‌های ویژه · کد تخفیف ۱۰٪: آتلیه۱۰';
    }
    if (/(?:24K|۲۴ عیار)\s*Reference:/i.test(out)) {
      const m = out.match(/(?:24K|۲۴ عیار)\s*Reference:\s*([^/]+)/i);
      const val = m ? m[1].trim() : '';
      return `نرخ مرجع طلای ۲۴ عیار: ${val} بر گرم (نرخ مرجع آفلاین)`;
    }
    if (/Solid Gold Reference/i.test(out)) {
      return out.replace(/Solid Gold Reference/gi, 'نرخ مرجع طلای خالص');
    }
    if (/Hand-forged/i.test(out) && /solid gold creations/i.test(out)) {
      return 'جواهرات دست‌ساز طلای ۲۴، ۲۲ و ۱۸ عیار با قیمت‌گذاری شفاف بر اساس وزن دقیق گرم، عیار و اجرت ساخت.';
    }
    if (/Receive early access to rare Gesha/i.test(out)) {
      return 'دسترسی زودهنگام به میکرولات‌های کمیاب گیشا، دعوت‌نامه تست تخصصی قهوه و اخبار شعبه‌های جدید.';
    }
    if (/Book a seat at our Copper Tasting Bar/i.test(out)) {
      return 'میز خود را در بار مسی تست قهوه برای تجربه دم‌آوری تخصصی یا در سالن آرام کافه رزرو کنید.';
    }
    if (/The Basque cheesecake and Tiramisu/i.test(out)) {
      return '«چیزکیک باسک و تیرامیسو همراه با کلد برو فوق‌العاده هستند. حتماً رزرو میز در سالن کافه را پیشنهاد می‌کنم.»';
    }
    if (/Genuine ceremonial Uji matcha/i.test(out)) {
      return '«ماچای تشریفاتی اصیل اوجی بدون کوچک‌ترین تلخی، با رنگ زنده و بافت عالی شیر جو دوسر.»';
    }
    if (/Silky microfoam on the Flat White/i.test(out)) {
      return '«فوم مخملی فلت وایت و کروسان کره‌ای نرماندی با بهترین کافه‌های پاریس رقابت می‌کند.»';
    }
    if (/The cleanest double ristretto/i.test(out)) {
      return '«شفاف‌ترین دبل ریسترتو با فضای آرام تراورتن و نورپردازی گرم مسی که هر صبح را دلپذیر می‌کند.»';
    }
    if (/^Roast\s+/i.test(out)) {
      return out.replace(/^Roast\s+/i, 'درجه رُست ');
    }
    if (/^(GIA|LBMA|ASSAY|IGI|AG-DEMO)-/i.test(out)) {
      out = out
        .replace(/GIA-/gi, 'گواهی اصالت ')
        .replace(/LBMA-/gi, 'گواهی شمش ')
        .replace(/ASSAY-/gi, 'گواهی عیار ')
        .replace(/IGI-/gi, 'گواهی سنگ ')
        .replace(/AG-DEMO-/gi, 'کد نمونه ');
      return toFaDigits(out);
    }
    if (/Demo Admin:|Admin Console:|Admin:|Pass:/i.test(out)) {
      return 'پنل مدیریت فروشگاه (نسخه آزمایشی)';
    }
    // Gemstones & remaining mixed tokens
    out = out
      .replace(/Black\s+اونیکس/gi, 'اونیکس سیاه')
      .replace(/Morganite Blush/gi, 'مورگانیت صورتی')
      .replace(/Hammered Gold/gi, 'طلای چکش‌کاری‌شده')
      .replace(/گالری عکاسی اختصاصی WebP/gi, 'گالری عکاسی اختصاصی')
      .replace(/الماس VVS1/gi, 'الماس پاک‌تراش درجه یک').replace(/\bVVS1\b/gi, 'پاک‌تراش درجه یک')
      .replace(/\(AG-CERT\)/gi, '(گواهی اصالت)')
      .replace(/\(مانند AG-CERT-00013\)/gi, '(با شماره ثبت اختصاصی)')
      .replace(/\(Bespoke\)/gi, '(سفارش اختصاصی)');
    return out;
  }

  // ==========================================================================
  // 3. INTERCEPT FETCH FOR BILINGUAL PRODUCTS, CATEGORIES & LIVE FX RATES
  // ==========================================================================
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const resp = await origFetch(input, init);
    try {
      if (resp.ok && (url.includes('/api/products') || url.includes('/api/categories') || url.includes('/api/collections'))) {
        const clone = resp.clone();
        const data = await clone.json();
        if (url.includes('/api/categories') || url.includes('/api/collections')) {
          const list = Array.isArray(data) ? data : (data.categories || data.collections || []);
          list.forEach((c) => {
            if (c.slug) state.categoriesBySlug[c.slug] = c;
            if (c.name) state.categoriesByName[c.name.trim().toLowerCase()] = c;
          });
          setTimeout(() => applyFullLocalization(), 60);
        } else if (url.includes('/api/products')) {
          const list = Array.isArray(data) ? data : (data.products || data.items || (data.id ? [data] : []));
          if (typeof data.total === 'number') state.activeTotalCount = data.total;
          list.forEach((p) => {
            if (p && p.id) state.productsById[p.id] = p;
            if (p && p.name) state.productsByName[p.name.trim().toLowerCase()] = p;
            if (p && p.name_fa) state.productsByName[p.name_fa.trim().toLowerCase()] = p;
          });
          setTimeout(() => {
            applyFullLocalization();
            renderCategoryBanner();
          }, 60);
        }
      }
    } catch (_) {}
    return resp;
  };

  async function loadLocaleAndRates() {
    const isStatic = location.hostname.endsWith('github.io') || location.protocol === 'file:' || window.__FORCE_STATIC_MODE__;
    try {
      const r = isStatic
        ? await origFetch(`./locales/${state.lang}.json`)
        : await origFetch(`/api/locales/${state.lang}`)
            .then((res) => (res.ok ? res : origFetch(`./locales/${state.lang}.json`)))
            .catch(() => origFetch(`./locales/${state.lang}.json`));
      if (r && r.ok) state.dict = await r.json();
    } catch (_) {}

    try {
      const r = isStatic
        ? await origFetch('https://open.er-api.com/v6/latest/USD')
        : await origFetch('/api/currency/rates');
      if (r && r.ok) {
        const d = await r.json();
        if (d && d.current && d.current.rates) {
          state.rates = d.current.rates;
          state.rateSource = d.current.source || 'open.er-api.com';
          state.rateTimestamp = d.current.fetched_at || '';
          state.isFallback = Boolean(d.current.is_fallback);
        } else if (d && d.rates && d.rates.IRR) {
          state.rates = d.rates;
          state.rateSource = 'open.er-api.com';
          state.rateTimestamp = d.time_last_update_utc || '';
          state.isFallback = false;
        }
      }
    } catch (_) {
      // Verified fallback FX snapshot
      state.rates = { USD: 1, EUR: 0.9365, GBP: 0.7842, TRY: 35.2, SAR: 3.75, AED: 3.6725, IRR: 1987441.38 };
    }
  }

  // ==========================================================================
  // 4. REWRITE EVERY PRICE ($XX.XX) & EVERY PRODUCT CARD / CATEGORY / MODAL
  // ==========================================================================
  function convertAllPriceNodes(root) {
    const scope = root || document.body;
    if (!scope) return;
    const priceEls = scope.querySelectorAll(
      '.price, .product-price, .card-price, .item-price, .cart-total, .s7-price, [data-usd], [class*="price"], [id*="Total"], [id*="total"], [id*="Subtotal"], [id*="subtotal"], .mobile-cart-total, .sticky-total'
    );
    priceEls.forEach((el) => {
      if (el.children.length > 0 && !el.dataset.usd) return;
      if (el.dataset.usd === undefined) {
        const raw = (el.textContent || '').trim();
        const m = raw.match(/\$\s*([0-9,]+(?:\.[0-9]+)?)/);
        if (m) {
          el.dataset.usd = m[1].replace(/,/g, '');
        }
      }
      if (el.dataset.usd !== undefined && el.dataset.usd !== '') {
        el.textContent = formatPrice(parseFloat(el.dataset.usd));
      }
    });

    // Also catch any leaf text element containing a literal "$123.45" anywhere in visible UI
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE') continue;
      const val = node.nodeValue || '';
      if (/\$\s*[0-9,]+(?:\.[0-9]{1,2})?/.test(val)) {
        if (!parent.dataset.s8OrigPriceText) parent.dataset.s8OrigPriceText = val;
        node.nodeValue = parent.dataset.s8OrigPriceText.replace(/\$\s*([0-9,]+(?:\.[0-9]{1,2})?)/g, (_, num) =>
          formatPrice(parseFloat(num.replace(/,/g, '')))
        );
      } else if (parent.dataset.s8OrigPriceText) {
        node.nodeValue = parent.dataset.s8OrigPriceText.replace(/\$\s*([0-9,]+(?:\.[0-9]{1,2})?)/g, (_, num) =>
          formatPrice(parseFloat(num.replace(/,/g, '')))
        );
      }
    }
  }

  function localizeProductCards() {
    const grid = document.getElementById(GRID_ID);
    if (!grid) return;
    const cards = Array.from(grid.children);
    cards.forEach((card) => {
      // Find matching product record
      let prod = null;
      const idAttr = card.dataset.productId || card.dataset.id || card.getAttribute('data-id');
      if (idAttr && state.productsById[idAttr]) prod = state.productsById[idAttr];

      const titleEl = card.querySelector('h3, h4, .product-title, .card-title, .item-title, .f-name, .j-name, .p-name, [class*="title"], [class*="name"]');
      if (!prod && titleEl) {
        const key = (titleEl.dataset.s8En || titleEl.textContent || '').trim().toLowerCase();
        prod = state.productsByName[key] || null;
      }

      if (prod) {
        card.dataset.s8Pid = prod.id;
        if (titleEl) {
          if (!titleEl.dataset.s8En) titleEl.dataset.s8En = prod.name || titleEl.textContent.trim();
          titleEl.textContent = state.lang === 'fa' && prod.name_fa ? prod.name_fa : titleEl.dataset.s8En;
        }
        const descEl = card.querySelector('p.product-desc, p.card-desc, .desc, .description, p:last-of-type');
        if (descEl && !descEl.classList.contains('price')) {
          if (!descEl.dataset.s8En) descEl.dataset.s8En = prod.description || descEl.textContent.trim();
          descEl.textContent = state.lang === 'fa' && prod.description_fa ? prod.description_fa : descEl.dataset.s8En;
        }
        const notesEl = card.querySelector('.tasting-notes, .notes');
        if (notesEl && prod.tasting_notes_fa) {
          if (!notesEl.dataset.s8En) notesEl.dataset.s8En = prod.tasting_notes || notesEl.textContent.trim();
          notesEl.textContent = state.lang === 'fa' ? prod.tasting_notes_fa : notesEl.dataset.s8En;
        }
        // Track click to preserve open product across language switch
        if (!card.dataset.s8ClickBound) {
          card.dataset.s8ClickBound = '1';
          card.addEventListener('click', () => {
            state.activeProductId = prod.id;
            setTimeout(() => localizeOpenProductModal(), 120);
          });
        }
      }
      convertAllPriceNodes(card);
    });
  }

  function localizeOpenProductModal() {
    if (!state.activeProductId) return;
    const prod = state.productsById[state.activeProductId];
    if (!prod) return;
    const modals = document.querySelectorAll('.modal, [role="dialog"], #productModal, #detailModal, #quickViewModal');
    modals.forEach((m) => {
      if (m.id === 's7MarketModal' || m.id === 'uwpLangModal') return;
      const st = getComputedStyle(m);
      if (st.display === 'none' || st.visibility === 'hidden' || m.classList.contains('hidden')) return;
      const h = m.querySelector('h2, h3');
      if (h) {
        if (!h.dataset.s8En) h.dataset.s8En = prod.name || h.textContent.trim();
        h.textContent = state.lang === 'fa' && prod.name_fa ? prod.name_fa : h.dataset.s8En;
      }
      const desc = m.querySelector('.modal-desc, .product-desc, p');
      if (desc && prod.description_fa) {
        if (!desc.dataset.s8En) desc.dataset.s8En = prod.description || desc.textContent.trim();
        desc.textContent = state.lang === 'fa' ? prod.description_fa : desc.dataset.s8En;
      }
      convertAllPriceNodes(m);
    });
  }

  function localizeCategoriesAndFilters() {
    // Translate category buttons/pills using DB name_fa
    document.querySelectorAll('.cat-btn, .cat-tab, .a9-cat-pill, .ag-col-tab, .category-pill, .filter-pill, [data-category], [data-collection]').forEach((el) => {
      const slug = el.dataset.category || el.dataset.collection || el.dataset.slug || '';
      const raw = (el.dataset.s8En || el.textContent || '').trim();
      if (!el.dataset.s8En) el.dataset.s8En = raw;
      const cat = state.categoriesBySlug[slug] || state.categoriesByName[raw.toLowerCase()];
      if (cat) {
        el.textContent = state.lang === 'fa' && cat.name_fa ? cat.name_fa : cat.name;
      } else if (state.lang === 'fa') {
        el.textContent = translateInlineTextFa(el.dataset.s8En);
      } else {
        el.textContent = el.dataset.s8En;
      }
      if (!el.dataset.s8CatBound) {
        el.dataset.s8CatBound = '1';
        el.addEventListener('click', () => {
          state.activeCategorySlug = slug;
          setTimeout(renderCategoryBanner, 120);
        });
      }
    });

    // Translate all <option> elements in filter/sort <select>s
    document.querySelectorAll('select option').forEach((opt) => {
      if (opt.closest('#s7CountrySelect') || opt.closest('#s7CurrencySelect') || opt.closest('#s7LangSelect')) return;
      const raw = (opt.dataset.s8En || opt.textContent || '').trim();
      if (!opt.dataset.s8En) opt.dataset.s8En = raw;
      const cat = state.categoriesBySlug[opt.value] || state.categoriesByName[raw.toLowerCase()];
      if (cat) {
        opt.textContent = state.lang === 'fa' && cat.name_fa ? cat.name_fa : cat.name;
      } else if (state.lang === 'fa') {
        opt.textContent = translateInlineTextFa(opt.dataset.s8En);
      } else {
        opt.textContent = opt.dataset.s8En;
      }
    });
  }

  function renderCategoryBanner() {
    const grid = document.getElementById(GRID_ID);
    if (!grid || !grid.parentNode) return;
    let banner = document.getElementById('s8CategoryBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 's8CategoryBanner';
      banner.className = 's8-cat-banner';
      grid.parentNode.insertBefore(banner, grid);
    }
    const cat = state.activeCategorySlug ? state.categoriesBySlug[state.activeCategorySlug] : null;
    const isFa = state.lang === 'fa';
    const title = cat
      ? (isFa ? (cat.name_fa || cat.name) : cat.name)
      : (isFa ? (state.dict.cat_banner_all_title || 'تمامی دسته‌بندی‌های فروشگاه') : (state.dict.cat_banner_all_title || 'All Store Categories'));
    const desc = cat
      ? (isFa ? (cat.description_fa || cat.description || '') : (cat.description || ''))
      : (isFa ? (state.dict.cat_banner_all_desc || 'مرور کامل کاتالوگ ۱۰٬۰۰۰ محصولی') : (state.dict.cat_banner_all_desc || 'Browse our 10,000-item catalog'));
    const countLabel = isFa
      ? `${toFaDigits(state.activeTotalCount.toLocaleString('en-US'))} محصول`
      : `${state.activeTotalCount.toLocaleString('en-US')} products`;
    const mkt = MARKETS[state.country] || MARKETS.IR;
    const marketPill = isFa
      ? `بازار: ${mkt.name_fa} · واحد پول: ${(CURRENCIES[state.currency] || CURRENCIES.IRR).fa}`
      : `Market: ${mkt.name} · Currency: ${state.currency === 'IRR' ? 'Toman' : state.currency}`;

    banner.innerHTML = `
      <div class="s8-cat-banner-text">
        <div class="s8-cat-banner-meta">
          <span class="s8-cat-count-badge">${countLabel}</span>
          <button type="button" class="s8-market-quick-pill" id="s8QuickMarketBtn">${marketPill}</button>
        </div>
        <h2 class="s8-cat-banner-title">${title}</h2>
        <p class="s8-cat-banner-desc">${desc}</p>
      </div>
    `;
    const qBtn = document.getElementById('s8QuickMarketBtn');
    if (qBtn) {
      qBtn.onclick = () => {
        const s7Btn = document.getElementById('s7OpenMarket');
        if (s7Btn) s7Btn.click();
        else openS8MarketModal();
      };
    }
  }

  function localizeStaticDOM() {
    const isFa = state.lang === 'fa';
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isFa || state.lang === 'ar' ? 'rtl' : 'ltr';

    // Full Persian replacement for long static English sections (lossless restore on fa -> en!)
    const FA_SECTIONS = {
      story: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>داستان نوآر کافی</h2><p>ما در نوآر کافی دانه‌های تک‌خاستگاه را به‌صورت مستقیم از مزارع ارتفاعات اتیوپی، کلمبیا و پاناما تهیه کرده و در بچ‌های کوچک هفتگی رُست می‌کنیم تا هر فنجان اسپرسو و قهوه دمی دقیق‌ترین پروفایل طعمی را ارائه دهد.</p></div>',
      experience: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>استاندارد عصاره‌گیری و رُست</h2><p>تمامی نوشیدنی‌های اسپرسو با فشار دقیق ۹ بار و دمای کنترل‌شده عصاره‌گیری می‌شوند و در کنار شیرینی‌های تازه پخت روز ارائه می‌گردند.</p></div>',
      locations: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>شعبه‌ها و ساعات کاری</h2><p>همه‌روزه از ساعت ۷:۳۰ صبح تا ۱۰ شب · ارسال سریع آنلاین و تحویل حضوری برای تمامی سفارش‌ها.</p></div>',
      editorial: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>ژورنال طراحی آتلیه ۰۹</h2><p>کالکشن‌های آتلیه ۰۹ بر پایه خیاطی معماری، خطوط مینیمال و پارچه‌های طبیعی ایتالیایی و ژاپنی طراحی شده‌اند تا ماندگاری و راحتی را هم‌زمان فراهم کنند.</p></div>',
      craftsmanship: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>هنر ساخت و شفافیت عیار</h2><p>تمامی مدل‌های نمونه خزانه اورلیا با محاسبه شفاف وزن گرم، عیار ۱۴ تا ۲۴، اجرت ساخت و ارزش نگین نمایش داده می‌شوند.</p></div>',
      care: '<div class="container" style="padding:36px 20px;text-align:right;"><h2>عیارسنجی و راهنمای نگهداری طلا</h2><p>برای حفظ درخشش جواهرات طلا، آن‌ها را در جعبه مخملی جداگانه نگهداری کرده و دور از مواد شوینده قرار دهید. تمامی قطعات با شناسنامه اصالت ارائه می‌شوند.</p></div>',
    };
    Object.entries(FA_SECTIONS).forEach(([secId, faHtml]) => {
      const sec = document.getElementById(secId);
      if (!sec) return;
      if (!sec.dataset.s8EnHtml) sec.dataset.s8EnHtml = sec.innerHTML;
      if (isFa) sec.innerHTML = faHtml;
      else sec.innerHTML = sec.dataset.s8EnHtml;
    });

    // Translate ALL leaf UI elements cleanly (preserving original English in data-s8-en so switching back to en is lossless!)
    const selectors = 'header a, header button, header span, nav a, nav button, section p, section span, section a, section button, section div, section strong, .hero h1, .hero p, .hero a, .hero button, .hero-eyebrow, .eyebrow, .announcement-bar, .a9-announce, .a9-announce strong, .filter-bar label, .filters label, .sticky-cart-bar button, .sticky-cart-bar span, .sticky-cart-bar div, .mobile-bottom-bar span, .badge, .pill, footer p, footer a, footer h3, footer h4, footer span, footer div, h2, h3, h4, label, button, strong, figcaption';
    document.querySelectorAll(selectors).forEach((el) => {
      if (el.closest('#s8CategoryBanner') || el.closest('#s7MarketModal') || el.closest('#uwpLangModal') || el.closest('#s8MarketModal')) return;
      if (el.children.length > 0) return;
      const cur = (el.textContent || '').trim();
      if (!cur) return;
      if (!el.dataset.s8En && /[A-Za-z]/.test(cur)) el.dataset.s8En = cur;
      if (isFa) {
        const src = el.dataset.s8En || cur;
        const tr = translateInlineTextFa(src);
        if (tr !== cur) el.textContent = tr;
      } else if (el.dataset.s8En) {
        el.textContent = el.dataset.s8En;
      }
    });

    // Translate hero H1 with child <em> (like "The Quiet Architecture of <em>Precision Espresso</em>")
    const heroH1 = document.querySelector('.hero h1, section h1, h1');
    if (heroH1) {
      if (!heroH1.dataset.s8EnHtml) heroH1.dataset.s8EnHtml = heroH1.innerHTML;
      if (isFa) {
        const key = SITE_TYPE === 'coffee' ? 'hero_coffee_title' : SITE_TYPE === 'fashion' ? 'hero_fashion_title' : 'hero_jewelry_title';
        heroH1.textContent = state.dict[key] || (SITE_TYPE === 'coffee' ? 'معماری آرام اسپرسوی دقیق و تخصصی' : SITE_TYPE === 'fashion' ? 'مینیمالیسم ساختاریافته و خیاطی ماندگار' : 'جواهرسازی اصیل با قیمت‌گذاری شفاف طلا');
      } else if (heroH1.dataset.s8EnHtml) {
        heroH1.innerHTML = heroH1.dataset.s8EnHtml;
      }
    }
  }


  function translateMixedTextNodes() {
    if (state.lang !== 'fa') return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE' || p.closest('#uwpLangModal')) continue;
      const raw = n.nodeValue || '';
      const trimmed = raw.trim();
      if (!trimmed) continue;
      let next = raw;
            if (/^Bag\s*\(?$/i.test(trimmed)) next = raw.replace(/Bag/i, 'سبد خرید');
      else if (/^Compare\s*\(?$/i.test(trimmed)) next = raw.replace(/Compare/i, 'مقایسه');
      else if (/^Wishlist\s*\(?$/i.test(trimmed)) next = raw.replace(/Wishlist/i, 'علاقه‌مندی‌ها');
      else if (/^Saved\s*\(?$/i.test(trimmed)) next = raw.replace(/Saved/i, 'ذخیره‌شده');
      else if (/^items?$/i.test(trimmed)) next = raw.replace(/items?/i, 'کالا');
      else if (/^VAULT\s*\($/i.test(trimmed)) next = raw.replace(/VAULT/i, 'سبد خزانه');
      else if (/^Vault\s*\($/i.test(trimmed)) next = raw.replace(/Vault/i, 'سبد خزانه');
      else if (/^Insured Checkout$/i.test(trimmed)) next = 'تسویه بیمه‌شده';
      else if (/^PRICE BREAKDOWN$/i.test(trimmed)) next = 'جزئیات قیمت';
      else if (/^COMPARE$/i.test(trimmed)) next = 'مقایسه';
      else if (/^Customize\s*&\s*Add$/i.test(trimmed)) next = 'انتخاب و افزودن';
      else if (/^Demo Pick$/i.test(trimmed)) next = 'نمونه ویژه';
      else if (/^Roast$/i.test(trimmed)) next = 'درجه رُست';
      else if (/Cocoa, bergamot, caramel finish/i.test(trimmed)) next = 'کاکائو، برگاموت و کارامل ملایم';
      else if (/[A-Za-z]{2,}/.test(trimmed)) {
        const candidate = translateInlineTextFa(trimmed);
        if (candidate !== trimmed) next = candidate;
      }
      if (next !== raw) n.nodeValue = next;
    }
  }


  function repairImagesAndMeta() {
    const isFa = state.lang === 'fa';
    const isStatic = location.hostname.endsWith('github.io') || location.protocol === 'file:' || window.__FORCE_STATIC_MODE__;
    const imgPrefix = isStatic ? './images/' : '/images/';
    const fallbackImg = `${imgPrefix}${SITE_TYPE}_01.webp`;

    // Translate page <title>
    if (!document.documentElement.dataset.s8EnTitle) {
      document.documentElement.dataset.s8EnTitle = document.title;
    }
    if (isFa) {
      document.title = SITE_TYPE === 'coffee'
        ? 'قهوه نوآر — فروشگاه تخصصی قهوه و اسپرسو'
        : SITE_TYPE === 'fashion'
        ? 'آتلیه ۰۹ — خانه مد و پوشاک مینیمال'
        : 'طلای اورلیا — گالری جواهرات و طلای اصیل';
    } else if (document.documentElement.dataset.s8EnTitle) {
      document.title = document.documentElement.dataset.s8EnTitle;
    }

    // Translate input/textarea placeholders
    const PH_FA = {
      'Dietary notes, occasion...': 'توضیحات رژیمی یا مناسبت...',
      'your@email.com': 'ایمیل خود را وارد کنید',
      'Describe silhouette, gemstone, engraving, or weight preference...': 'طرح، سنگ قیمتی، حکاکی یا وزن دلخواه را بنویسید...',
      'Pieces of interest or sizing needs': 'جواهرات مورد نظر یا سایز دلخواه خود را بنویسید',
      'Search...': 'جست‌وجو در محصولات...',
    };
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((inp) => {
      if (!inp.dataset.s8EnPh && inp.placeholder) inp.dataset.s8EnPh = inp.placeholder;
      if (isFa) {
        const orig = inp.dataset.s8EnPh || inp.placeholder;
        if (PH_FA[orig]) inp.placeholder = PH_FA[orig];
        else if (/[A-Za-z]{2,}/.test(orig)) inp.placeholder = 'متن خود را وارد کنید...';
      } else if (inp.dataset.s8EnPh) {
        inp.placeholder = inp.dataset.s8EnPh;
      }
    });

    // Guarantee EVERY <img> has a valid, eager-loaded, non-_desktop.webp path + fallback
    document.querySelectorAll('img').forEach((img, idx) => {
      let src = img.getAttribute('src') || '';
      let changed = false;
      if (src.includes('_desktop.webp')) {
        src = src.replace('_desktop.webp', '.webp');
        changed = true;
      }
      if (isStatic && src.startsWith('/images/')) {
        src = '.' + src;
        changed = true;
      }
      if (!src) {
        const num = String((idx % 54) + 1).padStart(2, '0');
        src = `${imgPrefix}${SITE_TYPE}_${num}.webp`;
        changed = true;
      }
      if (img.getAttribute('loading') === 'lazy') {
        img.setAttribute('loading', 'eager');
      }
      if (changed) img.setAttribute('src', src);
      if (!img.dataset.s8ErrBound) {
        img.dataset.s8ErrBound = '1';
        img.addEventListener('error', () => {
          if (!img.dataset.s8FallbackApplied) {
            img.dataset.s8FallbackApplied = '1';
            img.src = fallbackImg;
          }
        });
      }
    });
  }

  function applyFullLocalization() {
    persistState();
    repairImagesAndMeta();
    localizeStaticDOM();
    localizeCategoriesAndFilters();
    localizeProductCards();
    localizeOpenProductModal();
    convertAllPriceNodes(document.body);
    translateMixedTextNodes();
    renderCategoryBanner();
  }

  // ==========================================================================
  // 5. MARKET / LANGUAGE / CURRENCY SWITCHER API & MODAL
  // ==========================================================================
  function setLanguage(lang) {
    state.lang = lang || 'fa';
    loadLocaleAndRates().then(() => applyFullLocalization());
  }

  function setMarket(countryCode, currencyOverride) {
    const cc = (countryCode || 'IR').toUpperCase();
    if (MARKETS[cc]) {
      state.country = cc;
      state.currency = (currencyOverride && CURRENCIES[currencyOverride.toUpperCase()])
        ? currencyOverride.toUpperCase()
        : MARKETS[cc].currency;
      applyFullLocalization();
    }
  }

  function openS8MarketModal() {
    let modal = document.getElementById('s8MarketModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 's8MarketModal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.68);z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    const isFa = state.lang === 'fa';
    modal.style.display = 'flex';
    modal.innerHTML = `
      <div role="dialog" aria-modal="true" style="background:#141416;color:#f5f2eb;border:1px solid rgba(255,255,255,0.16);border-radius:16px;padding:20px;max-width:420px;width:100%;max-height:88dvh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:1.05rem;">${isFa ? 'زبان، کشور و واحد پول' : 'Language, Country & Currency'}</h3>
          <button type="button" id="s8CloseMkt" style="background:none;border:none;color:#fff;font-size:1.3rem;cursor:pointer;">✕</button>
        </div>
        <p style="font-size:0.82rem;opacity:0.8;margin:0 0 14px;">${isFa ? 'زبان و کشور مستقل هستند. انتخاب ایران قیمت‌ها را به تومان نمایش می‌دهد.' : 'Language and country are independent. Selecting Iran displays prices in Toman.'}</p>
        <label style="display:block;font-size:0.8rem;margin-bottom:6px;">${isFa ? 'زبان نمایش' : 'Language'}</label>
        <select id="s8LangSel" style="width:100%;padding:10px;border-radius:10px;margin-bottom:12px;background:#1f1f24;color:#fff;border:1px solid #333;">
          <option value="fa" ${state.lang==='fa'?'selected':''}>فارسی (RTL)</option>
          <option value="en" ${state.lang==='en'?'selected':''}>English (LTR)</option>
          <option value="de" ${state.lang==='de'?'selected':''}>Deutsch</option>
          <option value="fr" ${state.lang==='fr'?'selected':''}>Français</option>
          <option value="ar" ${state.lang==='ar'?'selected':''}>العربية (RTL)</option>
          <option value="tr" ${state.lang==='tr'?'selected':''}>Türkçe</option>
        </select>
        <label style="display:block;font-size:0.8rem;margin-bottom:6px;">${isFa ? 'کشور و بازار' : 'Country / Market'}</label>
        <select id="s8CountrySel" style="width:100%;padding:10px;border-radius:10px;margin-bottom:12px;background:#1f1f24;color:#fff;border:1px solid #333;">
          ${Object.values(MARKETS).map((m) => `<option value="${m.code}" ${state.country===m.code?'selected':''}>${isFa ? m.name_fa : m.name} (${m.currency === 'IRR' ? (isFa ? 'تومان' : 'Toman') : m.currency})</option>`).join('')}
        </select>
        <div style="font-size:0.75rem;opacity:0.75;margin-bottom:14px;">
          ${state.isFallback ? (isFa ? 'نرخ ذخیره آفلاین (نرخ زنده در دسترس نیست)' : 'Offline cached FX rate') : `${isFa ? 'نرخ زنده از' : 'Live FX via'} ${state.rateSource}`}
        </div>
        <button type="button" id="s8ApplyMkt" style="width:100%;padding:11px;border-radius:10px;border:none;background:#c59b5f;color:#111;font-weight:700;cursor:pointer;">${isFa ? 'اعمال تغییرات' : 'Apply Changes'}</button>
      </div>
    `;
    document.getElementById('s8CloseMkt').onclick = () => (modal.style.display = 'none');
    document.getElementById('s8ApplyMkt').onclick = () => {
      const nl = document.getElementById('s8LangSel').value;
      const nc = document.getElementById('s8CountrySel').value;
      state.lang = nl;
      setMarket(nc);
      loadLocaleAndRates().then(() => applyFullLocalization());
      modal.style.display = 'none';
    };
  }

  // ==========================================================================
  // 6. AUTOMATED PERSIAN DOM AUDIT HELPER (FOR REAL PLAYWRIGHT TESTING)
  // ==========================================================================
  function auditPersianDOM() {
    const allowed = new Set([
      'NOIRÉ', 'COFFEE', 'ATELIER', 'AURELIA', 'GOLD', 'EUR', 'USD', 'GBP', 'TRY', 'SAR', 'AED', 'IRR',
      'V60', 'SCA', 'VVS1', 'CNC', 'RTL', 'LTR', 'FA', 'EN', 'DE', 'FR', 'AR', 'TR', 'ATELIER10', 'WELCOME10',
      'GLOBAL10', 'NOIRE10', 'SKU', 'OK', 'VIP', 'GIA', 'LBMA', '24K', '22K', '18K', '14K',
    ]);
    const stray = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const el = node.parentElement;
      if (!el || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.closest('#uwpLangModal')) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || el.offsetParent === null) continue;
      const txt = (node.nodeValue || '').trim();
      if (!txt) continue;
      const words = txt.match(/[A-Za-z]{4,}/g) || [];
      for (const w of words) {
        if (!allowed.has(w.toUpperCase()) && !/^(NC|A09|AG)-\d+$/i.test(w)) {
          stray.push({ word: w, sample: txt.slice(0, 60) });
        }
      }
    }
    return stray;
  }

  // Observe dynamic DOM updates from app.js so newly rendered cards/modals/cart get translated instantly
  let rafPending = false;
  const observer = new MutationObserver(() => {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      repairImagesAndMeta();
      localizeProductCards();
      localizeCategoriesAndFilters();
      localizeOpenProductModal();
      convertAllPriceNodes(document.body);
    translateMixedTextNodes();
    });
  });

  // Expose public API
  window.S8 = {
    state,
    formatPrice,
    convertFromUsd,
    setLanguage,
    setMarket,
    openMarketModal: openS8MarketModal,
    applyFullLocalization,
    auditPersianDOM,
  };

  async function boot() {
    await loadLocaleAndRates();
    applyFullLocalization();
    observer.observe(document.body, { childList: true, subtree: true });
        // Sync with floating language modal (#uwpLangModal / [data-lang]) immediately
    document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-lang]') : null;
      if (btn && btn.dataset.lang) {
        state.lang = btn.dataset.lang;
        if (state.lang === 'fa') { state.country = 'IR'; state.currency = 'IRR'; }
        loadLocaleAndRates().then(() => applyFullLocalization());
      }
    });

    // Sync with Session 7 market modal if clicked
    document.addEventListener('s7:state-changed', (ev) => {
      if (ev.detail) {
        if (ev.detail.lang) state.lang = ev.detail.lang;
        if (ev.detail.country) state.country = ev.detail.country;
        if (ev.detail.currency) state.currency = ev.detail.currency;
        loadLocaleAndRates().then(() => applyFullLocalization());
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
