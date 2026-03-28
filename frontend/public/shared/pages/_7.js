(function () {
  const { api, toast } = window.Stitch || {};
  if (!api) return;

  function qsa(sel, root = document) {
    return Array.from(root.querySelectorAll(sel));
  }
  function qs(sel, root = document) {
    return root.querySelector(sel);
  }

  const state = {
    step: 1,
    campaignId: localStorage.getItem('stitch_last_campaign_id') || null,
  };

  function snapshotForm() {
    const inputs = qsa('input, select, textarea');
    const snapshot = {};
    inputs.forEach((el, idx) => {
      const key = el.name || el.id || el.getAttribute('placeholder') || `field_${idx}`;
      snapshot[key] = el.type === 'checkbox' ? el.checked : el.value;
    });
    return snapshot;
  }

  function applySnapshot(snapshot) {
    const inputs = qsa('input, select, textarea');
    inputs.forEach((el, idx) => {
      const key = el.name || el.id || el.getAttribute('placeholder') || `field_${idx}`;
      if (!(key in snapshot)) return;
      if (el.type === 'checkbox') el.checked = !!snapshot[key];
      else el.value = snapshot[key];
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  function setStep(step) {
    state.step = step;
    // content
    for (const n of [1, 2, 3]) {
      const content = document.getElementById(`step-content-${n}`);
      if (content) content.classList.toggle('hidden', n !== step);
      const nav = document.getElementById(`step-nav-${n}`);
      if (nav) {
        nav.classList.toggle('active', n === step);
        nav.classList.toggle('completed', n < step);
        const icon = nav.querySelector('.step-icon');
        const text = nav.querySelector('span');
        if (icon && text) {
          if (n === step) {
            icon.classList.add('border-primary');
            text.classList.remove('text-gray-500');
          } else if (n < step) {
            text.classList.remove('text-gray-500');
          } else {
            text.classList.add('text-gray-500');
          }
        }
      }
    }

    // prev/next buttons
    const prev = document.getElementById('prev-btn');
    const next = document.getElementById('next-btn');
    const publish = qsa('button').find((b) => (b.textContent || '').includes('确认发布'));
    if (prev) prev.classList.toggle('invisible', step === 1);
    if (next) next.classList.toggle('hidden', step === 3);
    if (publish) publish.classList.toggle('hidden', step !== 3);
  }

  async function saveDraft() {
    const snap = snapshotForm();
    const name = snap['请输入活动名称（如：双十一年度大促）'] || snap['活动名称'] || snap['field_0'] || '未命名活动';
    const status = 'DRAFT';
    if (!state.campaignId) {
      const res = await api('/api/campaigns', { method: 'POST', body: { name, status, config: snap } });
      state.campaignId = res.id;
      localStorage.setItem('stitch_last_campaign_id', res.id);
    } else {
      await api(`/api/campaigns/${state.campaignId}`, { method: 'PUT', body: { name, status, config: snap } });
    }
    return { id: state.campaignId, snapshot: snap };
  }

  function updateSummary() {
    const snap = snapshotForm();
    const box = document.getElementById('step-content-3');
    if (!box) return;
    const spans = qsa('span.text-gray-200', box);
    const name = snap['请输入活动名称（如：双十一年度大促）'] || '--';
    const start = snap['field_3'] || snap['field_4'] || '--';
    const sliderVal = document.getElementById('slider-val')?.textContent || '30%';
    if (spans[0]) spans[0].textContent = name || '--';
    if (spans[1]) spans[1].textContent = start || '--';
    if (spans[2]) spans[2].textContent = sliderVal;
  }

  // Step nav click
  qsa('.step-item').forEach((it) => {
    it.addEventListener('click', () => {
      const id = it.id || '';
      const m = id.match(/step-nav-(\d+)/);
      if (m) setStep(Number(m[1]));
    });
  });

  // Slider label
  const slider = document.getElementById('probability-slider');
  const sliderVal = document.getElementById('slider-val');
  if (slider && sliderVal) {
    const update = () => {
      sliderVal.textContent = `${slider.value}%`;
      updateSummary();
    };
    slider.addEventListener('input', update);
    update();
  }

  // Reward list add/remove
  const addRewardBtn = qsa('button').find((b) => (b.textContent || '').includes('+ 添加奖品项'));
  if (addRewardBtn) {
    addRewardBtn.addEventListener('click', () => {
      const list = qsa('[data-purpose="reward-list"]')[0];
      if (!list) return;
      const name = prompt('奖品名称', '无门槛优惠券 10元');
      if (!name) return;
      const stock = prompt('库存', '500') || '500';
      const prob = prompt('概率(%)', '15') || '15';
      const item = document.createElement('div');
      item.className = 'p-4 bg-dark/50 border border-border rounded-custom flex items-center justify-between';
      item.innerHTML = `
        <div class="flex items-center space-x-3">
          <div class="w-10 h-10 bg-primary/20 flex items-center justify-center rounded text-primary">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"></path></svg>
          </div>
          <div>
            <p class="text-sm font-bold">${name}</p>
            <p class="text-xs text-gray-500">库存: ${stock} / 概率: ${prob}%</p>
          </div>
        </div>
        <button class="text-red-400 hover:text-red-300 text-xs" type="button">移除</button>
      `;
      const remove = item.querySelector('button');
      remove.addEventListener('click', () => item.remove());
      addRewardBtn.parentElement.insertBefore(item, addRewardBtn);
    });
  }

  // Prev/Next + Save/Publish
  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const saveBtn = qsa('button').find((b) => (b.textContent || '').includes('保存草稿'));
  const publishBtn = qsa('button').find((b) => (b.textContent || '').includes('确认发布'));
  const exportBtn = qsa('button').find((b) => (b.textContent || '').includes('导出方案'));

  if (prevBtn) prevBtn.addEventListener('click', () => setStep(Math.max(1, state.step - 1)));
  if (nextBtn) {
    nextBtn.addEventListener('click', async () => {
      if (state.step === 1) updateSummary();
      if (state.step === 2) updateSummary();
      setStep(Math.min(3, state.step + 1));
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      try {
        await saveDraft();
        toast('已保存草稿', 'success');
      } catch {
        toast('保存失败：请先登录', 'error');
      }
    });
  }

  if (publishBtn) {
    publishBtn.addEventListener('click', async () => {
      try {
        const { id } = await saveDraft();
        await api(`/api/campaigns/${id}/publish`, { method: 'POST' });
        toast('已提交发布，进入审核流程', 'success');
      } catch {
        toast('发布失败：请先登录', 'error');
      }
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const id = state.campaignId || localStorage.getItem('stitch_last_campaign_id');
      if (!id) return toast('请先保存草稿再导出', 'error');
      const a = document.createElement('a');
      a.href = `/api/campaigns/${id}/export.json`;
      a.download = `${id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('已导出活动方案 JSON', 'success');
    });
  }

  // Load last campaign draft into form (if exists)
  async function loadLast() {
    const id = state.campaignId;
    if (!id) return;
    try {
      const res = await api(`/api/campaigns/${id}`);
      applySnapshot(res.campaign.config || {});
      toast('已加载上次草稿', 'success');
    } catch {
      // ignore
    }
  }

  // Observe inputs to update summary
  qsa('input, select, textarea').forEach((el) => {
    el.addEventListener('input', () => updateSummary());
    el.addEventListener('change', () => updateSummary());
  });

  setStep(1);
  loadLast();
})();

