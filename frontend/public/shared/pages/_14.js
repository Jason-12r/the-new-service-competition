(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  function download(name, content, type = 'text/csv') {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  // Export report: use analytics summary for a small CSV
  const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('导出数据报告'));
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        const s = await api('/api/analytics/summary');
        const csv = [
          'metric,value',
          `totalEvents24h,${s.totalEvents24h}`,
          `uv24h,${s.uv24h}`,
          `failed24h,${s.failed24h}`,
        ].join('\n');
        download('analytics-report.csv', csv);
        toast?.('已导出 analytics-report.csv', 'success');
      } catch {
        toast?.('导出失败', 'error');
      }
    });
  }

  async function hydrate() {
    try {
      const [summary, eventsRes, funnelRes] = await Promise.all([
        api('/api/analytics/summary'),
        api('/api/analytics/events?limit=50'),
        api('/api/analytics/funnel?days=7'),
      ]);

      // KPI cards (keep layout; overwrite numeric values only)
      const kpis = qsa('[data-purpose="kpi-cards"] .card-gradient');
      if (kpis[0]) kpis[0].querySelector('p.text-2xl') && (kpis[0].querySelector('p.text-2xl').textContent = String(summary.totalEvents24h));
      if (kpis[1]) kpis[1].querySelector('p.text-2xl') && (kpis[1].querySelector('p.text-2xl').textContent = String(summary.uv24h));
      if (kpis[2]) kpis[2].querySelector('p.text-2xl') && (kpis[2].querySelector('p.text-2xl').textContent = summary.totalEvents24h ? `${((summary.failed24h / summary.totalEvents24h) * 100).toFixed(2)}%` : '0.00%');

      // Funnel UV numbers
      const steps = funnelRes.steps || [];
      const funnelBlocks = qsa('[data-purpose="funnel-analysis"] .flex-1');
      for (let i = 0; i < Math.min(steps.length, funnelBlocks.length); i++) {
        const uvEl = qsa('p.text-xs', funnelBlocks[i])[0];
        if (uvEl) uvEl.textContent = `${steps[i].uv.toLocaleString()} UV`;
        const pctEl = funnelBlocks[i].querySelector('span.font-bold');
        if (pctEl && steps[0]?.uv) {
          const pct = ((steps[i].uv / steps[0].uv) * 100).toFixed(1);
          pctEl.textContent = `${pct}%`;
        }
      }

      // Event table rows
      const tbody = document.querySelector('tbody');
      if (tbody) {
        const rows = qsa('tr', tbody);
        const events = eventsRes.events || [];
        for (let i = 0; i < Math.min(rows.length, events.length); i++) {
          const e = events[i];
          const cells = qsa('td', rows[i]);
          if (cells[0]) cells[0].textContent = e.created_at.replace('T', ' ').slice(0, 19);
          if (cells[1]) cells[1].textContent = e.id.toUpperCase();
          if (cells[2]) cells[2].textContent = e.name;
          if (cells[3]) cells[3].textContent = e.user_id;
          if (cells[4]) cells[4].textContent = e.platform;
          if (cells[5]) {
            const tag = cells[5].querySelector('span');
            if (tag) {
              tag.textContent = e.status;
              tag.className =
                e.status === 'FAILED'
                  ? 'px-2 py-1 bg-red-500/10 text-red-500 rounded text-xs border border-red-500/20'
                  : 'px-2 py-1 bg-green-500/10 text-green-500 rounded text-xs border border-green-500/20';
            }
          }
          const btns = qsa('button', cells[6] || rows[i]);
          btns.forEach((b) => {
            const t = (b.textContent || '').trim();
            if (t === '详情') b.onclick = () => toast?.(JSON.stringify(e.meta || {}, null, 2), 'info');
            if (t === '排错') b.onclick = async () => {
              await api('/api/analytics/events', {
                method: 'POST',
                body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'triage', event_id: e.id } },
              }).catch(() => {});
              toast?.('已创建排错工单（已记录埋点）', 'success');
            };
          });
        }
      }

      toast?.('已加载实时埋点数据', 'success');
    } catch (e) {
      toast?.('加载埋点数据失败：请先登录', 'error');
    }
  }

  hydrate();

  // Clicking funnel goes to deep analytics
  const funnel = qsa('[data-purpose="funnel-analysis"]')[0];
  if (funnel) funnel.addEventListener('click', () => navigate('deep-analytics'));
})();

