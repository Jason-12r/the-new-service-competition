(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }
  function qs(sel, root = document) {
    return root.querySelector(sel);
  }
  function setText(el, v) {
    if (el) el.textContent = v;
  }

  const state = {
    q: '',
    status: 'all',
    start: '',
    end: '',
    page: 1,
    pageSize: 20,
  };

  // Controls
  const searchInput = qs('input[placeholder*="搜索任务"]');
  const statusSelect = qsa('select').find((s) => qsa('option', s).some((o) => (o.textContent || '').includes('全部状态')));
  const dateInputs = qsa('input[type="date"]');
  const applyBtn = qsa('button').find((b) => (b.textContent || '').includes('应用筛选条件'));
  const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('导出 CSV'));
  const newQueryBtn = qsa('button').find((b) => (b.textContent || '').includes('新建查询'));
  const pageSizeSelect = qsa('select').find((s) => qsa('option', s).some((o) => (o.textContent || '').includes('条/页')));

  function mapStatusUiToApi(v) {
    if (!v || v.includes('全部')) return 'all';
    if (v.includes('已完成')) return 'completed';
    if (v.includes('已取消')) return 'cancelled';
    if (v.includes('异常')) return 'closed';
    return 'all';
  }

  function buildQs() {
    const qs = new URLSearchParams();
    if (state.q) qs.set('q', state.q);
    if (state.status) qs.set('status', state.status);
    if (state.start) qs.set('start', state.start);
    if (state.end) qs.set('end', state.end);
    qs.set('page', String(state.page));
    qs.set('pageSize', String(state.pageSize));
    return qs.toString();
  }

  async function hydrate() {
    try {
      const res = await api(`/api/jobs/archive?${buildQs()}`);
      const tbody = qs('tbody');
      if (!tbody) return;
      const rows = qsa('tr', tbody);
      const items = res.items || [];

      for (let i = 0; i < rows.length; i++) {
        const it = items[i];
        const tds = qsa('td', rows[i]);
        if (!it) {
          tds.forEach((td) => setText(td, ''));
          continue;
        }
        if (tds[0]) setText(tds[0], it.task_no);
        if (tds[1]) setText(tds[1], it.title);
        if (tds[2]) {
          const name = tds[2].querySelector('span.text-sm');
          const avatar = tds[2].querySelector('div.w-6');
          if (name) setText(name, it.owner);
          if (avatar) setText(avatar, it.owner_initial);
        }
        if (tds[3]) {
          const pr = tds[3].querySelector('span');
          if (pr) {
            setText(pr, it.priority);
            const base = `text-xs px-2 py-1 rounded border`;
            const style =
              it.priority === '紧急'
                ? `${base} bg-red-500/10 text-red-400 border-red-500/20`
                : it.priority === '高'
                  ? `${base} bg-yellow-500/10 text-yellow-400 border-yellow-500/20`
                  : it.priority === '普通'
                    ? `${base} bg-blue-500/10 text-blue-400 border-blue-500/20`
                    : `${base} bg-slate-500/10 text-slate-400 border-slate-500/20`;
            pr.className = style;
          }
        }
        if (tds[4]) setText(tds[4], it.completed_at.replace('T', ' ').slice(0, 16));
        if (tds[5]) {
          const tag = tds[5].querySelector('span');
          if (tag) {
            const isCompleted = it.status === 'completed';
            const isCancelled = it.status === 'cancelled';
            setText(tag, isCompleted ? '已完成' : isCancelled ? '已取消' : '异常关闭');
            tag.className = isCompleted
              ? 'status-tag bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : isCancelled
                ? 'status-tag bg-slate-500/10 text-slate-400 border-slate-500/20'
                : 'status-tag bg-red-500/10 text-red-400 border-red-500/20';
          }
        }
        const btn = rows[i].querySelector('button');
        if (btn) {
          btn.onclick = () => {
            // map back to job id for trace page
            const jobId = it.task_no.replace(/^#TASK-/, 'job_').toLowerCase();
            localStorage.setItem('stitch_last_job_id', jobId);
            navigate('task-trace');
          };
        }
      }

      // total footer
      const totalSpan = qsa('[data-purpose="pagination"] span')[0];
      if (totalSpan) {
        const strong = totalSpan.querySelector('span');
        if (strong) setText(strong, res.total.toLocaleString());
      }

      // pagination controls
      const footer = qs('[data-purpose="pagination"]');
      if (footer) {
        const prev = qsa('button', footer).find((b) => b.disabled !== undefined && b.querySelector('path[d*=\"15 19\"]'));
        const next = qsa('button', footer).find((b) => b.querySelector('path[d*=\"9 5\"]'));
        const maxPage = Math.max(1, Math.ceil(res.total / res.pageSize));
        if (prev) {
          prev.disabled = res.page <= 1;
          prev.onclick = () => {
            if (state.page > 1) {
              state.page -= 1;
              hydrate();
            }
          };
        }
        if (next) {
          next.onclick = () => {
            if (state.page < maxPage) {
              state.page += 1;
              hydrate();
            }
          };
        }
        const pageBtns = qsa('button', footer).filter((b) => /^\d+$/.test((b.textContent || '').trim()));
        pageBtns.forEach((b) => {
          const n = Number(b.textContent.trim());
          b.onclick = () => {
            state.page = n;
            hydrate();
          };
        });
      }
    } catch {
      toast?.('加载历史任务失败：请先登录', 'error');
    }
  }

  if (searchInput) searchInput.addEventListener('input', () => (state.q = searchInput.value.trim()));
  if (statusSelect) statusSelect.addEventListener('change', () => (state.status = mapStatusUiToApi(statusSelect.value)));
  if (dateInputs[0]) dateInputs[0].addEventListener('change', () => (state.start = dateInputs[0].value));
  if (dateInputs[1]) dateInputs[1].addEventListener('change', () => (state.end = dateInputs[1].value));
  if (pageSizeSelect) {
    pageSizeSelect.addEventListener('change', () => {
      const v = pageSizeSelect.value;
      const n = Number(String(v).match(/\d+/)?.[0] || 20);
      state.pageSize = n;
      state.page = 1;
      hydrate();
    });
    // init from selected option text
    const opt = qsa('option', pageSizeSelect).find((o) => o.selected);
    if (opt) {
      const n = Number(String(opt.textContent).match(/\d+/)?.[0] || 20);
      state.pageSize = n;
    }
  }

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      state.page = 1;
      hydrate();
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const url = `/api/jobs/archive.csv?${buildQs()}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = 'jobs-archive.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast?.('已导出 CSV', 'success');
    });
  }

  if (newQueryBtn) {
    newQueryBtn.addEventListener('click', async () => {
      // Persist query into backend settings, still front/back separated
      try {
        const name = prompt('查询名称', `查询-${new Date().toISOString().slice(0, 10)}`);
        if (!name) return;
        const current = await api('/api/settings').catch(() => ({ settings: {} }));
        const saved = current.settings?.saved_queries || [];
        saved.push({ name, ...state, created_at: new Date().toISOString() });
        await api('/api/settings', { method: 'PUT', body: { ...(current.settings || {}), saved_queries: saved } });
        toast?.('已保存查询', 'success');
      } catch {
        toast?.('保存查询失败', 'error');
      }
    });
  }

  // init defaults from UI
  if (statusSelect) state.status = mapStatusUiToApi(statusSelect.value);

  hydrate();
})();
