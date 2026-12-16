// Modo claro/escuro da página do MemoryMed.
// Sem escolha salva, segue o sistema (prefers-color-scheme). O botão grava a escolha.
(function () {
  var raiz = document.documentElement;
  var CHAVE = 'tema';
  var sistemaEscuro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function salvo() {
    try {
      var v = localStorage.getItem(CHAVE);
      return v === 'light' || v === 'dark' ? v : null;
    } catch (e) {
      return null;
    }
  }

  function efetivo() {
    var t = raiz.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return sistemaEscuro && sistemaEscuro.matches ? 'dark' : 'light';
  }

  function atualizarIcones(tema) {
    var links = document.querySelectorAll('link[data-icone]');
    for (var i = 0; i < links.length; i++) {
      var l = links[i];
      if (!l.dataset.mediaOriginal) l.dataset.mediaOriginal = l.getAttribute('media') || '';
      if (!tema) {
        if (l.dataset.mediaOriginal) l.setAttribute('media', l.dataset.mediaOriginal);
        else l.removeAttribute('media');
        continue;
      }
      // Escolha explícita: só o ícone do tema escolhido vale.
      l.setAttribute('media', l.getAttribute('data-icone') === (tema === 'dark' ? 'escuro' : 'claro') ? 'all' : 'not all');
    }
  }

  function atualizarBotao() {
    var botao = document.querySelector('[data-tema]');
    if (!botao) return;
    var escuro = efetivo() === 'dark';
    botao.setAttribute('aria-label', escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro');
    botao.setAttribute('aria-pressed', escuro ? 'true' : 'false');
  }

  function aplicar(tema) {
    if (tema) raiz.setAttribute('data-theme', tema);
    else raiz.removeAttribute('data-theme');
    atualizarIcones(tema);
    atualizarBotao();
  }

  // Aplica cedo (o script está no <head>) para não piscar.
  var inicial = salvo();
  if (inicial) raiz.setAttribute('data-theme', inicial);

  function ligar() {
    atualizarIcones(inicial);
    atualizarBotao();
    var botao = document.querySelector('[data-tema]');
    if (botao) {
      botao.addEventListener('click', function () {
        var novo = efetivo() === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem(CHAVE, novo); } catch (e) { /* modo privado */ }
        aplicar(novo);
      });
    }
    if (sistemaEscuro) {
      var mudou = function () { if (!salvo()) atualizarBotao(); };
      if (sistemaEscuro.addEventListener) sistemaEscuro.addEventListener('change', mudou);
      else if (sistemaEscuro.addListener) sistemaEscuro.addListener(mudou);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar);
  else ligar();
})();
