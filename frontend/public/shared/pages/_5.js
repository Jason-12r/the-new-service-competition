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
    tier: '全部类别',
    status: '全部状态',
    page: 1,
    pageSize: 10,
    merchants: [],
  };

  async function loadMerchants() {
    try {
      const sp = new URLSearchParams();
      if (state.q) sp.set('q', state.q);
      if (state.tier) sp.set('tier', state.tier);
      if (state.status) sp.set('status', state.status);
      sp.set('page', String(state.page));
      sp.set('pageSize', String(state.pageSize));
      const res = await api(`/api/merchants?${sp.toString()}`);
      state.merchants = res.merchants || [];
      // update count text
      const countP = qsa('p').find((p) => (p.textContent || '').includes('共找到'));
      if (countP) countP.textContent = `共找到 ${res.total} 个商家记录`;
      // update pagination summary
      const summary = qsa('div').find((d) => (d.textContent || '').includes('显示第'));
      if (summary) {
        const from = res.total ? (res.page - 1) * res.pageSize + 1 : 0;
        const to = Math.min(res.page * res.pageSize, res.total);
        summary.textContent = `显示第 ${from} 到 ${to} 条，共 ${res.total} 条`;
      }
      return state.merchants;
    } catch {
      toast?.('无法加载商家数据：请先登录', 'error');
      return [];
    }
  }

  async function openDrawerFor(merchantId) {
    try {
      const res = await api(`/api/merchants/${merchantId}`);
      const m = res.merchant;
      localStorage.setItem('stitch_last_merchant_id', m.id);
      window.toggleDrawer?.(true);

      // Fill drawer
      const drawer = document.getElementById('merchantDrawer');
      if (drawer) {
        const nameH3 = drawer.querySelector('h3');
        if (nameH3) setText(nameH3, m.name);
        const idBadge = drawer.querySelector('h2 span.text-xs');
        if (idBadge) setText(idBadge, `ID: ${m.id}`);
        const subtitleP = qsa('p', drawer).find((p) => (p.className || '').includes('text-primary') && (p.textContent || '').includes('·'));
        if (subtitleP) setText(subtitleP, m.subtitle || subtitleP.textContent);

        // Logo
        const logoImg = drawer.querySelector('img[alt="Merchant Logo"]');
        if (logoImg && m.logo_url) logoImg.src = m.logo_url;

        // Covers (two existing images)
        try {
          const covers = JSON.parse(m.cover_urls_json || '[]');
          const coverImgs = qsa('img', drawer).filter((img) => (img.src || '').includes('aida-public') && img !== logoImg).slice(0, 2);
          if (coverImgs[0] && covers[0]) coverImgs[0].src = covers[0];
          if (coverImgs[1] && covers[1]) coverImgs[1].src = covers[1];
        } catch {
          // ignore
        }

        // Contact / phone / address
        const blocks = qsa('div', drawer).filter((d) => (d.textContent || '').includes('联系人') || (d.textContent || '').includes('联系电话') || (d.textContent || '').includes('经营地址'));
        for (const b of blocks) {
          if ((b.textContent || '').includes('联系人')) {
            const p = qsa('p', b)[1];
            if (p) p.textContent = m.contact_name || p.textContent;
          }
          if ((b.textContent || '').includes('联系电话')) {
            const p = qsa('p', b)[1];
            if (p) p.textContent = m.phone || p.textContent;
          }
          if ((b.textContent || '').includes('经营地址')) {
            const p = qsa('p', b)[1];
            if (p) p.textContent = m.address || p.textContent;
          }
        }

        const storyArea = drawer.querySelector('textarea');
        if (storyArea) storyArea.value = m.story || '';
        const scoreP = qsa('p', drawer).find((p) => (p.textContent || '').trim() === '4.8');
        if (scoreP) setText(scoreP, String(m.score));
      }

      toast?.(`打开商家：${m.name}`, 'info');
    } catch {
      toast?.('打开失败：请先登录', 'error');
    }
  }

  function renderTable(merchants) {
    const tbody = document.querySelector('tbody');
    if (!tbody) return;
    const rows = qsa('tr', tbody);
    for (let i = 0; i < rows.length; i++) {
      const m = merchants[i];
      const tds = qsa('td', rows[i]);
      if (!m) {
        // keep row structure; blank out
        tds.forEach((td) => (td.innerHTML = ''));
        continue;
      }
      // Column 1: #Mxxxxx (use deterministic from id)
      const code = `#${m.id.toUpperCase()}`;
      if (tds[0]) tds[0].textContent = code;
      // Column 2: merchant name + id line
      if (tds[1]) {
        const nameDiv = tds[1].querySelector('div.text-sm');
        const idDiv = tds[1].querySelector('div.text-xs');
        if (nameDiv) nameDiv.textContent = m.name;
        if (idDiv) idDiv.textContent = `ID: ${m.id}`;
      }
      // Column 3: industry/tier
      if (tds[2]) tds[2].textContent = m.tier;
      // Column 4: date
      if (tds[3]) tds[3].textContent = (m.updated_at || '').slice(0, 10);
      // Column 5: status badge
      if (tds[4]) {
        const badge = tds[4].querySelector('span');
        if (badge) {
          const label = m.status === 'DISABLED' ? '已拒绝' : m.status === 'RISK' ? '审核中' : '已入驻';
          badge.textContent = label;
          badge.className =
            m.status === 'DISABLED'
              ? 'px-2 py-1 bg-red-900/30 text-red-400 text-xs rounded border border-red-800/50'
              : m.status === 'RISK'
                ? 'px-2 py-1 bg-blue-900/30 text-blue-400 text-xs rounded border border-blue-800/50'
                : 'px-2 py-1 bg-green-900/30 text-green-400 text-xs rounded border border-green-800/50';
        }
      }
      // Column 6: actions
      const view = qsa('button', rows[i]).find((b) => (b.textContent || '').includes('查看详情'));
      const disable = qsa('button', rows[i]).find((b) => (b.textContent || '').includes('禁用'));
      if (view) view.onclick = () => openDrawerFor(m.id);
      if (disable) {
        disable.onclick = async () => {
          try {
            const cur = await api(`/api/merchants/${m.id}`);
            const nextStatus = cur.merchant.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
            await api(`/api/merchants/${m.id}`, {
              method: 'PUT',
              body: { story: cur.merchant.story, score: Number(cur.merchant.score) || 4.5, status: nextStatus },
            });
            toast?.(nextStatus === 'DISABLED' ? '已禁用' : '已启用', 'success');
            await refresh();
          } catch {
            toast?.('操作失败', 'error');
          }
        };
      }
    }
  }

  function wireTopNav() {
    // Search/filter form controls
    const form = qs('section[data-purpose="search-filters"] form');
    const nameInput = qs('input[placeholder*="商家名称"]', form || document);
    const tierSel = qsa('select', form || document)[0];
    const statusSel = qsa('select', form || document)[1];
    const queryBtn = qsa('button', form || document).find((b) => (b.textContent || '').includes('查询'));
    const resetBtn = qsa('button', form || document).find((b) => (b.textContent || '').includes('重置'));
    if (nameInput) nameInput.addEventListener('input', () => (state.q = nameInput.value.trim()));
    if (tierSel) tierSel.addEventListener('change', () => (state.tier = tierSel.value));
    if (statusSel) statusSel.addEventListener('change', () => (state.status = statusSel.value));
    if (queryBtn) {
      queryBtn.addEventListener('click', (e) => {
        e.preventDefault();
        state.page = 1;
        refresh();
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', (e) => {
        e.preventDefault();
        state.q = '';
        state.tier = '全部类别';
        state.status = '全部状态';
        state.page = 1;
        if (nameInput) nameInput.value = '';
        if (tierSel) tierSel.value = '全部类别';
        if (statusSel) statusSel.value = '全部状态';
        refresh();
      });
    }

    // Toolbar buttons
    const addBtn = qsa('button').find((b) => (b.textContent || '').includes('新增商家'));
    const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('批量导出'));
    if (addBtn) {
      addBtn.addEventListener('click', async () => {
        try {
          const name = prompt('商家名称', '新商家')?.trim();
          if (!name) return;
          const tier = prompt('入驻类别', '餐饮美食')?.trim() || '餐饮美食';
          const id = await api('/api/merchants', { method: 'POST', body: { name, tier, status: 'ACTIVE', score: 4.6, story: '' } });
          toast?.('已新增商家', 'success');
          await refresh();
          openDrawerFor(id.id);
        } catch {
          toast?.('新增失败：请先登录', 'error');
        }
      });
    }
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const sp = new URLSearchParams();
        if (state.q) sp.set('q', state.q);
        if (state.tier) sp.set('tier', state.tier);
        if (state.status) sp.set('status', state.status);
        const a = document.createElement('a');
        a.href = `/api/merchants.csv?${sp.toString()}`;
        a.download = 'merchants.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast?.('已导出 merchants.csv', 'success');
      });
    }
  }

  function wireSave() {
    const saveBtn = qsa('button').find((b) => (b.textContent || '').includes('保存品牌故事'));
    if (!saveBtn) return;
    saveBtn.addEventListener('click', async () => {
      const merchantId = localStorage.getItem('stitch_last_merchant_id');
      if (!merchantId) return toast?.('未选择商家', 'error');
      const drawer = document.getElementById('merchantDrawer');
      const story = drawer?.querySelector('textarea')?.value ?? '';
      try {
        const current = await api(`/api/merchants/${merchantId}`);
        await api(`/api/merchants/${merchantId}`, {
          method: 'PUT',
          body: {
            story,
            score: Number(current.merchant.score) || 4.8,
            status: current.merchant.status || 'ACTIVE',
          },
        });
        toast?.('已保存', 'success');
        await refresh(false);
      } catch {
        toast?.('保存失败：请先登录', 'error');
      }
    });

    // Wire cover replace + upload photo in branding section
    const drawer = document.getElementById('merchantDrawer');
    if (!drawer) return;
    const replaceBtns = qsa('button', drawer).filter((b) => (b.textContent || '').includes('替换'));
    const uploadBtn = qsa('button', drawer).find((b) => (b.textContent || '').includes('上传照片'));

    async function saveCovers(partial) {
      const merchantId = localStorage.getItem('stitch_last_merchant_id');
      if (!merchantId) return;
      const cur = await api(`/api/merchants/${merchantId}`);
      const covers = (() => {
        try { return JSON.parse(cur.merchant.cover_urls_json || '[]'); } catch { return []; }
      })();
      const next = { ...cur.merchant, cover_urls: covers, ...partial };
      if (partial.cover_urls) next.cover_urls = partial.cover_urls;
      await api(`/api/merchants/${merchantId}/details`, {
        method: 'PUT',
        body: {
          subtitle: next.subtitle || '',
          contact_name: next.contact_name || '',
          phone: next.phone || '',
          address: next.address || '',
          logo_url: next.logo_url || '',
          cover_urls: next.cover_urls || [],
        },
      });
    }

    replaceBtns.forEach((btn, idx) => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = prompt('请输入封面图片 URL', '');
        if (!url) return;
        const imgs = qsa('img', drawer).filter((img) => (img.src || '').includes('aida-public') && img.alt !== 'Merchant Logo').slice(0, 2);
        if (imgs[idx]) imgs[idx].src = url;
        try {
          const cur = await api(`/api/merchants/${localStorage.getItem('stitch_last_merchant_id')}`);
          let covers = [];
          try { covers = JSON.parse(cur.merchant.cover_urls_json || '[]'); } catch { covers = []; }
          while (covers.length < 2) covers.push('');
          covers[idx] = url;
          await saveCovers({ cover_urls: covers });
          toast?.('已保存封面图', 'success');
        } catch {
          toast?.('保存封面失败', 'error');
        }
      });
    });

    if (uploadBtn) {
      uploadBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = prompt('请输入要上传的图片 URL', '');
        if (!url) return;
        try {
          const cur = await api(`/api/merchants/${localStorage.getItem('stitch_last_merchant_id')}`);
          let covers = [];
          try { covers = JSON.parse(cur.merchant.cover_urls_json || '[]'); } catch { covers = []; }
          covers.push(url);
          await saveCovers({ cover_urls: covers.slice(0, 10) });
          toast?.('已上传并保存图片', 'success');
        } catch {
          toast?.('上传失败', 'error');
        }
      });
    }

    // Make logo/contact/phone/address editable (prompt -> persist via /details)
    const logoImg = drawer.querySelector('img[alt="Merchant Logo"]');
    if (logoImg) {
      logoImg.style.cursor = 'pointer';
      logoImg.title = '点击更换 Logo URL';
      logoImg.addEventListener('click', async () => {
        const url = prompt('请输入 Logo 图片 URL', logoImg.src || '');
        if (!url) return;
        try {
          const merchantId = localStorage.getItem('stitch_last_merchant_id');
          const cur = await api(`/api/merchants/${merchantId}`);
          await api(`/api/merchants/${merchantId}/details`, {
            method: 'PUT',
            body: {
              subtitle: cur.merchant.subtitle || '',
              contact_name: cur.merchant.contact_name || '',
              phone: cur.merchant.phone || '',
              address: cur.merchant.address || '',
              logo_url: url,
              cover_urls: (() => { try { return JSON.parse(cur.merchant.cover_urls_json || '[]'); } catch { return []; } })(),
            },
          });
          logoImg.src = url;
          toast?.('已保存 Logo', 'success');
        } catch {
          toast?.('保存 Logo 失败', 'error');
        }
      });
    }

    function editableBlock(label, field, promptText) {
      const blocks = qsa('div', drawer).filter((d) => (d.textContent || '').includes(label));
      const b = blocks[0];
      const valueP = b ? qsa('p', b)[1] : null;
      if (!valueP) return;
      valueP.style.cursor = 'pointer';
      valueP.title = '点击编辑并保存';
      valueP.addEventListener('click', async () => {
        const next = prompt(promptText, valueP.textContent || '');
        if (next === null) return;
        try {
          const merchantId = localStorage.getItem('stitch_last_merchant_id');
          const cur = await api(`/api/merchants/${merchantId}`);
          const covers = (() => { try { return JSON.parse(cur.merchant.cover_urls_json || '[]'); } catch { return []; } })();
          const body = {
            subtitle: cur.merchant.subtitle || '',
            contact_name: cur.merchant.contact_name || '',
            phone: cur.merchant.phone || '',
            address: cur.merchant.address || '',
            logo_url: cur.merchant.logo_url || '',
            cover_urls: covers,
          };
          body[field] = next;
          await api(`/api/merchants/${merchantId}/details`, { method: 'PUT', body });
          valueP.textContent = next;
          toast?.('已保存', 'success');
        } catch {
          toast?.('保存失败', 'error');
        }
      });
    }

    editableBlock('联系人', 'contact_name', '联系人');
    editableBlock('联系电话', 'phone', '联系电话');
    editableBlock('经营地址', 'address', '经营地址');
  }

  // Navigation hooks
  const navLinks = [
    ['商品', 'products'],
    ['活动', 'campaigns'],
    ['配置', 'settings'],
    ['埋点', 'analytics'],
  ];
  qsa('a').forEach((a) => {
    const t = (a.textContent || '').trim();
    const hit = navLinks.find(([k]) => t.includes(k));
    if (hit) a.addEventListener('click', (e) => { e.preventDefault(); navigate(hit[1]); });
  });

  wireTopNav();
  wireSave();
  async function refresh(fetch = true) {
    const merchants = fetch ? await loadMerchants() : state.merchants;
    renderTable(merchants);
    wirePagination();
  }

  function wirePagination() {
    const pager = qsa('div').find((d) => (d.className || '').includes('space-x-2') && (d.textContent || '').includes('上一页'));
    if (!pager) return;
    const btns = qsa('button', pager);
    const prev = btns.find((b) => (b.textContent || '').includes('上一页'));
    const next = btns.find((b) => (b.textContent || '').includes('下一页'));
    const nums = btns.filter((b) => /^\d+$/.test((b.textContent || '').trim()));
    if (prev) prev.onclick = () => { if (state.page > 1) { state.page -= 1; refresh(); } };
    if (next) next.onclick = () => { state.page += 1; refresh(); };
    nums.forEach((b) => {
      const n = Number(b.textContent.trim());
      b.onclick = () => { state.page = n; refresh(); };
    });
  }

  refresh();
})();

