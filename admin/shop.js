/* ==========================================================
   TIKADO — administration : boutique (produits, univers, mise en page, textes, images)
   ========================================================== */
(() => {
  'use strict';
  const A = window.A, { $, $$, esc } = A;
  const V = A.views = {}, X = A.acts = {}, FORMS = A.forms = {}, MOVES = A.moves = {};
  const F = A.ui = { view: 'dashboard', pq: '', pcat: '', pflt: '', psort: 'manual', psel: new Set() };

  A.th = p => p.th || p.img || `assets/products/thumb/${p.id}.webp`;
  A.full = p => p.img || `assets/products/${p.id}.webp`;
  A.prod = id => A.S.products.find(p => p.id === id);
  A.cat = id => A.S.cats.find(c => c.id === id);
  A.catLabel = id => (A.cat(id) || {}).label || id;
  const low = p => p.stock != null && p.stock <= (A.C.prefs.lowStock ?? 2);
  const move = (arr, from, to) => { if (to < 0 || to >= arr.length || from === to) return; arr.splice(to, 0, arr.splice(from, 1)[0]); };
  const opt = (v, l, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`;
  A.opt = opt;
  /* champ de formulaire */
  A.f = (label, name, value, o = {}) => `<label class="fld${o.cls ? ' ' + o.cls : ''}"><span>${label}</span>${
    o.opts ? `<select name="${name}">${o.opts.map(x => opt(x[0], x[1], value)).join('')}</select>`
    : o.rows ? `<textarea name="${name}" rows="${o.rows}" placeholder="${esc(o.ph || '')}">${esc(value ?? '')}</textarea>`
    : `<input name="${name}" type="${o.type || 'text'}" value="${esc(value ?? '')}" placeholder="${esc(o.ph || '')}"${o.req ? ' required' : ''}${o.step ? ` step="${o.step}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.type === 'number' ? ' inputmode="decimal"' : ''} autocomplete="off">`
  }${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
  A.chk = (label, name, on) => `<label class="chk"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  A.empty = (t, s) => `<div class="empty"><b>${t}</b>${s ? `<p>${s}</p>` : ''}</div>`;
  A.head = (title, sub, actions = '') => `<header class="vhead"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="vacts">${actions}</div></header>`;

  /* ---------- sélecteur de produits ---------- */
  let pickState = null;
  A.pick = ({ title = 'Choisir des pièces', multi = true, selected = [], cat = '' } = {}) => new Promise(res => {
    const d = $('#picker');
    let done = false; const fin = v => { if (!done) { done = true; res(v); } };
    pickState = { multi, sel: new Set(selected), cat, q: '', res: fin };
    d.onclose = () => fin(null);
    d.innerHTML = `<div class="sheet-head"><h2>${title}</h2><button class="x" type="button" data-act="pickClose">Fermer</button></div>
      <div class="pick-bar"><input type="search" placeholder="Rechercher une pièce" data-in="pickQ"><select data-ch="pickCat">${opt('', 'Tous les univers', cat)}${A.S.cats.map(c => opt(c.id, c.label, cat)).join('')}</select></div>
      <div class="pick-grid" id="pickGrid"></div>
      <div class="sheet-foot">${multi ? '<span id="pickN"></span><button class="btn" type="button" data-act="pickOk">Valider</button>' : ''}</div>`;
    drawPick(); d.showModal();
  });
  function drawPick() {
    const s = pickState, q = s.q.toLowerCase();
    const l = A.S.products.filter(p => (!s.cat || p.cat === s.cat) && (!q || (p.name + ' ' + p.id).toLowerCase().includes(q)));
    $('#pickGrid').innerHTML = l.map(p => `<button type="button" class="pick${s.sel.has(p.id) ? ' on' : ''}" data-act="pickT:${p.id}"><img src="${A.src(A.th(p))}" alt="" loading="lazy"><span>${esc(p.name)}</span></button>`).join('') || A.empty('Aucune pièce');
    const n = $('#pickN'); if (n) n.textContent = `${s.sel.size} sélectionnée${s.sel.size > 1 ? 's' : ''}`;
  }
  X.pickQ = el => { pickState.q = el.value; drawPick(); };
  X.pickCat = el => { pickState.cat = el.value; drawPick(); };
  X.pickT = (el, e, id) => {
    const s = pickState;
    if (!s.multi) { $('#picker').close(); s.res([id]); return; }
    s.sel.has(id) ? s.sel.delete(id) : s.sel.add(id); el.classList.toggle('on'); $('#pickN').textContent = `${s.sel.size} sélectionnée${s.sel.size > 1 ? 's' : ''}`;
  };
  X.pickOk = () => { $('#picker').close(); pickState.res([...pickState.sel]); };
  X.pickClose = () => { $('#picker').close(); pickState.res(null); };

  /* ==========================================================
     Produits
     ========================================================== */
  function plist() {
    const q = F.pq.trim().toLowerCase();
    let l = A.S.products.map((p, i) => ({ p, i })).filter(({ p }) =>
      (!F.pcat || p.cat === F.pcat) &&
      (!q || [p.name, p.id, p.sku, p.tags].join(' ').toLowerCase().includes(q)) &&
      (!F.pflt || (F.pflt === 'visible' ? !p.hidden : F.pflt === 'hidden' ? p.hidden : F.pflt === 'featured' ? p.featured : F.pflt === 'noprice' ? !(p.price > 0)
        : F.pflt === 'low' ? low(p) : F.pflt === 'out' ? p.stock === 0 : F.pflt === 'promo' ? p.old > p.price : true)));
    const s = { name: (a, b) => a.p.name.localeCompare(b.p.name, 'fr'), 'price-asc': (a, b) => (a.p.price || 0) - (b.p.price || 0), 'price-desc': (a, b) => (b.p.price || 0) - (a.p.price || 0),
      stock: (a, b) => (a.p.stock ?? 1e9) - (b.p.stock ?? 1e9), recent: (a, b) => b.i - a.i }[F.psort];
    if (s) l.sort(s);
    return l;
  }
  const manual = () => F.psort === 'manual' && !F.pq && !F.pcat && !F.pflt;
  V.products = {
    title: 'Produits',
    render() {
      const l = plist(), S = A.S, man = manual();
      const sel = [...F.psel].filter(id => A.prod(id));
      return A.head('Produits', `${S.products.length} pièces · ${S.products.filter(p => !p.hidden).length} visibles · ${S.products.filter(p => !(p.price > 0)).length} sans prix`,
        `<button class="btn ghost" data-act="pcsvIn">Importer CSV</button><button class="btn ghost" data-act="pcsvOut">Exporter CSV</button><button class="btn" data-act="pnew">Nouveau produit</button>`) +
      `<div class="bar">
        <input type="search" placeholder="Rechercher par nom, référence, étiquette" value="${esc(F.pq)}" data-in="pf:pq" data-keep="pq">
        <select data-ch="pf:pcat">${opt('', 'Tous les univers', F.pcat)}${S.cats.map(c => opt(c.id, c.label, F.pcat)).join('')}</select>
        <select data-ch="pf:pflt">${[['', 'Tout'], ['visible', 'Visibles'], ['hidden', 'Masqués'], ['featured', 'En vedette'], ['noprice', 'Sans prix'], ['promo', 'En promotion'], ['low', 'Stock bas'], ['out', 'Épuisés']].map(x => opt(x[0], x[1], F.pflt)).join('')}</select>
        <select data-ch="pf:psort">${[['manual', 'Ordre du site'], ['recent', 'Plus récents'], ['name', 'Nom'], ['price-asc', 'Prix croissant'], ['price-desc', 'Prix décroissant'], ['stock', 'Stock']].map(x => opt(x[0], x[1], F.psort)).join('')}</select>
      </div>
      ${sel.length ? `<div class="bulk"><b>${sel.length} sélectionné${sel.length > 1 ? 's' : ''}</b>
        <button data-act="pbulk:show">Afficher</button><button data-act="pbulk:hide">Masquer</button><button data-act="pbulk:feat">Vedette</button>
        <button data-act="pbulk:price">Prix ± %</button><button data-act="pbulk:setprice">Fixer le prix</button><button data-act="pbulk:cat">Changer d'univers</button><button data-act="pbulk:badge">Étiquette</button>
        <button data-act="pbulk:del" class="danger">Supprimer</button><button data-act="pbulk:none">Annuler</button></div>` : ''}
      ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th><input type="checkbox" data-ch="pselAll"${l.length && l.every(({ p }) => F.psel.has(p.id)) ? ' checked' : ''} aria-label="Tout sélectionner"></th><th></th><th>Pièce</th><th>Prix (${esc(S.shop.symbol)})</th><th>Stock</th><th>Site</th><th>Vedette</th><th>${man ? 'Ordre' : ''}</th></tr></thead><tbody>
        ${l.map(({ p, i }) => `<tr${man ? ` draggable="true" data-drag="prod" data-idx="${i}"` : ''} class="${p.hidden ? 'off' : ''}">
          <td><input type="checkbox" data-ch="psel:${p.id}"${F.psel.has(p.id) ? ' checked' : ''} aria-label="Sélectionner"></td>
          <td><button class="thumb" data-act="pedit:${p.id}"><img src="${A.src(A.th(p))}" alt="" loading="lazy"></button></td>
          <td class="main"><button class="link" data-act="pedit:${p.id}">${esc(p.name)}</button><small>${esc(A.catLabel(p.cat))} · ${esc(p.id)}${p.badge ? ` · <i>${esc(p.badge)}</i>` : ''}${p.old > p.price ? ` · <s>${A.nf(p.old)}</s>` : ''}</small></td>
          <td><input class="cell" inputmode="decimal" value="${p.price ?? ''}" placeholder="—" data-ch="pset:${p.id}:price" aria-label="Prix"></td>
          <td><input class="cell sm${low(p) ? ' warn' : ''}" inputmode="numeric" value="${p.stock ?? ''}" placeholder="∞" data-ch="pset:${p.id}:stock" aria-label="Stock"></td>
          <td><button class="tog${p.hidden ? '' : ' on'}" data-act="ptog:${p.id}:hidden">${p.hidden ? 'Masqué' : 'Visible'}</button></td>
          <td><button class="star${p.featured ? ' on' : ''}" data-act="ptog:${p.id}:featured" aria-label="Vedette">★</button></td>
          <td>${man ? `<div class="mv"><button data-act="mv:prod:${i}:-1" aria-label="Monter">↑</button><button data-act="mv:prod:${i}:1" aria-label="Descendre">↓</button><button data-act="mv:prod:${i}:top" aria-label="Placer en premier">⇡</button></div>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>` : A.empty('Aucun produit ne correspond', 'Modifie la recherche ou les filtres.')}`;
    },
  };
  X.pf = (el, e, k) => { F[k] = el.value; A.render(); };
  X.psel = (el, e, id) => { el.checked ? F.psel.add(id) : F.psel.delete(id); A.render(); };
  X.pselAll = el => { plist().forEach(({ p }) => el.checked ? F.psel.add(p.id) : F.psel.delete(p.id)); A.render(); };
  X.pset = (el, e, id, k) => { const p = A.prod(id), n = A.num(el.value); p[k] = n == null ? null : k === 'stock' ? Math.max(0, Math.round(n)) : Math.max(0, n); A.saveSite(); };
  X.ptog = (el, e, id, k) => { const p = A.prod(id); p[k] = !p[k]; if (!p[k]) delete p[k]; A.saveSite(); A.render(); };
  MOVES.prod = (from, to) => { move(A.S.products, from, to); A.saveSite(); };
  X.pbulk = async (el, e, what) => {
    const ps = [...F.psel].map(A.prod).filter(Boolean);
    if (what === 'none') F.psel.clear();
    else if (what === 'show') ps.forEach(p => delete p.hidden);
    else if (what === 'hide') ps.forEach(p => p.hidden = true);
    else if (what === 'feat') { const on = !ps.every(p => p.featured); ps.forEach(p => on ? p.featured = true : delete p.featured); }
    else if (what === 'price') {
      const v = A.num(prompt('Variation en % (ex. 10 pour +10 %, -15 pour −15 %)')); if (v == null) return;
      ps.forEach(p => { if (p.price > 0) p.price = Math.round(p.price * (1 + v / 100)); });
    } else if (what === 'setprice') { const v = A.num(prompt(`Prix pour ${ps.length} produit${ps.length > 1 ? 's' : ''} (${A.S.shop.symbol})`)); if (v == null) return; ps.forEach(p => p.price = v); }
    else if (what === 'cat') {
      const v = prompt('Univers : ' + A.S.cats.map(c => c.id).join(', ')); if (!v) return;
      if (!A.cat(v.trim())) return A.toast('Univers inconnu', true); ps.forEach(p => p.cat = v.trim());
    } else if (what === 'badge') { const v = prompt('Étiquette (Nouveau, Promo, Épuisé… laisser vide pour retirer)'); if (v == null) return; ps.forEach(p => v.trim() ? p.badge = v.trim() : delete p.badge); }
    else if (what === 'del') {
      if (!confirm(`Supprimer définitivement ${ps.length} produit${ps.length > 1 ? 's' : ''} ?`)) return;
      ps.forEach(p => removeProduct(p.id)); F.psel.clear(); A.log(`${ps.length} produit(s) supprimé(s)`);
    }
    A.saveSite(); A.render();
  };
  function removeProduct(id) {
    const S = A.S; S.products = S.products.filter(p => p.id !== id);
    S.ring = S.ring.filter(x => x !== id); S.tunnel = S.tunnel.filter(x => x !== id);
  }

  /* ---------- fiche produit ---------- */
  let tmpImg = null;
  function productSheet(p, isNew) {
    tmpImg = null;
    const S = A.S, margin = p.price > 0 && p.cost > 0 ? Math.round((1 - p.cost / p.price) * 100) : null;
    const [px, py] = (p.pos || '50% 14%').split(' ').map(parseFloat);
    A.sheet(`<form data-form="product" data-id="${esc(p.id || '')}">
      <div class="sheet-head"><h2>${isNew ? 'Nouveau produit' : 'Modifier le produit'}</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div>
      <div class="sheet-body cols">
        <div class="pimg">
          <button type="button" class="focal" id="pFocal" data-act="pfocal" title="Clique pour choisir le point à garder visible"><img id="pPrev" src="${p.id ? A.src(A.full(p)) : ''}" alt=""><i id="pDot" style="left:${px}%;top:${py}%"></i></button>
          <input type="hidden" name="pos" value="${esc(p.pos || '')}">
          <button type="button" class="btn ghost" data-act="pimg">${isNew ? 'Choisir une photo' : 'Remplacer la photo'}</button>
          <small>La photo est redimensionnée et compressée automatiquement. Clique sur l'image pour régler le cadrage.</small>
          ${isNew ? '' : `<div class="pflags"><button type="button" class="tog${S.ring.includes(p.id) ? ' on' : ''}" data-act="pshow:${p.id}:ring">Défilé</button><button type="button" class="tog${S.tunnel.includes(p.id) ? ' on' : ''}" data-act="pshow:${p.id}:tunnel">Galerie</button></div>`}
        </div>
        <div class="grid2">
          ${A.f('Nom', 'name', p.name, { req: 1, cls: 'span2' })}
          ${A.f('Univers', 'cat', p.cat, { opts: S.cats.map(c => [c.id, c.label]) })}
          ${A.f('Étiquette', 'badge', p.badge, { opts: [['', 'Aucune'], ['Nouveau', 'Nouveau'], ['Promo', 'Promo'], ['Exclusif', 'Exclusif'], ['Dernières pièces', 'Dernières pièces'], ['Épuisé', 'Épuisé']] })}
          ${A.f(`Prix (${esc(S.shop.symbol)})`, 'price', p.price, { type: 'number', step: 'any' })}
          ${A.f('Ancien prix (barré)', 'old', p.old, { type: 'number', step: 'any' })}
          ${A.f('Coût d\'achat', 'cost', p.cost, { type: 'number', step: 'any', hint: margin != null ? `Marge : ${margin} %` : 'Privé — sert au calcul du bénéfice' })}
          ${A.f('Stock', 'stock', p.stock, { type: 'number', step: '1', hint: 'Vide = non suivi' })}
          ${A.f('Référence interne', 'sku', p.sku)}
          ${A.f('Tailles', 'sizes', p.sizes, { ph: 'S, M, L' })}
          ${A.f('Coloris', 'colors', p.colors, { ph: 'Noir, Beige' })}
          ${A.f('Étiquettes de recherche', 'tags', p.tags, { ph: 'soirée, été' })}
          ${A.f('Description', 'desc', p.desc, { rows: 3, cls: 'span2' })}
          <div class="span2 row">${A.chk('Visible sur le site', 'visible', !p.hidden)}${A.chk('En vedette (affiché en premier)', 'featured', p.featured)}</div>
        </div>
      </div>
      <div class="sheet-foot">${isNew ? '' : `<button type="button" class="btn ghost danger" data-act="pdel:${p.id}">Supprimer</button><button type="button" class="btn ghost" data-act="pdup:${p.id}">Dupliquer</button>`}<span class="grow"></span><button class="btn" type="submit">Enregistrer</button></div>
    </form>`, 'wide');
  }
  X.pnew = () => productSheet({ cat: F.pcat || A.S.cats[0].id }, true);
  X.pedit = (el, e, id) => { const p = A.prod(id); if (p) productSheet(p, false); };
  X.pfocal = (el, e) => {
    const r = el.getBoundingClientRect(), x = Math.round((e.clientX - r.left) / r.width * 100), y = Math.round((e.clientY - r.top) / r.height * 100);
    $('#pDot').style.cssText = `left:${x}%;top:${y}%`; el.closest('form').pos.value = `${x}% ${y}%`;
  };
  X.pimg = async () => {
    const file = await A.pickFile('image/*'); if (!file) return;
    try {
      const big = await A.processImage(file, { max: 1600 }), small = await A.processImage(file, { max: 640, q: 0.8 });
      tmpImg = { big, small, r: +(big.w / big.h).toFixed(3) };
      $('#pPrev').src = URL.createObjectURL(big.blob);
      A.toast(`Photo prête (${Math.round(big.blob.size / 1024)} Ko)`);
    } catch { A.toast('Image illisible', true); }
  };
  X.pshow = (el, e, id, k) => { const a = A.S[k], i = a.indexOf(id); i < 0 ? a.push(id) : a.splice(i, 1); el.classList.toggle('on'); A.saveSite(); };
  FORMS.product = async (d, form) => {
    const id = form.dataset.id, isNew = !id;
    if (isNew && !tmpImg) return A.toast('Ajoute une photo pour ce produit', true);
    const p = isNew ? { id: `${d.cat}-${A.uid()}`, r: 0.75 } : A.prod(id);
    Object.assign(p, { name: d.name.trim(), cat: d.cat });
    ['price', 'old', 'cost', 'stock'].forEach(k => { const n = A.num(d[k]); n == null ? delete p[k] : p[k] = k === 'stock' ? Math.round(n) : n; });
    ['sku', 'sizes', 'colors', 'tags', 'desc', 'badge', 'pos'].forEach(k => { d[k] && d[k].trim() ? p[k] = d[k].trim() : delete p[k]; });
    d.visible ? delete p.hidden : p.hidden = true;
    d.featured ? p.featured = true : delete p.featured;
    if (tmpImg) {
      const v = A.uid();
      p.img = `assets/uploads/${p.id}-${v}.${tmpImg.big.ext}`; p.th = `assets/uploads/${p.id}-${v}-s.${tmpImg.small.ext}`; p.r = tmpImg.r;
      await A.pend.put(p.img, tmpImg.big.blob); await A.pend.put(p.th, tmpImg.small.blob);
    }
    if (isNew) { A.S.products.unshift(p); A.log(`Produit ajouté : ${p.name}`); }
    A.saveSite(); A.closeSheet(); A.render(); A.toast('Produit enregistré');
  };
  X.pdel = (el, e, id) => { const p = A.prod(id); if (!confirm(`Supprimer « ${p.name} » ?`)) return; removeProduct(id); A.log(`Produit supprimé : ${p.name}`); A.saveSite(); A.closeSheet(); A.render(); };
  X.pdup = (el, e, id) => {
    const p = A.prod(id), c = { ...A.clone(p), id: `${p.cat}-${A.uid()}`, name: p.name + ' (copie)', hidden: true };
    c.img = A.full(p); c.th = A.th(p);
    A.S.products.splice(A.S.products.indexOf(p) + 1, 0, c); A.saveSite(); A.closeSheet(); A.render(); A.toast('Copie créée (masquée)');
  };
  const PCOLS = ['id', 'name', 'cat', 'price', 'old', 'cost', 'stock', 'sku', 'sizes', 'colors', 'tags', 'badge', 'hidden', 'featured', 'desc'];
  X.pcsvOut = () => A.download(`tikado-produits-${A.today()}.csv`, A.csv([PCOLS, ...A.S.products.map(p => PCOLS.map(k => k === 'hidden' || k === 'featured' ? (p[k] ? 1 : 0) : p[k] ?? ''))]), 'text/csv');
  X.pcsvIn = async () => {
    const f = await A.pickFile('.csv,text/csv'); if (!f) return;
    const rows = A.parseCsv(await f.text()), head = rows.shift().map(h => h.trim().toLowerCase()), ix = head.indexOf('id');
    if (ix < 0) return A.toast('Colonne « id » absente du fichier', true);
    let n = 0, skip = 0;
    rows.forEach(r => {
      const p = A.prod((r[ix] || '').trim()); if (!p) { skip++; return; }
      head.forEach((h, i) => {
        if (h === 'id' || !PCOLS.includes(h) || r[i] === undefined) return;
        const v = r[i].trim();
        if (['price', 'old', 'cost', 'stock'].includes(h)) { const x = A.num(v); x == null ? delete p[h] : p[h] = x; }
        else if (h === 'hidden' || h === 'featured') { /^(1|oui|true)$/i.test(v) ? p[h] = true : delete p[h]; }
        else if (h === 'cat') { if (A.cat(v)) p.cat = v; }
        else if (h === 'name') { if (v) p.name = v; }
        else v ? p[h] = v : delete p[h];
      });
      n++;
    });
    A.saveSite(); A.render(); A.log(`Import CSV : ${n} produit(s) mis à jour`);
    A.toast(`${n} produit${n > 1 ? 's' : ''} mis à jour` + (skip ? ` · ${skip} ligne${skip > 1 ? 's' : ''} ignorée${skip > 1 ? 's' : ''} (référence inconnue)` : ''));
  };

  /* ==========================================================
     Univers
     ========================================================== */
  V.cats = {
    title: 'Univers',
    render() {
      const S = A.S;
      return A.head('Univers', 'Les catégories de la boutique, dans l\'ordre où elles apparaissent sur le site.', '<button class="btn" data-act="cnew">Nouvel univers</button>') +
        `<div class="cards">${S.cats.map((c, i) => {
          const n = S.products.filter(p => p.cat === c.id).length, cov = A.prod(c.cover) || S.products.find(p => p.cat === c.id);
          return `<article class="card crow${c.hidden ? ' off' : ''}" draggable="true" data-drag="cat" data-idx="${i}">
            <button class="thumb lg" data-act="ccover:${i}" title="Changer l'image de couverture">${cov ? `<img src="${A.src(A.th(cov))}" alt="">` : ''}</button>
            <div class="grow">
              <input class="line big" value="${esc(c.label)}" data-ch="cset:${i}:label" aria-label="Nom de l'univers">
              <input class="line" value="${esc(c.text || '')}" placeholder="Phrase d'accroche" data-ch="cset:${i}:text" aria-label="Phrase d'accroche">
              <small>${n} pièce${n > 1 ? 's' : ''} · identifiant ${esc(c.id)}</small>
            </div>
            <div class="mv"><button class="tog${c.hidden ? '' : ' on'}" data-act="ctog:${i}">${c.hidden ? 'Masqué' : 'Visible'}</button><button data-act="mv:cat:${i}:-1" aria-label="Monter">↑</button><button data-act="mv:cat:${i}:1" aria-label="Descendre">↓</button><button data-act="cdel:${i}" aria-label="Supprimer">×</button></div>
          </article>`;
        }).join('')}</div>`;
    },
  };
  X.cset = (el, e, i, k) => { A.S.cats[i][k] = el.value.trim(); A.saveSite(); };
  X.ctog = (el, e, i) => { const c = A.S.cats[i]; c.hidden ? delete c.hidden : c.hidden = true; A.saveSite(); A.render(); };
  X.ccover = async (el, e, i) => { const c = A.S.cats[i], r = await A.pick({ title: `Couverture — ${c.label}`, multi: false, cat: c.id }); if (r) { c.cover = r[0]; A.saveSite(); A.render(); } };
  X.cnew = () => {
    const name = (prompt('Nom du nouvel univers') || '').trim(); if (!name) return;
    let id = A.slug(name); while (A.cat(id)) id += '-2';
    A.S.cats.push({ id, label: name, text: '', cover: '' }); A.saveSite(); A.render(); A.toast('Univers créé — ajoute-lui des produits pour qu\'il apparaisse sur le site');
  };
  X.cdel = (el, e, i) => {
    const c = A.S.cats[i], n = A.S.products.filter(p => p.cat === c.id).length;
    if (n) return A.toast(`Déplace d'abord les ${n} pièces de cet univers`, true);
    if (confirm(`Supprimer l'univers « ${c.label} » ?`)) { A.S.cats.splice(i, 1); A.saveSite(); A.render(); }
  };
  MOVES.cat = (from, to) => { move(A.S.cats, from, to); A.saveSite(); };

  /* ==========================================================
     Mise en page
     ========================================================== */
  const SECT = { histoire: ['Histoire', 'Panneau tournant et présentation'], defile: ['Défilé', 'Carrousel 3D'], galerie: ['Galerie', 'Traversée en profondeur sur fond vert'], univers: ['Univers', 'Liste des catégories'], boutique: ['Collection', 'Grille des produits'], engagements: ['Engagements', 'Prisme à trois faces'] };
  const chips = (key) => A.S[key].map((id, i) => { const p = A.prod(id); return p ? `<span class="chip" draggable="true" data-drag="${key}" data-idx="${i}"><img src="${A.src(A.th(p))}" alt=""><b>${esc(p.name)}</b><button data-act="mv:${key}:${i}:-1" aria-label="Avancer">←</button><button data-act="mv:${key}:${i}:1" aria-label="Reculer">→</button><button data-act="lrem:${key}:${i}" aria-label="Retirer">×</button></span>` : ''; }).join('');
  V.layout = {
    title: 'Mise en page',
    render() {
      const L = A.S.layout, B = A.S.bar;
      return A.head('Mise en page', 'L\'ordre des parties du site, les pièces mises en avant et le bandeau d\'annonce.') +
      `<section class="panel"><h2>Ordre des parties</h2><p class="hint">Fais glisser ou utilise les flèches. Une partie masquée disparaît aussi du menu.</p>
        <div class="list">${L.order.map((id, i) => `<div class="lrow${L.hidden.includes(id) ? ' off' : ''}" draggable="true" data-drag="sect" data-idx="${i}"><b class="n">${String(i + 1).padStart(2, '0')}</b><div class="grow"><strong>${SECT[id][0]}</strong><small>${SECT[id][1]}</small></div>
          <div class="mv"><button class="tog${L.hidden.includes(id) ? '' : ' on'}" data-act="stog:${id}">${L.hidden.includes(id) ? 'Masquée' : 'Visible'}</button><button data-act="mv:sect:${i}:-1" aria-label="Monter">↑</button><button data-act="mv:sect:${i}:1" aria-label="Descendre">↓</button></div></div>`).join('')}</div></section>
      <section class="panel"><h2>Pièces du défilé <small>${A.S.ring.length}</small></h2><p class="hint">8 à 14 pièces donnent le meilleur résultat.</p><div class="chips">${chips('ring')}</div><button class="btn ghost" data-act="ladd:ring">Choisir les pièces</button></section>
      <section class="panel"><h2>Pièces de la galerie <small>${A.S.tunnel.length}</small></h2><p class="hint">Elles défilent dans cet ordre pendant la traversée.</p><div class="chips">${chips('tunnel')}</div><button class="btn ghost" data-act="ladd:tunnel">Choisir les pièces</button></section>
      <section class="panel"><h2>Collection</h2><div class="grid3">
        <label class="fld"><span>Pièces par page</span><select data-ch="lset:page">${[8, 12, 16, 20, 24].map(n => opt(n, n, L.page)).join('')}</select></label>
        <label class="fld"><span>Classement</span><select data-ch="lset:sort">${[['mixed', 'Mélangé (varie les univers)'], ['manual', 'Ordre de la page Produits'], ['recent', 'Dernier de la liste en premier'], ['price-asc', 'Prix croissant'], ['price-desc', 'Prix décroissant'], ['name', 'Alphabétique']].map(x => opt(x[0], x[1], L.sort)).join('')}</select></label>
      </div></section>
      <section class="panel"><h2>Bandeau d'annonce</h2><p class="hint">Une ligne tout en haut du site : livraison offerte, soldes, nouveautés…</p><div class="grid3">
        <label class="chk"><input type="checkbox" data-ch="bset:on"${B.on ? ' checked' : ''}><span>Afficher le bandeau</span></label>
        <label class="fld span2"><span>Texte (*mot* = doré)</span><input value="${esc(B.text)}" data-ch="bset:text" placeholder="Livraison offerte dès 5 000 HTG"></label>
        <label class="fld span2"><span>Lien (facultatif)</span><input value="${esc(B.link)}" data-ch="bset:link" placeholder="#boutique"></label>
      </div></section>`;
    },
  };
  MOVES.sect = (from, to) => { move(A.S.layout.order, from, to); A.saveSite(); };
  MOVES.ring = (from, to) => { move(A.S.ring, from, to); A.saveSite(); };
  MOVES.tunnel = (from, to) => { move(A.S.tunnel, from, to); A.saveSite(); };
  X.stog = (el, e, id) => { const h = A.S.layout.hidden, i = h.indexOf(id); i < 0 ? h.push(id) : h.splice(i, 1); A.saveSite(); A.render(); };
  X.lrem = (el, e, k, i) => { A.S[k].splice(+i, 1); A.saveSite(); A.render(); };
  X.ladd = async (el, e, k) => { const r = await A.pick({ title: k === 'ring' ? 'Pièces du défilé' : 'Pièces de la galerie', selected: A.S[k] }); if (r) { A.S[k] = [...A.S[k].filter(id => r.includes(id)), ...r.filter(id => !A.S[k].includes(id))]; A.saveSite(); A.render(); } };
  X.lset = (el, e, k) => { A.S.layout[k] = k === 'page' ? +el.value : el.value; A.saveSite(); };
  X.bset = (el, e, k) => { A.S.bar[k] = k === 'on' ? el.checked : el.value.trim(); A.saveSite(); };

  /* ==========================================================
     Textes
     ========================================================== */
  const TG = [
    ['Menu', [['nav1', 'Lien 1'], ['nav2', 'Lien 2'], ['nav3', 'Lien 3'], ['nav4', 'Lien 4'], ['nav5', 'Lien 5']]],
    ['Histoire', [['hTitle', 'Titre'], ['beat1', 'Paragraphe 1', 3], ['beat2', 'Paragraphe 2', 3], ['beat3', 'Paragraphe 3', 3], ['hLink', 'Lien vers la collection']]],
    ['Défilé', [['ringHint', 'Indication']]],
    ['Galerie', [['gTitle', 'Titre'], ['tunnelHint', 'Indication'], ['quoteLabel', 'Sur-titre de la citation'], ['quote', 'Citation finale']]],
    ['Univers', [['uTitle', 'Titre']]],
    ['Collection', [['cTitle', 'Titre'], ['moreBtn', 'Bouton « voir plus »']]],
    ['Engagements', [['eTitle', 'Titre'], ['e1t', 'Engagement 1'], ['e1p', 'Texte 1', 2], ['e2t', 'Engagement 2'], ['e2p', 'Texte 2', 2], ['e3t', 'Engagement 3'], ['e3p', 'Texte 3', 2]]],
    ['Aperçu d\'un produit', [['qNote', 'Note', 2], ['qLine1', 'Ligne 1'], ['qLine2', 'Ligne 2']]],
    ['Sélection', [['drawerNote', 'Note', 2]]],
    ['Pied de page', [['footTag', 'Signature', 2], ['footInfo', 'Informations', 3]]],
  ];
  V.texts = {
    title: 'Textes',
    render() {
      const T = A.S.texts, n = Object.keys(T).length;
      return A.head('Textes', `Entoure un mot d'astérisques pour le mettre en italique coloré : *comme ceci*. ${n ? n + ' texte' + (n > 1 ? 's' : '') + ' personnalisé' + (n > 1 ? 's' : '') + '.' : ''}`, n ? '<button class="btn ghost" data-act="treset">Tout rétablir</button>' : '') +
        TG.map(([g, fs]) => `<section class="panel"><h2>${g}</h2><div class="grid2">${fs.map(([k, l, rows]) => `<label class="fld${rows ? ' span2' : ''}${k in T ? ' mod' : ''}"><span>${l}${k in T ? ` <button type="button" class="mini" data-act="tdef:${k}">Rétablir</button>` : ''}</span>${rows ? `<textarea rows="${rows}" data-ch="tset:${k}">${esc(T[k] ?? A.T0[k] ?? '')}</textarea>` : `<input value="${esc(T[k] ?? A.T0[k] ?? '')}" data-ch="tset:${k}">`}</label>`).join('')}</div></section>`).join('');
    },
  };
  X.tset = (el, e, k) => { const v = el.value.trim(); v === (A.T0[k] || '') || !v ? delete A.S.texts[k] : A.S.texts[k] = v; A.saveSite(); A.render(); };
  X.tdef = (el, e, k) => { delete A.S.texts[k]; A.saveSite(); A.render(); };
  X.treset = () => { if (confirm('Rétablir tous les textes d\'origine ?')) { A.S.texts = {}; A.saveSite(); A.render(); } };

  /* ==========================================================
     Images
     ========================================================== */
  const D = window.TIKADO_DEFAULTS;
  const SLOTS = [
    ['board', 0, 'Panneau d\'accueil — image 1', { max: 1600, ratio: 4 / 3 }], ['board', 1, 'Panneau d\'accueil — image 2', { max: 1600, ratio: 4 / 3 }], ['board', 2, 'Panneau d\'accueil — image 3', { max: 1600, ratio: 4 / 3 }],
    ['eng', 0, 'Engagement 1', { max: 1400 }], ['eng', 1, 'Engagement 2', { max: 1400 }], ['eng', 2, 'Engagement 3', { max: 1400 }],
    ['logo', null, 'Logo', { max: 900, type: 'image/png' }],
  ];
  const slotGet = (k, i) => i == null ? A.S.images[k] : A.S.images[k][i];
  const slotSet = (k, i, v) => { i == null ? A.S.images[k] = v : A.S.images[k][i] = v; };
  const slotDef = (k, i) => i == null ? D.images[k] : D.images[k][i];
  function usedPaths() { const u = new Set(); A.S.products.forEach(p => { p.img && u.add(p.img); p.th && u.add(p.th); }); const I = A.S.images; [...I.board, ...I.eng, I.logo].forEach(x => u.add(x)); return u; }
  V.images = {
    title: 'Images',
    render() {
      const used = usedPaths(), lib = new Set([...Object.keys(A.pend.list), ...(F.lib || [])].filter(p => p.startsWith('assets/uploads/')));
      [...used].filter(p => p.startsWith('assets/uploads/')).forEach(p => lib.add(p));
      A.del.forEach(p => lib.delete(p));
      return A.head('Images', 'Les visuels du site. Les photos des produits se changent depuis la fiche de chaque produit.') +
      `<section class="panel"><h2>Visuels du site</h2><p class="hint">Les trois images du panneau d'accueil sont recadrées au format 4:3.</p><div class="slots">${SLOTS.map(([k, i, label], n) => `<figure class="slot${k === 'logo' ? ' logo' : ''}"><div class="ph"><img src="${A.src(slotGet(k, i))}" alt=""></div><figcaption><b>${label}</b><span><button class="mini" data-act="iup:${n}">Remplacer</button>${k === 'eng' ? `<button class="mini" data-act="ipick:${n}">Photo d'un produit</button>` : ''}${slotGet(k, i) !== slotDef(k, i) ? `<button class="mini" data-act="idef:${n}">D'origine</button>` : ''}</span></figcaption></figure>`).join('')}</div></section>
      <section class="panel"><h2>Bibliothèque <small>${lib.size}</small></h2><p class="hint">Les images envoyées depuis l'administration. ${A.gh.on() ? '' : 'Connecte GitHub dans les réglages pour voir celles déjà publiées.'}</p>
        ${lib.size ? `<div class="lib">${[...lib].sort().reverse().map(p => `<figure><img src="${A.src(p)}" alt="" loading="lazy"><figcaption><small>${A.pend.list[p] && !A.pend.list[p].pub ? 'À publier' : used.has(p) ? 'Utilisée' : 'Inutilisée'}</small><span><button class="mini" data-act="icopy:${esc(p)}">Copier le lien</button>${used.has(p) ? '' : `<button class="mini" data-act="idel:${esc(p)}">Supprimer</button>`}</span></figcaption></figure>`).join('')}</div>` : A.empty('Aucune image envoyée pour l\'instant')}
      </section>`;
    },
    after() {
      if (A.gh.on() && !F.lib) A.gh.list('assets/uploads').then(r => { F.lib = (Array.isArray(r) ? r : []).map(x => x.path); if (F.view === 'images') A.render(); }).catch(() => { F.lib = []; });
    },
  };
  X.iup = async (el, e, n) => {
    const [k, i, , o] = SLOTS[n], file = await A.pickFile('image/*'); if (!file) return;
    try {
      const r = await A.processImage(file, o), path = `assets/uploads/${k}${i ?? ''}-${A.uid()}.${r.ext}`;
      await A.pend.put(path, r.blob); slotSet(k, i, path); A.saveSite(); A.render(); A.toast('Image remplacée — pense à publier');
    } catch { A.toast('Image illisible', true); }
  };
  X.ipick = async (el, e, n) => { const [k, i] = SLOTS[n], r = await A.pick({ title: 'Choisir la photo d\'un produit', multi: false }); if (r) { slotSet(k, i, A.full(A.prod(r[0]))); A.saveSite(); A.render(); } };
  X.idef = (el, e, n) => { const [k, i] = SLOTS[n]; slotSet(k, i, slotDef(k, i)); A.saveSite(); A.render(); };
  X.icopy = async (el, e, p) => { try { await navigator.clipboard.writeText(new URL('../' + p, location.href).href); A.toast('Lien copié'); } catch { A.toast('Copie impossible', true); } };
  X.idel = (el, e, p) => {
    if (!confirm('Supprimer cette image ?')) return;
    if (A.pend.list[p] && !A.pend.list[p].pub) A.pend.drop(p); else { A.del.push(p); A.ls.set('tikado:adm:del', A.del); }
    A.onDirty(); A.render();
  };
})();
