(function () {
  const { toast } = window.Stitch || {};
  if (!toast) return;

  // Demonstrate placeholder states are interactive: clicking a card copies its section id
  Array.from(document.querySelectorAll('.status-card')).forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.id || 'status';
      navigator.clipboard?.writeText(id).catch(() => {});
      toast(`已复制状态段落标识：${id}`, 'success');
    });
  });
})();

