/* ==========================================================
   TIKADO — administration : connexion, navigation, tableau de bord, publication, réglages
   ========================================================== */
(() => {
  'use strict';
  const A = window.A, { $, $$, esc, opt } = A, V = A.views, X = A.acts, FORMS = A.forms, F = A.ui;
  const prefs = () => A.ls.get('tikado:adm:ui', {});
  const setPref = (k, v) => { const p = prefs(); p[k] = v; A.ls.set('tikado:adm:ui', p); };

  const NAV = [
    ['', [['dashboard', 'Tableau de bord']]],
    ['Boutique', [['products', 'Produits'], ['cats', 'Univers'], ['layout', 'Mise en page'], ['texts', 'Textes'], ['images', 'Images'], ['promos', 'Promotions']]],
    ['Clients', [['customers', 'Clients'], ['orders', 'Commandes'], ['tasks', 'Tâches'], ['messages', 'Messages']]],
    ['Gestion', [['expenses', 'Dépenses'], ['analytics', 'Analyses'], ['journal', 'Journal'], ['settings', 'Réglages']]],
  ];
  const badgeOf = v => v === 'orders' ? A.C.orders.filter(o => o.status === 'nouvelle').length : v === 'tasks' ? A.C.tasks.filter(t => !t.done && t.due && t.due <= A.today()).length : 0;

  /* ---------- rendu ---------- */
  const keyOf = el => el && (el.dataset.keep || el.dataset.ch || el.dataset.in || el.name);
  const refocus = (root, k, pos) => { if (!k) return; const el = $$('input,select,textarea', root).find(x => keyOf(x) === k); if (el) { el.focus(); if (pos != null && el.setSelectionRange && /text|search|tel|email/.test(el.type)) try { el.setSelectionRange(pos, pos); } catch { /* ignoré */ } } };
  A.render = () => {
    const v = V[F.view] || V.dashboard, ae = document.activeElement, k = $('#view').contains(ae) ? keyOf(ae) : null, pos = k && ae.selectionStart;
    $('#view').innerHTML = v.render(); v.after && v.after();
    refocus($('#view'), k, pos);
    $('#nav').innerHTML = NAV.map(([g, items]) => `${g ? `<small>${g}</small>` : ''}${items.map(([id, l]) => { const n = badgeOf(id); return `<button class="${id === F.view ? 'on' : ''}" data-act="go:${id}">${l}${n ? `<b>${n}</b>` : ''}</button>`; }).join('')}`).join('');
    document.title = `${v.title} — TIKADO Administration`;
    A.onDirty();
  };
  A.go = v => { F.view = V[v] ? v : 'dashboard'; history.replaceState(null, '', '#' + F.view); $('#app').classList.remove('menu'); A.render(); scrollTo(0, 0); };
  X.go = (el, e, v) => A.go(v);
  A.sheet = (html, cls = '') => {
    const d = $('#sheet'), ae = document.activeElement, k = d.open && d.contains(ae) ? keyOf(ae) : null, top = d.open ? ($('.sheet-body', d) || {}).scrollTop : 0;
    d.className = 'sheet ' + cls; d.innerHTML = html;
    if (!d.open) d.showModal();
    const b = $('.sheet-body', d); if (b && top) b.scrollTop = top;
    refocus(d, k);
  };
  A.closeSheet = () => { const d = $('#sheet'); if (d.open) d.close(); };
  X.closeSheet = A.closeSheet;
  A.onDirty = () => {
    if (!A.S) return;
    const c = A.changes(), b = $('#pubState');
    b.textContent = c.length ? `${c.length} modification${c.length > 1 ? 's' : ''} à publier` : 'Site à jour';
    b.classList.toggle('dirty', c.length > 0); $('#pubBtn').disabled = !c.length;
  };
  A.onSync = () => {
    const s = A.sync, el = $('#syncState'); if (!el) return;
    el.textContent = !A.gh.on() ? 'Données sur cet appareil' : s.state === 'envoi' || s.state === 'attente' ? 'Synchronisation…' : s.state === 'erreur' ? 'Synchronisation en échec' : 'Données synchronisées';
    el.className = 'state' + (s.state === 'erreur' ? ' bad' : ''); el.title = s.error || '';
  };

  /* ---------- événements délégués ---------- */
  const run = (attr, ev) => e => {
    const el = e.target.closest(`[${attr}]`); if (!el) return;
    const [name, ...args] = el.getAttribute(attr).split(':');
    if (!X[name]) return;
    if (ev === 'change') setTimeout(() => X[name](el, e, ...args), 0);   // laisse le focus passer au champ suivant avant de redessiner
    else X[name](el, e, ...args);
  };
  document.addEventListener('click', run('data-act', 'click'));
  document.addEventListener('input', run('data-in', 'input'));
  document.addEventListener('change', run('data-ch', 'change'));
  document.addEventListener('submit', e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)); FORMS[f.dataset.form](d, f);
  });
  $$('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

  /* glisser-déposer : réordonner une liste ou déposer dans une colonne */
  let drag = null;
  document.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('[data-drag],[data-dragid]'); if (!el) return;
    drag = el.dataset.drag ? { g: el.dataset.drag, i: +el.dataset.idx } : { id: el.dataset.dragid };
    e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ''); } catch { /* ignoré */ }
    el.classList.add('dragging');
  });
  const target = e => drag && e.target.closest && e.target.closest(drag.g ? `[data-drag="${drag.g}"]` : '[data-dropzone]');
  document.addEventListener('dragover', e => { const t = target(e); if (!t) return; e.preventDefault(); $$('.over').forEach(x => x !== t && x.classList.remove('over')); t.classList.add('over'); });
  document.addEventListener('drop', e => {
    const t = target(e); if (!t) return; e.preventDefault();
    if (drag.g) { A.moves[drag.g](drag.i, +t.dataset.idx); A.render(); }
    else { const [n, arg] = t.dataset.dropzone.split(':'); A.drops[n](drag.id, arg); }
  });
  document.addEventListener('dragend', () => { drag = null; $$('.dragging,.over').forEach(x => x.classList.remove('dragging', 'over')); });
  X.mv = (el, e, g, i, d) => { A.moves[g](+i, d === 'top' ? 0 : +i + +d); A.render(); };

  /* ==========================================================
     Tableau de bord
     ========================================================== */
  V.dashboard = {
    title: 'Tableau de bord',
    render() {
      const C = A.C, S = A.S, td = A.today(), m = td.slice(0, 7), live = C.orders.filter(o => o.status !== 'annulee');
      const mo = live.filter(o => o.date.startsWith(m)), ca = mo.reduce((t, o) => t + A.ototal(o).total, 0);
      const prevM = A.day(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15)).slice(0, 7), caPrev = live.filter(o => o.date.startsWith(prevM)).reduce((t, o) => t + A.ototal(o).total, 0);
      const todo = C.orders.filter(o => ['nouvelle', 'confirmee', 'preparee'].includes(o.status)).sort((a, b) => a.date.localeCompare(b.date));
      const tasks = C.tasks.filter(t => !t.done && t.due && t.due <= td), lowS = S.products.filter(p => p.stock != null && p.stock <= (C.prefs.lowStock ?? 2));
      const due = live.reduce((t, o) => t + A.ototal(o).due, 0), ch = A.changes(), noPrice = S.products.filter(p => !p.hidden && !(p.price > 0)).length;
      const bd = C.customers.filter(c => (c.birthday || '').slice(5) === td.slice(5));
      const h = new Date().getHours();
      return A.head(h < 12 ? 'Bonjour.' : h < 18 ? 'Bon après-midi.' : 'Bonsoir.', new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
        '<button class="btn ghost" data-act="cuNew">Nouveau client</button><button class="btn ghost" data-act="pnew">Nouveau produit</button><button class="btn" data-act="oNew">Nouvelle commande</button>') +
      `<div class="kpis">
        <div><small>Chiffre d'affaires du mois</small><b>${A.money(ca)}</b><em>${caPrev ? (ca >= caPrev ? '+' : '−') + Math.abs(Math.round((ca / caPrev - 1) * 100)) + ' % par rapport au mois dernier' : 'Mois dernier : —'}</em></div>
        <div><small>Commandes du mois</small><b>${mo.length}</b><em>Panier moyen ${A.money(mo.length ? ca / mo.length : 0)}</em></div>
        <div><small>À encaisser</small><b>${A.money(due)}</b><em>${live.filter(o => A.ototal(o).due > 0).length} commande(s) avec un solde</em></div>
        <div><small>Clients</small><b>${C.customers.length}</b><em>${C.customers.filter(c => A.day(c.created) >= A.day(Date.now() - 30 * 864e5)).length} nouveaux en 30 jours</em></div>
      </div>
      <section class="panel"><h2>Ventes des 14 derniers jours</h2>${A.cols(A.series(live, 14))}</section>
      <div class="two">
        <section class="panel"><h2>Commandes à traiter <small>${todo.length}</small></h2>${todo.length ? `<div class="list">${todo.slice(0, 6).map(o => { const c = A.cust(o.cid); return `<div class="lrow"><div class="grow"><strong><button class="link" data-act="oEdit:${o.id}">${esc(o.no)}</button> · ${esc(c ? c.name : '—')}</strong><small>${A.fdate(o.date)} · ${A.ST[o.status]} · ${A.money(A.ototal(o).total)}</small></div></div>`; }).join('')}</div>${todo.length > 6 ? '<button class="mini" data-act="go:orders">Tout voir</button>' : ''}` : '<p class="mut">Aucune commande en attente.</p>'}</section>
        <section class="panel"><h2>À faire aujourd'hui <small>${tasks.length}</small></h2>${tasks.length ? `<div class="list">${tasks.slice(0, 6).map(t => `<div class="lrow${t.due < td ? ' late' : ''}"><input type="checkbox" data-ch="tkDone:${t.id}" aria-label="Terminée"><div class="grow"><strong>${esc(t.text)}</strong><small>${A.fdate(t.due)}</small></div></div>`).join('')}</div>` : '<p class="mut">Rien de prévu.</p>'}${bd.length ? `<p class="note">Anniversaire aujourd'hui : ${bd.map(c => `<button class="link" data-act="cuEdit:${c.id}">${esc(c.name)}</button>`).join(', ')}</p>` : ''}</section>
        <section class="panel"><h2>Le site</h2><div class="list">
          <div class="lrow"><div class="grow"><strong>${ch.length ? `${ch.length} modification${ch.length > 1 ? 's' : ''} en attente` : 'Tout est publié'}</strong><small>${ch.length ? esc(ch.join(' · ')) : A.P.updated ? 'Dernière publication le ' + A.ftime(A.P.updated) : 'Aucune publication depuis l\'administration pour l\'instant'}</small></div>${ch.length ? '<button class="mini" data-act="publish">Publier</button>' : ''}</div>
          <div class="lrow"><div class="grow"><strong>${S.products.filter(p => !p.hidden).length} pièces en ligne</strong><small>${S.products.filter(p => p.hidden).length} masquées · ${noPrice} sans prix</small></div><button class="mini" data-act="go:products">Gérer</button></div>
          <div class="lrow"><div class="grow"><strong>${A.gh.on() ? 'GitHub connecté' : 'GitHub non connecté'}</strong><small>${A.gh.on() ? 'Les publications partent directement en ligne.' : 'Nécessaire pour publier et synchroniser entre appareils.'}</small></div>${A.gh.on() ? '' : '<button class="mini" data-act="go:settings">Connecter</button>'}</div>
        </div></section>
        <section class="panel"><h2>Stock bas <small>${lowS.length}</small></h2>${lowS.length ? `<div class="list">${lowS.slice(0, 6).map(p => `<div class="lrow"><img class="av" src="${A.src(A.th(p))}" alt=""><div class="grow"><strong><button class="link" data-act="pedit:${p.id}">${esc(p.name)}</button></strong><small>${p.stock === 0 ? 'Épuisé' : 'Reste ' + p.stock}</small></div></div>`).join('')}</div>` : '<p class="mut">Aucune alerte. Renseigne le stock d\'un produit pour le suivre.</p>'}</section>
      </div>
      <section class="panel"><h2>Activité récente</h2>${C.log.length ? `<ul class="tl">${C.log.slice(0, 8).map(x => `<li><small>${A.ftime(x.t)}</small>${esc(x.text)}</li>`).join('')}</ul>` : '<p class="mut">Rien pour l\'instant.</p>'}</section>`;
    },
  };

  /* ==========================================================
     Publication
     ========================================================== */
  X.preview = () => window.open('../?apercu', 'tikado-apercu');
  X.publish = () => {
    const ch = A.changes();
    if (!A.gh.on()) return A.sheet(`<div class="sheet-head"><h2>Publier</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div><div class="sheet-body"><p>Pour mettre tes changements en ligne, l'administration doit pouvoir écrire dans ton dépôt GitHub. Il suffit de le connecter une fois, depuis les réglages.</p><p class="hint">En attendant, tes changements sont enregistrés sur cet appareil et visibles avec le bouton « Aperçu ».</p></div><div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="toGh">Connecter GitHub</button></div>`);
    A.sheet(`<form data-form="publish"><div class="sheet-head"><h2>Publier le site</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div>
      <div class="sheet-body"><ul class="chg">${ch.map(c => `<li>${esc(c)}</li>`).join('')}</ul>${A.f('Note (facultatif)', 'msg', '', { ph: 'Nouveaux prix, arrivages de la semaine…' })}<p class="hint">Le site est mis à jour une à deux minutes après la publication.</p></div>
      <div class="sheet-foot"><button type="button" class="btn ghost danger" data-act="discard">Annuler mes modifications</button><span class="grow"></span><button class="btn" type="submit" id="pubGo">Publier maintenant</button></div></form>`);
  };
  X.toGh = () => { A.closeSheet(); A.go('settings'); setTimeout(() => { const el = $('#ghPanel'); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 60); };
  FORMS.publish = async d => {
    const b = $('#pubGo'); b.disabled = true; b.textContent = 'Publication…';
    try { await A.publish(d.msg.trim()); A.closeSheet(); A.render(); A.toast('Publié — en ligne dans une à deux minutes'); }
    catch (e) { b.disabled = false; b.textContent = 'Publier maintenant'; A.toast(e.message, true); }
  };
  X.discard = () => { if (confirm('Revenir à la version en ligne ? Toutes les modifications non publiées seront perdues.')) { A.discard(); A.closeSheet(); A.render(); A.toast('Modifications annulées'); } };

  /* ==========================================================
     Réglages
     ========================================================== */
  const sf = (label, k, o = {}) => `<label class="fld${o.cls ? ' ' + o.cls : ''}"><span>${label}</span><input value="${esc(A.S.shop[k] ?? '')}" data-ch="sset:${k}" placeholder="${esc(o.ph || '')}"${o.type ? ` type="${o.type}"` : ''}>${o.hint ? `<small>${o.hint}</small>` : ''}</label>`;
  V.settings = {
    title: 'Réglages',
    render() {
      const s = A.S.shop, g = A.gh.cfg, p = prefs(), cp = A.C.prefs;
      return A.head('Réglages', 'Les informations de la boutique et le fonctionnement de l\'administration.') +
      `<section class="panel"><h2>Boutique</h2><p class="hint">Ces coordonnées apparaissent dans le pied de page du site et sur les reçus.</p><div class="grid3">
        ${sf('Nom', 'name')}${sf('WhatsApp', 'whatsapp', { ph: '509 0000 0000', hint: 'Active le bouton « Commander sur WhatsApp »' })}${sf('Téléphone', 'phone')}
        ${sf('E-mail', 'email')}${sf('Instagram', 'instagram', { ph: '@tikado' })}${sf('Facebook', 'facebook')}
        ${sf('TikTok', 'tiktok', { ph: '@tikado' })}${sf('Adresse', 'address')}${sf('Horaires', 'hours', { ph: 'Lun – Sam, 9 h – 18 h' })}
      </div></section>
      <section class="panel"><h2>Prix et commandes</h2><div class="grid3">
        ${sf('Devise', 'symbol', { ph: 'HTG' })}${sf('Texte sans prix', 'noPrice')}${sf('Taux : 1 $ US =', 'usdRate', { ph: '132', hint: 'En ' + esc(s.symbol) })}
        <label class="chk"><input type="checkbox" data-ch="sset:showPrices"${s.showPrices !== false ? ' checked' : ''}><span>Afficher les prix sur le site</span></label>
        <label class="chk"><input type="checkbox" data-ch="sset:showUsd"${s.showUsd ? ' checked' : ''}><span>Afficher aussi l'équivalent en dollars</span></label>
        <label class="chk"><input type="checkbox" data-ch="sset:waButton"${s.waButton !== false ? ' checked' : ''}><span>Bouton « Commander sur WhatsApp »</span></label>
        ${sf('Phrase d\'ouverture du message WhatsApp', 'waIntro', { cls: 'span2' })}
        <label class="fld"><span>Frais de livraison par défaut</span><input value="${cp.deliveryFee || ''}" data-ch="cpref:deliveryFee" inputmode="decimal"></label>
        <label class="fld"><span>Alerte de stock bas à partir de</span><input value="${cp.lowStock ?? 2}" data-ch="cpref:lowStock" inputmode="numeric"></label>
        <label class="fld"><span>Client VIP à partir de (${esc(s.symbol)})</span><input value="${cp.vip || ''}" data-ch="cpref:vip" inputmode="decimal"></label>
      </div></section>
      <section class="panel"><h2>Référencement</h2><p class="hint">Le titre et la description affichés par Google et lors d'un partage du lien.</p><div class="grid2">
        <label class="fld"><span>Titre de la page</span><input value="${esc(A.S.seo.title)}" data-ch="seo:title" placeholder="TIKADO — Ton style. Tes envies. Ton budget."></label>
        <label class="fld"><span>Description</span><input value="${esc(A.S.seo.desc)}" data-ch="seo:desc" maxlength="170"></label></div></section>
      <section class="panel" id="ghPanel"><h2>Connexion GitHub <small>${A.gh.on() ? 'connecté' : 'non connecté'}</small></h2>
        <p class="hint">Sert à publier le site et à synchroniser tes clients et commandes (chiffrés) entre tes appareils. Le jeton reste chiffré dans ce navigateur.</p>
        <form class="grid3" data-form="gh">${A.f('Jeton d\'accès', 'token', '', { type: 'password', ph: A.gh.on() ? '•••••••• (enregistré)' : 'github_pat_…', cls: 'span2' })}<span></span>${A.f('Compte', 'owner', g.owner)}${A.f('Dépôt', 'repo', g.repo)}${A.f('Branche du site', 'branch', g.branch)}
          <div class="row span2"><button class="btn" type="submit">${A.gh.on() ? 'Mettre à jour' : 'Connecter'}</button>${A.gh.on() ? '<button class="btn ghost" type="button" data-act="ghTest">Tester</button><button class="btn ghost" type="button" data-act="ghSync">Synchroniser maintenant</button><button class="btn ghost danger" type="button" data-act="ghOff">Déconnecter</button>' : ''}</div></form>
        <details><summary>Comment créer le jeton</summary><ol class="steps"><li>Sur GitHub : photo de profil → <b>Settings</b> → <b>Developer settings</b> → <b>Personal access tokens</b> → <b>Fine-grained tokens</b> → <b>Generate new token</b>.</li><li>Nom : « Administration TIKADO ». Expiration : celle de ton choix (pense à le renouveler).</li><li><b>Repository access</b> → <b>Only select repositories</b> → choisis <b>${esc(g.repo)}</b>.</li><li><b>Permissions</b> → <b>Repository permissions</b> → <b>Contents</b> : <b>Read and write</b>.</li><li><b>Generate token</b>, copie-le et colle-le ci-dessus.</li></ol></details>
      </section>
      <section class="panel"><h2>Historique des publications</h2>${F.hist ? (F.hist.length ? `<div class="list">${F.hist.map(c => `<div class="lrow"><div class="grow"><strong>${esc(c.commit.message.split('\n')[0])}</strong><small>${A.ftime(c.commit.author.date)}</small></div><button class="mini" data-act="histLoad:${c.sha}">Reprendre cette version</button></div>`).join('')}</div>` : '<p class="mut">Aucune publication pour l\'instant.</p>') : `<button class="btn ghost" data-act="hist"${A.gh.on() ? '' : ' disabled'}>Afficher l'historique</button>`}</section>
      <section class="panel"><h2>Sécurité</h2><form class="grid3" data-form="pass">${A.f('E-mail actuel', 'email', '', { type: 'email', req: 1 })}${A.f('Mot de passe actuel', 'old', '', { type: 'password', req: 1 })}<span></span>${A.f('Nouvel e-mail', 'nemail', '', { type: 'email', req: 1 })}${A.f('Nouveau mot de passe', 'npass', '', { type: 'password', req: 1, hint: '10 caractères minimum' })}${A.f('Confirmer', 'npass2', '', { type: 'password', req: 1 })}
        <div class="row span2"><button class="btn" type="submit">Changer mes identifiants</button></div></form>
        <div class="grid3 mt"><label class="fld"><span>Verrouillage automatique</span><select data-ch="uiset:lock">${[[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [120, '2 heures'], [720, '12 heures']].map(x => opt(x[0], x[1], p.lock || 30)).join('')}</select></label>
        <label class="fld"><span>Apparence</span><select data-ch="uiset:theme">${[['light', 'Claire'], ['dark', 'Sombre']].map(x => opt(x[0], x[1], p.theme || 'light')).join('')}</select></label></div></section>
      <section class="panel"><h2>Sauvegarde</h2><p class="hint">Un fichier complet : contenu du site, clients, commandes et réglages. Garde-le en lieu sûr, il n'est pas chiffré.</p>
        <div class="row"><button class="btn ghost" data-act="backup">Télécharger une sauvegarde</button><button class="btn ghost" data-act="restore">Restaurer une sauvegarde</button><button class="btn ghost danger" data-act="discard">Annuler les modifications non publiées</button></div></section>`;
    },
  };
  X.sset = (el, e, k) => { A.S.shop[k] = el.type === 'checkbox' ? el.checked : k === 'usdRate' ? (A.num(el.value) || 0) : el.value.trim(); A.saveSite(); };
  X.cpref = (el, e, k) => { A.C.prefs[k] = A.num(el.value) || 0; A.saveCrm(); };
  X.seo = (el, e, k) => { A.S.seo[k] = el.value.trim(); A.saveSite(); };
  X.uiset = (el, e, k) => { setPref(k, k === 'lock' ? +el.value : el.value); if (k === 'theme') document.documentElement.dataset.theme = el.value; };
  FORMS.gh = async d => {
    const prev = { ...A.gh.cfg };
    Object.assign(A.gh.cfg, { owner: d.owner.trim(), repo: d.repo.trim(), branch: d.branch.trim() }); if (d.token.trim()) A.gh.cfg.token = d.token.trim();
    if (!A.gh.cfg.token) return A.toast('Colle ton jeton GitHub', true);
    try { await A.gh.test(); await A.gh.save(); A.log('GitHub connecté'); A.toast('GitHub connecté'); if (await A.pullCrm()) A.toast('Données clients récupérées'); A.render(); A.onSync(); }
    catch (e) { A.gh.cfg = prev; A.toast(e.message, true); }
  };
  X.ghTest = async () => { try { await A.gh.test(); A.toast('Connexion GitHub valide'); } catch (e) { A.toast(e.message, true); } };
  X.ghSync = async () => { try { if (!(await A.pullCrm())) await A.pushCrm(true); A.render(); A.toast('Données synchronisées'); } catch (e) { A.toast(e.message, true); } };
  X.ghOff = () => { if (confirm('Déconnecter GitHub de ce navigateur ?')) { A.gh.cfg.token = ''; A.ls.del('tikado:adm:gh'); A.render(); A.onSync(); } };
  X.hist = async () => { try { F.hist = await A.gh.history('js/site-data.js'); A.render(); } catch (e) { A.toast(e.message, true); } };
  X.histLoad = async (el, e, sha) => {
    if (!confirm('Charger cette version comme brouillon ? Tu pourras la vérifier avant de publier.')) return;
    try {
      const txt = await A.gh.read(sha, 'js/site-data.js'), m = txt.match(/window\.TIKADO_SITE\s*=\s*([\s\S]*);\s*$/), v = m && JSON.parse(m[1]);
      if (!v) return A.toast('Cette version ne contient pas de données', true);
      A.S = A.fillDefaults(v); A.saveSite(); A.render(); A.toast('Version chargée — vérifie puis publie');
    } catch (err) { A.toast(err.message, true); }
  };
  FORMS.pass = async d => {
    if (d.npass !== d.npass2) return A.toast('Les deux mots de passe ne correspondent pas', true);
    if (d.npass.length < 10) return A.toast('Choisis un mot de passe d\'au moins 10 caractères', true);
    if (!A.gh.on()) return A.toast('Connecte GitHub d\'abord : le changement doit être enregistré en ligne', true);
    try { await A.changePassword(d.email, d.old, d.nemail, d.npass); A.log('Identifiants modifiés'); A.render(); A.toast('Identifiants modifiés'); }
    catch (e) { A.toast(e.message, true); }
  };
  X.backup = () => { A.download(`tikado-sauvegarde-${A.today()}.json`, JSON.stringify({ app: 'tikado-admin', exported: new Date().toISOString(), site: A.S, crm: A.C }, null, 1), 'application/json'); A.log('Sauvegarde téléchargée'); };
  X.restore = async () => {
    const f = await A.pickFile('.json,application/json'); if (!f) return;
    try {
      const b = JSON.parse(await f.text()); if (b.app !== 'tikado-admin' || !b.site || !b.crm) throw new Error();
      if (!confirm(`Restaurer la sauvegarde du ${A.ftime(b.exported)} ? Elle remplace le brouillon et les données clients actuels.`)) return;
      A.S = A.fillDefaults(b.site); A.C = { ...A.C, ...b.crm }; A.saveSite(); A.log('Sauvegarde restaurée'); A.render(); A.toast('Sauvegarde restaurée');
    } catch { A.toast('Ce fichier n\'est pas une sauvegarde TIKADO', true); }
  };

  /* ==========================================================
     Recherche globale (Ctrl/⌘ + K)
     ========================================================== */
  let palItems = [], palIdx = 0;
  function palDraw(q) {
    q = q.trim().toLowerCase(); const hit = s => !q || String(s).toLowerCase().includes(q);
    const acts = [['Nouvelle commande', 'oNew'], ['Nouveau client', 'cuNew'], ['Nouveau produit', 'pnew'], ['Publier le site', 'publish'], ['Aperçu du site', 'preview'], ['Verrouiller', 'lock']].filter(a => hit(a[0])).map(a => ({ l: a[0], s: 'Action', run: () => X[a[1]]() }));
    const views = NAV.flatMap(n => n[1]).filter(v => hit(v[1])).map(v => ({ l: v[1], s: 'Page', run: () => A.go(v[0]) }));
    const ps = q ? A.S.products.filter(p => hit(p.name + ' ' + p.id)).slice(0, 6).map(p => ({ l: p.name, s: 'Produit · ' + A.catLabel(p.cat), run: () => X.pedit(0, 0, p.id) })) : [];
    const cs = q ? A.C.customers.filter(c => hit(c.name + ' ' + c.phone)).slice(0, 6).map(c => ({ l: c.name, s: 'Client · ' + (c.phone || ''), run: () => X.cuEdit(0, 0, c.id) })) : [];
    const os = q ? A.C.orders.filter(o => hit(o.no)).slice(0, 4).map(o => ({ l: o.no, s: 'Commande · ' + A.fdate(o.date), run: () => X.oEdit(0, 0, o.id) })) : [];
    palItems = [...acts, ...views, ...ps, ...cs, ...os]; palIdx = Math.min(palIdx, Math.max(0, palItems.length - 1));
    $('#palList').innerHTML = palItems.map((x, i) => `<button class="${i === palIdx ? 'on' : ''}" data-act="palRun:${i}"><b>${esc(x.l)}</b><small>${esc(x.s)}</small></button>`).join('') || '<p class="mut">Aucun résultat</p>';
  }
  X.palette = () => { const d = $('#palette'); palIdx = 0; $('#palQ').value = ''; palDraw(''); d.showModal(); $('#palQ').focus(); };
  X.palQ = el => { palIdx = 0; palDraw(el.value); };
  X.palRun = (el, e, i) => { $('#palette').close(); palItems[+i] && palItems[+i].run(); };
  $('#palQ').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); palIdx = (palIdx + (e.key === 'ArrowDown' ? 1 : -1) + palItems.length) % (palItems.length || 1); palDraw($('#palQ').value); const on = $('#palList .on'); on && on.scrollIntoView({ block: 'nearest' }); }
    if (e.key === 'Enter') { e.preventDefault(); X.palRun(0, 0, palIdx); }
    if (e.key === 'Escape') { e.preventDefault(); $('#palette').close(); }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (A.unlocked()) X.palette(); }
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && A.unlocked()) { const s = $('#view input[type=search]'); if (s) { e.preventDefault(); s.focus(); } }
  });
  X.menu = () => $('#app').classList.toggle('menu');

  /* ==========================================================
     Connexion et verrouillage
     ========================================================== */
  async function enter() {
    await A.gh.load(); await A.loadSite(); await A.loadCrm();
    $('#login').hidden = true; $('#app').hidden = false;
    F.view = V[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
    A.render(); A.onSync();
    if (A.ls.get('tikado:draft') && A.dirty()) A.toast('Brouillon non publié repris');
    A.pullCrm().then(ch => { if (ch) { A.render(); A.toast('Données clients mises à jour'); } A.onSync(); });
  }
  X.lock = () => { A.lock(); location.reload(); };
  X.showPass = () => { const i = $('#lPass'); i.type = i.type === 'password' ? 'text' : 'password'; };
  FORMS.login = async d => {
    const fail = A.ls.get('tikado:adm:fail', { n: 0, until: 0 }), msg = $('#lMsg'), b = $('#lBtn');
    if (Date.now() < fail.until) { msg.textContent = `Trop d'essais. Réessaie dans ${Math.ceil((fail.until - Date.now()) / 1000)} s.`; return; }
    b.disabled = true; b.textContent = 'Vérification…'; msg.textContent = '';
    let ok = false; try { ok = await A.login(d.email, d.pass); } catch { /* ignoré */ }
    if (!ok) {
      fail.n++; if (fail.n >= 5) fail.until = Date.now() + Math.min(300, 15 * 2 ** (fail.n - 5)) * 1000;
      A.ls.set('tikado:adm:fail', fail); b.disabled = false; b.textContent = 'Se connecter'; msg.textContent = 'E-mail ou mot de passe incorrect.'; return;
    }
    A.ls.del('tikado:adm:fail'); await enter();
  };
  ['click', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (A.unlocked()) A.touch(); }, { passive: true }));
  setInterval(() => { if (A.unlocked() && Date.now() - +sessionStorage.getItem('tikado:adm:t') > A.lockMs()) X.lock(); }, 20000);
  addEventListener('beforeunload', e => { if (A.unlocked() && A.sync.state === 'attente') { A.pushCrm().catch(() => {}); e.preventDefault(); e.returnValue = ''; } });

  (async () => {
    document.documentElement.dataset.theme = prefs().theme || 'light';
    if (!window.crypto || !crypto.subtle) { $('#lMsg').textContent = 'Ouvre cette page en https:// pour te connecter.'; $('#lBtn').disabled = true; return; }
    await A.pend.load();
    if (await A.resume()) await enter(); else $('#lEmail').focus();
  })();
})();
