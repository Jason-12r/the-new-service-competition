(function () {
  const { api, toast } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }
  function qs(sel, root = document) {
    return root.querySelector(sel);
  }

  async function loadSettingsSafe() {
    try {
      const res = await api('/api/settings');
      return res.settings || {};
    } catch {
      return {};
    }
  }

  async function saveSettings(settings) {
    await api('/api/settings', { method: 'PUT', body: settings });
  }

  function serializeForm() {
    const data = {};
    const els = qsa('input, select, textarea');
    els.forEach((el, idx) => {
      const key = el.id || el.name || el.getAttribute('placeholder') || `field_${idx}`;
      if (el.type === 'checkbox') data[key] = !!el.checked;
      else if (el.type === 'range') data[key] = Number(el.value);
      else data[key] = el.value;
    });
    return data;
  }

  function applyForm(settings) {
    const els = qsa('input, select, textarea');
    els.forEach((el, idx) => {
      const key = el.id || el.name || el.getAttribute('placeholder') || `field_${idx}`;
      if (!(key in settings)) return;
      if (el.type === 'checkbox') el.checked = !!settings[key];
      else el.value = settings[key];
    });
  }

  let saveTimer = null;
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const current = await loadSettingsSafe();
        await saveSettings({ ...current, ...serializeForm() });
        toast?.('设置已自动保存', 'success');
      } catch {
        toast?.('保存失败：请先登录', 'error');
      }
    }, 500);
  }

  // Auto-save on any change
  qsa('input, select, textarea').forEach((el) => {
    el.addEventListener('change', scheduleSave);
    el.addEventListener('input', scheduleSave);
  });

  // Load existing settings
  api('/api/settings')
    .then((res) => {
      if (res.settings) applyForm(res.settings);
    })
    .catch(() => {});

  // Tabs: HTML uses onclick="switchTab('general')"
  function setTabActive(tab) {
    const btnGeneral = qs('#tab-general');
    const btnLlm = qs('#tab-llm');
    const btnWorkflow = qs('#tab-workflow');
    const buttons = [
      ['general', btnGeneral],
      ['llm', btnLlm],
      ['workflow', btnWorkflow],
    ];
    buttons.forEach(([k, b]) => {
      if (!b) return;
      if (k === tab) b.className = 'tab-active py-4 px-6 text-sm font-medium transition-colors hover:text-primary';
      else b.className = 'py-4 px-6 text-sm font-medium text-slate-400 transition-colors hover:text-primary';
    });

    const panels = [
      ['general', qs('#panel-general')],
      ['llm', qs('#panel-llm')],
      ['workflow', qs('#panel-workflow')],
    ];
    panels.forEach(([k, p]) => {
      if (!p) return;
      if (k === tab) {
        p.classList.remove('hidden');
        p.classList.add('block');
      } else {
        p.classList.add('hidden');
        p.classList.remove('block');
      }
    });
  }

  window.switchTab = window.switchTab || function (tab) {
    setTabActive(tab);
    // Light analytics persistence: remember last tab
    try {
      localStorage.setItem('stitch_settings_tab', tab);
    } catch {
      // ignore
    }
  };

  // Restore last tab
  try {
    const last = localStorage.getItem('stitch_settings_tab');
    if (last) setTabActive(last);
  } catch {
    // ignore
  }

  // LLM providers: make the table backed by /api/settings (llm_providers)
  function normalizeProviders(list) {
    const arr = Array.isArray(list) ? list : [];
    return arr
      .map((p, idx) => ({
        id: String(p.id || `prov_${idx + 1}`),
        name: String(p.name || 'Provider'),
        base_url: String(p.base_url || ''),
        status: String(p.status || 'NEED_AUTH'), // CONNECTED | NEED_AUTH | DISABLED
        quota_pct: Number.isFinite(Number(p.quota_pct)) ? Number(p.quota_pct) : 0,
        badge: String(p.badge || '').slice(0, 2).toUpperCase(),
      }))
      .slice(0, 50);
  }

  function statusToUi(status) {
    if (status === 'CONNECTED') return { text: '已连接', cls: 'px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded-full' };
    if (status === 'DISABLED') return { text: '已停用', cls: 'px-2 py-1 bg-slate-500/20 text-slate-300 text-xs rounded-full' };
    return { text: '需授权', cls: 'px-2 py-1 bg-yellow-500/20 text-yellow-400 text-xs rounded-full' };
  }

  function renderProviders(tbody, providers, onAction) {
    tbody.innerHTML = '';
    providers.forEach((p) => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-darkBg/50 transition-colors';
      const st = statusToUi(p.status);
      const safeUrl = p.base_url || '—';
      // Keep DOM shape close to prototype: 2 action buttons (配置 + 停用/启用/移除)
      const secondLabel = p.status === 'NEED_AUTH' ? '移除' : p.status === 'DISABLED' ? '启用' : '停用';
      const secondAction = p.status === 'NEED_AUTH' ? 'remove' : 'toggle';
      tr.innerHTML = `
        <td class="py-4">
          <div class="flex items-center">
            <div class="w-8 h-8 bg-slate-700 rounded-full mr-3 flex items-center justify-center text-xs">${(p.badge || p.name.slice(0, 2)).toUpperCase()}</div>
            <span class="font-medium">${p.name}</span>
          </div>
        </td>
        <td class="py-4 text-sm text-slate-400 italic">${safeUrl}</td>
        <td class="py-4"><span class="${st.cls}">${st.text}</span></td>
        <td class="py-4">
          <div class="w-32 h-2 bg-slate-700 rounded-full">
            <div class="bg-primary h-full rounded-full" style="width: ${Math.max(0, Math.min(100, p.quota_pct))}%"></div>
          </div>
        </td>
        <td class="py-4 text-right">
          <button class="text-slate-400 hover:text-white mr-3" data-action="config" data-id="${p.id}">配置</button>
          <button class="text-red-400 hover:text-red-300" data-action="${secondAction}" data-id="${p.id}">${secondLabel}</button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    qsa('button[data-action]', tbody).forEach((b) => {
      b.addEventListener('click', (e) => {
        e.preventDefault();
        const id = b.getAttribute('data-id');
        const action = b.getAttribute('data-action');
        if (!id || !action) return;
        onAction(action, id);
      });
    });
  }

  async function hydrateProviders() {
    const panel = qs('#panel-llm');
    if (!panel) return;
    const tbody = panel.querySelector('tbody');
    if (!tbody) return;

    const settings = await loadSettingsSafe();
    let providers = normalizeProviders(settings.llm_providers);

    // If no saved providers yet, derive from existing DOM once
    if (!providers.length) {
      const rows = qsa('tr', tbody);
      providers = rows
        .map((r, i) => {
          const name = r.querySelector('td span.font-medium')?.textContent?.trim() || `Provider-${i + 1}`;
          const url = r.querySelector('td.text-slate-400.italic')?.textContent?.trim() || '';
          const badge = r.querySelector('div.w-8')?.textContent?.trim() || name.slice(0, 2);
          const statusTxt = r.querySelector('td span.px-2')?.textContent?.trim() || '';
          const status = statusTxt.includes('已连接') ? 'CONNECTED' : statusTxt.includes('停用') ? 'DISABLED' : 'NEED_AUTH';
          const width = r.querySelector('td div.bg-primary')?.getAttribute('style') || '';
          const pct = Number(width.match(/(\d+)\%/)?.[1] || 0);
          return { id: `prov_${i + 1}`, name, base_url: url, status, quota_pct: pct, badge };
        })
        .filter(Boolean);
      // persist initial snapshot so refresh is stable
      await saveSettings({ ...settings, llm_providers: providers });
    }

    async function commit(nextProviders) {
      const current = await loadSettingsSafe();
      await saveSettings({ ...current, llm_providers: nextProviders });
    }

    renderProviders(tbody, providers, async (action, id) => {
      const cur = normalizeProviders((await loadSettingsSafe()).llm_providers);
      const idx = cur.findIndex((p) => p.id === id);
      if (idx < 0) return;
      const p = cur[idx];
      if (action === 'toggle') {
        p.status = p.status === 'DISABLED' ? 'NEED_AUTH' : 'DISABLED';
        await commit(cur);
        toast?.(p.status === 'DISABLED' ? '已停用供应商' : '已启用供应商', 'success');
        hydrateProviders();
        return;
      }
      if (action === 'remove') {
        if (!confirm(`确认移除供应商「${p.name}」？`)) return;
        cur.splice(idx, 1);
        await commit(cur);
        toast?.('已移除供应商', 'success');
        hydrateProviders();
        return;
      }
      if (action === 'config') {
        const base = prompt('基础 URL', p.base_url) ?? p.base_url;
        const quota = prompt('配额消耗（0-100）', String(p.quota_pct)) ?? String(p.quota_pct);
        const status = prompt('状态（CONNECTED / NEED_AUTH / DISABLED）', p.status) ?? p.status;
        p.base_url = String(base).trim();
        p.quota_pct = Math.max(0, Math.min(100, Number(quota) || 0));
        p.status = ['CONNECTED', 'NEED_AUTH', 'DISABLED'].includes(String(status).trim()) ? String(status).trim() : p.status;
        await commit(cur);
        toast?.('已保存供应商配置', 'success');
        hydrateProviders();
      }
    });

    const addBtn = qsa('button', panel).find((b) => (b.textContent || '').includes('添加供应商'));
    if (addBtn && !addBtn.__stitchBound) {
      addBtn.__stitchBound = true;
      addBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          const settings = await loadSettingsSafe();
          const list = normalizeProviders(settings.llm_providers);
          const name = (prompt('供应商名称', 'New Provider') || '').trim();
          if (!name) return;
          const base_url = (prompt('基础 URL', 'https://api.example.com') || '').trim();
          const badge = (prompt('头像缩写（2个字符）', name.slice(0, 2)) || name.slice(0, 2)).trim().slice(0, 2);
          list.unshift({
            id: `prov_${Date.now()}`,
            name,
            base_url,
            status: 'NEED_AUTH',
            quota_pct: 0,
            badge,
          });
          await saveSettings({ ...settings, llm_providers: list });
          toast?.('已添加供应商', 'success');
          hydrateProviders();
        } catch {
          toast?.('添加失败：请先登录', 'error');
        }
      });
    }
  }

  hydrateProviders().catch(() => {});

  // Footer actions: Reset / Save changes (explicit, user-visible)
  const footer = qsa('footer').find((f) => (f.textContent || '').includes('保存更改')) || document.querySelector('footer');
  if (footer) {
    const resetBtn = qsa('button', footer).find((b) => (b.textContent || '').includes('重置'));
    const saveBtn = qsa('button', footer).find((b) => (b.textContent || '').includes('保存更改'));
    if (resetBtn && !resetBtn.__stitchBound) {
      resetBtn.__stitchBound = true;
      resetBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          const settings = await loadSettingsSafe();
          applyForm(settings);
          // Sync slider value labels if present
          const rangeEls = qsa('input[type="range"]');
          const concurrency = rangeEls.find((r) => String(r.max) === '64');
          const cache = rangeEls.find((r) => String(r.max) === '1440');
          if (concurrency) {
            const val = document.getElementById('concurrency-val');
            if (val) val.innerText = concurrency.value;
          }
          if (cache) {
            const val = document.getElementById('cache-val');
            if (val) val.innerText = cache.value;
          }
          await hydrateProviders();
          toast?.('已从后端重置为已保存配置', 'success');
        } catch {
          toast?.('重置失败：请先登录', 'error');
        }
      });
    }
    if (saveBtn && !saveBtn.__stitchBound) {
      saveBtn.__stitchBound = true;
      saveBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          const current = await loadSettingsSafe();
          await saveSettings({ ...current, ...serializeForm() });
          toast?.('已保存更改', 'success');
        } catch {
          toast?.('保存失败：请先登录', 'error');
        }
      });
    }
  }

  // Export settings button (if exists)
  const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('导出'));
  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      try {
        const settings = await loadSettingsSafe();
        const blob = new Blob([JSON.stringify(settings || {}, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'settings.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast?.('已导出 settings.json', 'success');
      } catch {
        toast?.('导出失败', 'error');
      }
    });
  }
})();

