(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function setText(el, v) {
    if (el) el.textContent = v;
  }

  const state = {
    days: 7,
    q: '',
    page: 1,
    pageSize: 3,
  };

  // Top nav tabs (keep layout, only route)
  const tabMap = [
    ['实时概览', 'deep-analytics'],
    ['行为轨迹', 'analytics'],
    ['转化分析', 'analytics'],
    ['报告导出', 'analytics'],
  ];
  qsa('nav a').forEach((a) => {
    const t = (a.textContent || '').trim();
    const hit = tabMap.find(([k]) => t.includes(k));
    if (hit) a.addEventListener('click', (e) => { e.preventDefault(); navigate(hit[1]); });
  });

  // Refresh button
  const refreshBtn = qsa('button').find((b) => (b.textContent || '').includes('刷新数据'));
  if (refreshBtn) refreshBtn.addEventListener('click', () => hydrate());

  // Days buttons 7/30
  const btn7 = qsa('button').find((b) => (b.textContent || '').includes('近7天'));
  const btn30 = qsa('button').find((b) => (b.textContent || '').includes('近30天'));
  function setDays(d) {
    state.days = d;
    state.page = 1;
    if (btn7) {
      btn7.className =
        d === 7
          ? 'px-3 py-1 text-xs bg-primary/10 text-primary border border-primary/20 rounded'
          : 'px-3 py-1 text-xs text-gray-400 border border-border rounded';
    }
    if (btn30) {
      btn30.className =
        d === 30
          ? 'px-3 py-1 text-xs bg-primary/10 text-primary border border-primary/20 rounded'
          : 'px-3 py-1 text-xs text-gray-400 border border-border rounded';
    }
    hydrate();
  }
  if (btn7) btn7.addEventListener('click', () => setDays(7));
  if (btn30) btn30.addEventListener('click', () => setDays(30));

  // Search visits keyword
  const search = qsa('input').find((i) => (i.getAttribute('placeholder') || '').includes('搜索关键词'));
  if (search) {
    let timer = null;
    search.addEventListener('input', () => {
      state.q = search.value.trim();
      state.page = 1;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => hydrateVisits(), 250);
    });
  }

  // Export CSV
  const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('导出CSV'));
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        const qs = new URLSearchParams();
        if (state.q) qs.set('q', state.q);
        const url = `/api/analytics/visits.csv?${qs.toString()}`;
        const a = document.createElement('a');
        a.href = url;
        a.download = 'visits.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast?.('已导出 CSV', 'success');
      } catch {
        toast?.('导出失败', 'error');
      }
    });
  }

  async function hydrateTop() {
    const ins = await api(`/api/analytics/insights?days=${state.days}`);
    // Stat cards (4 cards): overwrite big number only
    const cards = qsa('[data-purpose="top-statistics"] > div');
    if (cards[0]) setText(cards[0].querySelector('.stat-value'), ins.uv.toLocaleString());
    if (cards[1]) {
      const mm = String(Math.floor(ins.avgStaySeconds / 60)).padStart(2, '0');
      const ss = String(ins.avgStaySeconds % 60).padStart(2, '0');
      setText(cards[1].querySelector('.stat-value'), `${mm}:${ss}`);
    }
    if (cards[2]) setText(cards[2].querySelector('.stat-value'), `${(ins.conversionRate * 100).toFixed(2)}%`);
    if (cards[3]) setText(cards[3].querySelector('.stat-value'), String(ins.alerts));

    // Distribution percentages (3 lines)
    const lines = qsa('[data-purpose="user-distribution"] .flex.justify-between');
    const dist = ins.platformDistribution || [];
    const getPct = (idx) => (dist[idx]?.pct ?? Math.max(0, 100 - (dist[0]?.pct || 0) - (dist[1]?.pct || 0)));
    if (lines[0]) setText(lines[0].querySelector('span.font-mono'), `${getPct(0)}%`);
    if (lines[1]) setText(lines[1].querySelector('span.font-mono'), `${getPct(1)}%`);
    if (lines[2]) setText(lines[2].querySelector('span.font-mono'), `${getPct(2)}%`);

    // Draw charts (canvas) using insights data
    drawLineChart(ins.trend || []);
    drawPieChart(ins.platformDistribution || []);
  }

  function drawLineChart(trend) {
    const canvas = document.getElementById('mainTrendChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const vals = trend.map((t) => t.cnt);
    const max = Math.max(1, ...vals);
    const pad = 24;
    // grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad + (i * (h - pad * 2)) / 4;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(w - pad, y);
      ctx.stroke();
    }

    if (trend.length < 2) return;
    const pts = trend.map((t, i) => {
      const x = pad + (i * (w - pad * 2)) / (trend.length - 1);
      const y = pad + (1 - t.cnt / max) * (h - pad * 2);
      return { x, y };
    });

    // area
    const grad = ctx.createLinearGradient(0, pad, 0, h - pad);
    grad.addColorStop(0, 'rgba(9,179,186,0.28)');
    grad.addColorStop(1, 'rgba(9,179,186,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, h - pad);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, h - pad);
    ctx.closePath();
    ctx.fill();

    // line
    ctx.strokeStyle = 'rgba(9,179,186,1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    // points
    ctx.fillStyle = 'rgba(9,179,186,1)';
    pts.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawPieChart(dist) {
    const canvas = document.getElementById('distributionChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.35;
    const inner = r * 0.62;

    const colors = ['#09b3ba', '#60a5fa', '#94a3b8', '#f59e0b', '#f87171'];
    const pcts = dist.map((d) => d.pct);
    let total = pcts.reduce((a, b) => a + b, 0);
    if (!total) total = 100;

    let a0 = -Math.PI / 2;
    pcts.forEach((pct, i) => {
      const a1 = a0 + (Math.PI * 2 * pct) / total;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.9;
      ctx.fill();
      a0 = a1;
    });
    ctx.globalAlpha = 1;
    // hole
    ctx.beginPath();
    ctx.arc(cx, cy, inner, 0, Math.PI * 2);
    ctx.fillStyle = '#0a0a0a';
    ctx.fill();
    // center label
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.font = '700 14px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.textAlign = 'center';
    ctx.fillText('终端分布', cx, cy - 2);
    ctx.fillStyle = 'rgba(148,163,184,0.8)';
    ctx.font = '12px system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.fillText(`${state.days}天`, cx, cy + 16);
  }

  async function hydrateVisits() {
    const qs = new URLSearchParams();
    qs.set('page', String(state.page));
    qs.set('pageSize', String(state.pageSize));
    if (state.q) qs.set('q', state.q);
    const res = await api(`/api/analytics/visits?${qs.toString()}`);

    const tbody = document.querySelector('tbody');
    if (!tbody) return;
    const rows = qsa('tr', tbody);
    for (let i = 0; i < rows.length; i++) {
      const item = res.items?.[i];
      const tds = qsa('td', rows[i]);
      if (!item) {
        // blank out extra rows but keep structure
        if (tds[0]) setText(tds[0], '');
        if (tds[1]) setText(tds[1], '');
        if (tds[2]) setText(tds[2], '');
        if (tds[3]) setText(tds[3], '');
        if (tds[4]) setText(tds[4], '');
        continue;
      }
      if (tds[0]) setText(tds[0], item.visitorId);
      if (tds[1]) setText(tds[1], item.geo);
      if (tds[2]) setText(tds[2], item.path);
      if (tds[3]) setText(tds[3], item.time.replace('T', ' ').slice(11, 19));
      if (tds[4]) setText(tds[4], String(item.staySeconds));
      if (tds[5]) {
        const tag = tds[5].querySelector('span');
        if (tag) {
          const cls =
            item.tag.color === 'green'
              ? 'px-2 py-1 bg-green-500/10 text-green-500 rounded text-xs'
              : item.tag.color === 'yellow'
                ? 'px-2 py-1 bg-yellow-500/10 text-yellow-500 rounded text-xs'
                : item.tag.color === 'blue'
                  ? 'px-2 py-1 bg-blue-500/10 text-blue-500 rounded text-xs'
                  : 'px-2 py-1 bg-red-500/10 text-red-500 rounded text-xs';
          tag.className = cls;
          setText(tag, item.tag.label);
        }
      }
    }

    // footer counts + pagination buttons
    const footer = qsa('section').find((s) => s.getAttribute('data-purpose') === 'detailed-data-table')?.querySelector('div.px-6.py-4.border-t');
    if (footer) {
      const span = footer.querySelector('span');
      if (span) {
        const from = res.total ? (res.page - 1) * res.pageSize + 1 : 0;
        const to = Math.min(res.page * res.pageSize, res.total);
        span.textContent = `显示 ${from} 到 ${to} 条，共 ${res.total} 条数据`;
      }
      const btns = qsa('button', footer);
      const prev = btns.find((b) => (b.textContent || '').includes('上一页'));
      const next = btns.find((b) => (b.textContent || '').includes('下一页'));
      if (prev) {
        prev.disabled = res.page <= 1;
        prev.onclick = () => {
          if (state.page > 1) {
            state.page -= 1;
            hydrateVisits();
          }
        };
      }
      if (next) {
        const maxPage = Math.max(1, Math.ceil(res.total / res.pageSize));
        next.onclick = () => {
          if (state.page < maxPage) {
            state.page += 1;
            hydrateVisits();
          }
        };
      }
      const pageBtns = btns.filter((b) => /^\d+$/.test((b.textContent || '').trim()));
      pageBtns.forEach((b) => {
        const n = Number(b.textContent.trim());
        b.onclick = () => {
          state.page = n;
          hydrateVisits();
        };
      });
    }
  }

  async function hydrate() {
    try {
      await hydrateTop();
      await hydrateVisits();
      toast?.('已同步深度分析数据', 'success');
    } catch {
      toast?.('加载分析数据失败：请先登录', 'error');
    }
  }

  hydrate();
})();

