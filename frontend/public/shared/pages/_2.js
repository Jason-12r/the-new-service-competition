(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!navigate || !api) return;

  // Sidebar links in prototype are href="#"
  const map = [
    ['控制面板', 'factory'],
    ['任务管理', 'tasks-archive'],
    ['数字资产', 'favorites'],
    ['分发分析', 'analytics'],
    ['客户分析', 'deep-analytics'],
    ['素材中心', 'favorites'],
  ];

  for (const [label, page] of map) {
    const a = Array.from(document.querySelectorAll('a')).find((x) => (x.textContent || '').includes(label));
    if (a) a.addEventListener('click', (e) => { e.preventDefault(); navigate(page); });
  }

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function setText(el, text) {
    if (el) el.textContent = text;
  }

  async function hydrate() {
    try {
      const ov = await api('/api/dashboard/overview');

      // Metrics cards: 4 cards with h3 numbers
      const cards = qsa('div.grid > div').filter((d) => d.querySelector('h3') && d.querySelector('p.text-slate-400'));
      const metricCards = cards.slice(0, 4);
      if (metricCards[0]) setText(metricCards[0].querySelector('h3'), ov.generatedToday.toLocaleString());
      if (metricCards[1]) setText(metricCards[1].querySelector('h3'), `${ov.totalDistributed.toLocaleString()}`);
      if (metricCards[2]) setText(metricCards[2].querySelector('h3'), ov.avgEngagement.toLocaleString());
      if (metricCards[3]) setText(metricCards[3].querySelector('h3'), `${(ov.efficiency * 100).toFixed(1)}%`);

      // Donut center "总分发量"
      const donutTotal = qsa('p.text-2xl').find((p) => (p.nextElementSibling?.textContent || '').includes('总分发量'));
      if (donutTotal) setText(donutTotal, `${ov.totalDistributed.toLocaleString()}`);

      // Distribution legend (best-effort): overwrite labels only
      const legend = qsa('span.text-xs').filter((s) => /%/.test(s.textContent || ''));
      const top = (ov.distribution || []).slice(0, 4);
      const total = top.reduce((a, b) => a + (b.cnt || 0), 0) || 1;
      for (let i = 0; i < Math.min(legend.length, top.length); i++) {
        const pct = Math.round((top[i].cnt / total) * 100);
        setText(legend[i], `${top[i].platform} (${pct}%)`);
      }

      // Donut chart: replace mock border-rotation with conic-gradient driven by backend
      try {
        const donutHost = qsa('div').find(
          (d) => (d.className || '').includes('w-40') && (d.className || '').includes('h-40') && (d.className || '').includes('border-[16px]')
        );
        const ring = donutHost?.querySelector('div.absolute.inset-0');
        if (donutHost && ring) {
          const colors = ['#09b3ba', 'rgba(9,179,186,0.6)', 'rgba(9,179,186,0.4)', 'rgba(148,163,184,0.35)'];
          const segs = (ov.distribution || []).slice(0, 3);
          const all = (ov.distribution || []);
          const sumAll = all.reduce((a, b) => a + (b.cnt || 0), 0) || 1;
          const pctA = segs.map((s) => Math.max(0, Math.round((s.cnt / sumAll) * 100)));
          const used = pctA.reduce((a, b) => a + b, 0);
          const otherPct = Math.max(0, 100 - used);
          const pct = [pctA[0] || 0, pctA[1] || 0, pctA[2] || 0, otherPct];

          let acc = 0;
          const parts = pct.map((p, i) => {
            const from = acc;
            acc += p;
            return `${colors[i]} ${from}% ${acc}%`;
          });

          ring.className = ring.className; // keep original classes
          ring.style.border = 'none';
          ring.style.background = `conic-gradient(${parts.join(',')})`;
          ring.style.transform = 'rotate(-90deg)'; // start at top
          // Mask to donut thickness ~16px without altering DOM
          const mask = 'radial-gradient(farthest-side, transparent calc(100% - 16px), #000 calc(100% - 16px))';
          ring.style.webkitMaskImage = mask;
          ring.style.maskImage = mask;
        }
      } catch {
        // ignore
      }

      // Recent tasks table
      const rows = qsa('tbody tr');
      for (let i = 0; i < Math.min(rows.length, (ov.recentJobs || []).length); i++) {
        const job = ov.recentJobs[i];
        const tds = qsa('td', rows[i]);
        if (tds[0]) {
          const nameSpan = tds[0].querySelector('span.text-sm');
          if (nameSpan) setText(nameSpan, job.name);
        }
        if (tds[1]) setText(tds[1], '内容生成');
        if (tds[2]) {
          const tag = tds[2].querySelector('span');
          if (tag) {
            const isCompleted = job.status === 'completed';
            setText(tag, isCompleted ? '已完成' : job.status === 'running' ? '生成中' : '待审核');
            tag.className = isCompleted
              ? 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/10 text-green-500'
              : job.status === 'running'
                ? 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/20 text-primary'
                : 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-500';
          }
        }
        if (tds[3]) setText(tds[3], job.created_at.replace('T', ' ').slice(0, 16));
        rows[i].addEventListener('click', () => {
          localStorage.setItem('stitch_last_job_id', job.id);
          navigate('task-trace');
        });
        const more = rows[i].querySelector('button');
        if (more) {
          more.addEventListener('click', async (e) => {
            e.stopPropagation();
            await api('/api/analytics/events', {
              method: 'POST',
              body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'open_job_menu', job_id: job.id } },
            }).catch(() => {});
            toast?.(`任务：${job.id}`, 'info');
          });
        }
      }
    } catch {
      toast?.('加载仪表盘数据失败：请先登录', 'error');
    }
  }

  function updateTrendSvg(series) {
    // Update the existing SVG path in the trend chart area
    const svg = qsa('svg').find((s) => (s.getAttribute('viewBox') || '') === '0 0 100 40');
    if (!svg) return;
    const paths = qsa('path', svg);
    const line = paths[0];
    const area = paths[1];
    if (!line || !area) return;
    const vals = (series || []).map((x) => x.cnt);
    const max = Math.max(1, ...vals);
    const pts = vals.map((v, i) => {
      const x = (i / Math.max(1, vals.length - 1)) * 100;
      const y = 35 - (v / max) * 25; // keep within chart
      return { x, y };
    });
    let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += ` T${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
    line.setAttribute('d', d.replace(' T', ' Q' + pts[0].x.toFixed(1) + ',' + pts[0].y.toFixed(1) + ' ')); // smooth-ish
    // area
    const a = `${d} L100,40 L0,40 Z`;
    area.setAttribute('d', a);
  }

  async function hydrateTrend(days) {
    try {
      const res = await api(`/api/dashboard/trend?days=${days}`);
      updateTrendSvg(res.series || []);
    } catch {
      // ignore
    }
  }

  // Wire trend select
  const trendSelect = qsa('select').find((s) => qsa('option', s).some((o) => (o.textContent || '').includes('最近7天')));
  if (trendSelect) {
    trendSelect.addEventListener('change', () => {
      const label = trendSelect.value || trendSelect.selectedOptions?.[0]?.textContent || '';
      const days = label.includes('30') ? 30 : 7;
      hydrateTrend(days);
      api('/api/analytics/events', {
        method: 'POST',
        body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'change_trend_days', days } },
      }).catch(() => {});
    });
    // initial
    hydrateTrend(7);
  }

  // Header search: real search API and show a compact toast
  const search = document.querySelector('input[placeholder*="搜索任务"]');
  if (search) {
    let timer = null;
    search.addEventListener('input', () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const q = search.value.trim();
        if (!q) return;
        try {
          const res = await api(`/api/search?q=${encodeURIComponent(q)}`);
          const jobs = res.results?.jobs?.length || 0;
          const favs = res.results?.favorites?.length || 0;
          toast?.(`搜索「${q}」：任务 ${jobs}，收藏 ${favs}`, 'success');
        } catch {
          toast?.('搜索失败：请先登录', 'error');
        }
      }, 250);
    });
  }

  // Header buttons
  const btns = qsa('header button');
  const notify = btns.find((b) => b.querySelector('span')?.textContent?.includes('notifications'));
  const settings = btns.find((b) => b.querySelector('span')?.textContent?.includes('settings'));
  if (notify) notify.addEventListener('click', () => navigate('analytics'));
  if (settings) settings.addEventListener('click', () => navigate('settings'));

  // "查看全部" recent tasks
  const viewAll = qsa('button').find((b) => (b.textContent || '').includes('查看全部'));
  if (viewAll) viewAll.addEventListener('click', () => navigate('tasks-archive'));

  hydrate();
})();

