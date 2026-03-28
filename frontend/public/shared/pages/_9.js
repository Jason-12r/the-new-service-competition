(function () {
  const { api, toast, navigate } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }

  const state = {
    favorites: [],
    selected: new Set(),
    currentCategory: '全部内容',
    query: '',
    currentId: null,
    editMode: false,
  };

  async function loadFavorites() {
    try {
      const qs = new URLSearchParams();
      if (state.query) qs.set('q', state.query);
      if (state.currentCategory) qs.set('category', state.currentCategory);
      const res = await api(`/api/favorites?${qs.toString()}`);
      state.favorites = res.favorites || [];
      return state.favorites;
    } catch {
      toast?.('无法加载收藏：请先登录', 'error');
      state.favorites = [];
      return [];
    }
  }

  function setDrawerEditable(on) {
    const title = document.querySelector('#drawer-content h1');
    const prose = document.querySelector('#drawer-content .prose');
    const metaLine = document.querySelector('#drawer-content .flex.items-center.space-x-4');
    const read = qsa('a').find((a) => (a.textContent || '').includes('阅读原文'));
    [title, prose, metaLine].forEach((el) => {
      if (!el) return;
      el.contentEditable = on ? 'true' : 'false';
      el.style.outline = on ? '2px solid rgba(9,179,186,.35)' : '';
      el.style.outlineOffset = on ? '4px' : '';
    });
    if (read) {
      read.dataset.editable = on ? '1' : '0';
      if (on) {
        read.addEventListener(
          'click',
          (e) => {
            if (read.dataset.editable === '1') {
              e.preventDefault();
              const url = prompt('阅读原文 URL', read.href || 'https://example.com');
              if (url) read.href = url;
            }
          },
          { once: false }
        );
      }
    }
  }

  async function openFavorite(fav) {
    state.currentId = fav?.id || null;
    state.editMode = false;
    window.toggleDrawer?.(true);
    const drawerTitle = document.querySelector('#drawer-content h1');
    if (drawerTitle) drawerTitle.textContent = fav?.title || '（新收藏）';
    const meta = document.querySelector('#drawer-content .flex.items-center.space-x-4');
    if (meta) {
      const spans = qsa('span', meta);
      if (spans[0]) spans[0].textContent = `作者: ${fav?.author || '—'}`;
      if (spans[2]) spans[2].textContent = `发布日期: ${fav?.published_at || '—'}`;
      if (spans[4]) spans[4].textContent = fav?.tags?.length ? `#${fav.tags.join(' #')}` : '#未分类';
    }
    const prose = document.querySelector('#drawer-content .prose');
    if (prose) prose.innerHTML = fav?.content_html || '<p>（请输入正文内容…）</p>';
    const read = qsa('a').find((a) => (a.textContent || '').includes('阅读原文'));
    if (read) {
      read.href = fav?.source_url || 'https://example.com';
      read.target = '_blank';
      read.rel = 'noopener noreferrer';
    }
    setDrawerEditable(false);
  }

  async function saveFromDrawer() {
    const title = document.querySelector('#drawer-content h1')?.textContent?.trim() || '未命名';
    const meta = document.querySelector('#drawer-content .flex.items-center.space-x-4');
    const spans = meta ? qsa('span', meta) : [];
    const author = spans[0]?.textContent?.replace(/^作者:\s*/, '').trim() || 'Unknown';
    const published_at = spans[2]?.textContent?.replace(/^发布日期:\s*/, '').trim() || new Date().toISOString().slice(0, 10);
    const tagsLine = spans[4]?.textContent || '';
    const tags = tagsLine
      .split('#')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    const content_html = document.querySelector('#drawer-content .prose')?.innerHTML || '<p></p>';
    const excerpt = document.querySelector('#drawer-content .prose')?.textContent?.trim().slice(0, 120) || '';
    const read = qsa('a').find((a) => (a.textContent || '').includes('阅读原文'));
    const source_url = read?.href || 'https://example.com';
    const category = state.currentCategory || '全部内容';

    if (!state.currentId) {
      const res = await api('/api/favorites', {
        method: 'POST',
        body: { category, title, author, published_at, tags, excerpt, content_html, source_url },
      });
      state.currentId = res.id;
      toast?.('新增收藏成功', 'success');
    } else {
      await api(`/api/favorites/${state.currentId}`, {
        method: 'PUT',
        body: { category, title, author, published_at, tags, excerpt, content_html, source_url },
      });
      toast?.('保存成功', 'success');
    }
    await refresh();
  }

  function wireCards(favs) {
    const cards = qsa('article.content-card');
    cards.forEach((card, idx) => {
      const fav = favs[idx] || favs[0];
      if (!fav) return;
      const title = card.querySelector('h3');
      if (title) title.textContent = fav.title;
      const date = card.querySelector('span.text-[10px].text-slate-500');
      if (date) date.textContent = fav.published_at;
      const checkbox = card.querySelector('input[type="checkbox"]');
      if (checkbox) {
        checkbox.checked = state.selected.has(fav.id);
        checkbox.addEventListener('click', (e) => {
          e.stopPropagation();
          if (checkbox.checked) state.selected.add(fav.id);
          else state.selected.delete(fav.id);
        });
      }
      card.addEventListener('click', () => {
        localStorage.setItem('stitch_last_fav_id', fav.id);
        openFavorite(fav);
      });
    });
  }

  // Drawer footer buttons
  const shareBtn = qsa('button').find((b) => (b.textContent || '').includes('分享'));
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const id = state.currentId || localStorage.getItem('stitch_last_fav_id');
      if (!id) return toast?.('未选择内容', 'error');
      const link = `${location.origin}${location.pathname}#fav=${id}`;
      await navigator.clipboard?.writeText(link).catch(() => {});
      await api('/api/analytics/events', { method: 'POST', body: { name: 'action', path: location.pathname, platform: 'Web', status: 'SUCCESS', meta: { action: 'share_favorite', id } } }).catch(() => {});
      toast?.('已复制分享链接', 'success');
    });
  }
  const editBtn = qsa('button').find((b) => (b.textContent || '').includes('编辑'));
  if (editBtn) {
    editBtn.addEventListener('click', async () => {
      state.editMode = !state.editMode;
      setDrawerEditable(state.editMode);
      if (!state.editMode) {
        try {
          await saveFromDrawer();
        } catch {
          toast?.('保存失败：请先登录', 'error');
        }
      } else {
        toast?.('已进入编辑模式（再次点击“编辑”将保存）', 'info');
      }
    });
  }

  // Header: search + add
  const search = document.querySelector('input[placeholder*="搜索收藏"]');
  if (search) {
    let timer = null;
    search.addEventListener('input', () => {
      state.query = search.value.trim();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refresh(), 200);
    });
  }
  const addBtn = qsa('button').find((b) => (b.textContent || '').includes('新增收藏'));
  if (addBtn) {
    addBtn.addEventListener('click', async () => {
      state.currentId = null;
      state.editMode = true;
      window.toggleDrawer?.(true);
      await openFavorite({ title: '（新收藏）', author: 'demo', published_at: new Date().toISOString().slice(0, 10), tags: [], content_html: '<p>（请输入正文内容…）</p>', source_url: 'https://example.com' });
      setDrawerEditable(true);
      toast?.('已打开新建收藏（点击“编辑”保存）', 'info');
    });
  }

  // Batch actions
  const selectAll = qsa('label').find((l) => (l.textContent || '').includes('全选'))?.querySelector('input[type="checkbox"]');
  if (selectAll) {
    selectAll.addEventListener('change', () => {
      if (selectAll.checked) state.favorites.forEach((f) => state.selected.add(f.id));
      else state.selected.clear();
      refresh(false);
    });
  }
  const bulkDelete = qsa('button').find((b) => (b.textContent || '').includes('批量删除'));
  if (bulkDelete) {
    bulkDelete.addEventListener('click', async () => {
      const ids = Array.from(state.selected);
      if (!ids.length) return toast?.('请先勾选要删除的内容', 'error');
      if (!confirm(`确认删除 ${ids.length} 条收藏？`)) return;
      try {
        const res = await api('/api/favorites/bulk-delete', { method: 'POST', body: { ids } });
        toast?.(`已删除 ${res.deleted} 条`, 'success');
        state.selected.clear();
        await refresh();
      } catch {
        toast?.('删除失败：请先登录', 'error');
      }
    });
  }
  const moveBtn = qsa('button').find((b) => (b.textContent || '').includes('移动分类'));
  const categorySel = qsa('select').find((s) => qsa('option', s).some((o) => (o.textContent || '').includes('全部内容')));
  if (moveBtn && categorySel) {
    moveBtn.addEventListener('click', async () => {
      const ids = Array.from(state.selected);
      if (!ids.length) return toast?.('请先勾选要移动的内容', 'error');
      const to = categorySel.value || '全部内容';
      try {
        for (const id of ids) {
          const fav = await api(`/api/favorites/${id}`).then((r) => r.favorite);
          await api(`/api/favorites/${id}`, {
            method: 'PUT',
            body: {
              category: to,
              title: fav.title,
              author: fav.author,
              published_at: fav.published_at,
              tags: fav.tags || [],
              excerpt: fav.excerpt,
              content_html: fav.content_html,
              source_url: fav.source_url,
            },
          });
        }
        toast?.('已移动分类', 'success');
        await refresh();
      } catch {
        toast?.('移动失败', 'error');
      }
    });
  }

  if (categorySel) {
    categorySel.addEventListener('change', () => {
      state.currentCategory = categorySel.value;
      refresh();
    });
  }

  // header actions
  const backHome = qsa('button').find((b) => (b.textContent || '').includes('返回') || (b.textContent || '').includes('首页'));
  if (backHome) backHome.addEventListener('click', () => navigate('factory'));

  async function refresh(fetch = true) {
    const favs = fetch ? await loadFavorites() : state.favorites;
    wireCards(favs);
  }

  refresh();
})();

