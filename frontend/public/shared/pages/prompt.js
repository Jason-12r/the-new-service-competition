(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  const state = {
    templates: [],
    selectedId: null,
    selected: null,
  };

  function qs(sel, root = document) {
    return root.querySelector(sel);
  }

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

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
        <pre style="margin:0; padding:14px; overflow:auto; color:#cbd5e1; font-size:12px; line-height:1.55; white-space:pre-wrap;"></pre>
      </div>
    `;
    overlay.querySelector('pre').textContent = content || '';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('#close').addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
  }

  function renderList() {
    const listHost = qsa('aside')[0]?.querySelector('.flex-grow');
    if (!listHost) return;
    // Keep original DOM style: reuse the existing first 3 items if present, but attach real ids and click handlers.
    const items = qsa('.ant-list-item', listHost);
    const tpl = state.templates;

    for (let i = 0; i < Math.min(items.length, tpl.length); i++) {
      const it = items[i];
      const t = tpl[i];
      it.dataset.templateId = t.id;
      const nameEl = it.querySelector('span.font-medium');
      const descEl = it.querySelector('p');
      if (nameEl) nameEl.textContent = t.name;
      if (descEl) descEl.textContent = t.description;
      it.classList.toggle('bg-primary/10', t.id === state.selectedId);
      it.classList.toggle('border-primary', t.id === state.selectedId);
      it.addEventListener('click', () => selectTemplate(t.id));
    }
  }

  async function selectTemplate(id) {
    state.selectedId = id;
    try {
      const versions = await api(`/api/templates/${id}/versions`);
      const latest = versions.versions?.[0];
      state.selected = { id, latest };
      const textarea = qs('textarea');
      if (textarea && latest?.content) textarea.value = latest.content;
      toast(`已加载模板：${id}`, 'success');
      renderList();
    } catch (e) {
      toast('加载模板失败（请先登录）', 'error');
    }
  }

  async function loadTemplates() {
    try {
      const res = await api('/api/templates');
      state.templates = res.templates || [];
      if (!state.templates.length) {
        toast('模板库为空：可点击“新建模板”创建', 'info');
      }
      // default select first
      if (!state.selectedId && state.templates[0]) {
        await selectTemplate(state.templates[0].id);
      } else {
        renderList();
      }
    } catch (e) {
      toast('无法加载模板：请先在“登录/注册”页登录 demo 账号', 'error');
    }
  }

  function wireSearch() {
    const input = qs('input[placeholder*="搜索模板"]');
    if (!input) return;
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      const listHost = qsa('aside')[0]?.querySelector('.flex-grow');
      if (!listHost) return;
      qsa('.ant-list-item', listHost).forEach((it) => {
        const name = it.querySelector('span.font-medium')?.textContent?.toLowerCase() || '';
        const desc = it.querySelector('p')?.textContent?.toLowerCase() || '';
        const ok = !q || name.includes(q) || desc.includes(q);
        it.style.display = ok ? '' : 'none';
      });
    });
  }

  async function saveNewVersion() {
    const textarea = qs('textarea');
    if (!state.selectedId || !textarea) {
      toast('请先选择一个模板', 'error');
      return;
    }
    const content = textarea.value || '';
    if (!content.trim()) {
      toast('模板内容不能为空', 'error');
      return;
    }
    // Auto bump version by timestamp to avoid collisions (UI still shows demo version)
    const version = `v${new Date().toISOString().slice(0, 10)}-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}`;
    try {
      await api(`/api/templates/${state.selectedId}/versions`, { method: 'POST', body: { version, content } });
      toast(`已保存新版本：${version}`, 'success');
    } catch (e) {
      toast('保存失败：请确认已登录', 'error');
    }
  }

  function wireHeaderButtons() {
    const docBtn = qsa('nav button').find((b) => (b.textContent || '').includes('文档'));
    const newBtn = qsa('nav button').find((b) => (b.textContent || '').includes('新建模板'));
    if (docBtn) docBtn.addEventListener('click', async () => {
      try {
        const res = await api('/api/docs');
        const txt = [
          `${res.title || '文档中心'}  (更新：${res.updated_at || ''})`,
          '',
          ...(res.sections || []).flatMap((s) => [`## ${s.heading}`, s.body || '', '']),
        ].join('\n');
        openOverlay('文档中心', txt);
      } catch {
        toast('加载文档失败：请先登录', 'error');
      }
    });
    if (newBtn) newBtn.addEventListener('click', async () => {
      try {
        const name = prompt('模板名称');
        if (!name) return;
        const description = prompt('模板描述') || '';
        const content = '# Role:\n\n## Task:\n\n## Input:\n\n## Output Format:\n';
        const res = await api('/api/templates', { method: 'POST', body: { name, description, content } });
        toast('创建成功', 'success');
        state.selectedId = res.id;
        await loadTemplates();
        navigate('prompt-lab');
      } catch {
        toast('创建失败（请先登录）', 'error');
      }
    });
  }

  function wireEditorButtons() {
    const btns = qsa('button');
    const historyBtn = btns.find((b) => (b.textContent || '').includes('版本记录'));
    const saveBtn = btns.find((b) => (b.textContent || '').includes('保存新版本'));
    if (historyBtn) historyBtn.addEventListener('click', async () => {
      if (!state.selectedId) return toast('请先选择模板', 'error');
      try {
        const res = await api(`/api/templates/${state.selectedId}/versions`);
        const list = (res.versions || []).map((v) => `${v.version}  (${v.created_at})`).join('\n');
        alert(list || '暂无版本记录');
      } catch {
        toast('获取版本记录失败', 'error');
      }
    });
    if (saveBtn) saveBtn.addEventListener('click', () => saveNewVersion());
  }

  function wireDiffActions() {
    const runBtn = qsa('button').find((b) => (b.textContent || '').includes('运行并发对比测试'));
    if (!runBtn) return;
    runBtn.addEventListener('click', async () => {
      if (!state.selectedId) return toast('请先选择模板', 'error');
      const textarea = qs('textarea');
      const draft = textarea?.value || '';
      if (!draft.trim()) return toast('当前 Draft 为空', 'error');
      const modelSel = qsa('select').find((s) => s.closest('div')?.querySelector('label')?.textContent?.includes('测试模型'));
      const primaryModel = modelSel?.value || modelSel?.selectedOptions?.[0]?.textContent || 'GPT-4o';
      const models = [primaryModel, 'Claude 3.5 Sonnet', 'DeepSeek V3'].filter(Boolean).slice(0, 3);

      try {
        toast('开始运行并发对比测试…', 'info');
        const res = await api('/api/abtests/run', {
          method: 'POST',
          body: {
            template_id: state.selectedId,
            base_version_id: state.selected?.latest?.id,
            base_version_label: 'v2.3.0',
            draft_version_label: 'v2.4.0-draft',
            draft_content: draft,
            models,
          },
        });

        // Update header labels
        const header = qsa('span').find((s) => (s.textContent || '').includes('对比版本:'));
        if (header) {
          header.innerHTML = `对比版本: <span class="text-primary font-mono">${res.base_version_label}</span> (当前) vs <span class="text-slate-200 font-mono">${res.draft_version_label}</span>`;
        }

        // Update stats
        const stats = qsa('div').filter((d) => (d.textContent || '').includes('平均 Token 消耗'))[0];
        if (stats) {
          const spans = qsa('span', stats);
          const val = spans.find((sp) => (sp.className || '').includes('text-slate-300'));
          if (val) val.textContent = `~${res.avg_tokens}`;
        }
        const stats2 = qsa('div').filter((d) => (d.textContent || '').includes('预计耗时'))[0];
        if (stats2) {
          const spans = qsa('span', stats2);
          const val = spans.find((sp) => (sp.className || '').includes('text-slate-300'));
          if (val) val.textContent = `${res.eta_seconds}s`;
        }

        // Render diff lines
        const diffHost = qsa('div').find((d) => (d.className || '').includes('overflow-y-auto') && (d.className || '').includes('font-mono') && (d.textContent || '').includes('...'));
        const host = diffHost || qsa('div').find((d) => (d.className || '').includes('overflow-y-auto') && (d.className || '').includes('font-mono') && d.querySelector('.diff-added'));
        if (host) {
          host.innerHTML = '';
          (res.diff || []).forEach((row) => {
            if (row.type === 'ellipsis') {
              const d = document.createElement('div');
              d.className = 'text-slate-500';
              d.textContent = '...';
              host.appendChild(d);
              return;
            }
            const line = document.createElement('div');
            line.className = row.type === 'added' ? 'flex diff-added' : row.type === 'removed' ? 'flex diff-removed' : 'flex';
            const ln = document.createElement('span');
            ln.className = 'w-8 text-slate-600 select-none';
            ln.textContent = row.type === 'added' ? `+ ${row.line}` : row.type === 'removed' ? `- ${row.line}` : `${row.line}`;
            const tx = document.createElement('span');
            tx.className = 'flex-1 px-2';
            tx.textContent = row.text;
            line.appendChild(ln);
            line.appendChild(tx);
            host.appendChild(line);
          });
        }

        toast('A/B 对比完成（已生成 Diff）', 'success');
      } catch (e) {
        toast('A/B 对比失败：请确认已登录且后端可用', 'error');
      }
    });
  }

  // Global navigation: click brand title -> back to factory
  const brand = qsa('nav span').find((s) => (s.textContent || '').includes('Prompt 模板实验室'));
  if (brand) brand.addEventListener('click', () => navigate('factory'));

  wireHeaderButtons();
  wireSearch();
  wireEditorButtons();
  wireDiffActions();
  loadTemplates();
})();

