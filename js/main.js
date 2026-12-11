/* ==========================================================
   TIKADO — interactions, parallaxe et scènes 3D
   Aucune dépendance. Tout est piloté par une seule boucle rAF.
   ========================================================== */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const CATALOG = window.TIKADO_CATALOG || [];
  const byId = Object.fromEntries(CATALOG.map(p => [p.id, p]));
  const CATS = {
    robes:     { label: 'Robes',           text: 'Du cocktail à la soirée, des coupes qui te mettent en valeur.', cover: 'robes-46' },
    sacs:      { label: 'Sacs',            text: 'Les détails qui font toute la différence.',                      cover: 'sacs-18' },
    ensembles: { label: 'Ensembles & bas', text: 'Combinaisons, jupes et ensembles prêts à sortir.',               cover: 'ensembles-03' },
    tops:      { label: 'Tops',            text: 'Les hauts qui changent une tenue.',                              cover: 'tops-09' },
    homme:     { label: 'Homme',           text: 'T-shirts et polos faciles à porter.',                            cover: 'homme-08' },
    lingerie:  { label: 'Lingerie',        text: 'Dentelle délicate, petits prix.',                                cover: 'lingerie-04' },
  };
  const img = id => `assets/products/${id}.webp`;
  const thumb = id => `assets/products/thumb/${id}.webp`;
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- stockage local (peut être indisponible) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignoré */ } },
  };

  /* ---------- notification ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  /* ==========================================================
     Inclinaison 3D au survol
     ========================================================== */
  function bindTilt(el) {
    if (!canHover || reduced) return;
    const max = +(el.dataset.tiltMax || 9);
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.classList.add('tilting');
      el.style.setProperty('--ry', ((x - .5) * 2 * max).toFixed(2) + 'deg');
      el.style.setProperty('--rx', ((.5 - y) * 2 * max).toFixed(2) + 'deg');
      el.style.setProperty('--gx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
      el.style.setProperty('--px', ((x - .5) * 2).toFixed(3));
      el.style.setProperty('--py2', ((y - .5) * 2).toFixed(3));
    });
    el.addEventListener('pointerleave', () => {
      el.classList.remove('tilting');
      ['--rx', '--ry', '--px', '--py2'].forEach(p => el.style.removeProperty(p));
    });
  }
  $$('[data-tilt]').forEach(bindTilt);

  /* ==========================================================
     Sélection (favoris)
     ========================================================== */
  let selection = store.get('tikado:selection', []).filter(id => byId[id]);
  const cartCount = $('#cartCount'), basket = $('#openDrawer');
  const drawer = $('#drawer'), drawerList = $('#drawerList');

  function syncSelection(bump) {
    store.set('tikado:selection', selection);
    cartCount.textContent = selection.length;
    if (bump) { basket.classList.remove('bump'); void basket.offsetWidth; basket.classList.add('bump'); }
    $$('.p-add').forEach(b => {
      const on = selection.includes(b.dataset.id);
      b.classList.toggle('on', on);
      b.textContent = on ? '−' : '+';
      b.setAttribute('aria-pressed', on);
    });
    renderDrawer();
    if (quickId) updateQuickBtn();
  }
  function toggleSel(id) {
    const p = byId[id]; if (!p) return;
    if (selection.includes(id)) { selection = selection.filter(x => x !== id); toast(`${p.name} retiré de ta sélection`); }
    else { selection.push(id); toast(`${p.name} ajouté à ta sélection`); }
    syncSelection(true);
  }
  function renderDrawer() {
    if (!selection.length) {
      drawerList.innerHTML = '<div class="d-empty"><p>Ta sélection est vide.<br>Ajoute tes coups de cœur avec le bouton +.</p></div>';
    } else {
      drawerList.innerHTML = selection.map(id => {
        const p = byId[id];
        return `<div class="d-item"><img src="${thumb(id)}" alt="" loading="lazy"><div><small>${CATS[p.cat].label}</small><b>${esc(p.name)}</b></div><button type="button" data-remove="${id}" aria-label="Retirer ${esc(p.name)}">×</button></div>`;
      }).join('');
    }
    $('#copySel').disabled = !selection.length;
    $('#clearSel').hidden = !selection.length;
  }
  basket.addEventListener('click', () => { renderDrawer(); drawer.showModal(); });
  drawerList.addEventListener('click', e => { const b = e.target.closest('[data-remove]'); if (b) toggleSel(b.dataset.remove); });
  $('#clearSel').addEventListener('click', () => { selection = []; syncSelection(true); });
  $('#copySel').addEventListener('click', async () => {
    const text = 'Ma sélection TIKADO :\n' + selection.map(id => `• ${byId[id].name} (réf. ${id})`).join('\n');
    try { await navigator.clipboard.writeText(text); toast('Sélection copiée — colle-la dans ton message'); }
    catch { toast('Copie impossible sur cet appareil'); }
  });

  /* fermeture des fenêtres : bouton × ou clic sur le fond */
  $$('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  });

  /* ==========================================================
     Aperçu produit
     ========================================================== */
  const quick = $('#quick'), qImg = $('#qImg'), qMedia = $('#qMedia'), qAdd = $('#qAdd');
  let quickId = null;
  function updateQuickBtn() {
    const on = selection.includes(quickId);
    qAdd.textContent = on ? 'Retirer de ma sélection' : 'Ajouter à ma sélection';
  }
  function openQuick(id) {
    const p = byId[id]; if (!p) return;
    quickId = id;
    qImg.src = img(id); qImg.alt = p.name;
    qImg.style.aspectRatio = p.r;
    $('#qCat').textContent = CATS[p.cat].label;
    $('#qName').textContent = p.name;
    updateQuickBtn();
    quick.showModal();
  }
  qAdd.addEventListener('click', () => toggleSel(quickId));
  quick.addEventListener('close', () => { quickId = null; });
  if (canHover && !reduced) {
    qMedia.addEventListener('pointermove', e => {
      const r = qMedia.getBoundingClientRect();
      qImg.style.setProperty('--ry', (((e.clientX - r.left) / r.width - .5) * 14).toFixed(2) + 'deg');
      qImg.style.setProperty('--rx', ((.5 - (e.clientY - r.top) / r.height) * 12).toFixed(2) + 'deg');
    });
    qMedia.addEventListener('pointerleave', () => { qImg.style.removeProperty('--rx'); qImg.style.removeProperty('--ry'); });
  }

  /* ==========================================================
     Univers (catégories)
     ========================================================== */
  const counts = CATALOG.reduce((m, p) => (m[p.cat] = (m[p.cat] || 0) + 1, m), {});
  const catsEl = $('#cats'), peek = $('#peek');
  catsEl.innerHTML = Object.entries(CATS).map(([key, c], i) => `
    <button class="cat reveal" type="button" data-cat="${key}" data-i="${i}" style="--d:${i * 0.05}s">
      <span class="cat-num">0${i + 1}</span>
      <h3>${c.label}</h3>
      <span class="cat-count">${counts[key] || 0} pièces</span>
      <span class="cat-arrow" aria-hidden="true">→</span>
      <img class="cat-thumb" src="${thumb(c.cover)}" alt="" loading="lazy">
    </button>`).join('');
  peek.innerHTML = '<div class="peek-inner">' + Object.values(CATS).map(c => `<img src="${thumb(c.cover)}" alt="" loading="lazy">`).join('') + '</div>';
  const peekImgs = $$('img', peek), peekInner = $('.peek-inner', peek);
  const peekPos = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  if (canHover) {
    catsEl.addEventListener('pointermove', e => {
      const c = e.target.closest('.cat');
      peekPos.tx = e.clientX; peekPos.ty = e.clientY;
      if (!peekPos.on) { peekPos.x = peekPos.tx; peekPos.y = peekPos.ty; }
      peekPos.on = !!c;
      peek.classList.toggle('on', !!c);
      if (c) peekImgs.forEach((im, i) => im.classList.toggle('on', i === +c.dataset.i));
    });
    catsEl.addEventListener('pointerleave', () => { peekPos.on = false; peek.classList.remove('on'); });
    addEventListener('scroll', () => { if (peekPos.on) { peekPos.on = false; peek.classList.remove('on'); } }, { passive: true });
  }
  catsEl.addEventListener('click', e => {
    const c = e.target.closest('.cat'); if (!c) return;
    peek.classList.remove('on'); peekPos.on = false;
    setFilter(c.dataset.cat);
    $('#boutique').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  });

  /* ==========================================================
     Boutique : filtres + grille paginée
     ========================================================== */
  // ordre mélangé stable pour varier les univers dans « Tout »
  function seeded(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rnd = seeded(11);
  const MIXED = CATALOG.map(p => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);

  const PAGE = 12;
  const productsEl = $('#products'), filtersEl = $('#filters'), moreBtn = $('#loadMore'), shownInfo = $('#shownInfo');
  let filter = 'tous', shown = 0, list = MIXED;

  filtersEl.innerHTML = [['tous', 'Tout', CATALOG.length], ...Object.entries(CATS).map(([k, c]) => [k, c.label, counts[k] || 0])]
    .map(([k, l, n]) => `<button class="filter${k === 'tous' ? ' active' : ''}" type="button" data-filter="${k}" aria-pressed="${k === 'tous'}">${l}<sup>${n}</sup></button>`).join('');
  filtersEl.addEventListener('click', e => { const b = e.target.closest('.filter'); if (b) setFilter(b.dataset.filter); });

  function cardHTML(p, i) {
    const on = selection.includes(p.id);
    return `<article class="p-card" data-tilt data-tilt-max="3.5" style="--i:${i}">
      <button class="p-media" type="button" data-quick="${p.id}" aria-label="Aperçu : ${esc(p.name)}">
        <img src="${thumb(p.id)}" alt="${esc(p.name)}" loading="lazy" width="640" height="853">
        <span class="p-view">Aperçu</span>
      </button>
      <div class="p-meta">
        <h3>${esc(p.name)}</h3>
        <button class="p-add${on ? ' on' : ''}" type="button" data-id="${p.id}" aria-pressed="${on}" aria-label="Ajouter ${esc(p.name)} à ma sélection">${on ? '−' : '+'}</button>
        <small>${CATS[p.cat].label} · Prix à confirmer</small>
      </div>
    </article>`;
  }
  function renderMore() {
    const next = list.slice(shown, shown + PAGE);
    const tpl = document.createElement('template');
    tpl.innerHTML = next.map((p, i) => cardHTML(p, i)).join('');
    const cards = [...tpl.content.children];
    productsEl.append(tpl.content);
    cards.forEach(bindTilt);
    shown += next.length;
    moreBtn.hidden = shown >= list.length;
    shownInfo.textContent = `${String(shown).padStart(2, '0')} / ${list.length} pièces`;
  }
  function setFilter(f) {
    filter = f;
    list = f === 'tous' ? MIXED : CATALOG.filter(p => p.cat === f);
    $$('.filter', filtersEl).forEach(b => { const a = b.dataset.filter === f; b.classList.toggle('active', a); b.setAttribute('aria-pressed', a); });
    productsEl.innerHTML = ''; shown = 0;
    renderMore();
  }
  moreBtn.addEventListener('click', renderMore);
  productsEl.addEventListener('click', e => {
    const add = e.target.closest('.p-add'); if (add) return toggleSel(add.dataset.id);
    const q = e.target.closest('[data-quick]'); if (q) openQuick(q.dataset.quick);
  });
  renderMore();

  /* ==========================================================
     Défilé : anneau 3D
     ========================================================== */
  const RING_IDS = ['robes-46', 'sacs-20', 'robes-37', 'homme-02', 'robes-21', 'sacs-18', 'ensembles-03', 'robes-40', 'tops-09', 'robes-03', 'sacs-09', 'robes-28'].filter(id => byId[id]);
  const defile = $('#defile'), ringStage = $('#ringStage'), ring = $('#ring');
  const N = RING_IDS.length, STEP = 360 / N;
  ring.innerHTML = RING_IDS.map((id, i) => `<button class="ring-item" type="button" data-quick="${id}" style="--a:${i * STEP}deg" aria-label="${esc(byId[id].name)}"><img src="${img(id)}" alt="" loading="lazy" draggable="false"></button>`).join('');
  const ringItems = $$('.ring-item', ring);
  const ringState = { cur: 0, offset: 0, progress: 0, lastMove: 0, front: -1, rad: 500, dragging: false, moved: 0 };

  function sizeRing() {
    const h = ringStage.clientHeight, w = ringStage.clientWidth;
    const iw = Math.round(clamp(Math.min(h / 1.55, w * 0.5), 130, 340));
    ringState.rad = Math.round(iw / 2 / Math.tan(Math.PI / N) * 1.14);
    ring.style.setProperty('--iw', iw + 'px');
    ring.style.setProperty('--rad', ringState.rad + 'px');
  }
  function ringTo(delta) { ringState.offset += delta; ringState.lastMove = performance.now(); }
  $('#ringPrev').addEventListener('click', () => ringTo(-STEP));
  $('#ringNext').addEventListener('click', () => ringTo(STEP));
  defile.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') ringTo(-STEP);
    if (e.key === 'ArrowRight') ringTo(STEP);
  });
  ringStage.addEventListener('pointerdown', e => {
    ringState.dragging = true; ringState.moved = 0; ringState.px = e.clientX;
    ringStage.classList.add('dragging');
  });
  addEventListener('pointermove', e => {
    if (!ringState.dragging) return;
    const dx = e.clientX - ringState.px; ringState.px = e.clientX;
    ringState.moved += Math.abs(dx);
    ringTo(-dx * 0.22);
  });
  const endDrag = () => { ringState.dragging = false; ringStage.classList.remove('dragging'); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  ring.addEventListener('click', e => {
    const it = e.target.closest('.ring-item'); if (!it) return;
    if (ringState.moved > 8) return;            // c'était un glissement, pas un clic
    const i = ringItems.indexOf(it);
    if (i !== ringState.front) {                // amène la pièce au premier plan
      let d = ((i * STEP - ringState.cur) % 360 + 540) % 360 - 180;
      ringTo(d);
    } else openQuick(it.dataset.quick);
  });
  ringItems.forEach((it, i) => it.addEventListener('focus', () => {
    if (ringState.dragging || i === ringState.front) return;
    ringTo(((i * STEP - ringState.cur) % 360 + 540) % 360 - 180);
  }));

  function updateRing(now, vh) {
    const r = defile.getBoundingClientRect();
    const span = r.height - vh;
    ringState.progress = span > 10 ? clamp(-r.top / span) : 0;
    let target = ringState.progress * 360 + ringState.offset;
    // aimantation douce sur la pièce la plus proche une fois le mouvement terminé
    if (!ringState.dragging && now - ringState.lastMove > 260) target = Math.round(target / STEP) * STEP;
    ringState.cur = reduced ? target : lerp(ringState.cur, target, 0.09);
    ring.style.transform = `translateZ(${-ringState.rad}px) rotateX(-3deg) rotateY(${(-ringState.cur).toFixed(3)}deg)`;
    const front = ((Math.round(ringState.cur / STEP) % N) + N) % N;
    ringItems.forEach((it, i) => {
      const a = (i * STEP - ringState.cur) * Math.PI / 180;
      const c = Math.cos(a);
      it.style.setProperty('--f', Math.pow((c + 1) / 2, 1.6).toFixed(3));
      it.style.visibility = c < -0.08 ? 'hidden' : '';   // masque l'arrière de l'anneau
    });
    if (front !== ringState.front) {
      ringItems[ringState.front]?.classList.remove('front');
      ringItems[front].classList.add('front');
      ringState.front = front;
      const p = byId[RING_IDS[front]];
      $('#ringCat').textContent = CATS[p.cat].label;
      $('#ringName').textContent = p.name;
      $('#ringIdx').textContent = `${String(front + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    }
  }
  let lastScrollY = scrollY;

  /* ==========================================================
     Cercle : simulateur d'achat groupé
     ========================================================== */
  const TIERS = [[1, 1450], [10, 1350], [20, 1200], [30, 1100]];
  const fmt = n => n.toLocaleString('fr-FR').replace(/ /g, ' ') + ' HTG';
  const qty = $('#qty'), dots = $('#dots');
  dots.innerHTML = Array.from({ length: 30 }, (_, i) => `<i style="--i:${i}"${TIERS.some(t => t[0] === i + 1) ? ' class="tier"' : ''}></i>`).join('');
  const dotEls = $$('i', dots);
  function updateCercle() {
    const n = +qty.value;
    const active = TIERS.filter(t => n >= t[0]).pop(), next = TIERS.find(t => t[0] > n);
    $('#qtyLabel').textContent = n;
    $('#price').textContent = fmt(active[1]);
    const saved = TIERS[0][1] - active[1];
    $('#save').textContent = saved ? `− ${fmt(saved)}` : '';
    dotEls.forEach((d, i) => d.classList.toggle('on', i < n));
    $('#tierBox').innerHTML = TIERS.map(t => `<span class="${t[0] === active[0] ? 'on' : ''}">${t[0]}+<b>${fmt(t[1])}</b></span>`).join('');
    $('#next').textContent = next ? `Encore ${next[0] - n} commande${next[0] - n > 1 ? 's' : ''} pour atteindre le prochain palier.` : 'Dernier palier atteint : le meilleur prix pour tout le Cercle.';
  }
  qty.addEventListener('input', updateCercle);
  updateCercle();

  /* ==========================================================
     Choix : vote (mémorisé sur l'appareil)
     ========================================================== */
  const VOTES = [
    { key: 'sacs', title: 'Sacs et accessoires', text: 'Des modèles utiles et tendance.', img: 'sacs-02' },
    { key: 'robes', title: 'Robes de soirée', text: 'Les pièces qui font tourner les têtes.', img: 'robes-40' },
    { key: 'homme', title: 'Essentiels homme', text: 'Les pièces à porter tous les jours.', img: 'homme-04' },
  ];
  const voteGrid = $('#voteGrid');
  let myVote = store.get('tikado:vote', null);
  function renderVotes() {
    voteGrid.innerHTML = VOTES.map((v, i) => {
      const mine = myVote === v.key;
      return `<div class="vote reveal in${mine ? ' mine' : ''}" style="--d:${i * 0.08}s">
        <button class="vote-media" type="button" data-vote="${v.key}" tabindex="-1" aria-hidden="true"><img src="${img(v.img)}" alt="" loading="lazy"></button>
        <div class="vote-body">
          <div><h3>${v.title}</h3><p>${v.text}</p></div>
          <button class="tlink" type="button" data-vote="${v.key}" aria-pressed="${mine}">${mine ? 'Ton vote ✓' : 'Voter'}</button>
        </div></div>`;
    }).join('');
  }
  voteGrid.addEventListener('click', e => {
    const b = e.target.closest('[data-vote]'); if (!b) return;
    const changed = myVote && myVote !== b.dataset.vote;
    if (myVote === b.dataset.vote) return toast('Ton vote est déjà enregistré pour cette famille.');
    myVote = b.dataset.vote; store.set('tikado:vote', myVote);
    renderVotes();
    toast(changed ? 'Vote modifié — merci !' : 'Merci ! Ton vote est enregistré sur cet appareil.');
  });
  renderVotes();

  /* ==========================================================
     Navigation, apparitions, compteurs
     ========================================================== */
  const nav = $('#nav'), links = $('#links'), burger = $('#burger');
  burger.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
  });
  links.addEventListener('click', e => { if (e.target.closest('a')) { links.classList.remove('open'); burger.setAttribute('aria-expanded', false); } });

  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal:not(.in)').forEach(el => io.observe(el));

  const navLinks = $$('a', links);
  const spy = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach(s => spy.observe(s));

  // compteur animé
  const stat = $('#statPieces');
  if (reduced) stat.textContent = CATALOG.length;
  else {
    const t0 = performance.now();
    (function tick(t) { const p = clamp((t - t0 - 900) / 1400); stat.textContent = Math.round(CATALOG.length * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); })(t0);
  }
  $('#year').textContent = new Date().getFullYear();

  /* ==========================================================
     Boucle principale : parallaxe + scène 3D du hero
     ========================================================== */
  const hero = $('.hero'), stageInner = $('#stageInner');
  const progress = $('.scroll-progress');
  const depthEls = $$('[data-depth]').map(el => ({ el, depth: +el.dataset.depth, host: el.closest('section, footer') }));
  const innerPar = $$('[data-inner-parallax]');
  const footWord = $('[data-footer-word]');
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  if (canHover) {
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - .5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - .5) * 2;
    });
    hero.addEventListener('pointerleave', () => { pointer.tx = pointer.ty = 0; });
  }

  function measure() { sizeRing(); }
  addEventListener('resize', measure);
  measure();
  if (document.fonts?.ready) document.fonts.ready.then(measure);

  function frame(now) {
    const vh = innerHeight, y = scrollY;
    if (y !== lastScrollY) { ringState.lastMove = now; lastScrollY = y; }

    nav.classList.toggle('scrolled', y > 40);
    progress.style.setProperty('--p', clamp(y / (document.documentElement.scrollHeight - vh)).toFixed(4));

    // hero : la scène pivote avec le pointeur (ou oscille seule sur mobile) et s'ouvre au défilement
    const hr = hero.getBoundingClientRect();
    if (hr.bottom > 0 && !reduced) {
      if (!canHover) { pointer.tx = Math.sin(now / 2600) * 0.6; pointer.ty = Math.cos(now / 3400) * 0.4; }
      pointer.x = lerp(pointer.x, pointer.tx, 0.06);
      pointer.y = lerp(pointer.y, pointer.ty, 0.06);
      stageInner.style.setProperty('--mx', pointer.x.toFixed(4));
      stageInner.style.setProperty('--my', pointer.y.toFixed(4));
      stageInner.style.setProperty('--sp', clamp(-hr.top / hr.height).toFixed(4));
    }

    if (!reduced) {
      // calques à vitesses différentes
      for (const d of depthEls) {
        const r = d.host.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        d.el.style.translate = `0 ${((r.top + r.height / 2 - vh / 2) * d.depth).toFixed(1)}px`;
      }
      // image qui glisse à l'intérieur de son cadre
      for (const im of innerPar) {
        const f = im.parentElement.getBoundingClientRect();
        if (f.bottom < 0 || f.top > vh) continue;
        const p = clamp((vh - f.top) / (vh + f.height));
        im.style.transform = `translate3d(0,${(-p * (im.offsetHeight - f.height)).toFixed(1)}px,0)`;
      }
      const fr = footWord.parentElement.getBoundingClientRect();
      if (fr.top < vh) footWord.style.transform = `translate3d(0,${(clamp((fr.top - vh * 0.6) / vh, 0, 1) * 60).toFixed(1)}px,0)`;
      // image d'aperçu des univers : suit le pointeur avec inertie et s'incline selon la vitesse
      if (peekPos.on || peek.classList.contains('on')) {
        const dx = peekPos.tx - peekPos.x, dy = peekPos.ty - peekPos.y;
        peekPos.x += dx * 0.12; peekPos.y += dy * 0.12;
        peek.style.transform = `translate3d(${(peekPos.x + 28).toFixed(1)}px,${(peekPos.y - peek.offsetHeight / 2).toFixed(1)}px,0)`;
        peekInner.style.setProperty('--pry', clamp(dx * 0.12, -14, 14).toFixed(2) + 'deg');
        peekInner.style.setProperty('--prx', clamp(-dy * 0.12, -10, 10).toFixed(2) + 'deg');
        peekInner.style.setProperty('--ps', peekPos.on ? 1 : 0.9);
      }
    }

    const dr = defile.getBoundingClientRect();
    if (dr.bottom > -100 && dr.top < vh + 100) updateRing(now, vh);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  syncSelection(false);
})();
