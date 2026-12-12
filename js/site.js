/* ==========================================================
   TIKADO — applique au site les réglages publiés par l'administration
   (js/site-data.js) ou, avec ?apercu, le brouillon enregistré dans ce navigateur.
   Chargé avant main.js.
   ========================================================== */
(() => {
  'use strict';
  const D = window.TIKADO_DEFAULTS || {};
  let S = window.TIKADO_SITE || null;
  const preview = /[?&]apercu\b/.test(location.search);
  if (preview) { try { const d = JSON.parse(localStorage.getItem('tikado:draft')); if (d && d.products) S = d; } catch { /* brouillon illisible */ } }
  S = S || {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = s => esc(s).replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- catalogue ---------- */
  const allCats = (S.cats || D.cats || []).filter(c => !c.hidden);
  const catIds = new Set(allCats.map(c => c.id));
  const products = (S.products || window.TIKADO_CATALOG || []).filter(p => !p.hidden && catIds.has(p.cat));
  const byId = Object.fromEntries(products.map(p => [p.id, p]));
  const cats = {};
  allCats.forEach(c => {
    const first = products.find(p => p.cat === c.id);
    if (first) cats[c.id] = { label: c.label, text: c.text || '', cover: byId[c.cover] ? c.cover : first.id };
  });
  window.TIKADO_CATALOG = products;

  const layout = Object.assign({}, D.layout, S.layout);
  const shop = Object.assign({}, D.shop, S.shop);
  const texts = Object.assign({}, D.texts, S.texts);
  const images = Object.assign({}, D.images, S.images);
  const fill = (ids, min) => {
    const out = (ids || []).filter(id => byId[id]);
    for (const p of products) { if (out.length >= min) break; if (!out.includes(p.id)) out.push(p.id); }
    return out;
  };
  window.TIKADO_CFG = {
    cats, layout, shop, texts, preview, fmt,
    ring: fill(S.ring || D.ring, Math.min(8, products.length)),
    tunnel: fill(S.tunnel || D.tunnel, Math.min(6, products.length)),
  };

  /* ---------- textes ---------- */
  $$('[data-t]').forEach(el => { const v = texts[el.dataset.t]; if (v != null && v !== '') el.innerHTML = fmt(v); });

  /* ---------- images ---------- */
  if (S.images) {
    const css = (images.board || []).map((u, i) => u ? `.h-slat span:nth-child(${i + 1}){background-image:url("${encodeURI(u)}")}` : '').join('');
    if (css) document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
    $$('#prism img').forEach((im, i) => { if (images.eng && images.eng[i]) im.src = images.eng[i]; });
    if (images.logo) $$('.brand img, .foot-logo').forEach(im => { im.src = images.logo; im.removeAttribute('width'); im.removeAttribute('height'); });
  }

  /* ---------- ordre et visibilité des parties ---------- */
  const main = $('main');
  const order = (layout.order || []).filter(id => document.getElementById(id));
  $$('main > section').forEach(s => { if (!order.includes(s.id)) order.push(s.id); });
  const hidden = new Set(layout.hidden || []);
  if (!Object.keys(cats).length) { hidden.add('univers'); hidden.add('boutique'); }
  order.forEach(id => main.appendChild(document.getElementById(id)));
  let first = true;
  order.forEach(id => {
    const el = document.getElementById(id);
    if (hidden.has(id)) { el.hidden = true; el.style.display = 'none'; $$(`a[href="#${id}"]`).forEach(a => { if (a.closest('.links, .footgrid')) a.remove(); }); return; }
    if (id === 'histoire' && !first) el.style.marginTop = '0';
    first = false;
  });
  const home = order.find(id => !hidden.has(id));
  if (home) $$('.brand, .foot-bottom a').forEach(a => a.setAttribute('href', '#' + home));

  /* ---------- bandeau d'annonce ---------- */
  const bar = Object.assign({}, D.bar, S.bar);
  if (bar.on && bar.text) {
    const el = document.createElement(bar.link ? 'a' : 'div');
    el.className = 'annonce'; el.innerHTML = fmt(bar.text);
    if (bar.link) el.href = bar.link;
    document.body.insertBefore(el, document.body.firstChild);
    document.documentElement.classList.add('has-annonce');
  }

  /* ---------- référencement ---------- */
  const seo = Object.assign({}, D.seo, S.seo);
  if (seo.title) document.title = seo.title;
  if (seo.desc) { const m = $('meta[name="description"]'); if (m) m.content = seo.desc; }

  /* ---------- coordonnées dans le pied de page ---------- */
  const lines = [];
  const wa = (shop.whatsapp || '').replace(/\D/g, '');
  if (wa) lines.push(`<a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp ${esc(shop.whatsapp)}</a>`);
  if (shop.phone) lines.push(`<a href="tel:${esc(shop.phone.replace(/[^\d+]/g, ''))}">${esc(shop.phone)}</a>`);
  if (shop.email) lines.push(`<a href="mailto:${esc(shop.email)}">${esc(shop.email)}</a>`);
  const soc = (v, base) => v ? `<a href="${/^https?:/.test(v) ? esc(v) : base + esc(v.replace(/^@/, ''))}" target="_blank" rel="noopener">` : '';
  if (shop.instagram) lines.push(soc(shop.instagram, 'https://instagram.com/') + 'Instagram</a>');
  if (shop.facebook) lines.push(soc(shop.facebook, 'https://facebook.com/') + 'Facebook</a>');
  if (shop.tiktok) lines.push(soc(shop.tiktok, 'https://tiktok.com/@') + 'TikTok</a>');
  if (shop.address) lines.push(esc(shop.address));
  if (shop.hours) lines.push(esc(shop.hours));
  const info = $('#footInfo');
  if (info && lines.length) { info.innerHTML = lines.join('<br>'); const l = $('#footInfoLabel'); if (l) l.textContent = 'Contact'; }

  if (preview) {
    const tag = document.createElement('div');
    tag.className = 'apercu-tag'; tag.textContent = 'Aperçu du brouillon — non publié';
    document.body.appendChild(tag);
  }
})();
