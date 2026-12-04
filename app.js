'use strict';
// Site do casamento — layout novo. Formulários, janelas, carrossel e contagem seguem a lógica do site anterior.
const config = window.WEDDING_CONFIG || {};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Entrada do topo: depois da abertura animada (ou logo, se ela não existir) ----------
(() => {
  const root = document.documentElement;
  const start = () => root.classList.add('intro-done');
  if (!document.getElementById('welcome')) { requestAnimationFrame(start); return; }
  document.addEventListener('welcome:done', start, { once: true });
  setTimeout(start, 16000); // segurança: nunca deixa o topo escondido
})();

// ---------- Menu ----------
(() => {
  const nav = document.querySelector('[data-nav]');
  if (!nav) return;
  const toggle = nav.querySelector('.nav-toggle');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 40);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.querySelectorAll('.nav-menu a, .nav-menu button').forEach(el => el.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); } });
  matchMedia('(min-width: 761px)').addEventListener('change', e => { if (e.matches) setOpen(false); });
})();

// ---------- Janelas ----------
let opener = null;
document.querySelectorAll('[data-modal]').forEach(button => button.addEventListener('click', () => {
  opener = button;
  document.getElementById(button.dataset.modal).showModal();
  document.body.style.overflow = 'hidden';
}));
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    const r = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => { document.body.style.overflow = ''; opener?.focus(); });
});

// ---------- Formulários (só confirmam com resposta JSON ok:true) ----------
const guestFields = document.getElementById('guest-fields');
const addGuest = document.querySelector('.add-guest');
const MAX_GUESTS = 6; // limite de convidados por confirmação
function updateAddGuest() {
  const inputs = [...guestFields.querySelectorAll('input')];
  addGuest.hidden = inputs.length >= MAX_GUESTS || !inputs.every(i => i.value.trim());
}
guestFields.addEventListener('input', updateAddGuest);
addGuest.addEventListener('click', () => {
  const n = guestFields.children.length + 1;
  if (n > MAX_GUESTS) { addGuest.hidden = true; return; }
  const label = document.createElement('label');
  label.textContent = `Nome completo do convidado ${n} (opcional)`;
  const input = document.createElement('input');
  input.name = `guest${n}`; input.maxLength = 150; input.placeholder = 'Nome e sobrenome';
  label.append(input); guestFields.append(label); input.focus(); updateAddGuest();
});
function safeURL(value) { try { const u = new URL(value, location.href); return u.protocol === 'https:' ? u.href : null; } catch { return null; } }
// QR Code: aceita arquivo do próprio site (ex.: assets/pix-qr.svg) ou endereço https
function localOrHttps(value) { try { const u = new URL(value, location.href); return (u.origin === location.origin || u.protocol === 'https:') ? u.href : null; } catch { return null; } }
if (config.pixQrImage && localOrHttps(config.pixQrImage)) {
  const img = new Image(); img.src = localOrHttps(config.pixQrImage); img.alt = 'QR Code para presentear os noivos via Pix'; img.className = 'pix-qr';
  document.querySelector('.qr-placeholder').replaceWith(img);
}
// Pix copia e cola: código visível embaixo do QR e botão de copiar
if (config.pixCopyPaste) {
  const box = document.createElement('div'); box.className = 'pix-code';
  const label = document.createElement('p'); label.className = 'pix-code-label'; label.textContent = 'Pix copia e cola';
  const code = document.createElement('p'); code.className = 'pix-code-text'; code.textContent = config.pixCopyPaste;
  const button = document.createElement('button'); button.type = 'button'; button.className = 'primary pix-copy';
  const original = 'Copiar código Pix'; button.textContent = original;
  let reset;
  async function copy() {
    let ok = false;
    try { await navigator.clipboard.writeText(config.pixCopyPaste); ok = true; } catch {
      const t = document.createElement('textarea'); t.value = config.pixCopyPaste; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.append(t); t.select(); try { ok = document.execCommand('copy'); } catch {} t.remove();
    }
    button.textContent = ok ? 'Código copiado!' : 'Selecione o código acima e copie';
    button.classList.toggle('is-done', ok);
    clearTimeout(reset); reset = setTimeout(() => { button.textContent = original; button.classList.remove('is-done'); }, 3000);
  }
  button.addEventListener('click', copy);
  code.addEventListener('click', () => { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); });
  box.append(label, code, button);
  document.querySelector('.pix').after(box);
}
if (config.creditCardUrl && safeURL(config.creditCardUrl)) {
  const button = document.querySelector('.credit button'); button.disabled = false;
  button.addEventListener('click', () => window.open(safeURL(config.creditCardUrl), '_blank', 'noopener'));
  document.querySelector('.credit small').textContent = 'Você será direcionado à página de pagamento.';
}
for (const [id, type] of [['rsvp-form', 'rsvp'], ['message-form', 'message']]) {
  const form = document.getElementById(id), status = form.querySelector('.form-status'), button = form.querySelector('.submit');
  if (config.sheetsEndpoint && safeURL(config.sheetsEndpoint)) { button.disabled = false; status.textContent = ''; }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!config.sheetsEndpoint) return;
    const data = Object.fromEntries(new FormData(form));
    const payload = type === 'rsvp'
      ? { type, names: [...guestFields.querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean).slice(0, MAX_GUESTS), phone: data.phone.trim() }
      : { type, name: data.name.trim(), message: data.message.trim() };
    if (type === 'rsvp' && !/^\+?[\d\s().-]{10,22}$/.test(payload.phone)) { status.textContent = 'Confira o telefone e inclua o DDD.'; return; }
    if (type === 'message' && (!payload.name || !payload.message)) { status.textContent = 'Preencha seu nome e a mensagem.'; return; }
    button.disabled = true; status.textContent = 'Enviando...';
    try {
      const response = await fetch(config.sheetsEndpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.ok !== true) throw Error();
      status.textContent = type === 'rsvp' ? 'Presença confirmada! Esperamos você no nosso grande dia.' : 'Mensagem enviada! Obrigado pelo carinho.';
      form.reset();
    } catch { status.textContent = 'Não foi possível confirmar o envio. Tente novamente em instantes.'; }
    finally { button.disabled = false; }
  });
}

