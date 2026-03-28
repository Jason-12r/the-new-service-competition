(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function openOverlay(title, content) {
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '100000';
    overlay.style.background = 'rgba(0,0,0,.7)';
    overlay.style.backdropFilter = 'blur(10px)';
    overlay.innerHTML = `
      <div style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(980px,92vw); height:min(78vh,820px); background:rgba(2,6,23,.92); border:1px solid rgba(148,163,184,.18); border-radius:16px; display:flex; flex-direction:column; overflow:hidden;">
        <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 14px; border-bottom:1px solid rgba(148,163,184,.12); color:#e2e8f0;">
          <div style="font-weight:700;">${title}</div>
          <button id="close" style="padding:8px 10px; border-radius:10px; background:rgba(148,163,184,.12); border:1px solid rgba(148,163,184,.18); color:#e2e8f0; cursor:pointer;">关闭</button>
        </div>
        <div style="padding:14px; overflow:auto; color:#cbd5e1; font-size:12px; line-height:1.55;"></div>
      </div>
    `;
    const body = overlay.querySelector('div[style*="overflow:auto"]');
    body.innerHTML = content || '';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('#close').addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
  }

  function byText(tag, text) {
    return Array.from(document.querySelectorAll(tag)).find((el) => (el.textContent || '').includes(text));
  }

  function getSelectValue(labelText) {
    const label = Array.from(document.querySelectorAll('label')).find((l) => (l.textContent || '').includes(labelText));
    if (!label) return null;
    const wrap = label.closest('div');
    const sel = wrap?.querySelector('select');
    return sel?.value || sel?.selectedOptions?.[0]?.textContent || null;
  }

  function getCheckedPlatforms() {
    const labels = Array.from(document.querySelectorAll('label')).filter((l) => (l.textContent || '').trim().length > 0);
    const platforms = [];
    for (const l of labels) {
      const input = l.querySelector('input[type="checkbox"]');
      if (input && input.checked) {
        const name = l.textContent.trim();
        if (name) platforms.push(name);
      }
    }
    return platforms;
  }

  function getToggles() {
    const rows = Array.from(document.querySelectorAll('label')).filter((l) => l.querySelector('input[type="checkbox"].sr-only'));
    const toggles = {};
    for (const row of rows) {
      const name = row.querySelector('span')?.textContent?.trim();
      const input = row.querySelector('input[type="checkbox"].sr-only');
      if (name && input) toggles[name] = !!input.checked;
    }
    return toggles;
  }

  function appendLog(line) {
    const terminal = document.querySelector('[data-purpose="live_stream.log"]')?.closest('section')?.querySelector('.p-4.h-64')
      || document.querySelector('.p-4.h-64');
    if (!terminal) return;
    const div = document.createElement('div');
    div.className = 'text-slate-500 mb-1';
    div.textContent = line;
    terminal.insertBefore(div, terminal.lastElementChild);
    terminal.scrollTop = terminal.scrollHeight;
  }

  async function runJob() {
    try {
      const merchant = getSelectValue('商家选择');
      const goods = getSelectValue('关联商品');
      const campaign = getSelectValue('关联活动');
      const style = getSelectValue('文案风格');
      const audience = getSelectValue('目标人群');
      const goal = getSelectValue('营销目标');
      const platforms = getCheckedPlatforms();
      const toggles = getToggles();
      const note = document.querySelector('textarea')?.value || '';

      appendLog('[00:00:00] INFO: Starting job...');
      const res = await api('/api/jobs', {
        method: 'POST',
        body: {
          name: `${goods || '内容生成'} · ${platforms.join('/') || '多平台'}`,
          input: { merchant, goods, campaign, style, audience, goal, platforms, toggles, note },
        },
      });
      localStorage.setItem('stitch_last_job_id', res.id);
      appendLog(`[00:00:01] SUCCESS: Job created: ${res.id}`);
      toast('已完成生成', 'success');
      navigate('results');
    } catch (e) {
      toast('生成失败：请先登录（或检查后端）', 'error');
    }
  }

  // main CTA
  const cta = byText('button', '开始 AI 协作生成');
  if (cta) cta.addEventListener('click', (e) => { e.preventDefault(); runJob(); });

  // header buttons
  const assetBtn = byText('button', '内容资产库');
  if (assetBtn) assetBtn.addEventListener('click', () => navigate('favorites'));
  const notifyBtn = document.querySelector('button .material-symbols-outlined')?.closest('button');
  if (notifyBtn) notifyBtn.addEventListener('click', async () => {
    try {
      const res = await api('/api/notifications');
      const items = res.items || [];
      const html = `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${items.length ? items.map((n) => `
            <div style="padding:12px; border:1px solid rgba(148,163,184,.14); border-radius:12px; background:rgba(148,163,184,.06);">
              <div style="display:flex; justify-content:space-between; gap:12px;">
                <div style="font-weight:700; color:#e2e8f0;">${n.title}</div>
                <div style="color:#94a3b8;">${String(n.created_at || '').replace('T',' ').slice(0,19)}</div>
              </div>
              <div style="margin-top:6px; color:#cbd5e1;">${n.body}</div>
            </div>
          `).join('') : '<div style="color:#94a3b8;">暂无通知（可先进行登录/生成/收藏等操作产生事件）</div>'}
        </div>
      `;
      openOverlay('通知中心', html);
    } catch {
      toast('加载通知失败：请先登录', 'error');
    }
  });

  // sidebar nav
  const navMap = [
    ['工作台', 'workbench'],
    ['数据看板', 'deep-analytics'],
    ['AI 助手', 'prompt-lab'],
    ['系统设置', 'settings'],
  ];
  for (const [label, page] of navMap) {
    const a = Array.from(document.querySelectorAll('a')).find((x) => (x.textContent || '').includes(label));
    if (a) {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        navigate(page);
      });
    }
  }

  // Personalization: apply backend recommendations to reduce prompt burden
  (async function applyRecommendations() {
    try {
      const res = await api('/api/profile/recommendations');
      const rec = res.recommendations?.defaults || {};

      const setSelectByText = (labelText, want) => {
        if (!want) return false;
        const label = Array.from(document.querySelectorAll('label')).find((l) => (l.textContent || '').includes(labelText));
        const sel = label?.closest('div')?.querySelector('select');
        if (!sel) return false;
        const opt = Array.from(sel.options).find((o) => (o.textContent || '').includes(String(want)));
        if (opt) {
          sel.value = opt.value;
          return true;
        }
        return false;
      };

      const applied = [];
      if (setSelectByText('营销目标', rec.goal)) applied.push(['goal', rec.goal]);
      if (setSelectByText('文案风格', rec.style)) applied.push(['style', rec.style]);
      if (setSelectByText('目标人群', rec.audience)) applied.push(['audience', rec.audience]);

      // platforms checkboxes
      if (Array.isArray(rec.platforms) && rec.platforms.length) {
        const labels = Array.from(document.querySelectorAll('label'));
        for (const p of rec.platforms) {
          const l = labels.find((x) => (x.textContent || '').includes(p));
          const cb = l?.querySelector('input[type="checkbox"]');
          if (cb) cb.checked = true;
        }
        applied.push(['platforms', rec.platforms.join(',')]);
      }

      if (applied.length) {
        await api('/api/analytics/events', {
          method: 'POST',
          body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'apply_recommendations', applied } },
        }).catch(() => {});
      }
    } catch {
      // ignore (not logged in or no data yet)
    }
  })();
})();

