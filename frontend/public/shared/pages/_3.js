(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  const state = {
    job: null,
    drafts: [],
    idx: 0,
    liked: false,
  };

  async function loadLastJob() {
    const id = localStorage.getItem('stitch_last_job_id');
    if (!id) return null;
    try {
      const res = await api(`/api/jobs/${id}`);
      return res.job;
    } catch {
      return null;
    }
  }

  function setText(el, text) {
    if (!el) return;
    el.textContent = text;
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

  function download(filename, content, type = 'application/json') {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  function renderDraft() {
    const d = state.drafts[state.idx];
    if (!d) return;
    const title = Array.from(document.querySelectorAll('h3')).find((h) => (h.textContent || '').includes('被问爆了') || h.className.includes('text-primary'));
    const para = Array.from(document.querySelectorAll('p')).find((p) => (p.textContent || '').length > 80 && p.className.includes('text-slate-300'));
    if (title) title.textContent = `${d.platform} · ${d.version}`;
    if (para) para.textContent = d.content || '';
    // update active tab styling
    const tabBar = Array.from(document.querySelectorAll('div')).find((div) => div.className.includes('border-b') && div.querySelectorAll('button').length >= 4);
    if (tabBar) {
      const tabs = Array.from(tabBar.querySelectorAll('button')).slice(0, 4);
      tabs.forEach((t, i) => {
        const active = i === state.idx;
        t.className = active
          ? 'flex-1 px-4 py-4 text-sm font-bold border-b-2 border-primary text-primary whitespace-nowrap'
          : 'flex-1 px-4 py-4 text-sm font-medium border-b-2 border-transparent text-slate-400 hover:text-slate-200 whitespace-nowrap';
      });
    }
  }

  function wireButtons(job) {
    const share = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('分享结果'));
    const exportBtn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('导出方案'));
    if (share) share.addEventListener('click', async () => {
      const id = job?.id || localStorage.getItem('stitch_last_job_id') || '';
      const url = `${location.origin}${location.pathname}#job=${id}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      await api('/api/analytics/events', {
        method: 'POST',
        body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'share_job', job_id: id } },
      }).catch(() => {});
      toast('已复制分享链接', 'success');
    });
    if (exportBtn) exportBtn.addEventListener('click', async () => {
      download('generation-output.json', JSON.stringify({ job }, null, 2));
      await api('/api/analytics/events', {
        method: 'POST',
        body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'export_job_json', job_id: job?.id } },
      }).catch(() => {});
      toast('已导出方案 JSON', 'success');
    });

    const back = Array.from(document.querySelectorAll('a')).find((a) => (a.textContent || '').includes('返回'));
    if (back) back.addEventListener('click', (e) => { e.preventDefault(); navigate('workbench'); });

    const likeBtn = Array.from(document.querySelectorAll('button')).find((b) => b.querySelector('.material-symbols-outlined')?.textContent?.includes('favorite'));
    const copyBtn = Array.from(document.querySelectorAll('button')).find((b) => b.querySelector('.material-symbols-outlined')?.textContent?.includes('content_copy'));
    const editBtn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('编辑文案'));
    if (likeBtn) {
      likeBtn.addEventListener('click', async () => {
        state.liked = !state.liked;
        likeBtn.style.color = state.liked ? '#f87171' : '';
        if (state.liked) {
          // Real “收藏”：写入 favorites，形成可复用内容资产
          await api('/api/favorites/from-job-draft', {
            method: 'POST',
            body: { job_id: job?.id, idx: state.idx, category: '任务文案' },
          }).catch(() => {});
        }
        await api('/api/analytics/events', { method: 'POST', body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: state.liked ? 'favorite_draft' : 'unfavorite_draft', job_id: job?.id, idx: state.idx } } }).catch(() => {});
        toast(state.liked ? '已收藏到内容资产库' : '已取消收藏', 'success');
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const d = state.drafts[state.idx];
        await navigator.clipboard?.writeText(d?.content || '').catch(() => {});
        toast('已复制文案', 'success');
      });
    }
    if (editBtn) {
      editBtn.addEventListener('click', async () => {
        const d = state.drafts[state.idx];
        const next = prompt('编辑当前文案', d?.content || '');
        if (next === null) return;
        d.content = next;
        renderDraft();
        try {
          await api(`/api/jobs/${job.id}/output`, { method: 'PUT', body: { output: { drafts: state.drafts, logs: job.output?.logs || [] } } });
          toast('已保存编辑到任务输出', 'success');
        } catch {
          toast('保存失败：请先登录', 'error');
        }
      });
    }

    // Video script full screen
    const videoFull = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('全屏查看'));
    if (videoFull) {
      videoFull.addEventListener('click', () => {
        const lines = Array.from(document.querySelectorAll('section'))
          .find((s) => (s.textContent || '').includes('Video Script'))?.innerText || '';
        openOverlay('Video Script', lines);
      });
    }

    // Ad / "了解详情"
    const learnMore = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === '了解详情');
    if (learnMore) {
      learnMore.addEventListener('click', async () => {
        // Generate and persist a private-domain growth plan from this job, then show it in overlay
        try {
          const gp = await api('/api/growth/plans/from-job', { method: 'POST', body: { job_id: job?.id } });
          const plan = gp.plan || {};
          const lines = [
            gp.title || '私域增长动作计划',
            '',
            `目标：${plan.goal || ''}`,
            `节奏：${(plan.cadence || []).join(' / ')}`,
            '',
            '动作清单：',
            ...(plan.actions || []).map((a) => `- [${a.status}] ${a.type}｜${a.channel}｜${a.action}（${a.why}）`),
          ].join('\n');
          openOverlay('私域增长动作计划（已落库）', lines);
          await api('/api/analytics/events', {
            method: 'POST',
            body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'generate_growth_plan', job_id: job?.id, growth_plan_id: gp.id } },
          }).catch(() => {});
        } catch {
          toast('生成私域动作计划失败：请先登录', 'error');
        }
      });
    }

    // Footer feedback: 有用 / 待改进
    const up = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('有用'));
    const down = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('待改进'));
    if (up) {
      up.addEventListener('click', async () => {
        await api('/api/analytics/events', {
          method: 'POST',
          body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'feedback', value: 'up', job_id: job?.id } },
        }).catch(() => {});
        toast('感谢反馈：已记录「有用」', 'success');
      });
    }
    if (down) {
      down.addEventListener('click', async () => {
        const reason = prompt('请填写改进建议（可选）', '') || '';
        await api('/api/analytics/events', {
          method: 'POST',
          body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'feedback', value: 'down', reason, job_id: job?.id } },
        }).catch(() => {});
        toast('感谢反馈：已记录「待改进」', 'success');
      });
    }
  }

  function fillDrafts(job) {
    if (!job?.output?.drafts?.length) return;
    state.job = job;
    // Map drafts into 4 tabs: if fewer than 4, repeat last
    const d = job.output.drafts.slice(0);
    while (d.length < 4) d.push({ ...d[d.length - 1], version: `${d[d.length - 1].version}-alt` });
    state.drafts = d.slice(0, 4);
    state.idx = 0;

    const tabBar = Array.from(document.querySelectorAll('div')).find((div) => div.className.includes('border-b') && div.querySelectorAll('button').length >= 4);
    if (tabBar) {
      const tabs = Array.from(tabBar.querySelectorAll('button')).slice(0, 4);
      const labels = ['种草版', '促销版', '老板口吻', '官方口吻'];
      tabs.forEach((t, i) => {
        t.textContent = labels[i];
        t.addEventListener('click', () => {
          state.idx = i;
          renderDraft();
        });
        // tooltip shows platform/version
        t.title = `${state.drafts[i].platform} ${state.drafts[i].version}`;
      });
    }

    renderDraft();
    hydrateAdapters(job);
    toast(`已加载生成结果：${job.output.drafts.map((x) => x.platform).join(' / ')}`, 'success');
  }

  function hydrateAdapters(job) {
    const drafts = job?.output?.drafts || [];
    const byPlatform = new Map(drafts.map((d) => [d.platform, d]));
    const xhs = byPlatform.get('小红书') || drafts[0];
    const moments = byPlatform.get('朋友圈') || drafts[1] || drafts[0];
    const video = byPlatform.get('抖音') || drafts[2] || drafts[0];

    // Xiaohongshu preview: replace skeleton with title + body (keep layout)
    const xhsCard = Array.from(document.querySelectorAll('div')).find((d) => (d.textContent || '').includes('Xiaohongshu Preview'));
    if (xhsCard) {
      const blocks = Array.from(xhsCard.querySelectorAll('div.h-3, div.h-4'));
      blocks.forEach((b) => (b.style.display = 'none'));
      const txt = document.createElement('div');
      txt.className = 'text-sm text-slate-200 leading-relaxed';
      const lines = (xhs?.content || '').split('\n').filter(Boolean);
      txt.textContent = lines.slice(0, 6).join('\n');
      xhsCard.querySelector('div.flex-1')?.appendChild(txt);
    }

    // Moments preview: replace paragraph
    const momentsCard = Array.from(document.querySelectorAll('div')).find((d) => (d.textContent || '').includes('Moments Preview'));
    if (momentsCard) {
      const p = momentsCard.querySelector('p.text-sm.text-slate-200');
      if (p && moments?.content) p.textContent = moments.content.slice(0, 120);
    }

    // Video script: replace first two script lines with draft content snippets
    const videoCard = Array.from(document.querySelectorAll('div')).find((d) => (d.textContent || '').includes('Video Script (Shorts)'))?.closest('div.bg-surface-dark');
    if (videoCard && video?.content) {
      const ps = Array.from(videoCard.querySelectorAll('p.text-sm.text-slate-300'));
      const chunks = video.content.split(/\n+/).filter(Boolean);
      if (ps[0] && chunks[0]) ps[0].innerHTML = `<span class="text-slate-100 font-medium">[脚本]</span> ${chunks[0]}`;
      if (ps[1] && chunks[1]) ps[1].innerHTML = `<span class="text-slate-100 font-medium">[脚本]</span> ${chunks[1]}`;
    }

    // "more_horiz" action in Xiaohongshu preview: show overlay with full content
    const more = Array.from(document.querySelectorAll('span.material-symbols-outlined')).find((s) => (s.textContent || '').trim() === 'more_horiz');
    if (more) {
      const btn = more.closest('div');
      btn.style.cursor = 'pointer';
      btn.title = '查看完整平台适配内容';
      btn.onclick = async () => {
        const full = [
          `【小红书】\n${xhs?.content || ''}`,
          `\n\n【朋友圈】\n${moments?.content || ''}`,
          `\n\n【视频脚本】\n${video?.content || ''}`,
        ].join('');
        openOverlay('平台适配预览（完整）', full);
        await api('/api/analytics/events', {
          method: 'POST',
          body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'open_platform_preview', job_id: job.id } },
        }).catch(() => {});
      };
    }
  }

  loadLastJob().then((job) => {
    if (!job) {
      toast('未找到最近一次生成任务；请先在工作台点击“开始 AI 协作生成”', 'info');
      wireButtons(null);
      return;
    }
    wireButtons(job);
    fillDrafts(job);
  });
})();

