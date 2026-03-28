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
    products: [],
    currentId: null,
  };

  async function loadProducts() {
    try {
      const sp = new URLSearchParams();
      if (state.q) sp.set('q', state.q);
      const res = await api(`/api/products?${sp.toString()}`);
      state.products = res.products || [];
      return state.products;
    } catch {
      toast?.('无法加载商品数据：请先登录', 'error');
      return [];
    }
  }

  async function loadStats() {
    try {
      const s = await api('/api/products/stats');
      const cards = qsa('[data-purpose="stats-overview"] > div');
      if (cards[0]) setText(cards[0].querySelector('p.text-3xl'), s.onSale.toLocaleString());
      if (cards[1]) setText(cards[1].querySelector('p.text-3xl'), String(s.lowStock));
      if (cards[2]) setText(cards[2].querySelector('p.text-3xl'), String(s.pendingReview));
      if (cards[3]) setText(cards[3].querySelector('p.text-3xl'), `¥ ${s.todaySalesAmount.toLocaleString()}`);
    } catch {
      // ignore
    }
  }

  function wireSearch() {
    const input = document.querySelector('input[placeholder*="搜索商品"]');
    if (!input) return;
    let timer = null;
    input.addEventListener('input', () => {
      state.q = input.value.trim();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refresh(), 250);
    });
  }

  function wireAddMore() {
    const add = qsa('div').find((d) => (d.textContent || '').includes('添加更多商品'));
    if (add) add.addEventListener('click', () => createProduct());
  }

  function fillModal(product) {
    if (!product) return;
    state.currentId = product.id;
    // header id badge
    const badge = qsa('#modal-product-1 span').find((s) => (s.textContent || '').includes('ID:'));
    if (badge) badge.textContent = `ID: ${product.id.toUpperCase()}`;
    const h1 = document.querySelector('#modal-product-1 h1');
    if (h1) h1.textContent = product.name;
    const cat = qsa('#modal-product-1 span').find((s) => (s.textContent || '').includes('分类：'));
    if (cat) cat.textContent = `分类：${product.category}`;
    const brand = qsa('#modal-product-1 div').find((d) => (d.textContent || '').includes('商品品牌'));
    if (brand) {
      const span = brand.querySelector('span.text-white');
      if (span) span.textContent = product.brand;
    }
    const priceRow = qsa('#modal-product-1 div').find((d) => (d.textContent || '').includes('商品售价'));
    if (priceRow) {
      const span = priceRow.querySelector('span.text-white');
      if (span) span.textContent = `¥ ${Number(product.price).toFixed(2)}`;
    }
    const listRow = qsa('#modal-product-1 div').find((d) => (d.textContent || '').includes('划线价'));
    if (listRow) {
      const span = listRow.querySelector('span.text-slate-500');
      if (span) span.textContent = `¥ ${Number(product.list_price).toFixed(2)}`;
    }
    const stockRow = qsa('#modal-product-1 div').find((d) => (d.textContent || '').includes('库存状态'));
    if (stockRow) {
      const span = stockRow.querySelector('span');
      if (span) span.textContent = `充裕 (${product.stock} 件)`;
    }
    const quote = qsa('#modal-product-1 p').find((p) => (p.textContent || '').includes('重新定义你的智能生活') || (p.className || '').includes('italic'));
    if (quote) quote.textContent = product.description ? `"${product.description}"` : quote.textContent;

    // Images: main + thumbnails (wire switching)
    const overlay = document.getElementById('modal-product-1');
    const mainImg = overlay?.querySelector('img[alt="主图"]');
    const thumbs = overlay ? qsa('img', overlay).filter((img) => img !== mainImg).slice(0, 4) : [];
    const urls = Array.isArray(product.image_urls) ? product.image_urls : [];
    if (mainImg && urls[0]) mainImg.src = urls[0];
    thumbs.forEach((img, i) => {
      if (urls[i + 1]) img.src = urls[i + 1];
      img.onclick = (e) => {
        e.preventDefault();
        if (mainImg) mainImg.src = img.src;
        thumbs.forEach((t) => t.classList.remove('border-primary/50'));
        img.classList.add('border-primary/50');
      };
    });

    // specs
    const specWrap = qsa('#modal-product-1 [data-purpose="product-specifications"]')[0];
    if (specWrap) {
      const specRows = qsa('div.flex.justify-between', specWrap);
      const entries = Object.entries(product.specs || {});
      for (let i = 0; i < Math.min(specRows.length, entries.length); i++) {
        const [k, v] = entries[i];
        const left = specRows[i].querySelector('span.text-slate-500');
        const right = specRows[i].querySelector('span.text-slate-200');
        if (left) left.textContent = k;
        if (right) right.textContent = String(v);
      }
    }
  }

  function wireEditButton() {
    const edit = qsa('button').find((b) => (b.textContent || '').includes('编辑商品'));
    if (!edit) return;
    edit.addEventListener('click', async () => {
      const p = state.products.find((x) => x.id === state.currentId) || state.products[0];
      if (!p) return toast?.('无商品可编辑', 'error');
      const newName = prompt('商品名称', p.name) || p.name;
      const newPrice = Number(prompt('商品售价', String(p.price)) || p.price);
      const newStock = Number(prompt('库存', String(p.stock)) || p.stock);
      const images = (() => {
        const cur = state.products.find((x) => x.id === p.id);
        const list = Array.isArray(cur?.image_urls) ? cur.image_urls.slice(0) : [];
        return list;
      })();
      const editImages = confirm('是否同时编辑图片URL列表？（确定=编辑 / 取消=跳过）');
      let newImages = images;
      if (editImages) {
        const raw = prompt('图片URL列表（用逗号分隔，最多12条）', images.join(','));
        if (raw !== null) {
          newImages = raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 12);
        }
      }
      try {
        await api(`/api/products/${p.id}`, {
          method: 'PUT',
          body: {
            name: newName,
            category: p.category,
            price: Number(newPrice),
            list_price: Number(p.list_price),
            stock: Number(newStock),
            brand: p.brand,
            description: p.description,
            specs: p.specs || {},
            image_urls: newImages,
          },
        });
        toast?.('已保存商品信息', 'success');
        await refresh();
        const updated = await api(`/api/products/${p.id}`).then((r) => r.product);
        fillModal(updated);
      } catch {
        toast?.('保存失败：请先登录', 'error');
      }
    });
  }

  async function createProduct() {
    try {
      // choose merchant
      const merchants = await api('/api/merchants?page=1&pageSize=50').then((r) => r.merchants || []);
      const merchant = merchants[0];
      if (!merchant) return toast?.('请先创建商家', 'error');
      const name = prompt('商品名称', '新商品')?.trim();
      if (!name) return;
      const category = prompt('分类', '智能数码')?.trim() || '智能数码';
      const price = Number(prompt('售价', '199') || 199);
      const list_price = Number(prompt('划线价', '299') || 299);
      const stock = Number(prompt('库存', '100') || 100);
      const brand = prompt('品牌', 'BrandX')?.trim() || 'BrandX';
      const description = prompt('一句话描述', '新品上架')?.trim() || '';
      const raw = prompt('图片URL（可选，逗号分隔）', '');
      const image_urls = raw
        ? raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 12)
        : [];
      const res = await api('/api/products', {
        method: 'POST',
        body: { merchant_id: merchant.id, name, category, price, list_price, stock, brand, description, specs: {}, image_urls },
      });
      toast?.('已新增商品', 'success');
      await refresh();
      const p = await api(`/api/products/${res.id}`).then((r) => r.product);
      fillModal(p);
      window.openModal?.('modal-product-1');
    } catch {
      toast?.('新增失败：请先登录', 'error');
    }
  }

  function wireNewButton() {
    const btn = qsa('button').find((b) => (b.textContent || '').includes('新增商品'));
    if (btn) btn.addEventListener('click', () => createProduct());
  }

  function wireCards() {
    const grid = qsa('[data-purpose="product-list-grid"]')[0];
    if (!grid) return;
    const cards = qsa(':scope > div', grid).filter((d) => d.className.includes('bg-dark-800') && d.querySelector('h3'));
    cards.forEach((card, idx) => {
      const p = state.products[idx];
      if (!p) return;
      // fill basic card fields
      const h3 = card.querySelector('h3');
      if (h3) h3.textContent = p.name;
      const priceSpan = qsa('span', card).find((s) => (s.textContent || '').includes('¥'));
      if (priceSpan) priceSpan.textContent = `¥ ${Number(p.price).toLocaleString()}`;
      const desc = card.querySelector('p');
      if (desc) desc.textContent = p.description || desc.textContent;
      // status badge based on stock
      const badge = qsa('span', card).find((s) => (s.className || '').includes('absolute') && (s.textContent || '').trim().length > 0);
      if (badge) {
        if (p.stock <= 20) {
          badge.textContent = '库存紧张';
          badge.className =
            'absolute top-2 right-2 bg-orange-500/20 text-orange-400 text-xs px-2 py-1 rounded border border-orange-500/50';
        } else {
          badge.textContent = '在售';
          badge.className =
            'absolute top-2 right-2 bg-emerald-500/20 text-emerald-400 text-xs px-2 py-1 rounded border border-emerald-500/50';
        }
      }
      card.onclick = () => {
        fillModal(p);
        window.openModal?.('modal-product-1');
      };
    });
  }

  // route hooks
  const merchantNav = qsa('button').find((b) => (b.textContent || '').includes('商家'));
  if (merchantNav) merchantNav.addEventListener('click', () => navigate('merchants'));

  wireSearch();
  wireAddMore();
  wireNewButton();
  wireEditButton();

  async function refresh() {
    await loadStats();
    await loadProducts();
    wireCards();
  }

  refresh();
})();

