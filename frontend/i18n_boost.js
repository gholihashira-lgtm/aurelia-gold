/* ==========================================================================
   ULTIMATE-WEB-PROJECT V2 — First-Visit Language Picker (FA/EN/AR/FR/TR),
   RTL Engine, 10,000-Item Pagination Hook & Rich Editorial Content Booster
   ========================================================================== */
(function () {
  if (window.__UWP_BOOST_LOADED__) return;
  window.__UWP_BOOST_LOADED__ = true;

  const SITE_TYPE = document.getElementById('productGrid')
    ? 'coffee'
    : document.getElementById('catalogGrid')
    ? 'fashion'
    : 'jewelry';

  const BRAND_NAMES = {
    coffee: 'NOIRÉ COFFEE',
    fashion: 'ATELIER 09',
    jewelry: 'AURELIA GOLD',
  };

  const GRID_ID = SITE_TYPE === 'coffee' ? 'productGrid' : SITE_TYPE === 'fashion' ? 'catalogGrid' : 'jewelryGrid';
  const SORT_ID = SITE_TYPE === 'coffee' ? 'menuSort' : SITE_TYPE === 'fashion' ? 'fSort' : 'gSort';
  const SEARCH_ID = SITE_TYPE === 'coffee' ? 'menuSearch' : SITE_TYPE === 'fashion' ? 'fSearch' : 'gSearch';

  const LANGS = [
    { code: 'fa', native: 'فارسی', en: 'Persian (ایران)', dir: 'rtl', badge: 'FA · RTL', featured: true },
    { code: 'en', native: 'English', en: 'International', dir: 'ltr', badge: 'EN' },
    { code: 'ar', native: 'العربية', en: 'Arabic', dir: 'rtl', badge: 'AR · RTL' },
    { code: 'fr', native: 'Français', en: 'French', dir: 'ltr', badge: 'FR' },
    { code: 'tr', native: 'Türkçe', en: 'Turkish', dir: 'ltr', badge: 'TR' },
  ];

  const UI_DICT = {
    fa: {
      showing: (a, b, t) => `نمایش ${toFaNum(a)} تا ${toFaNum(b)} از ${toFaNum(t)} محصول یکتا`,
      pageOf: (p, tp) => `صفحه ${toFaNum(p)} از ${toFaNum(tp)}`,
      first: 'اولین',
      prev: 'قبلی',
      next: 'بعدی',
      last: 'آخرین',
      jump: 'برو',
      jumpPh: 'صفحه...',
      searchPh: 'جست‌وجو در میان ۱۰٬۰۰۰ محصول (فارسی یا انگلیسی)...',
      liveCatalog: 'کاتالوگ فعال ۱۰٬۰۰۰ محصولی',
      metrics: [
        { num: '۱۰٬۰۰۰+', lbl: 'محصول یکتا و دسته‌بندی‌شده' },
        { num: '۵۴+', lbl: 'گالری عکاسی اختصاصی WebP' },
        { num: '۲۴/۷', lbl: 'پشتیبانی و سفارش آنلاین' },
        { num: '۱۰۰٪', lbl: 'ضمانت اصالت و کیفیت' },
      ],
      journalTitle: {
        coffee: 'مجله تخصصی قهوه و رُست نوآر',
        fashion: 'ژورنال مد، معماری و کالکشن‌های آتلیه ۰۹',
        jewelry: 'دانشنامه طلا، عیار و جواهرسازی اورلیا',
      },
      journalSub: {
        coffee: 'داستان مزارع تک‌خاستگاه، روش‌های دم‌آوری تخصصی و استانداردهای رُست روزانه ما',
        fashion: 'نگاهی نزدیک به پارچه‌های طبیعی، الگوسازی مینیمال و طراحی ماندگار در آتلیه ۰۹',
        jewelry: 'شفافیت کامل در فرمول قیمت‌گذاری لحظه‌ای طلا، شناسنامه عیار و هنر دست‌ساز',
      },
      faqTitle: 'پرسش‌های متداول',
      faqSub: 'پاسخ سریع به مهم‌ترین سؤالات درباره سفارش، ارسال، اصالت و خدمات ما',
      langBtn: '🌐 فارسی',
      addBtn: 'افزودن به سبد',
      detailsBtn: 'جزئیات محصول',
    },
    en: {
      showing: (a, b, t) => `Showing ${a.toLocaleString()}–${b.toLocaleString()} of ${t.toLocaleString()} unique items`,
      pageOf: (p, tp) => `Page ${p.toLocaleString()} of ${tp.toLocaleString()}`,
      first: 'First',
      prev: 'Prev',
      next: 'Next',
      last: 'Last',
      jump: 'Go',
      jumpPh: 'Page...',
      searchPh: 'Search across 10,000 curated items...',
      liveCatalog: 'Live 10,000-Item Catalog',
      metrics: [
        { num: '10,000+', lbl: 'Distinct Curated Items' },
        { num: '54+', lbl: 'High-Res WebP Visuals' },
        { num: '24/7', lbl: 'Instant Online Ordering' },
        { num: '100%', lbl: 'Verified Authenticity' },
      ],
      journalTitle: {
        coffee: 'The NOIRÉ Roastery Journal',
        fashion: 'ATELIER 09 Editorial & Craft Journal',
        jewelry: 'The AURELIA Vault & Karat Guide',
      },
      journalSub: {
        coffee: 'Inside our direct-trade micro-lots, precision roasting curves, and brewing craft.',
        fashion: 'Exploring architectural tailoring, Italian cashmere, and timeless capsule wardrobes.',
        jewelry: 'Complete transparency in live spot-gold pricing, hallmarked purity, and bespoke settings.',
      },
      faqTitle: 'Frequently Asked Questions',
      faqSub: 'Everything you need to know about our 10,000-item catalog, delivery, and authenticity.',
      langBtn: '🌐 English',
      addBtn: 'Add to Bag',
      detailsBtn: 'View Details',
    },
    ar: {
      showing: (a, b, t) => `عرض ${a.toLocaleString()} إلى ${b.toLocaleString()} من أصل ${t.toLocaleString()} منتج`,
      pageOf: (p, tp) => `صفحة ${p} من ${tp}`,
      first: 'الأولى',
      prev: 'السابق',
      next: 'التالي',
      last: 'الأخيرة',
      jump: 'انتقال',
      jumpPh: 'صفحة...',
      searchPh: 'ابحث في ١٠٬٠٠٠ منتج...',
      liveCatalog: 'كتالوج مباشر من ١٠٬٠٠٠ منتج',
      metrics: [
        { num: '10,000+', lbl: 'منتج فريد ومتنوع' },
        { num: '54+', lbl: 'معرض صور عالي الدقة' },
        { num: '24/7', lbl: 'طلب مباشر على مدار الساعة' },
        { num: '100%', lbl: 'ضمان الأصالة والجودة' },
      ],
      journalTitle: { coffee: 'مجلة نوار للقهوة المختصة', fashion: 'مجلة أتيليه 09 للأزياء', jewelry: 'دليل أوريليا للذهب والمجوهرات' },
      journalSub: { coffee: 'قصص المزارع المختصة والتحميص الدقيق.', fashion: 'أرقى الأقمشة والتصاميم المعاصرة.', jewelry: 'شفافية كاملة في تسعير الذهب اللحظي.' },
      faqTitle: 'الأسئلة الشائعة',
      faqSub: 'إجابات سريعة حول الطلب والشحن والضمان.',
      langBtn: '🌐 العربية',
      addBtn: 'أضف للسلة',
      detailsBtn: 'التفاصيل',
    },
    fr: {
      showing: (a, b, t) => `Affichage ${a.toLocaleString()}–${b.toLocaleString()} sur ${t.toLocaleString()} articles`,
      pageOf: (p, tp) => `Page ${p} sur ${tp}`,
      first: 'Début',
      prev: 'Préc.',
      next: 'Suiv.',
      last: 'Fin',
      jump: 'Aller',
      jumpPh: 'Page...',
      searchPh: 'Rechercher parmi 10 000 articles...',
      liveCatalog: 'Catalogue actif de 10 000 articles',
      metrics: [
        { num: '10 000+', lbl: 'Articles uniques' },
        { num: '54+', lbl: 'Visuels HD WebP' },
        { num: '24/7', lbl: 'Commande en ligne' },
        { num: '100%', lbl: 'Authenticité certifiée' },
      ],
      journalTitle: { coffee: 'Journal de Torréfaction NOIRÉ', fashion: 'Journal Éditorial ATELIER 09', jewelry: 'Guide Haute Joaillerie AURELIA' },
      journalSub: { coffee: 'Micro-lots d’exception et méthodes d’extraction.', fashion: 'Matières nobles et coupes architecturales.', jewelry: 'Prix de l’or en direct et poinçons certifiés.' },
      faqTitle: 'Questions Fréquentes',
      faqSub: 'Tout savoir sur nos collections, la livraison et les garanties.',
      langBtn: '🌐 Français',
      addBtn: 'Ajouter',
      detailsBtn: 'Détails',
    },
    tr: {
      showing: (a, b, t) => `${t.toLocaleString()} üründen ${a.toLocaleString()}–${b.toLocaleString()} arası gösteriliyor`,
      pageOf: (p, tp) => `Sayfa ${p} / ${tp}`,
      first: 'İlk',
      prev: 'Önceki',
      next: 'Sonraki',
      last: 'Son',
      jump: 'Git',
      jumpPh: 'Sayfa...',
      searchPh: '10.000 ürün içinde ara...',
      liveCatalog: '10.000 Ürünlük Canlı Katalog',
      metrics: [
        { num: '10.000+', lbl: 'Benzersiz Ürün' },
        { num: '54+', lbl: 'Yüksek Çözünürlüklü Galeri' },
        { num: '7/24', lbl: 'Kesintisiz Online Sipariş' },
        { num: '%100', lbl: 'Orijinallik Garantisi' },
      ],
      journalTitle: { coffee: 'NOIRÉ Kavurma Günlüğü', fashion: 'ATELIER 09 Moda Günlüğü', jewelry: 'AURELIA Altın ve Mücevher Rehberi' },
      journalSub: { coffee: 'Seçkin çekirdekler ve nitelikli demleme teknikleri.', fashion: 'Zamansız kesimler ve doğal kumaşlar.', jewelry: 'Canlı altın kuru ile şeffaf fiyatlandırma.' },
      faqTitle: 'Sıkça Sorulan Sorular',
      faqSub: 'Sipariş, teslimat ve sertifikalar hakkında hızlı yanıtlar.',
      langBtn: '🌐 Türkçe',
      addBtn: 'Sepete Ekle',
      detailsBtn: 'Detaylar',
    },
  };

  const RICH_JOURNAL = {
    coffee: {
      fa: [
        { img: './images/coffee_03_desktop.webp', tag: 'خاستگاه و رُست', title: 'از مزارع ارتفاعات اتیوپی و پاناما تا فنجان اسپرسو شما', text: 'تمامی ۱۰٬۰۰۰ آیتم و میکرولات نوآر با ردیابی مستقیم مزرعه، رُست هفتگی در بچ‌های کوچک و پروفایل طعمی دقیق دسته‌بندی شده‌اند.' },
        { img: './images/coffee_12_desktop.webp', tag: 'راهنمای دم‌آوری', title: 'تفاوت عصاره‌گیری V60، کمکس و کلد برو نیترو در طعم نهایی', text: 'برای هر دانه تک‌خاستگاه، دمای آب، درجه آسیاب و نسبت دم‌آوری اختصاصی توسط باریستاهای ارشد ما تنظیم شده است.' },
        { img: './images/coffee_24_desktop.webp', tag: 'تجربه کافه', title: 'شیرینی‌های دست‌ساز روزانه و ترکیب‌های فصلی زعفران و پسته', text: 'در کنار منوی کامل قهوه تخصصی، کروسان‌های کره‌ای، بریوش زعفران و تجهیزات حرفه‌ای باریستا با ارسال فوری ارائه می‌شوند.' },
      ],
      en: [
        { img: './images/coffee_03_desktop.webp', tag: 'Direct Trade', title: 'From Highland Micro-Lots in Ethiopia & Panama to Your Cup', text: 'Every one of our 10,000 curated coffee lots and drinks is roasted in small batches with full farm-level traceability.' },
        { img: './images/coffee_12_desktop.webp', tag: 'Brew Guide', title: 'Mastering V60 Pour-Over, Chemex & Slow-Drip Nitro Extraction', text: 'Our head roasters calibrate grind size, water temperature, and extraction curves for every single-origin harvest.' },
        { img: './images/coffee_24_desktop.webp', tag: 'Cafe Craft', title: 'Artisanal Morning Pastries & Precision Barista Equipment', text: 'Pair your espresso with daily laminated croissants, saffron pistachio brioche, and precision brewing gear.' },
      ],
    },
    fashion: {
      fa: [
        { img: './images/fashion_04_desktop.webp', tag: 'الگوسازی معماری', title: 'مینیمالیسم ساختاریافته: راز ماندگاری پالتوها و کت‌های آتلیه ۰۹', text: 'کلکسیون ۱۰٬۰۰۰ آیتمی آتلیه ۰۹ با تمرکز بر خطوط تمیز، سرشانه‌های دقیق و پارچه‌های کشمیر ایتالیایی و پشم مرینوس طراحی شده است.' },
        { img: './images/fashion_18_desktop.webp', tag: 'پارچه‌شناسی', title: 'از جین سلوج ژاپنی تا ابریشم توت خالص در کالکشن ۲۰۲۶', text: 'هر محصول دارای جدول سایزبندی دقیق، موجودی تفکیک‌شده بر اساس رنگ و سایز و دستورالعمل نگهداری اختصاصی است.' },
        { img: './images/fashion_31_desktop.webp', tag: 'استایلینگ', title: 'چگونه یک کمد لباس کپسولی چهارفصل و لوکس بسازیم؟', text: 'با فیلترهای هوشمند رنگ، جنس پارچه و کالکشن، در چند ثانیه استایل هماهنگ خود را از میان هزاران قطعه انتخاب کنید.' },
      ],
      en: [
        { img: './images/fashion_04_desktop.webp', tag: 'Architecture', title: 'Structured Minimalism: Inside the ATELIER 09 Tailoring Studio', text: 'Our 10,000-piece archive celebrates clean silhouettes, Italian cashmere, and precision tailoring built to last decades.' },
        { img: './images/fashion_18_desktop.webp', tag: 'Materials', title: 'Japanese Selvedge Denim & Pure Mulberry Silk Editions', text: 'Each garment features variant-level size and color inventory, care instructions, and verified fabric provenance.' },
        { img: './images/fashion_31_desktop.webp', tag: 'Wardrobe', title: 'Building a Timeless Four-Season Capsule Collection', text: 'Filter instantaneously across 10,000 silhouettes by fabric, colorway, size, and seasonal runway capsule.' },
      ],
    },
    jewelry: {
      fa: [
        { img: './images/jewelry_05_desktop.webp', tag: 'شفافیت قیمت طلا', title: 'محاسبه زنده قیمت هر ۱۰٬۰۰۰ جواهر بر اساس نرخ لحظه‌ای طلا', text: 'در اورلیا گلد هیچ قیمت پنهانی وجود ندارد: وزن دقیق گرم، عیار ۱۴ تا ۲۴، اجرت ساخت و ارزش نگین به‌صورت شفاف نمایش داده می‌شود.' },
        { img: './images/jewelry_19_desktop.webp', tag: 'سنگ‌های قیمتی', title: 'الماس VVS1، زمرد کلمبیا، یاقوت برمه و فیروزه نیشابور با شناسنامه', text: 'تمامی قطعات جواهر همراه با کد شناسنامه اختصاصی (AG-CERT) و ضمانت مادام‌العمر عیار و اصالت تحویل داده می‌شوند.' },
        { img: './images/jewelry_36_desktop.webp', tag: 'ساخت سفارشی', title: 'طراحی اختصاصی حلقه نامزدی و سرویس‌های عروس در کارگاه اورلیا', text: 'علاوه بر ۱۰٬۰۰۰ طرح آماده، می‌توانید طرح دلخواه خود را ثبت کرده یا وقت مشاوره حضوری در بوتیک رزرو کنید.' },
      ],
      en: [
        { img: './images/jewelry_05_desktop.webp', tag: 'Live Pricing', title: 'Real-Time Spot Gold Valuation Across All 10,000 Pieces', text: 'Every piece displays transparent gram weight, 14K–24K purity multiplier, making charge, and certified gemstone valuation.' },
        { img: './images/jewelry_19_desktop.webp', tag: 'Gemology', title: 'VVS1 Diamonds, Colombian Emeralds & Nishapur Turquoise', text: 'Every creation is hallmarked and delivered with an individual AG-CERT certificate and lifetime craftsmanship warranty.' },
        { img: './images/jewelry_36_desktop.webp', tag: 'Bespoke Vault', title: 'Commissioning Custom Engagement Rings & Bridal Suites', text: 'Alongside our 10,000-piece vault, submit bespoke design briefs or schedule a private boutique consultation.' },
      ],
    },
  };

  const RICH_FAQ = {
    coffee: {
      fa: [
        ['چطور در میان ۱۰٬۰۰۰ محصول سریع جست‌وجو کنم؟', 'کافی است نام خاستگاه (مثلاً اتیوپی یا کلمبیا)، نوع نوشیدنی (اسپرسو، کلد برو، دانه) یا کد محصول را در کادر جست‌وجو بنویسید؛ نتایج در کسری از ثانیه فیلتر می‌شوند.'],
        ['آیا امکان شخصی‌سازی سایز، نوع شیر و افزودنی وجود دارد؟', 'بله؛ با کلیک روی هر نوشیدنی، می‌توانید سایز، نوع شیر (معمولی، جو دوسر، بادام) و افزودنی‌های ویژه را انتخاب کنید تا قیمت نهایی خودکار محاسبه شود.'],
        ['دانه‌های قهوه چه زمانی رُست می‌شوند؟', 'تمامی میکرولات‌ها به‌صورت هفتگی رُست شده و در بسته‌بندی سوپاپ‌دار با تاریخ رُست دقیق ارسال می‌شوند.'],
        ['چگونه می‌توانم سفارش خود را پیگیری کنم؟', 'پس از ثبت سفارش، کد پیگیری اختصاصی صادر می‌شود که از بخش پیگیری سفارش یا حساب کاربری قابل مشاهده است.'],
      ],
      en: [
        ['How do I browse all 10,000 coffee items quickly?', 'Use the instant search bar (filter by origin, brew style, or lot number), category pills, or jump directly to any of the 417 catalog pages.'],
        ['Can I customize beverage size, milk, and add-ons?', 'Yes. Click any beverage to customize cup size, oat/almond/whole milk, and syrups or extra espresso shots with live price calculation.'],
        ['When are whole-bean micro-lots roasted?', 'All whole-bean orders are roasted in small batches weekly and sealed in one-way valve bags with the exact roast date.'],
        ['How do I track my order?', 'Every completed order receives a unique tracking code immediately available in your order history and tracking drawer.'],
      ],
    },
    fashion: {
      fa: [
        ['چطور سایز و رنگ موجود را در میان ۱۰٬۰۰۰ لباس پیدا کنم؟', 'از فیلترهای سایز، رنگ، جنس پارچه و دسته‌بندی بالای کاتالوگ استفاده کنید یا نام مدل را جست‌وجو کنید؛ موجودی هر سایز به‌صورت دقیق نمایش داده می‌شود.'],
        ['آیا امکان ذخیره محصولات در لیست علاقه‌مندی‌ها وجود دارد؟', 'بله؛ با کلیک روی آیکون قلب روی هر محصول، آن را در لیست علاقه‌مندی‌های خود ذخیره کنید.'],
        ['شرایط ارسال و تعویض سایز چگونه است؟', 'ارسال سفارش‌های بالای ۲۰۰ دلار رایگان است و تا ۳۰ روز امکان تعویض سایز یا مرجوعی بدون دغدغه وجود دارد.'],
        ['چطور می‌توانم به صفحه خاصی از کاتالوگ بروم؟', 'در نوار صفحه‌بندی پایین محصولات، شماره صفحه دلخواه (از ۱ تا ۴۱۷) را وارد کنید و دکمه «برو» را بزنید.'],
      ],
      en: [
        ['How do I filter 10,000 garments by size and color?', 'Use the multi-facet filters above the catalog for category, size, color, fabric, and stock availability, or search instantaneously.'],
        ['Can I save favorite pieces to a wishlist?', 'Yes, tap the heart icon on any garment card to add or remove it from your personal wishlist.'],
        ['What is your shipping and size-exchange policy?', 'Orders over $200 qualify for complimentary express shipping, with 30-day seamless size exchanges and returns.'],
        ['Can I jump straight to any catalog page?', 'Yes, use the page-jump input in the pagination bar below the catalog to jump to any page from 1 to 417.'],
      ],
    },
    jewelry: {
      fa: [
        ['قیمت ۱۰٬۰۰۰ قطعه طلا چگونه محاسبه می‌شود؟', 'قیمت هر قطعه به‌صورت لحظه‌ای از حاصل‌ضرب وزن گرم در نرخ روز عیار مربوطه (۱۴، ۱۸، ۲۲ یا ۲۴) به‌علاوه اجرت ساخت و ارزش نگین محاسبه می‌شود.'],
        ['آیا تمامی جواهرات دارای شناسنامه اصالت هستند؟', 'بله؛ هر قطعه دارای کد گواهی یکتا (مانند AG-CERT-00013) و ضمانت مادام‌العمر عیار است.'],
        ['آیا می‌توانم سفارش ساخت جواهر اختصاصی ثبت کنم؟', 'بله؛ از بخش سفارش اختصاصی (Bespoke) مشخصات طرح دلخواه خود را ارسال کنید یا وقت مشاوره حضوری بگیرید.'],
        ['ارسال جواهرات چگونه بیمه می‌شود؟', 'تمامی سفارش‌ها با پیک امنیتی و بیمه کامل ۱۰۰٪ ارزش کالا به همراه بسته‌بندی خزانه ارسال می‌شوند.'],
      ],
      en: [
        ['How are prices calculated across all 10,000 gold pieces?', 'Every piece is dynamically priced from live spot gold rate × karat purity (14K/18K/22K/24K) × gram weight + making charge + gemstone value.'],
        ['Does every piece include an authenticity certificate?', 'Yes. Each piece carries a unique AG-CERT hallmark certificate and lifetime purity warranty.'],
        ['Can I commission a bespoke jewelry design?', 'Yes, submit your bespoke specifications or book a private boutique appointment directly on the site.'],
        ['Is delivery insured?', 'All orders ship via insured armored/express courier with tamper-evident vault packaging.'],
      ],
    },
  };

  // Persian translations for common static headings & nav links across all 3 sites
  const PHRASE_MAP_FA = {
    'Menu': 'منو',
    'Catalog': 'کاتالوگ محصولات',
    'Collections': 'کالکشن‌ها',
    'Collection': 'کالکشن',
    'Shop': 'فروشگاه',
    'Story': 'داستان ما',
    'About': 'درباره ما',
    'Reserve': 'رزرو میز',
    'Reservations': 'رزروها',
    'Reviews': 'نظرات مشتریان',
    'Contact': 'تماس با ما',
    'Admin': 'پنل مدیریت',
    'Sign In': 'ورود / ثبت‌نام',
    'Login': 'ورود',
    'Account': 'حساب کاربری',
    'Cart': 'سبد خرید',
    'Bag': 'کیف خرید',
    'Vault': 'خزانه خرید',
    'Wishlist': 'علاقه‌مندی‌ها',
    'Saved': 'ذخیره‌شده‌ها',
    'Track Order': 'پیگیری سفارش',
    'Lookbook': 'لوک‌بوک',
    'Bespoke': 'سفارش اختصاصی',
    'Appointments': 'رزرو مشاوره',
    'Gold Rates': 'نرخ لحظه‌ای طلا',
    'All': 'همه',
    'Featured': 'برگزیده',
    'Price: Low to High': 'قیمت: ارزان‌ترین',
    'Price: High to Low': 'قیمت: گران‌ترین',
    'Newest': 'جدیدترین‌ها',
    'Order Now': 'سفارش آنلاین',
    'Explore Menu': 'مشاهده ۱۰٬۰۰۰ محصول',
    'Explore Collection': 'مشاهده ۱۰٬۰۰۰ محصول',
    'Shop Collection': 'مشاهده ۱۰٬۰۰۰ محصول',
    'Explore Vault': 'ورود به خزانه ۱۰٬۰۰۰ قطعه',
  };

  function toFaNum(n) {
    return String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  }

  let currentLang = (new URLSearchParams(location.search).get('lang')) || localStorage.getItem('s7_lang') || localStorage.getItem('uwp_lang') || '';
  window.__UWP_PAGE = 1;
  window.__UWP_LIMIT = 24;
  window.__UWP_META = { total: 10000, page: 1, total_pages: 417, limit: 24 };

  // --------------------------------------------------------------------------
  // 1. Intercept fetch('/api/products...') to inject page & limit & read total
  // --------------------------------------------------------------------------
  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    let url = typeof input === 'string' ? input : (input && input.url) || '';
    const isProductsApi = url.includes('/api/products') && !url.match(/\/api\/products\/[^?]+/);
    if (isProductsApi) {
      const sep = url.includes('?') ? '&' : '?';
      if (!url.includes('page=')) {
        url = `${url}${sep}page=${window.__UWP_PAGE}&limit=${window.__UWP_LIMIT}`;
      }
      if (typeof input === 'string') input = url;
      else input = new Request(url, input);
    }
    const resp = await origFetch(input, init);
    if (isProductsApi) {
      try {
        const clone = resp.clone();
        const data = await clone.json();
        if (data && typeof data.total === 'number') {
          window.__UWP_META = {
            total: data.total,
            page: data.page || window.__UWP_PAGE,
            total_pages: data.total_pages || Math.max(1, Math.ceil(data.total / window.__UWP_LIMIT)),
            limit: data.limit || window.__UWP_LIMIT,
          };
          setTimeout(() => {
            renderPaginationUI();
            if (currentLang === 'fa') localizeProductCards();
          }, 30);
        }
      } catch (_) {}
    }
    return resp;
  };

  function triggerProductsReload() {
    const sortEl = document.getElementById(SORT_ID);
    if (sortEl) {
      sortEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const grid = document.getElementById(GRID_ID);
    if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Reset to page 1 when user types in search or changes filters
  function bindFilterReset() {
    const ids = [SEARCH_ID, SORT_ID, 'fSize', 'fColor', 'fMaterial', 'fInStock', 'gKarat', 'gType', 'gStone', 'gGift'];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el || el.dataset.uwpBound) return;
      el.dataset.uwpBound = '1';
      el.addEventListener('input', () => { window.__UWP_PAGE = 1; }, true);
      el.addEventListener('change', (ev) => {
        if (ev.isTrusted) window.__UWP_PAGE = 1;
      }, true);
    });
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-category], [data-collection], .cat-pill, .filter-pill, .tab-btn');
      if (btn) window.__UWP_PAGE = 1;
    }, true);
  }

  // --------------------------------------------------------------------------
  // 2. Render 10,000-Item Stats Bar & Pagination Controls
  // --------------------------------------------------------------------------
  function renderPaginationUI() {
    const grid = document.getElementById(GRID_ID);
    if (!grid || !grid.parentNode) return;
    const lang = UI_DICT[currentLang] || UI_DICT.en;
    const meta = window.__UWP_META;
    const start = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
    const end = Math.min(meta.total, meta.page * meta.limit);

    let statsBar = document.getElementById('uwpCatalogStats');
    if (!statsBar) {
      statsBar = document.createElement('div');
      statsBar.id = 'uwpCatalogStats';
      statsBar.className = 'uwp-catalog-stats';
      grid.parentNode.insertBefore(statsBar, grid);
    }
    statsBar.innerHTML = `
      <span class="uwp-catalog-badge"><span class="uwp-catalog-dot"></span> ${lang.liveCatalog}</span>
      <span>${lang.showing(start, end, meta.total)}</span>
    `;

    let pgBar = document.getElementById('uwpPaginationBar');
    if (!pgBar) {
      pgBar = document.createElement('div');
      pgBar.id = 'uwpPaginationBar';
      pgBar.className = 'uwp-pagination';
      grid.parentNode.insertBefore(pgBar, grid.nextSibling);
    }
    pgBar.innerHTML = `
      <button type="button" class="uwp-pg-btn" data-pg="1" ${meta.page <= 1 ? 'disabled' : ''}>${lang.first}</button>
      <button type="button" class="uwp-pg-btn" data-pg="${Math.max(1, meta.page - 1)}" ${meta.page <= 1 ? 'disabled' : ''}>${lang.prev}</button>
      <span class="uwp-pg-info">${lang.pageOf(meta.page, meta.total_pages)}</span>
      <button type="button" class="uwp-pg-btn" data-pg="${Math.min(meta.total_pages, meta.page + 1)}" ${meta.page >= meta.total_pages ? 'disabled' : ''}>${lang.next}</button>
      <button type="button" class="uwp-pg-btn" data-pg="${meta.total_pages}" ${meta.page >= meta.total_pages ? 'disabled' : ''}>${lang.last}</button>
      <span class="uwp-pg-jump">
        <input type="number" id="uwpJumpInput" class="uwp-pg-input" min="1" max="${meta.total_pages}" placeholder="${lang.jumpPh}" />
        <button type="button" class="uwp-pg-btn" id="uwpJumpBtn">${lang.jump}</button>
      </span>
    `;
    pgBar.querySelectorAll('button[data-pg]').forEach((b) => {
      b.onclick = () => {
        const p = parseInt(b.getAttribute('data-pg'), 10);
        if (p && p !== window.__UWP_PAGE) {
          window.__UWP_PAGE = p;
          triggerProductsReload();
        }
      };
    });
    const jBtn = document.getElementById('uwpJumpBtn');
    const jInp = document.getElementById('uwpJumpInput');
    if (jBtn && jInp) {
      jBtn.onclick = () => {
        const v = Math.max(1, Math.min(meta.total_pages, parseInt(jInp.value, 10) || 1));
        window.__UWP_PAGE = v;
        triggerProductsReload();
      };
    }
  }

  // --------------------------------------------------------------------------
  // 3. First-Visit Language Picker Modal + Floating Switcher
  // --------------------------------------------------------------------------
  function buildLanguageModal() {
    if (document.getElementById('uwpLangModal')) return;
    const backdrop = document.createElement('div');
    backdrop.id = 'uwpLangModal';
    backdrop.className = 'uwp-lang-backdrop' + (currentLang ? ' uwp-hidden' : '');
    backdrop.innerHTML = `
      <div class="uwp-lang-card" role="dialog" aria-modal="true" aria-label="Select Language">
        <div class="uwp-lang-brand">${BRAND_NAMES[SITE_TYPE]}</div>
        <h2 class="uwp-lang-title">زبان خود را انتخاب کنید<br>Choose Your Language</h2>
        <p class="uwp-lang-sub">برای ورود به فروشگاه ۱۰٬۰۰۰ محصولی، زبان دلخواه خود را انتخاب نمایید</p>
        <div class="uwp-lang-grid">
          ${LANGS.map((l) => `
            <button type="button" class="uwp-lang-btn ${l.featured ? 'uwp-lang-featured' : ''}" data-select-lang="${l.code}">
              <span>
                <span class="uwp-lang-native">${l.native}</span>
                <span class="uwp-lang-en">${l.en}</span>
              </span>
              <span class="uwp-lang-code">${l.badge}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.querySelectorAll('[data-select-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.getAttribute('data-select-lang');
        setLanguage(code);
        backdrop.classList.add('uwp-hidden');
      });
    });

    // Floating language switcher button
    const fab = document.createElement('button');
    fab.id = 'uwpLangFab';
    fab.type = 'button';
    fab.className = 'uwp-lang-fab';
    fab.onclick = () => backdrop.classList.remove('uwp-hidden');
    document.body.appendChild(fab);
  }

  function localizeChrome(langCode) {
    const dict = UI_DICT[langCode] || UI_DICT.en;
    const fab = document.getElementById('uwpLangFab');
    if (fab) fab.textContent = dict.langBtn;

    const searchEl = document.getElementById(SEARCH_ID);
    if (searchEl) searchEl.placeholder = dict.searchPh;

    if (langCode === 'fa') {
      document.querySelectorAll('a, button, h2, h3, option').forEach((el) => {
        if (el.closest('#uwpLangModal') || el.closest('#uwpRichSection') || el.closest('#uwpPaginationBar')) return;
        if (el.children.length === 0) {
          const raw = (el.dataset.uwpOrig || el.textContent).trim();
          if (!el.dataset.uwpOrig) el.dataset.uwpOrig = raw;
          if (PHRASE_MAP_FA[raw]) {
            el.textContent = PHRASE_MAP_FA[raw];
          }
        }
      });
      localizeProductCards();
    } else if (langCode === 'en') {
      document.querySelectorAll('[data-uwp-orig]').forEach((el) => {
        el.textContent = el.dataset.uwpOrig;
      });
    }
  }

  function localizeProductCards() {
    if (currentLang !== 'fa') return;
    const grid = document.getElementById(GRID_ID);
    if (!grid) return;
    grid.querySelectorAll('p, .product-desc, .card-desc, .desc').forEach((el) => {
      const txt = el.textContent || '';
      const idx = txt.indexOf('فارسی:');
      if (idx !== -1) {
        el.textContent = txt.slice(idx + 6).trim();
      }
    });
    grid.querySelectorAll('button').forEach((btn) => {
      const t = (btn.dataset.uwpOrig || btn.textContent).trim();
      if (!btn.dataset.uwpOrig) btn.dataset.uwpOrig = t;
      if (/add to|quick add|customize/i.test(t)) btn.textContent = UI_DICT.fa.addBtn;
      else if (/view|details|inspect/i.test(t)) btn.textContent = UI_DICT.fa.detailsBtn;
    });
  }

  // --------------------------------------------------------------------------
  // 4. Inject Rich Editorial Content Sections (Metrics, Journal, FAQ)
  // --------------------------------------------------------------------------
  function renderRichContent(langCode) {
    const dict = UI_DICT[langCode] || UI_DICT.en;
    const langKey = langCode === 'fa' ? 'fa' : 'en';
    const stories = RICH_JOURNAL[SITE_TYPE][langKey];
    const faqs = RICH_FAQ[SITE_TYPE][langKey];

    let wrap = document.getElementById('uwpRichSection');
    if (!wrap) {
      wrap = document.createElement('section');
      wrap.id = 'uwpRichSection';
      wrap.className = 'uwp-rich-wrap';
      const footer = document.querySelector('footer');
      if (footer && footer.parentNode) footer.parentNode.insertBefore(wrap, footer);
      else document.body.appendChild(wrap);
    }

    wrap.innerHTML = `
      <div class="uwp-metrics-strip">
        ${dict.metrics.map((m) => `
          <div class="uwp-metric-box">
            <div class="uwp-metric-num">${m.num}</div>
            <div class="uwp-metric-lbl">${m.lbl}</div>
          </div>
        `).join('')}
      </div>

      <h2 class="uwp-rich-heading">${dict.journalTitle[SITE_TYPE]}</h2>
      <p class="uwp-rich-sub">${dict.journalSub[SITE_TYPE]}</p>
      <div class="uwp-journal-grid">
        ${stories.map((s) => `
          <article class="uwp-journal-card">
            <img src="${s.img}" alt="${s.title}" loading="lazy" />
            <div class="uwp-journal-body">
              <span class="uwp-journal-tag">${s.tag}</span>
              <h3>${s.title}</h3>
              <p>${s.text}</p>
            </div>
          </article>
        `).join('')}
      </div>

      <h2 class="uwp-rich-heading">${dict.faqTitle}</h2>
      <p class="uwp-rich-sub">${dict.faqSub}</p>
      <div class="uwp-faq-list">
        ${faqs.map(([q, a]) => `
          <details class="uwp-faq-item">
            <summary>${q}</summary>
            <p>${a}</p>
          </details>
        `).join('')}
      </div>
    `;
  }

  function setLanguage(code) {
    currentLang = code || 'en';
    localStorage.setItem('uwp_lang', currentLang);
    const meta = LANGS.find((l) => l.code === currentLang) || LANGS[1];
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    localizeChrome(currentLang);
    renderPaginationUI();
    renderRichContent(currentLang);
  }

  function boot() {
    buildLanguageModal();
    bindFilterReset();
    if (currentLang) {
      setLanguage(currentLang);
    } else {
      // Show rich content in default bilingual state behind modal
      const fab = document.getElementById('uwpLangFab');
      if (fab) fab.textContent = '🌐 زبان / Language';
      renderPaginationUI();
      renderRichContent('fa');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
