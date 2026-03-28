(() => {
  const API_BASE = '';

  function ensureGlobalStitchUI() {
    if (document.getElementById('stitch-global-ui')) return;

    const style = document.createElement('style');
    style.id = 'stitch-global-ui';
    style.textContent = `
      :root{
        --stitch-primary:#d4a373;
        --stitch-bg:#0a0c10;
        --stitch-fg:#e2e8f0;
        --stitch-border:rgba(148,163,184,.14);
        --stitch-border-soft:rgba(148,163,184,.22);
        --stitch-scroll-friction:0px;
      }
      body{
        background:var(--stitch-bg) !important;
        color:var(--stitch-fg) !important;
        font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif !important;
      }
      body::before{
        content:'';
        position:fixed;
        inset:-40px;
        pointer-events:none;
        z-index:-1;
        background:
          radial-gradient(1200px 600px at 15% 10%, rgba(212,163,115,.10) 0%, rgba(212,163,115,0) 60%),
          radial-gradient(900px 500px at 85% 25%, rgba(9,179,186,.10) 0%, rgba(9,179,186,0) 55%),
          radial-gradient(700px 420px at 50% 95%, rgba(99,102,241,.06) 0%, rgba(99,102,241,0) 55%);
      }
      /* ultra-fine carbon fiber texture (~5% strength) */
      html::before{
        content:'';
        position:fixed;
        inset:0;
        pointer-events:none;
        z-index:-1;
        opacity:.05;
        background:
          repeating-linear-gradient(0deg, rgba(255,255,255,.32) 0 1px, transparent 1px 7px),
          repeating-linear-gradient(90deg, rgba(255,255,255,.18) 0 1px, transparent 1px 7px),
          repeating-linear-gradient(45deg, rgba(0,0,0,.14) 0 1px, transparent 1px 6px),
          repeating-linear-gradient(-45deg, rgba(0,0,0,.12) 0 1px, transparent 1px 6px);
        mix-blend-mode:soft-light;
        filter:contrast(120%) saturate(110%);
      }

      a{ color:var(--stitch-primary) !important; }
      [data-stitch-metal="1"]{
        background:
          linear-gradient(180deg, rgba(198,203,209,.22), rgba(122,129,136,.16)),
          repeating-linear-gradient(180deg, rgba(255,255,255,.14) 0px, rgba(255,255,255,.14) 1px, rgba(0,0,0,.04) 1px, rgba(0,0,0,.04) 3px) !important;
        border-bottom:1px solid rgba(180,188,196,.28) !important;
        backdrop-filter:blur(10px) saturate(120%) !important;
        -webkit-backdrop-filter:blur(10px) saturate(120%) !important;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px 0 rgba(0,0,0,.25), 0 8px 24px rgba(0,0,0,.25) !important;
        position:relative;
        transform: translateY(calc(var(--stitch-scroll-friction) * -1));
        will-change: transform;
      }
      [data-stitch-metal="1"]::before{
        content:'';
        position:absolute;
        inset:0;
        pointer-events:none;
        background:linear-gradient(120deg, rgba(255,255,255,.45), rgba(255,255,255,0) 35%);
        opacity:.35;
      }
      aside{
        background:rgba(17,19,23,.55) !important;
        border-right:1px solid rgba(212,163,115,.18) !important;
      }

      ::-webkit-scrollbar{ width:6px; height:6px; }
      ::-webkit-scrollbar-track{ background:#111317; }
      ::-webkit-scrollbar-thumb{ background:rgba(212,163,115,.30); border-radius:10px; }
      ::-webkit-scrollbar-thumb:hover{ background:rgba(212,163,115,.55); }

      input, select, textarea{
        background:rgba(17,19,23,.42) !important;
        color:var(--stitch-fg) !important;
        border:1px solid var(--stitch-border-soft) !important;
        border-radius:10px !important;
        backdrop-filter:blur(12px) saturate(140%) !important;
        -webkit-backdrop-filter:blur(12px) saturate(140%) !important;
      }
      input:focus, select:focus, textarea:focus{
        outline:none !important;
        border-color:rgba(212,163,115,.65) !important;
        box-shadow:0 0 0 3px rgba(212,163,115,.12) !important;
      }

      [data-stitch-glass="1"]{
        background:linear-gradient(180deg, rgba(255,255,255,.07), rgba(255,255,255,.03)) !important;
        border:1px solid rgba(212,163,115,.20) !important;
        box-shadow:0 18px 60px rgba(0,0,0,.35), 0 0 0 1px rgba(212,163,115,.07) inset, 0 0 24px rgba(212,163,115,.08) !important;
        backdrop-filter:blur(18px) saturate(140%) !important;
        -webkit-backdrop-filter:blur(18px) saturate(140%) !important;
        position:relative;
        overflow:hidden;
        transform:translateY(var(--stitch-scroll-friction));
      }
      [data-stitch-glass="1"][data-stitch-glass-level="2"]{
        box-shadow:0 26px 90px rgba(0,0,0,.45), 0 0 0 1px rgba(212,163,115,.09) inset, 0 0 32px rgba(212,163,115,.10) !important;
        backdrop-filter:blur(22px) saturate(155%) !important;
        -webkit-backdrop-filter:blur(22px) saturate(155%) !important;
      }
      [data-stitch-glass="1"][data-stitch-glass-level="0"]{
        box-shadow:0 14px 44px rgba(0,0,0,.28), 0 0 0 1px rgba(212,163,115,.06) inset, 0 0 18px rgba(212,163,115,.06) !important;
        backdrop-filter:blur(14px) saturate(130%) !important;
        -webkit-backdrop-filter:blur(14px) saturate(130%) !important;
      }
      [data-stitch-glass="1"]::before{
        content:'';
        position:absolute;
        inset:-2px;
        pointer-events:none;
        opacity:.65;
        background:
          radial-gradient(500px 200px at 20% 10%, rgba(212,163,115,.26) 0%, rgba(212,163,115,0) 60%),
          radial-gradient(420px 180px at 85% 30%, rgba(9,179,186,.18) 0%, rgba(9,179,186,0) 58%);
        transform:translateY(calc(var(--stitch-scroll-friction) * -1));
      }
      [data-stitch-glass="1"]::after{
        content:'';
        position:absolute;
        left:-30%;
        top:-40%;
        width:70%;
        height:140%;
        pointer-events:none;
        background:linear-gradient(120deg, rgba(255,255,255,.45), rgba(255,255,255,0) 60%);
        transform:rotate(12deg);
        opacity:.18;
      }

      /* Chart refraction glints inside glass */
      [data-stitch-glass="1"] svg path,
      [data-stitch-glass="1"] svg line,
      [data-stitch-glass="1"] svg circle{
        filter: drop-shadow(0 0 10px rgba(212,163,115,.12));
        opacity: .98;
      }
      /* numbers catch a bit of light */
      [data-stitch-glass="1"] .text-3xl,
      [data-stitch-glass="1"] .text-4xl,
      [data-stitch-glass="1"] .text-2xl{
        text-shadow: 0 0 18px rgba(212,163,115,.15), 0 1px 0 rgba(255,255,255,.04);
      }

      [data-stitch-anodized="1"]{
        position:relative;
        overflow:hidden;
        background:linear-gradient(160deg, rgba(212,163,115,.85), rgba(146,101,60,.86)) !important;
        color:#f8fafc !important;
        border:1px solid rgba(255,216,178,.40) !important;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.35), inset 0 -2px 0 rgba(73,48,25,.45), 0 10px 24px rgba(120,78,39,.35) !important;
        transition:transform .18s ease, box-shadow .25s ease, filter .25s ease;
      }
      [data-stitch-anodized="1"]:hover{ filter:brightness(1.05); transform:translateY(-1px); }
      [data-stitch-anodized="1"]:active{
        transform:translateY(1px) scale(.995);
        box-shadow:inset 0 3px 10px rgba(0,0,0,.35), 0 4px 10px rgba(0,0,0,.22) !important;
      }
      .stitch-ripple{
        position:absolute;
        border-radius:9999px;
        transform:translate(-50%,-50%) scale(0);
        background:radial-gradient(circle, rgba(255,255,255,.48) 0%, rgba(255,255,255,.08) 60%, rgba(255,255,255,0) 75%);
        animation:stitch-ripple .55s ease-out forwards;
        pointer-events:none;
      }
      @keyframes stitch-ripple{ to{ transform:translate(-50%,-50%) scale(14); opacity:0; } }

      [data-stitch-rubber="1"]{
        position:relative;
        background:
          radial-gradient(circle at 15% 20%, rgba(255,255,255,.08), rgba(255,255,255,0) 35%),
          linear-gradient(180deg, rgba(45,49,54,.86), rgba(22,25,29,.92)) !important;
        border:1px solid rgba(90,96,104,.35) !important;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.12), inset 0 -1px 0 rgba(0,0,0,.35) !important;
      }
      [data-stitch-rubber="1"]::before{
        content:'';
        position:absolute;
        inset:0;
        pointer-events:none;
        opacity:.22;
        background:radial-gradient(circle, rgba(255,255,255,.20) 0 1px, rgba(0,0,0,0) 1px) 0 0 / 8px 8px;
      }

      /* rubber elastic deformation on hover-near */
      @keyframes stitch-rubber-bounce{
        0%{ transform:scale(1); }
        40%{ transform:scale(1.01) translateZ(0); }
        100%{ transform:scale(1); }
      }
      [data-stitch-rubber="1"].stitch-rubber-hot{
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.14),
          inset 0 -1px 0 rgba(0,0,0,.40),
          0 18px 40px rgba(0,0,0,.30) !important;
        animation: stitch-rubber-bounce .35s cubic-bezier(.2,.9,.3,1.2);
      }

      [data-stitch-alertpatch="1"]{ position:relative; overflow:hidden; }
      [data-stitch-alertpatch="1"]::before{
        content:'';
        position:absolute;
        inset:8% 3% 10% 3%;
        background:linear-gradient(165deg, rgba(251,146,60,.28), rgba(234,88,12,.17));
        border:1px dashed rgba(251,146,60,.45);
        border-radius:16px 13px 15px 12px / 13px 16px 12px 17px;
        backdrop-filter:blur(6px);
        -webkit-backdrop-filter:blur(6px);
        pointer-events:none;
      }
    `;
    document.head.appendChild(style);

    const applyMaterialTags = () => {
      const candidates = document.querySelectorAll('div,section,main,aside,footer,header');
      for (const el of candidates) {
        if (!el || !el.className) continue;
        const tag = (el.tagName || '').toLowerCase();
        if (tag === 'button' || tag === 'input' || tag === 'select' || tag === 'textarea') continue;
        const cls = String(el.className || '');
        const hasRounded = cls.includes('rounded');
        const hasBorder = cls.includes('border');
        const hasSurface = cls.includes('bg-surface') || cls.includes('bg-background-dark') || cls.includes('bg-background-light') || cls.includes('bg-surface-dark') || cls.includes('bg-darkSurface');
        const hasCardHint = cls.includes('card-gradient') || cls.includes('ant-table-wrapper') || cls.includes('table') || cls.includes('rounded-xl') || cls.includes('rounded-2xl');
        if (!(hasRounded && (hasBorder || hasSurface || hasCardHint))) continue;
        if (el === document.body) continue;
        const text = (el.textContent || '').trim();
        const looksEmpty = !text || text.length < 6;
        if (looksEmpty && !el.querySelector('table') && !el.querySelector('form')) continue;
        el.setAttribute('data-stitch-glass', '1');
        // Elevation: 2 (deep cards) / 1 (mid cards) / 0 (light glass)
        const level = cls.includes('rounded-2xl') ? '2' : cls.includes('rounded-xl') ? '1' : '0';
        el.setAttribute('data-stitch-glass-level', level);
      }

      // Brushed titanium: top bars and card title strips
      document.querySelectorAll('header').forEach((h) => h.setAttribute('data-stitch-metal', '1'));
      document.querySelectorAll('div,section').forEach((el) => {
        const cls = String(el.className || '');
        const isSeam = cls.includes('border-b') || cls.includes('pb-') || cls.includes('pt-');
        if (!isSeam) return;
        const titleChild = Array.from(el.children || []).find((c) => {
          const t = (c.tagName || '').toLowerCase();
          return t === 'h1' || t === 'h2' || t === 'h3' || t === 'h4';
        });
        if (titleChild) el.setAttribute('data-stitch-metal', '1');
      });

      const actionKeywords = ['导出数据报告', '导出', '发布', '保存', '开始', '生成', '提交'];
      document.querySelectorAll('button').forEach((btn) => {
        const txt = (btn.textContent || '').trim();
        const cls = String(btn.className || '');
        if (cls.includes('bg-primary') || cls.includes('text-primary') || actionKeywords.some((k) => txt.includes(k))) {
          btn.setAttribute('data-stitch-anodized', '1');
        }
      });

      document.querySelectorAll('footer, nav, div').forEach((el) => {
        const tag = (el.tagName || '').toLowerCase();
        const cls = String(el.className || '');
        const isRubber =
          tag === 'footer' ||
          (cls.includes('fixed') && cls.includes('bottom')) ||
          cls.includes('bottom-0');
        if (isRubber) el.setAttribute('data-stitch-rubber', '1');
      });

      const alertKeys = ['异常', 'FAILED', '异常上报率', '告警', '风险'];
      document.querySelectorAll('div,section,article').forEach((el) => {
        const text = (el.textContent || '').trim();
        if (alertKeys.some((k) => text.includes(k))) el.setAttribute('data-stitch-alertpatch', '1');
      });
    };

    const bindButtonRipple = () => {
      const findClosestRubber = (start) => {
        let cur = start;
        for (let i = 0; i < 8 && cur; i++) {
          if (cur.getAttribute && cur.getAttribute('data-stitch-rubber') === '1') return cur;
          cur = cur.parentElement;
        }
        return null;
      };

      document.querySelectorAll('[data-stitch-anodized="1"]').forEach((btn) => {
        if (btn.getAttribute('data-stitch-ripple-bind') === '1') return;
        btn.setAttribute('data-stitch-ripple-bind', '1');
        btn.addEventListener('pointerdown', (e) => {
          const rect = btn.getBoundingClientRect();
          const dot = document.createElement('span');
          dot.className = 'stitch-ripple';
          dot.style.left = `${e.clientX - rect.left}px`;
          dot.style.top = `${e.clientY - rect.top}px`;
          dot.style.width = '18px';
          dot.style.height = '18px';
          btn.appendChild(dot);
          setTimeout(() => dot.remove(), 620);
        });

        // Metal button hover -> elastic rubber border deformation
        let hotRubber = null;
        btn.addEventListener('pointerenter', () => {
          hotRubber = findClosestRubber(btn);
          if (hotRubber) hotRubber.classList.add('stitch-rubber-hot');
        });
        btn.addEventListener('pointerleave', () => {
          if (hotRubber) hotRubber.classList.remove('stitch-rubber-hot');
          hotRubber = null;
        });
      });
    };

    const bindScrollFriction = () => {
      const update = () => {
        const y = window.scrollY || document.documentElement.scrollTop || 0;
        // +/-0.5px subtle friction mismatch between metal and glass
        const shift = Math.sin(y / 140) * 0.5;
        document.documentElement.style.setProperty('--stitch-scroll-friction', `${shift.toFixed(3)}px`);
      };
      update();
      window.addEventListener('scroll', update, { passive: true });
    };

    requestAnimationFrame(() => {
      applyMaterialTags();
      bindButtonRipple();
      bindScrollFriction();
    });
    setTimeout(() => {
      applyMaterialTags();
      bindButtonRipple();
    }, 500);
  }

  function getToken() {
    return localStorage.getItem('stitch_token') || '';
  }

  async function api(path, { method = 'GET', body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const err = new Error(json?.error || `HTTP_${res.status}`);
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  }

  function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.textContent = message;
    el.style.position = 'fixed';
    el.style.right = '16px';
    el.style.bottom = '16px';
    el.style.zIndex = '99999';
    el.style.padding = '10px 12px';
    el.style.borderRadius = '10px';
    el.style.fontSize = '12px';
    el.style.maxWidth = '60vw';
    el.style.border = '1px solid rgba(148,163,184,.25)';
    el.style.backdropFilter = 'blur(10px)';
    el.style.background =
      type === 'error'
        ? 'rgba(239,68,68,.18)'
        : type === 'success'
          ? 'rgba(16,185,129,.18)'
          : 'rgba(15,23,42,.78)';
    el.style.color = '#e2e8f0';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function navigate(page) {
    try {
      window.parent?.postMessage({ type: 'NAVIGATE', page }, '*');
    } catch {
      // ignore
    }
  }

  ensureGlobalStitchUI();

  // Make bridge available to per-page scripts
  window.Stitch = {
    api,
    toast,
    navigate,
    setToken(token) {
      if (token) localStorage.setItem('stitch_token', token);
      else localStorage.removeItem('stitch_token');
    },
    getToken,
  };

  // Basic analytics: page_view
  const platform = navigator.userAgent.includes('Windows') ? 'Windows' : 'Web';
  api('/api/analytics/events', {
    method: 'POST',
    body: {
      name: 'page_view',
      path: location.pathname,
      platform,
      status: 'SUCCESS',
      meta: { title: document.title },
    },
  }).catch(() => {});

  // Prevent default on placeholder anchors but keep clicks for scripts
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href="#"]');
    if (a) e.preventDefault();
  });
})();

