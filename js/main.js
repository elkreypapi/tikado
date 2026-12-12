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
  const CFG = window.TIKADO_CFG || { cats: {}, layout: { page: 12, sort: 'mixed' }, shop: {}, texts: {}, ring: [], tunnel: [], fmt: x => x };
  const CATS = CFG.cats, SHOP = CFG.shop;
  const img = id => (byId[id] && byId[id].img) || `assets/products/${id}.webp`;
  const thumb = id => (byId[id] && (byId[id].th || byId[id].img)) || `assets/products/thumb/${id}.webp`;
  const nf = n => Math.round(n).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
  const hasPrice = p => SHOP.showPrices !== false && p.price > 0;
  const money = n => `${nf(n)} ${SHOP.symbol || 'HTG'}` + (SHOP.showUsd && SHOP.usdRate > 0 ? ` · ${(n / SHOP.usdRate).toFixed(2)} $` : '');
  const priceText = p => hasPrice(p) ? money(p.price) : (SHOP.noPrice || 'Prix à confirmer');
  const priceHTML = p => hasPrice(p) ? (p.old > p.price ? `<s>${nf(p.old)}</s> ` : '') + `<b class="prix">${money(p.price)}</b>` : esc(SHOP.noPrice || 'Prix à confirmer');
  const soldOut = p => p.stock === 0 || p.badge === 'Épuisé';
  const badge = p => { const b = soldOut(p) ? 'Épuisé' : p.badge || (p.old > p.price && hasPrice(p) ? 'Promo' : ''); return b ? `<span class="p-badge${b === 'Épuisé' ? ' out' : ''}">${esc(b)}</span>` : ''; };
  const pos = p => p.pos ? ` style="object-position:${esc(p.pos)}"` : '';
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
  const selTotal = $('#selTotal'), waSel = $('#waSel');
  function selText() {
    const priced = selection.map(id => byId[id]).filter(hasPrice);
    return (SHOP.waIntro || 'Ma sélection TIKADO :') + '\n' + selection.map(id => `• ${byId[id].name} (réf. ${id})` + (hasPrice(byId[id]) ? ` — ${nf(byId[id].price)} ${SHOP.symbol || 'HTG'}` : '')).join('\n')
      + (priced.length ? `\nTotal indicatif : ${nf(priced.reduce((t, p) => t + p.price, 0))} ${SHOP.symbol || 'HTG'}` : '');
  }
  function renderDrawer() {
    if (!selection.length) {
      drawerList.innerHTML = '<div class="d-empty"><p>Ta sélection est vide.<br>Ajoute tes coups de cœur avec le bouton +.</p></div>';
    } else {
      drawerList.innerHTML = selection.map(id => {
        const p = byId[id];
        return `<div class="d-item"><img src="${thumb(id)}" alt="" loading="lazy"><div><small>${CATS[p.cat].label} · ${priceText(p)}</small><b>${esc(p.name)}</b></div><button type="button" data-remove="${id}" aria-label="Retirer ${esc(p.name)}">×</button></div>`;
      }).join('');
    }
    $('#copySel').disabled = !selection.length;
    const priced = selection.map(id => byId[id]).filter(hasPrice);
    selTotal.hidden = !priced.length;
    selTotal.innerHTML = `Total indicatif <b>${money(priced.reduce((t, p) => t + p.price, 0))}</b>`;
    const wa = (SHOP.whatsapp || '').replace(/\D/g, '');
    waSel.hidden = !(wa && SHOP.waButton !== false && selection.length);
    if (!waSel.hidden) waSel.href = `https://wa.me/${wa}?text=${encodeURIComponent(selText())}`;
    $('#clearSel').hidden = !selection.length;
  }
  basket.addEventListener('click', () => { renderDrawer(); drawer.showModal(); });
  drawerList.addEventListener('click', e => { const b = e.target.closest('[data-remove]'); if (b) toggleSel(b.dataset.remove); });
  $('#clearSel').addEventListener('click', () => { selection = []; syncSelection(true); });
  $('#copySel').addEventListener('click', async () => {
    const text = selText();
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
    $('#qPrice').innerHTML = priceHTML(p);
    const qd = $('#qDesc'), qs = $('#qSizes');
    qd.hidden = !p.desc; qd.textContent = p.desc || '';
    const opts = [p.sizes && `Tailles : ${p.sizes}`, p.colors && `Coloris : ${p.colors}`].filter(Boolean).join(' · ');
    qs.hidden = !opts; qs.textContent = opts;
    qImg.style.objectPosition = p.pos || '';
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
  const SORT = CFG.layout.sort || 'mixed';
  const sorters = { 'price-asc': (a, b) => (a.price || 1e12) - (b.price || 1e12), 'price-desc': (a, b) => (b.price || 0) - (a.price || 0), name: (a, b) => a.name.localeCompare(b.name, 'fr') };
  const arrange = arr => {
    const base = SORT === 'mixed' ? arr.map(p => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]) : SORT === 'recent' ? [...arr].reverse() : sorters[SORT] ? [...arr].sort(sorters[SORT]) : [...arr];
    return [...base.filter(p => p.featured), ...base.filter(p => !p.featured)];   // les pièces en vedette passent devant
  };
  const MIXED = arrange(CATALOG);

  const PAGE = Math.max(4, +CFG.layout.page || 12);
  const productsEl = $('#products'), filtersEl = $('#filters'), moreBtn = $('#loadMore'), shownInfo = $('#shownInfo');
  let filter = 'tous', shown = 0, list = MIXED;

  filtersEl.innerHTML = [['tous', 'Tout', CATALOG.length], ...Object.entries(CATS).map(([k, c]) => [k, c.label, counts[k] || 0])]
    .map(([k, l, n]) => `<button class="filter${k === 'tous' ? ' active' : ''}" type="button" data-filter="${k}" aria-pressed="${k === 'tous'}">${l}<sup>${n}</sup></button>`).join('');
  filtersEl.addEventListener('click', e => { const b = e.target.closest('.filter'); if (b) setFilter(b.dataset.filter); });

  function cardHTML(p, i) {
    const on = selection.includes(p.id);
    return `<article class="p-card" data-tilt data-tilt-max="3.5" style="--i:${i}">
      <button class="p-media" type="button" data-quick="${p.id}" aria-label="Aperçu : ${esc(p.name)}">
        <img src="${thumb(p.id)}" alt="${esc(p.name)}" loading="lazy" width="640" height="853"${pos(p)}>
        ${badge(p)}<span class="p-view">Aperçu</span>
      </button>
      <div class="p-meta">
        <h3>${esc(p.name)}</h3>
        <button class="p-add${on ? ' on' : ''}" type="button" data-id="${p.id}" aria-pressed="${on}" aria-label="Ajouter ${esc(p.name)} à ma sélection">${on ? '−' : '+'}</button>
        <small>${CATS[p.cat].label} · ${priceHTML(p)}</small>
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
    list = f === 'tous' ? MIXED : (SORT === 'mixed' ? CATALOG.filter(p => p.cat === f) : MIXED.filter(p => p.cat === f));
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
  const RING_IDS = CFG.ring;
  const defile = $('#defile'), ringStage = $('#ringStage'), ring = $('#ring');
  const N = RING_IDS.length, STEP = 360 / N;
  ring.innerHTML = RING_IDS.map((id, i) => `<button class="ring-item" type="button" data-quick="${id}" style="--a:${i * STEP}deg" aria-label="${esc(byId[id].name)}"><img src="${img(id)}" alt="" draggable="false"></button>`).join('');
  const ringItems = $$('.ring-item', ring);
  const ringState = { cur: 0, offset: 0, progress: 0, lastMove: 0, front: -1, rad: 500, dragging: false, moved: 0 };

  function sizeRing() {
    const h = ringStage.clientHeight, w = ringStage.clientWidth;
    const iw = Math.round(clamp(Math.min(h / 1.43, w * (w < 700 ? 0.86 : 0.5)), 130, 540));
    ringState.rad = Math.round(iw / 2 / Math.tan(Math.PI / N) * 1.14);
    ring.style.setProperty('--iw', iw + 'px');
    ring.style.setProperty('--rad', ringState.rad + 'px');
  }
  function ringTo(delta) { ringState.offset += delta; ringState.lastMove = performance.now(); }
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
    ring.style.transform = `translateY(${(-ringState.rad * 0.052).toFixed(1)}px) translateZ(${-ringState.rad}px) rotateX(${(-3 - ringPtr.y * 3).toFixed(2)}deg) rotateY(${(-ringState.cur + ringPtr.x * 5).toFixed(3)}deg)`;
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
     Galerie : traversée en profondeur
     ========================================================== */
  const T_IDS = CFG.tunnel;
  const tunnel = $('#galerie'), tunnelStage = $('#tunnelStage'), tunnelWorld = $('#tunnelWorld');
  const T_GAP = 620, T_START = 400, T_END = (T_IDS.length + 1) * T_GAP + 300, T_FRAMES = 9;
  tunnelWorld.innerHTML = Array.from({ length: T_FRAMES }, () => '<i class="t-frame" aria-hidden="true"></i>').join('')
    + T_IDS.map((id, i) => `<button class="t-item" type="button" data-quick="${id}" aria-label="Aperçu : ${esc(byId[id].name)}"><img src="${img(id)}" alt="" ${i < 4 ? '' : 'loading="lazy" '}draggable="false"><span>${esc(byId[id].name)}<b>${String(i + 1).padStart(2, '0')}</b></span></button>`).join('')
    + `<blockquote class="t-quote"><small>${CFG.fmt(CFG.texts.quoteLabel || '')}</small>${CFG.fmt(CFG.texts.quote || '')}</blockquote>`;
  const tItems = $$('.t-item', tunnelWorld), tFrames = $$('.t-frame', tunnelWorld), tQuote = $('.t-quote', tunnelWorld);
  const tState = { cam: 0, x: 0, y: 0, tx: 0, ty: 0, w: 0, h: 0, t0: performance.now(), intro: false, hover: false };
  const T_Y = [-0.01, 0.12, 0.15, 0.02];
  tunnelWorld.addEventListener('click', e => { const b = e.target.closest('[data-quick]'); if (b) openQuick(b.dataset.quick); });
  if (reduced) tunnel.classList.add('flat');
  else if (canHover) {
    tunnelStage.addEventListener('pointermove', e => {
      tState.hover = true;
      tState.tx = (e.clientX / innerWidth - .5) * 2; tState.ty = (e.clientY / innerHeight - .5) * 2;
    });
    tunnelStage.addEventListener('pointerleave', () => { tState.hover = false; });
  }
  function sizeTunnel() {
    tState.w = tunnelStage.clientWidth; tState.h = tunnelStage.clientHeight;
    tunnelWorld.style.setProperty('--tw', Math.round(clamp(Math.min(tState.w * 0.72, tState.h * 0.54), 150, 480)) + 'px');
  }
  const fog = z => clamp((z + 3400) / 1700) * clamp((430 - z) / 320);
  function updateTunnel(vh, now) {
    const r = tunnel.getBoundingClientRect();
    const span = r.height - vh;
    const p = span > 10 ? clamp(-r.top / span) : 0;
    // à l'ouverture de la page, la caméra arrive de loin
    const it = tState.intro ? clamp((now - tState.t0 - 200) / 2200) : 1;
    const arrive = (1 - (1 - Math.pow(1 - it, 4))) * 2600;
    tState.cam = lerp(tState.cam, T_START + p * 1.03 * (T_END - T_START), 0.1);
    const cam = tState.cam - arrive;
    // sans pointeur, la scène respire doucement
    if (!tState.hover) { tState.tx = Math.sin(now / 3100) * 0.35; tState.ty = Math.cos(now / 4300) * 0.3; }
    tState.x = lerp(tState.x, tState.tx, 0.05); tState.y = lerp(tState.y, tState.ty, 0.05);
    tunnelStage.style.setProperty('--mx', tState.x.toFixed(4));
    tunnelStage.style.setProperty('--my', tState.y.toFixed(4));
    const narrow = tState.w < 700;
    tItems.forEach((el, i) => {
      const side = i % 2 ? 1 : -1;
      const z = -(i + 1) * T_GAP + cam;
      const o = fog(z);
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o < 0.02 ? 'hidden' : '';
      if (o < 0.02) return;
      const x = side * tState.w * ((narrow ? 0.27 : 0.21) + (i % 3) * 0.028), y = T_Y[i % 4] * tState.h;
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateY(${-side * 13}deg)`;
    });
    tFrames.forEach((el, k) => {
      const z = -(k * 2 + 0.5) * T_GAP + cam;
      const o = clamp((z + 3400) / 1700) * clamp((520 - z) / 320);
      el.style.opacity = (o * 0.9).toFixed(3);
      if (o > 0.01) el.style.transform = `translate3d(0,0,${z.toFixed(1)}px)`;
    });
    const qz = Math.min(0, -T_END + cam);
    tQuote.style.opacity = clamp((qz + 2600) / 1500).toFixed(3);
    tQuote.style.transform = `translate3d(0,0,${qz.toFixed(1)}px)`;
  }

  /* ==========================================================
     Engagements : prisme 3D à trois faces
     ========================================================== */
  const prismStage = $('#prismStage'), prismTilt = $('#prismTilt'), prism = $('#prism');
  const engTabs = $$('.eng-tab');
  const pState = { step: 0, touched: 0, x: 0, y: 0, tx: 0, ty: 0 };
  function setEng(i, user) {
    const cur = ((pState.step % 3) + 3) % 3;
    let d = i - cur; if (d > 1) d -= 3; if (d < -1) d += 3;   // toujours par le chemin le plus court
    pState.step += d;
    if (user) pState.touched = performance.now();
    prism.style.setProperty('--pa', pState.step * 120 + 'deg');
    engTabs.forEach((t, n) => { t.classList.toggle('active', n === i); t.setAttribute('aria-pressed', n === i); });
  }
  engTabs.forEach((t, i) => {
    t.addEventListener('click', () => setEng(i, true));
    t.addEventListener('focus', () => setEng(i, true));
    if (canHover) t.addEventListener('pointerenter', () => setEng(i, true));
  });
  prismStage.addEventListener('click', () => setEng((((pState.step + 1) % 3) + 3) % 3, true));
  if (canHover) {
    prismStage.addEventListener('pointermove', e => {
      const r = prismStage.getBoundingClientRect();
      pState.tx = ((e.clientX - r.left) / r.width - .5) * 2; pState.ty = ((e.clientY - r.top) / r.height - .5) * 2;
    });
    prismStage.addEventListener('pointerleave', () => { pState.tx = pState.ty = 0; });
  }
  function sizePrism() { prismStage.style.setProperty('--pr', (prismStage.clientHeight / (2 * Math.tan(Math.PI / 3))).toFixed(1) + 'px'); }
  setEng(0);
  // le prisme tourne seul tant que personne n'y touche
  if (!reduced) setInterval(() => {
    const r = prismStage.getBoundingClientRect();
    if (document.hidden || r.bottom < 0 || r.top > innerHeight || performance.now() - pState.touched < 8000) return;
    setEng((((pState.step + 1) % 3) + 3) % 3);
  }, 4600);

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

  $('#year').textContent = new Date().getFullYear();

  /* ==========================================================
     Boucle principale : une seule rAF pour toutes les scènes
     ========================================================== */
  const progress = $('.scroll-progress');
  const innerPar = $$('[data-inner-parallax]');
  const footWord = $('[data-footer-word]');
  const ringPtr = { x: 0, y: 0, tx: 0, ty: 0 };
  /* histoire : panneau à lames tournantes, comme un panneau d'affichage à trois faces */
  const histoire = $('#histoire'), hWrap = $('#hWrap'), hBoard = $('#hBoard');
  const hBeats = $$('.h-beat');
  const H_N = 10;
  hBoard.style.setProperty('--n', H_N);
  hBoard.innerHTML = Array.from({ length: H_N }, (_, i) => `<div class="h-slat" style="--i:${i}"><span></span><span></span><span></span></div>`).join('');
  const hSlats = $$('.h-slat', hBoard);
  const hState = { t0: performance.now(), beat: 0, p: 0, x: 0, y: 0, tx: 0, ty: 0 };
  if (canHover) {
    hWrap.addEventListener('pointermove', e => {
      const r = hWrap.getBoundingClientRect();
      hState.tx = ((e.clientX - r.left) / r.width - .5) * 2; hState.ty = ((e.clientY - r.top) / r.height - .5) * 2;
    });
    hWrap.addEventListener('pointerleave', () => { hState.tx = hState.ty = 0; });
  }
  const hCopy = $('.h-copy', histoire);
  function sizeBoard() {
    // le panneau occupe toute la hauteur disponible ; l'image est recadrée sur les côtés si besoin
    const w = hWrap.clientWidth, stacked = innerWidth <= 860;
    const navH = nav.offsetHeight;
    const room = innerHeight - navH - (stacked ? hCopy.offsetHeight + 22 + 56 : 44);
    const h = clamp(room, 200, w * 0.75 * (stacked ? 1.7 : 1.4));
    const bw = Math.min(w, h * 4 / 3);
    hBoard.style.width = bw + 'px'; hBoard.style.height = h + 'px';
    hBoard.style.setProperty('--s', Math.max(1, h / (bw * 0.75)).toFixed(4));
    hBoard.style.setProperty('--sr', (bw / H_N / (2 * Math.tan(Math.PI / 3))).toFixed(2) + 'px');
  }
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function updateBoard(vh, now) {
    const r = histoire.getBoundingClientRect();
    const span = r.height - vh;
    const target = span > 10 ? clamp(-r.top / span) : 0;
    hState.p = lerp(hState.p, target, 0.12);
    const p = hState.p;
    // les lames s'assemblent à l'ouverture de la page (ou pendant l'arrivée si on revient par le bas)
    const intro = clamp(1 - r.top / (vh * 0.75)) * (reduced ? 1 : clamp((now - hState.t0 - 350) / 1700));
    hSlats.forEach((s, i) => {
      const lag = i / H_N * 0.55;
      const e0 = ease(clamp((intro - lag * 0.8) / 0.56));
      const e1 = ease(clamp(((p - 0.24) / 0.2 - lag) / 0.45));
      const e2 = ease(clamp(((p - 0.6) / 0.2 - lag) / 0.45));
      s.style.setProperty('--a', (-(e1 + e2) * 120 + (1 - e0) * 90).toFixed(2) + 'deg');
      s.style.opacity = e0.toFixed(3);
    });
    const beat = p < 0.31 ? 0 : p < 0.67 ? 1 : 2;
    if (beat !== hState.beat) {
      hState.beat = beat;
      hBeats.forEach((b, n) => b.classList.toggle('on', n === beat));
    }
    hState.x = lerp(hState.x, hState.tx, 0.07); hState.y = lerp(hState.y, hState.ty, 0.07);
    hBoard.style.setProperty('--mx', hState.x.toFixed(4));
    hBoard.style.setProperty('--my', hState.y.toFixed(4));
  }

  function measure() { sizeRing(); sizeTunnel(); sizePrism(); sizeBoard(); }
  addEventListener('resize', measure);
  measure();
  if (document.fonts?.ready) document.fonts.ready.then(measure);

  function frame(now) {
    const vh = innerHeight, y = scrollY;
    if (y !== lastScrollY) { ringState.lastMove = now; lastScrollY = y; }

    nav.classList.toggle('scrolled', y > 40);
    progress.style.setProperty('--p', clamp(y / (document.documentElement.scrollHeight - vh)).toFixed(4));

    const dr = defile.getBoundingClientRect();
    if (dr.bottom > -100 && dr.top < vh + 100) {
      ringPtr.x = lerp(ringPtr.x, ringPtr.tx, 0.06); ringPtr.y = lerp(ringPtr.y, ringPtr.ty, 0.06);
      updateRing(now, vh);
    }

    if (!reduced) {
      const tr = tunnel.getBoundingClientRect();
      if (tr.bottom > -100 && tr.top < vh + 100) updateTunnel(vh, now);
      const ps = prismStage.getBoundingClientRect();
      if (ps.bottom > 0 && ps.top < vh) {
        pState.x = lerp(pState.x, pState.tx, 0.07); pState.y = lerp(pState.y, pState.ty, 0.07);
        prismTilt.style.setProperty('--mx', pState.x.toFixed(4));
        prismTilt.style.setProperty('--my', pState.y.toFixed(4));
      }
      const hr = histoire.getBoundingClientRect();
      if (hr.bottom > -100 && hr.top < vh + 100) updateBoard(vh, now);
      // image qui glisse à l'intérieur de son cadre
      for (const im of innerPar) {
        const f = im.parentElement.getBoundingClientRect();
        if (f.bottom < 0 || f.top > vh) continue;
        const p = clamp((vh - f.top) / (vh + f.height));
        im.style.transform = `translate3d(0,${(-p * (im.offsetHeight - f.height)).toFixed(1)}px,0)`;
      }
      // image d'aperçu des univers : suit le pointeur avec inertie et s'incline selon la vitesse
      if (peekPos.on || peek.classList.contains('on')) {
        const dx = peekPos.tx - peekPos.x, dy = peekPos.ty - peekPos.y;
        peekPos.x += dx * 0.12; peekPos.y += dy * 0.12;
        peek.style.transform = `translate3d(${(peekPos.x + 28).toFixed(1)}px,${(peekPos.y - peek.offsetHeight / 2).toFixed(1)}px,0)`;
        peekInner.style.setProperty('--pry', clamp(dx * 0.12, -14, 14).toFixed(2) + 'deg');
        peekInner.style.setProperty('--prx', clamp(-dy * 0.12, -10, 10).toFixed(2) + 'deg');
        peekInner.style.setProperty('--ps', peekPos.on ? 1 : 0.9);
      }
      const fr = footWord.parentElement.getBoundingClientRect();
      if (fr.top < vh) footWord.style.transform = `translate3d(0,${(clamp((fr.top - vh * 0.6) / vh, 0, 1) * 60).toFixed(1)}px,0)`;
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  syncSelection(false);
})();
