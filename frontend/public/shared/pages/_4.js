(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }
  function setText(el, v) {
    if (el) el.textContent = v;
  }

  // top buttons
  const regen = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('重新生成'));
  const exportAudit = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('导出审计报告'));
  const viewLogs = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('查看完整执行日志'));
  const copyBtn = qsa('button').find((b) => b.title === '复制文本');
  const fullscreenBtn = qsa('button').find((b) => b.title === '全屏预览');

  function download(name, content, type = 'application/json') {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  function openLogOverlay(lines) {
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.zIndex = '100000';
    overlay.style.background = 'rgba(0,0,0,.7)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.innerHTML = `
      <div style="position:absolute; right:16px; top:16px;">
        <button id="closeOverlay" style="padding:10px 12px; border-radius:12px; background:rgba(15,23,42,.9); border:1px solid rgba(148,163,184,.25); color:#e2e8f0; cursor:pointer;">关闭</button>
      </div>
      <pre style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(900px,92vw); height:min(70vh,700px); overflow:auto; padding:16px; border-radius:16px; background:rgba(2,6,23,.92); border:1px solid rgba(148,163,184,.18); color:#cbd5e1; font-size:12px; line-height:1.5; white-space:pre-wrap;"></pre>
    `;
    overlay.querySelector('pre').textContent = (lines || []).join('\n') || '（暂无日志）';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
    overlay.querySelector('#closeOverlay').addEventListener('click', () => overlay.remove());
    document.body.appendChild(overlay);
  }

  async function loadJob() {
    const id = localStorage.getItem('stitch_last_job_id');
    if (!id) return null;
    try {
      const res = await api(`/api/jobs/${id}`);
      return res.job;
    } catch {
      return null;
    }
  }

  loadJob().then((job) => {
    if (!job) return toast?.('未找到最近任务：请先在工作台生成一次任务', 'info');

    // Fill left status card ID
    const idSpan = qsa('span').find((s) => (s.textContent || '').includes('ID: TASK-'));
    if (idSpan) setText(idSpan, `ID: ${job.id.replace(/^job_/, 'TASK-').toUpperCase()}`);

    // Fill "输入参数回顾" from job.input
    const input = job.input || {};
    const goalP = qsa('p').find((p) => (p.textContent || '').includes('分析 2024Q3'));
    if (goalP && (input.note || input.goods || input.goal)) {
      setText(goalP, input.note || `${input.goods || '内容生成'}：${input.goal || ''}`.trim());
    }

    // Final output preview: use job.output.drafts[0].content as body if present
    const article = document.querySelector('article');
    if (article && job.output?.drafts?.[0]?.content) {
      const p = article.querySelector('p');
      if (p) setText(p, job.output.drafts[0].content);
    }

    if (exportAudit) exportAudit.addEventListener('click', () => {
      download('audit-report.json', JSON.stringify({ job }, null, 2));
      toast?.('已导出审计报告', 'success');
    });
    if (regen) {
      regen.addEventListener('click', async () => {
        try {
          const res = await api(`/api/jobs/${job.id}/regenerate`, { method: 'POST' });
          localStorage.setItem('stitch_last_job_id', res.id);
          toast?.('已重新生成并刷新当前任务', 'success');
          location.reload();
        } catch {
          toast?.('重新生成失败：请先登录', 'error');
        }
      });
    }

    if (viewLogs) {
      viewLogs.addEventListener('click', () => {
        const lines = job.output?.logs || [];
        openLogOverlay(lines);
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const text = (article?.innerText || '').trim();
        await navigator.clipboard?.writeText(text).catch(() => {});
        toast?.('已复制文本', 'success');
      });
    }
    if (fullscreenBtn) {
      fullscreenBtn.addEventListener('click', () => {
        const w = window.open('', '_blank', 'noopener,noreferrer');
        if (!w) return toast?.('无法打开新窗口', 'error');
        w.document.write(`<pre style="white-space:pre-wrap;font-family:ui-monospace,Menlo,Consolas,monospace;padding:16px;">${(article?.innerText || '').replace(/</g, '&lt;')}</pre>`);
        w.document.close();
      });
    }
  });
})();