// ---------- Revelação ao rolar ----------
(() => {
  const targets = document.querySelectorAll('[data-reveal]');
  const showAll = () => targets.forEach(t => t.classList.add('is-in'));
  if (reducedMotion.matches || !('IntersectionObserver' in window)) { showAll(); return; }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }
  }, { threshold: .1, rootMargin: '0px 0px -4% 0px' });
  targets.forEach(t => observer.observe(t));
  // No fim da página, mostra o que ainda faltar (a ilustração final fica colada no rodapé).
  const atEnd = () => { if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) targets.forEach(t => { if (!t.classList.contains('is-in')) { t.classList.add('is-in'); observer.unobserve(t); } }); };
  window.addEventListener('scroll', atEnd, { passive: true });
  reducedMotion.addEventListener('change', e => { if (e.matches) { observer.disconnect(); showAll(); } });
})();

// ---------- Nossa história: setas, bolinhas, arraste; troca a cada 10 s; interação reinicia o tempo ----------
(() => {
  const root = document.querySelector('.story-carousel');
  if (!root) return;
  const viewport = root.querySelector('.story-window'), track = root.querySelector('.story-track');
  const slides = [...root.querySelectorAll('.story-slide')], dots = [...root.querySelectorAll('[data-slide]')];
  let index = 0, timer, visible = false, drag = null;
  function schedule() { clearTimeout(timer); if (visible && !document.hidden && !drag && !reducedMotion.matches) timer = setTimeout(() => show(index + 1), 10000); }
  function position() { track.style.transform = `translateX(-${index * 100}%)`; }
  // A janela acompanha a altura do trecho ativo, para não sobrar espaço vazio nos trechos curtos.
  function fit() { viewport.style.height = slides[index].offsetHeight + 'px'; }
  window.addEventListener('resize', fit);
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(track);
  document.fonts?.ready.then(fit);
  function show(next, manual = false) {
    index = (next + slides.length) % slides.length;
    position(); fit();
    slides.forEach((s, i) => { s.inert = i !== index; s.classList.toggle('is-active', i === index); });
    dots.forEach((d, i) => d.setAttribute('aria-current', String(i === index)));
    if (manual) root.querySelector('.story-status').textContent = `Trecho ${index + 1} de ${slides.length}`;
    schedule();
  }
  root.querySelector('.story-prev').addEventListener('click', () => show(index - 1, true));
  root.querySelector('.story-next').addEventListener('click', () => show(index + 1, true));
  dots.forEach((d, i) => d.addEventListener('click', () => show(i, true)));
  root.addEventListener('keydown', e => { schedule(); if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(index + (e.key === 'ArrowRight' ? 1 : -1), true); } });
  root.addEventListener('pointermove', schedule);
  root.addEventListener('focusin', schedule);
  viewport.addEventListener('dragstart', e => e.preventDefault());
  viewport.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, horizontal: false };
    clearTimeout(timer); viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    drag.dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
    if (!drag.horizontal && Math.abs(drag.dx) > 8 && Math.abs(drag.dx) > Math.abs(dy)) { drag.horizontal = true; root.classList.add('is-dragging'); }
    if (drag.horizontal) {
      const dx = (index === 0 && drag.dx > 0 || index === slides.length - 1 && drag.dx < 0) ? drag.dx * .3 : drag.dx;
      track.style.transform = `translateX(calc(-${index * 100}% + ${dx}px))`;
    }
  });
  function finish(e, cancel = false) {
    if (!drag || drag.id !== e.pointerId) return;
    const prev = drag; drag = null; root.classList.remove('is-dragging');
    if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
    if (!cancel && prev.horizontal && Math.abs(prev.dx) > Math.min(70, viewport.clientWidth * .15)) show(index + (prev.dx < 0 ? 1 : -1), true);
    else { position(); schedule(); }
  }
  viewport.addEventListener('pointerup', e => finish(e));
  viewport.addEventListener('pointercancel', e => finish(e, true));
  viewport.addEventListener('lostpointercapture', e => finish(e, true));
  document.addEventListener('visibilitychange', schedule);
  reducedMotion.addEventListener('change', schedule);
  fit();
  if ('IntersectionObserver' in window) new IntersectionObserver(entries => { visible = entries[0].isIntersecting; schedule(); }, { threshold: .25 }).observe(root);
  else { visible = true; schedule(); }
})();

// ---------- Contagem regressiva (fuso explícito: 07/11/2027, 12h30, São Paulo) ----------
(() => {
  const root = document.querySelector('.countdown');
  if (!root) return;
  const target = Date.parse('2027-11-07T12:30:00-03:00');
  const fields = Object.fromEntries([...root.querySelectorAll('[data-countdown]')].map(el => [el.dataset.countdown, el]));
  let timer;
  function update() {
    const remaining = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const values = { days: Math.floor(remaining / 86400), hours: Math.floor(remaining / 3600) % 24, minutes: Math.floor(remaining / 60) % 60, seconds: remaining % 60 };
    for (const [key, value] of Object.entries(values)) fields[key].textContent = String(value).padStart(2, '0');
    if (remaining === 0) { root.querySelector('.countdown-finished').hidden = false; clearInterval(timer); }
  }
  update();
  if (Date.now() < target) timer = setInterval(update, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
})();
