/* ==========================================================
   TIKADO — administration : outils, chiffrement, stockage, GitHub
   ========================================================== */
window.A = {};
(() => {
  'use strict';
  const A = window.A;
  const D = window.TIKADO_DEFAULTS;

  /* ---------- outils ---------- */
  A.$ = (s, r = document) => r.querySelector(s);
  A.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  A.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.uid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
  A.clone = o => JSON.parse(JSON.stringify(o));
  A.num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; };
  A.nf = n => Math.round(n || 0).toLocaleString('fr-FR').replace(/ | /g, ' ');
  A.money = n => `${A.nf(n)} ${A.S.shop.symbol || 'HTG'}`;
  A.slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
  A.today = () => new Date().toLocaleDateString('sv-SE');
  A.day = d => new Date(d).toLocaleDateString('sv-SE');
  A.fdate = d => d ? new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  A.ftime = d => new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  A.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  A.phone = s => String(s || '').replace(/\D/g, '');
  A.download = (name, data, type = 'text/plain') => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  A.csv = rows => '﻿' + rows.map(r => r.map(v => { v = String(v ?? ''); return /[";\n,]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\n');
  A.parseCsv = text => {
    text = text.replace(/^﻿/, '');
    const sep = (text.split('\n')[0].match(/;/g) || []).length >= (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(v => v.trim()));
  };
  A.pickFile = accept => new Promise(res => {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept });
    i.onchange = () => res(i.files[0] || null); i.click();
  });
  let toastT;
  A.toast = (msg, bad) => {
    const el = A.$('#toast'); el.textContent = msg; el.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), bad ? 5200 : 2600);
  };
  const ls = A.ls = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { A.toast('Stockage du navigateur plein ou indisponible', true); return false; } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignoré */ } },
  };

  /* ---------- chiffrement (WebCrypto) ---------- */
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = A.b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function pbkdf(secret, salt, iter) {
    const k = await crypto.subtle.importKey('raw', te.encode(secret), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: iter }, k, 256);
  }
  const importKey = bits => crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const secretOf = (email, pass) => email.trim().toLowerCase() + '\n' + pass;
  A.auth = () => { const a = window.TIKADO_AUTH, b = ls.get('tikado:adm:auth'); return b && b.rev > a.rev ? b : a; };
  let key = null;
  A.unlocked = () => !!key;
  A.login = async (email, pass) => {
    const au = A.auth(), secret = secretOf(email, pass);
    if (b64(await pbkdf(secret, au.salt, au.iter)) !== au.hash) return false;
    const bits = await pbkdf(secret, au.ksalt, au.iter);
    key = await importKey(bits);
    try { sessionStorage.setItem('tikado:adm:k', b64(bits)); sessionStorage.setItem('tikado:adm:t', Date.now()); } catch { /* ignoré */ }
    return true;
  };
  A.resume = async () => {
    try {
      const k = sessionStorage.getItem('tikado:adm:k'), t = +sessionStorage.getItem('tikado:adm:t');
      if (!k || Date.now() - t > A.lockMs()) return false;
      key = await importKey(unb64(k)); return true;
    } catch { return false; }
  };
  A.lock = () => { key = null; try { sessionStorage.removeItem('tikado:adm:k'); } catch { /* ignoré */ } };
  A.lockMs = () => (ls.get('tikado:adm:ui', {}).lock || 30) * 60000;
  A.touch = () => { try { sessionStorage.setItem('tikado:adm:t', Date.now()); } catch { /* ignoré */ } };
  A.encrypt = async (obj, k = key) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj)));
    return 'v1.' + b64(iv) + '.' + b64(ct);
  };
  A.decrypt = async (str, k = key) => {
    const [, iv, ct] = str.split('.');
    return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, k, unb64(ct))));
  };
  /* nouveau mot de passe : nouvelle empreinte + rechiffrement des données privées */
  A.changePassword = async (email, oldPass, newEmail, newPass) => {
    const au = A.auth();
    if (b64(await pbkdf(secretOf(email, oldPass), au.salt, au.iter)) !== au.hash) throw new Error('Identifiants actuels incorrects');
    const rnd = () => b64(crypto.getRandomValues(new Uint8Array(16)));
    const next = { rev: au.rev + 1, iter: au.iter, salt: rnd(), ksalt: rnd() };
    const secret = secretOf(newEmail, newPass);
    next.hash = b64(await pbkdf(secret, next.salt, next.iter));
    const bits = await pbkdf(secret, next.ksalt, next.iter);
    const text = `// Empreinte de connexion (aucun mot de passe en clair). Mise à jour par l'administration.\nwindow.TIKADO_AUTH = ${JSON.stringify(next)};\n`;
    const oldKey = key, newKey = await importKey(bits);
    const crmCipher = await A.encrypt(A.C, newKey);
    const ghCipher = await A.encrypt(A.gh.cfg, newKey);
    // l'empreinte et les données rechiffrées partent ensemble sur GitHub avant tout changement local
    await A.gh.commit(A.gh.cfg.branch, [{ path: 'admin/auth.js', text }], 'Administration : nouveaux identifiants');
    key = newKey;
    ls.set('tikado:adm:auth', next); ls.set('tikado:adm:crm', crmCipher); ls.set('tikado:adm:gh', ghCipher);
    try { sessionStorage.setItem('tikado:adm:k', b64(bits)); } catch { /* ignoré */ }
    try { await A.pushCrm(true); } catch { key = newKey; }
    void oldKey;
  };

  /* ---------- images en attente de publication (IndexedDB) ---------- */
  const urls = {};
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('tikado-admin', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pend');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('pend', mode), st = t.objectStore('pend'); const rq = fn(st); t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); }); };
  A.pend = {
    list: {},   // chemin → { blob, pub }
    async load() {
      try {
        const keys = await tx('readonly', s => s.getAllKeys()), vals = await tx('readonly', s => s.getAll());
        keys.forEach((k, i) => {
          if (vals[i].pub && Date.now() - vals[i].pub > 20 * 60000) { tx('readwrite', s => s.delete(k)); return; }
          this.list[k] = vals[i]; urls[k] = URL.createObjectURL(vals[i].blob);
        });
      } catch { /* IndexedDB indisponible : les images restent en mémoire */ }
    },
    async put(path, blob) { this.list[path] = { blob, pub: 0 }; urls[path] = URL.createObjectURL(blob); try { await tx('readwrite', s => s.put({ blob, pub: 0 }, path)); } catch { /* mémoire seule */ } },
    waiting() { return Object.entries(this.list).filter(([, v]) => !v.pub); },
    async published() { for (const [k, v] of this.waiting()) { v.pub = Date.now(); try { await tx('readwrite', s => s.put(v, k)); } catch { /* ignoré */ } } },
    async drop(path) { delete this.list[path]; try { await tx('readwrite', s => s.delete(path)); } catch { /* ignoré */ } },
  };
  A.src = path => !path ? '' : urls[path] || (/^(https?:|data:|blob:)/.test(path) ? path : '../' + path);

  /* redimensionne et compresse une image dans le navigateur */
  A.processImage = async (file, { max = 1600, ratio = 0, type = 'image/webp', q = 0.86 } = {}) => {
    const bmp = await (window.createImageBitmap ? createImageBitmap(file) : new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }));
    let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height;
    if (ratio) { if (sw / sh > ratio) { sw = Math.round(sh * ratio); sx = Math.round((bmp.width - sw) / 2); } else { sh = Math.round(sw / ratio); sy = Math.round((bmp.height - sh) / 2); } }
    const sc = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * sc), h = Math.round(sh * sc);
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
    cv.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
    let blob = await new Promise(r => cv.toBlob(r, type, q));
    if (!blob || (type === 'image/webp' && blob.type !== 'image/webp')) blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q));   // Safari ancien
    return { blob, w, h, ext: blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg' };
  };

  /* ---------- GitHub ---------- */
  const GH0 = { token: '', owner: 'elkreypapi', repo: 'tikado', branch: 'claude/friendly-cori-daxu8b', data: 'admin-data' };
  A.gh = {
    cfg: { ...GH0 },
    on() { return !!this.cfg.token; },
    async load() { const c = ls.get('tikado:adm:gh'); if (c) { try { this.cfg = { ...GH0, ...(await A.decrypt(c)) }; } catch { this.cfg = { ...GH0 }; } } },
    async save() { ls.set('tikado:adm:gh', await A.encrypt(this.cfg)); },
    async api(path, { method = 'GET', body, raw } = {}) {
      const r = await fetch(`https://api.github.com/repos/${this.cfg.owner}/${this.cfg.repo}${path}`, {
        method, cache: 'no-store',
        headers: { Authorization: 'Bearer ' + this.cfg.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!r.ok) {
        let m = ''; try { m = (await r.json()).message; } catch { /* ignoré */ }
        const e = new Error(r.status === 401 ? 'Jeton GitHub refusé ou expiré' : r.status === 403 ? 'Le jeton GitHub n\'a pas le droit d\'écrire dans ce dépôt' : r.status === 404 ? 'Introuvable sur GitHub (' + path.split('?')[0] + ')' : `GitHub : ${m || r.status}`);
        e.status = r.status; throw e;
      }
      return r.status === 204 ? null : raw ? r.text() : r.json();
    },
    async test() { const r = await this.api(''); if (!r.permissions || !r.permissions.push) throw new Error('Ce jeton peut lire le dépôt mais pas y écrire'); await this.api('/git/ref/heads/' + this.cfg.branch); return r; },
    /* un seul commit pour tous les fichiers : [{ path, text | blob | del }] */
    async commit(branch, files, message) {
      const ref = await this.api('/git/ref/heads/' + branch), base = ref.object.sha;
      const bc = await this.api('/git/commits/' + base), tree = [];
      for (const f of files) {
        if (f.del) { tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
        const content = f.blob ? b64(await f.blob.arrayBuffer()) : b64(te.encode(f.text));
        const bl = await this.api('/git/blobs', { method: 'POST', body: { content, encoding: 'base64' } });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: bl.sha });
      }
      const t = await this.api('/git/trees', { method: 'POST', body: { base_tree: bc.tree.sha, tree } });
      const c = await this.api('/git/commits', { method: 'POST', body: { message, tree: t.sha, parents: [base] } });
      await this.api('/git/refs/heads/' + branch, { method: 'PATCH', body: { sha: c.sha } });
      return c.sha;
    },
    async ensureData() {
      try { await this.api('/git/ref/heads/' + this.cfg.data); }
      catch (e) {
        if (e.status !== 404) throw e;
        const ref = await this.api('/git/ref/heads/' + this.cfg.branch);
        await this.api('/git/refs', { method: 'POST', body: { ref: 'refs/heads/' + this.cfg.data, sha: ref.object.sha } });
      }
    },
    read(branch, path) { return this.api(`/contents/${path}?ref=${encodeURIComponent(branch)}`, { raw: true }); },
    list(path) { return this.api(`/contents/${path}?ref=${encodeURIComponent(this.cfg.branch)}`).catch(e => { if (e.status === 404) return []; throw e; }); },
    history(path) { return this.api(`/commits?sha=${encodeURIComponent(this.cfg.branch)}&path=${path}&per_page=20`); },
  };

  /* ---------- contenu du site (public) ---------- */
  const toMark = html => { const d = document.createElement('div'); d.innerHTML = html.replace(/<em>([\s\S]*?)<\/em>/g, '*$1*').replace(/<br\s*\/?>/g, '\n'); return d.textContent.replace(/[ \t]+\n/g, '\n').trim(); };
  const fillDefaults = s => {
    s.products = s.products || window.TIKADO_CATALOG.map(p => ({ ...p }));
    s.cats = s.cats || A.clone(D.cats);
    s.ring = s.ring || [...D.ring]; s.tunnel = s.tunnel || [...D.tunnel];
    s.layout = { ...A.clone(D.layout), ...s.layout };
    s.images = { ...A.clone(D.images), ...s.images };
    s.shop = { ...D.shop, ...s.shop }; s.bar = { ...D.bar, ...s.bar }; s.seo = { ...D.seo, ...s.seo };
    s.texts = s.texts || {};
    return s;
  };
  A.fillDefaults = fillDefaults;
  A.loadSite = async () => {
    A.T0 = { ...D.texts };
    try {
      const doc = new DOMParser().parseFromString(await (await fetch('../index.html', { cache: 'no-store' })).text(), 'text/html');
      doc.querySelectorAll('[data-t]').forEach(el => { if (!(el.dataset.t in A.T0)) A.T0[el.dataset.t] = toMark(el.innerHTML); });
    } catch { /* textes par défaut indisponibles */ }
    const a = window.TIKADO_SITE, b = ls.get('tikado:adm:pub');
    const pub = a && b ? ((a.updated || '') >= (b.updated || '') ? a : b) : a || b;
    A.P = fillDefaults(pub ? A.clone(pub) : { v: 1, updated: null });
    const draft = ls.get('tikado:draft');
    A.S = fillDefaults(draft && draft.products ? draft : A.clone(A.P));
    A.del = ls.get('tikado:adm:del', []);
  };
  const strip = s => { const c = { ...s }; delete c.updated; return JSON.stringify(c); };
  A.dirty = () => strip(A.S) !== strip(A.P) || A.pend.waiting().length > 0 || A.del.length > 0;
  A.saveSite = () => { ls.set('tikado:draft', A.S); A.onDirty && A.onDirty(); };
  A.changes = () => {
    const out = [], S = A.S, P = A.P, j = JSON.stringify;
    const pm = Object.fromEntries(P.products.map(p => [p.id, j(p)])), sm = new Set(S.products.map(p => p.id));
    const add = S.products.filter(p => !pm[p.id]).length, rem = P.products.filter(p => !sm.has(p.id)).length;
    const mod = S.products.filter(p => pm[p.id] && pm[p.id] !== j(p)).length;
    if (add) out.push(`${add} produit${add > 1 ? 's' : ''} ajouté${add > 1 ? 's' : ''}`);
    if (mod) out.push(`${mod} produit${mod > 1 ? 's' : ''} modifié${mod > 1 ? 's' : ''}`);
    if (rem) out.push(`${rem} produit${rem > 1 ? 's' : ''} supprimé${rem > 1 ? 's' : ''}`);
    if (!add && !rem && !mod && j(S.products.map(p => p.id)) !== j(P.products.map(p => p.id))) out.push('Ordre des produits');
    if (j(S.cats) !== j(P.cats)) out.push('Univers');
    if (j(S.ring) !== j(P.ring)) out.push('Pièces du défilé');
    if (j(S.tunnel) !== j(P.tunnel)) out.push('Pièces de la galerie');
    if (j(S.layout) !== j(P.layout)) out.push('Mise en page');
    if (j(S.texts) !== j(P.texts)) out.push('Textes');
    if (j(S.images) !== j(P.images)) out.push('Images du site');
    if (j(S.shop) !== j(P.shop)) out.push('Informations et prix');
    if (j(S.bar) !== j(P.bar)) out.push('Bandeau d\'annonce');
    if (j(S.seo) !== j(P.seo)) out.push('Référencement');
    const n = A.pend.waiting().length; if (n) out.push(`${n} fichier${n > 1 ? 's' : ''} image à envoyer`);
    if (A.del.length) out.push(`${A.del.length} image${A.del.length > 1 ? 's' : ''} à supprimer`);
    return out;
  };
  A.publish = async message => {
    const S = A.S; S.updated = new Date().toISOString();
    const files = [{ path: 'js/site-data.js', text: `// Publié par l'administration TIKADO (/admin). Ne pas modifier à la main.\nwindow.TIKADO_SITE = ${JSON.stringify(S)};\n` }];
    A.pend.waiting().forEach(([path, v]) => files.push({ path, blob: v.blob }));
    A.del.forEach(path => files.push({ path, del: true }));
    await A.gh.commit(A.gh.cfg.branch, files, message || 'Mise à jour du site depuis l\'administration');
    A.P = A.clone(S); ls.set('tikado:adm:pub', A.P); ls.set('tikado:draft', S);
    await A.pend.published(); A.del = []; ls.set('tikado:adm:del', []);
    A.log('Site publié' + (message ? ' — ' + message : ''));
    A.onDirty && A.onDirty();
  };
  A.discard = () => { A.S = A.clone(A.P); ls.set('tikado:draft', A.S); A.pend.waiting().forEach(([k]) => A.pend.drop(k)); A.del = []; ls.set('tikado:adm:del', []); A.onDirty && A.onDirty(); };

  /* ---------- CRM (privé, chiffré) ---------- */
  const CRM0 = () => ({
    rev: 0, seq: 1000, customers: [], orders: [], tasks: [], promos: [], expenses: [], log: [],
    prefs: { lowStock: 2, vip: 25000, deliveryFee: 0 },
    templates: [
      { id: 't1', name: 'Confirmation de commande', text: 'Bonjour {prenom}, merci pour ta commande {numero} chez {boutique}. Total : {total}. Nous te tenons au courant pour la livraison.' },
      { id: 't2', name: 'Commande prête', text: 'Bonjour {prenom}, ta commande {numero} est prête. Dis-nous quand tu souhaites la recevoir.' },
      { id: 't3', name: 'Rappel de paiement', text: 'Bonjour {prenom}, il reste {solde} à régler sur ta commande {numero}. Merci !' },
      { id: 't4', name: 'Remerciement', text: 'Merci {prenom} pour ta confiance. Toute l\'équipe {boutique} espère que ta commande te plaît.' },
      { id: 't5', name: 'Nouveautés', text: 'Bonjour {prenom}, de nouvelles pièces viennent d\'arriver chez {boutique}. Viens les découvrir : {site}' },
    ],
  });
  A.loadCrm = async () => {
    A.C = CRM0();
    const c = ls.get('tikado:adm:crm');
    if (c) { try { A.C = { ...CRM0(), ...(await A.decrypt(c)) }; } catch { A.toast('Données clients illisibles avec ce mot de passe', true); } }
  };
  let pushT, pushing = false;
  A.sync = { state: 'local', at: 0 };
  A.saveCrm = async () => {
    A.C.rev = Date.now();
    ls.set('tikado:adm:crm', await A.encrypt(A.C));
    if (A.gh.on()) { A.sync.state = 'attente'; clearTimeout(pushT); pushT = setTimeout(() => A.pushCrm().catch(() => {}), 6000); }
    A.onSync && A.onSync();
  };
  A.pushCrm = async force => {
    if (!A.gh.on() || (pushing && !force)) return;
    pushing = true; A.sync.state = 'envoi'; A.onSync && A.onSync();
    try {
      await A.gh.ensureData();
      await A.gh.commit(A.gh.cfg.data, [{ path: 'data/crm.enc', text: JSON.stringify({ rev: A.C.rev, data: await A.encrypt(A.C) }) }], 'Données clients (chiffrées)');
      A.sync = { state: 'ok', at: Date.now() };
    } catch (e) { A.sync.state = 'erreur'; A.sync.error = e.message; throw e; }
    finally { pushing = false; A.onSync && A.onSync(); }
  };
  A.pullCrm = async () => {
    if (!A.gh.on()) return false;
    try {
      const r = JSON.parse(await A.gh.read(A.gh.cfg.data, 'data/crm.enc'));
      A.sync = { state: 'ok', at: Date.now() };
      if (r.rev > (A.C.rev || 0)) { A.C = { ...CRM0(), ...(await A.decrypt(r.data)) }; ls.set('tikado:adm:crm', r.data); return true; }
      if (r.rev < A.C.rev) A.pushCrm().catch(() => {});
    } catch (e) { if (e.status === 404) { if (A.C.rev) A.pushCrm().catch(() => {}); } else { A.sync.state = 'erreur'; A.sync.error = e.message; } }
    A.onSync && A.onSync();
    return false;
  };
  A.log = text => { A.C.log.unshift({ t: Date.now(), text }); A.C.log.length = Math.min(A.C.log.length, 400); A.saveCrm(); };
})();
