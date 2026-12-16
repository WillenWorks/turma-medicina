// Fluxo "Como funciona": um passo por vez, com botões, abas e setas do teclado.
// Sem JavaScript, os quatro passos aparecem um embaixo do outro.
(function () {
  var flow = document.querySelector('[data-flow]');
  if (!flow) return;
  var tabs = Array.prototype.slice.call(flow.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(flow.querySelectorAll('[role="tabpanel"]'));
  var prev = flow.querySelector('[data-prev]');
  var next = flow.querySelector('[data-next]');
  var start = flow.querySelector('[data-start]');
  var bar = flow.querySelector('.flow-bar i');
  var atual = 0;

  function mostrar(i, foco) {
    atual = Math.max(0, Math.min(i, panels.length - 1));
    tabs.forEach(function (t, k) {
      var sel = k === atual;
      t.setAttribute('aria-selected', sel ? 'true' : 'false');
      t.tabIndex = sel ? 0 : -1;
      t.classList.toggle('feito', k < atual);
    });
    panels.forEach(function (p, k) { p.classList.toggle('ativo', k === atual); });
    prev.disabled = atual === 0;
    var ultimo = atual === panels.length - 1;
    next.hidden = ultimo;
    start.hidden = !ultimo;
    bar.style.width = ((atual + 1) / panels.length * 100) + '%';
    if (foco) tabs[atual].focus();
  }

  tabs.forEach(function (t, k) {
    t.addEventListener('click', function () { mostrar(k); });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); mostrar((atual + 1) % tabs.length, true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar((atual - 1 + tabs.length) % tabs.length, true); }
    });
  });
  prev.addEventListener('click', function () { mostrar(atual - 1); });
  next.addEventListener('click', function () { mostrar(atual + 1); });

  flow.classList.add('js-flow');
  mostrar(0);
})();
