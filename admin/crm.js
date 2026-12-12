/* ==========================================================
   TIKADO — administration : CRM (clients, commandes, tâches, promotions, messages, dépenses, analyses)
   ========================================================== */
(() => {
  'use strict';
  const A = window.A, { $, esc, opt } = A, V = A.views, X = A.acts, FORMS = A.forms, F = A.ui;
  Object.assign(F, { cq: '', cseg: '', csort: 'recent', oq: '', ost: '', opay: '', omode: 'list', period: '30', tq: '' });

  const ST = A.ST = { nouvelle: 'Nouvelle', confirmee: 'Confirmée', preparee: 'Préparée', livree: 'Livrée', annulee: 'Annulée' };
  const CHANNELS = ['WhatsApp', 'Instagram', 'Boutique', 'Site', 'Facebook', 'TikTok', 'Recommandation', 'Autre'];
  const METHODS = ['MonCash', 'NatCash', 'Espèces', 'Virement', 'Carte', 'Autre'];
  const ECATS = ['Achat de stock', 'Livraison', 'Publicité', 'Loyer', 'Salaires', 'Emballage', 'Autre'];
  const live = o => o.status !== 'annulee';
  A.cust = id => A.C.customers.find(c => c.id === id);
  A.promo = code => A.C.promos.find(p => p.code.toLowerCase() === String(code || '').trim().toLowerCase());
  A.ototal = o => {
    const sub = o.items.reduce((t, i) => t + (i.qty || 0) * (i.price || 0), 0);
    let disc = o.discType === 'pct' ? sub * (o.discount || 0) / 100 : (o.discount || 0);
    const pr = A.promo(o.promo);
    if (pr && sub >= (pr.min || 0)) disc += pr.type === 'pct' ? sub * pr.value / 100 : pr.value;
    disc = Math.min(sub, Math.round(disc));
    const total = sub - disc + (o.delivery || 0), paid = o.paid || 0;
    return { sub, disc, total, due: Math.max(0, total - paid), pay: total > 0 && paid >= total ? 'Payé' : paid > 0 ? 'Acompte' : 'Non payé' };
  };
  A.cstats = c => {
    const os = A.C.orders.filter(o => o.cid === c.id && live(o));
    const spent = os.reduce((t, o) => t + A.ototal(o).total, 0);
    return { n: os.length, spent, due: os.reduce((t, o) => t + A.ototal(o).due, 0), last: os.map(o => o.date).sort().pop() || '', vip: !!c.vip || spent >= (A.C.prefs.vip || Infinity) };
  };
  A.wa = (phone, text) => { let p = A.phone(phone); if (p.length === 8) p = '509' + p; return `https://wa.me/${p}${text ? '?text=' + encodeURIComponent(text) : ''}`; };
  A.fill = (text, c, o) => {
    const t = o ? A.ototal(o) : null, name = (c && c.name) || '';
    return text.replace(/\{prenom\}/g, name.split(' ')[0] || '').replace(/\{nom\}/g, name).replace(/\{numero\}/g, o ? o.no : '').replace(/\{total\}/g, t ? A.money(t.total) : '')
      .replace(/\{solde\}/g, t ? A.money(t.due) : '').replace(/\{boutique\}/g, A.S.shop.name || 'TIKADO').replace(/\{site\}/g, location.origin);
  };
  const pill = (t, k) => `<span class="pill ${k || ''}">${esc(t)}</span>`;
  const stPill = s => pill(ST[s], 'st-' + s);
  const payPill = p => pill(p, p === 'Payé' ? 'ok' : p === 'Acompte' ? 'mid' : 'no');
  const daysAgo = n => A.day(Date.now() - n * 864e5);

  /* ==========================================================
     Clients
     ========================================================== */
  function clist() {
    const q = F.cq.trim().toLowerCase(), m = A.today().slice(5, 7);
    let l = A.C.customers.map(c => ({ c, s: A.cstats(c) })).filter(({ c, s }) =>
      (!q || [c.name, c.phone, c.email, c.city, (c.tags || []).join(' ')].join(' ').toLowerCase().includes(q)) &&
      (!F.cseg || (F.cseg === 'vip' ? s.vip : F.cseg === 'new' ? A.day(c.created) >= daysAgo(30) : F.cseg === 'inactive' ? s.n > 0 && s.last < daysAgo(60)
        : F.cseg === 'due' ? s.due > 0 : F.cseg === 'never' ? s.n === 0 : F.cseg === 'bday' ? (c.birthday || '').slice(5, 7) === m : F.cseg.startsWith('tag:') ? (c.tags || []).includes(F.cseg.slice(4)) : true)));
    const s = { name: (a, b) => a.c.name.localeCompare(b.c.name, 'fr'), spent: (a, b) => b.s.spent - a.s.spent, last: (a, b) => (b.s.last || '').localeCompare(a.s.last || ''), recent: (a, b) => b.c.created - a.c.created }[F.csort];
    return l.sort(s);
  }
  V.customers = {
    title: 'Clients',
    render() {
      const l = clist(), tags = [...new Set(A.C.customers.flatMap(c => c.tags || []))].sort();
      return A.head('Clients', `${A.C.customers.length} fiche${A.C.customers.length > 1 ? 's' : ''}`,
        `<button class="btn ghost" data-act="cdup">Doublons</button><button class="btn ghost" data-act="ccsvIn">Importer CSV</button><button class="btn ghost" data-act="ccsvOut">Exporter CSV</button><button class="btn" data-act="cuNew">Nouveau client</button>`) +
      `<div class="bar"><input type="search" placeholder="Nom, téléphone, ville, étiquette" value="${esc(F.cq)}" data-in="pf:cq" data-keep="cq">
        <select data-ch="pf:cseg">${[['', 'Tous les clients'], ['vip', 'VIP'], ['new', 'Nouveaux (30 jours)'], ['inactive', 'Inactifs (60 jours)'], ['due', 'Avec un solde dû'], ['never', 'Sans commande'], ['bday', 'Anniversaire ce mois-ci'], ...tags.map(t => ['tag:' + t, 'Étiquette : ' + t])].map(x => opt(x[0], x[1], F.cseg)).join('')}</select>
        <select data-ch="pf:csort">${[['recent', 'Ajout récent'], ['name', 'Nom'], ['spent', 'Total dépensé'], ['last', 'Dernière commande']].map(x => opt(x[0], x[1], F.csort)).join('')}</select></div>
      ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Client</th><th>Téléphone</th><th>Ville</th><th>Commandes</th><th>Total dépensé</th><th>Solde dû</th><th>Dernière commande</th></tr></thead><tbody>
        ${l.map(({ c, s }) => `<tr><td class="main"><button class="link" data-act="cuEdit:${c.id}">${esc(c.name)}</button><small>${s.vip ? '<i class="vip">VIP</i> ' : ''}${(c.tags || []).map(esc).join(' · ')}</small></td>
          <td>${c.phone ? `<a href="${A.wa(c.phone)}" target="_blank" rel="noopener">${esc(c.phone)}</a>` : '—'}</td><td>${esc(c.city || '—')}</td><td>${s.n}</td><td>${A.money(s.spent)}</td><td>${s.due ? `<b class="warn">${A.money(s.due)}</b>` : '—'}</td><td>${A.fdate(s.last)}</td></tr>`).join('')}</tbody></table></div>`
        : A.empty(A.C.customers.length ? 'Aucun client ne correspond' : 'Aucun client pour l\'instant', A.C.customers.length ? '' : 'Ajoute ton premier client ou importe un fichier CSV.')}`;
    },
  };
  function custSheet(c, isNew) {
    const s = isNew ? null : A.cstats(c), os = isNew ? [] : A.C.orders.filter(o => o.cid === c.id).sort((a, b) => b.date.localeCompare(a.date));
    const ts = isNew ? [] : A.C.tasks.filter(t => t.cid === c.id && !t.done);
    A.sheet(`<form data-form="customer" data-id="${esc(c.id || '')}">
      <div class="sheet-head"><h2>${isNew ? 'Nouveau client' : esc(c.name)}</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div>
      <div class="sheet-body cols">
        <div class="grid2">
          ${A.f('Nom complet', 'name', c.name, { req: 1, cls: 'span2' })}
          ${A.f('Téléphone / WhatsApp', 'phone', c.phone, { type: 'tel' })}${A.f('E-mail', 'email', c.email, { type: 'email' })}
          ${A.f('Ville / zone', 'city', c.city)}${A.f('Anniversaire', 'birthday', c.birthday, { type: 'date' })}
          ${A.f('Adresse de livraison', 'address', c.address, { cls: 'span2' })}
          ${A.f('Provenance', 'source', c.source, { opts: [['', '—'], ...CHANNELS.map(x => [x, x])] })}
          ${A.f('Étiquettes', 'tags', (c.tags || []).join(', '), { ph: 'fidèle, grossiste' })}
          ${A.f('Tailles / préférences', 'prefs', c.prefs, { cls: 'span2', ph: 'Taille M, aime les robes longues' })}
          <div class="span2 row">${A.chk('Client VIP', 'vip', c.vip)}${A.chk('Accepte les messages promotionnels', 'optin', c.optin !== false)}</div>
        </div>
        ${isNew ? '' : `<aside class="cside">
          <div class="kpis sm"><div><small>Commandes</small><b>${s.n}</b></div><div><small>Total dépensé</small><b>${A.money(s.spent)}</b></div><div><small>Panier moyen</small><b>${A.money(s.n ? s.spent / s.n : 0)}</b></div><div><small>Solde dû</small><b>${A.money(s.due)}</b></div></div>
          <div class="quick">${c.phone ? `<a class="mini" href="${A.wa(c.phone)}" target="_blank" rel="noopener">WhatsApp</a><a class="mini" href="tel:${esc(c.phone)}">Appeler</a>` : ''}${c.email ? `<a class="mini" href="mailto:${esc(c.email)}">E-mail</a>` : ''}<button type="button" class="mini" data-act="oNew:${c.id}">Nouvelle commande</button><button type="button" class="mini" data-act="msgTo:${c.id}">Message type</button><button type="button" class="mini" data-act="tkFor:${c.id}">Rappel</button></div>
          <h3>Notes</h3><div class="addline"><input id="cNote" placeholder="Ajouter une note"><button type="button" class="mini" data-act="cuNote:${c.id}">Ajouter</button></div>
          <ul class="tl">${(c.notes || []).map((n, i) => `<li><small>${A.ftime(n.t)}</small>${esc(n.text)}<button type="button" class="mini" data-act="cuNoteDel:${c.id}:${i}" aria-label="Supprimer la note">×</button></li>`).join('') || '<li class="mut">Aucune note</li>'}</ul>
          ${ts.length ? `<h3>Rappels</h3><ul class="tl">${ts.map(t => `<li><small>${A.fdate(t.due)}</small>${esc(t.text)}</li>`).join('')}</ul>` : ''}
          <h3>Commandes</h3><ul class="tl">${os.map(o => `<li><small>${A.fdate(o.date)}</small><button type="button" class="link" data-act="oEdit:${o.id}">${esc(o.no)}</button> ${stPill(o.status)} ${A.money(A.ototal(o).total)}</li>`).join('') || '<li class="mut">Aucune commande</li>'}</ul>
        </aside>`}
      </div>
      <div class="sheet-foot">${isNew ? '' : `<button type="button" class="btn ghost danger" data-act="cuDel:${c.id}">Supprimer</button>`}<span class="grow"></span><button class="btn" type="submit">Enregistrer</button></div>
    </form>`, isNew ? '' : 'wide');
  }
  X.cuNew = () => custSheet({}, true);
  X.cuEdit = (el, e, id) => { const c = A.cust(id); if (c) custSheet(c, false); };
  FORMS.customer = (d, form) => {
    const id = form.dataset.id, c = id ? A.cust(id) : { id: A.uid(), created: Date.now(), notes: [] };
    Object.assign(c, { name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), city: d.city.trim(), address: d.address.trim(), birthday: d.birthday, source: d.source, prefs: d.prefs.trim(),
      tags: d.tags.split(',').map(t => t.trim()).filter(Boolean), vip: !!d.vip, optin: !!d.optin });
    if (!id) { A.C.customers.push(c); A.log(`Client ajouté : ${c.name}`); }
    A.saveCrm(); A.closeSheet(); A.render(); A.toast('Client enregistré');
  };
  X.cuNote = (el, e, id) => { const v = $('#cNote').value.trim(); if (!v) return; const c = A.cust(id); (c.notes = c.notes || []).unshift({ t: Date.now(), text: v }); A.saveCrm(); custSheet(c, false); };
  X.cuNoteDel = (el, e, id, i) => { const c = A.cust(id); c.notes.splice(+i, 1); A.saveCrm(); custSheet(c, false); };
  X.cuDel = (el, e, id) => {
    const c = A.cust(id), n = A.C.orders.filter(o => o.cid === id).length;
    if (!confirm(`Supprimer la fiche de ${c.name} ?` + (n ? `\nSes ${n} commande(s) seront conservées sans client.` : ''))) return;
    A.C.customers = A.C.customers.filter(x => x.id !== id); A.C.tasks = A.C.tasks.filter(t => t.cid !== id);
    A.log(`Client supprimé : ${c.name}`); A.saveCrm(); A.closeSheet(); A.render();
  };
  const CCOLS = [['nom', 'name'], ['telephone', 'phone'], ['email', 'email'], ['ville', 'city'], ['adresse', 'address'], ['anniversaire', 'birthday'], ['provenance', 'source'], ['etiquettes', 'tags']];
  X.ccsvOut = () => A.download(`tikado-clients-${A.today()}.csv`, A.csv([[...CCOLS.map(c => c[0]), 'commandes', 'total', 'derniere_commande'], ...A.C.customers.map(c => { const s = A.cstats(c); return [...CCOLS.map(([, k]) => k === 'tags' ? (c.tags || []).join(', ') : c[k] ?? ''), s.n, s.spent, s.last]; })]), 'text/csv');
  X.ccsvIn = async () => {
    const f = await A.pickFile('.csv,text/csv'); if (!f) return;
    const rows = A.parseCsv(await f.text()), head = rows.shift().map(h => A.slug(h));
    const col = k => head.findIndex(h => h.startsWith(k));
    const ni = col('nom') >= 0 ? col('nom') : col('name'); if (ni < 0) return A.toast('Colonne « nom » absente du fichier', true);
    let n = 0, dup = 0;
    rows.forEach(r => {
      const name = (r[ni] || '').trim(); if (!name) return;
      const get = k => { const i = col(k); return i >= 0 ? (r[i] || '').trim() : ''; }, phone = get('tel');
      if (A.C.customers.some(c => (phone && A.phone(c.phone) === A.phone(phone)) || c.name.toLowerCase() === name.toLowerCase())) { dup++; return; }
      A.C.customers.push({ id: A.uid(), created: Date.now(), notes: [], name, phone, email: get('email'), city: get('ville'), address: get('adresse'), birthday: get('anniv'), source: get('proven'), tags: get('etiq').split(',').map(t => t.trim()).filter(Boolean) });
      n++;
    });
    A.log(`Import CSV : ${n} client(s)`); A.saveCrm(); A.render(); A.toast(`${n} client${n > 1 ? 's' : ''} importé${n > 1 ? 's' : ''}` + (dup ? ` · ${dup} déjà présent${dup > 1 ? 's' : ''}` : ''));
  };
  X.cdup = () => {
    const g = {}; A.C.customers.forEach(c => { const k = A.phone(c.phone) || c.name.trim().toLowerCase(); (g[k] = g[k] || []).push(c); });
    const d = Object.values(g).filter(x => x.length > 1);
    A.sheet(`<div class="sheet-head"><h2>Doublons</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div><div class="sheet-body">
      ${d.length ? d.map(x => `<div class="lrow"><div class="grow"><strong>${x.map(c => esc(c.name)).join(' = ')}</strong><small>${esc(x[0].phone || 'même nom')}</small></div><button class="btn ghost" data-act="cmerge:${x.map(c => c.id).join(',')}">Fusionner</button></div>`).join('') : A.empty('Aucun doublon', 'Chaque client a un nom et un numéro uniques.')}</div>`);
  };
  X.cmerge = (el, e, ids) => {
    const [keep, ...rest] = ids.split(',').map(A.cust);
    rest.forEach(c => {
      A.C.orders.forEach(o => { if (o.cid === c.id) o.cid = keep.id; }); A.C.tasks.forEach(t => { if (t.cid === c.id) t.cid = keep.id; });
      keep.notes = [...(keep.notes || []), ...(c.notes || [])]; keep.tags = [...new Set([...(keep.tags || []), ...(c.tags || [])])];
      ['phone', 'email', 'city', 'address', 'birthday', 'source'].forEach(k => { if (!keep[k] && c[k]) keep[k] = c[k]; });
      A.C.customers = A.C.customers.filter(x => x.id !== c.id);
    });
    A.log(`Fiches fusionnées : ${keep.name}`); A.saveCrm(); A.render(); X.cdup();
  };

  /* ==========================================================
     Commandes
     ========================================================== */
  function olist() {
    const q = F.oq.trim().toLowerCase();
    return A.C.orders.filter(o => {
      const c = A.cust(o.cid);
      return (!F.ost || o.status === F.ost) && (!F.opay || A.ototal(o).pay === F.opay) && (!q || [o.no, c && c.name, c && c.phone, o.items.map(i => i.name).join(' ')].join(' ').toLowerCase().includes(q));
    }).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  }
  const ocard = o => { const c = A.cust(o.cid), t = A.ototal(o); return `<article class="ocard" draggable="true" data-dragid="${o.id}"><button class="link" data-act="oEdit:${o.id}">${esc(o.no)}</button><b>${esc(c ? c.name : 'Client supprimé')}</b><small>${o.items.reduce((n, i) => n + i.qty, 0)} article(s) · ${A.fdate(o.date)}</small><div class="row"><span>${A.money(t.total)}</span>${payPill(t.pay)}</div></article>`; };
  V.orders = {
    title: 'Commandes',
    render() {
      const l = olist(), tot = l.filter(live).reduce((t, o) => t + A.ototal(o).total, 0);
      return A.head('Commandes', `${l.length} commande${l.length > 1 ? 's' : ''} · ${A.money(tot)}`,
        `<button class="btn ghost" data-act="ocsv">Exporter CSV</button><button class="btn ghost" data-act="oImport">Importer une sélection</button><button class="btn" data-act="oNew">Nouvelle commande</button>`) +
      `<div class="bar"><input type="search" placeholder="Numéro, client, article" value="${esc(F.oq)}" data-in="pf:oq" data-keep="oq">
        <select data-ch="pf:ost">${opt('', 'Tous les statuts', F.ost)}${Object.entries(ST).map(([k, v]) => opt(k, v, F.ost)).join('')}</select>
        <select data-ch="pf:opay">${[['', 'Tous les paiements'], ['Non payé', 'Non payé'], ['Acompte', 'Acompte'], ['Payé', 'Payé']].map(x => opt(x[0], x[1], F.opay)).join('')}</select>
        <div class="seg"><button class="${F.omode === 'list' ? 'on' : ''}" data-act="omode:list">Liste</button><button class="${F.omode === 'board' ? 'on' : ''}" data-act="omode:board">Tableau</button></div></div>
      ${!l.length ? A.empty(A.C.orders.length ? 'Aucune commande ne correspond' : 'Aucune commande pour l\'instant', A.C.orders.length ? '' : 'Crée une commande ou colle la sélection qu\'un client t\'a envoyée.')
        : F.omode === 'board' ? `<div class="board">${Object.entries(ST).map(([k, v]) => { const col = l.filter(o => o.status === k); return `<section data-dropzone="ostatus:${k}"><h3>${v} <small>${col.length}</small></h3>${col.map(ocard).join('')}</section>`; }).join('')}</div>`
        : `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>N°</th><th>Date</th><th>Client</th><th>Articles</th><th>Total</th><th>Paiement</th><th>Statut</th></tr></thead><tbody>${l.map(o => { const c = A.cust(o.cid), t = A.ototal(o); return `<tr class="${live(o) ? '' : 'off'}"><td><button class="link" data-act="oEdit:${o.id}">${esc(o.no)}</button></td><td>${A.fdate(o.date)}</td><td class="main">${c ? `<button class="link" data-act="cuEdit:${c.id}">${esc(c.name)}</button>` : '—'}<small>${esc(o.channel || '')}</small></td><td>${o.items.reduce((n, i) => n + i.qty, 0)}</td><td>${A.money(t.total)}</td><td>${payPill(t.pay)}${t.due && t.pay !== 'Non payé' ? `<small>reste ${A.money(t.due)}</small>` : ''}</td>
          <td><select class="cell st" data-ch="ostat:${o.id}">${Object.entries(ST).map(([k, v]) => opt(k, v, o.status)).join('')}</select></td></tr>`; }).join('')}</tbody></table></div>`}`;
    },
  };
  X.omode = (el, e, m) => { F.omode = m; A.render(); };
  /* le stock suit le statut : réservé dès que la commande est confirmée, rendu si elle est annulée */
  function applyStock(o, sign) { o.items.forEach(i => { const p = i.pid && A.prod(i.pid); if (p && p.stock != null) p.stock = Math.max(0, p.stock + sign * i.qty); }); }
  function setStatus(o, st) {
    const should = ['confirmee', 'preparee', 'livree'].includes(st);
    if (o.stock && !should) { applyStock(o, +1); o.stock = false; A.saveSite(); }
    if (!o.stock && should) { applyStock(o, -1); o.stock = true; A.saveSite(); }
    o.status = st;
  }
  X.ostat = (el, e, id) => { const o = A.C.orders.find(x => x.id === id); setStatus(o, el.value); A.log(`Commande ${o.no} : ${ST[o.status]}`); A.saveCrm(); A.render(); };
  A.drops = { ostatus: (id, st) => { const o = A.C.orders.find(x => x.id === id); if (o && o.status !== st) { setStatus(o, st); A.log(`Commande ${o.no} : ${ST[st]}`); A.saveCrm(); A.render(); } } };

  let W = null;   // commande en cours d'édition
  function orderSheet() {
    const o = W, isNew = !A.C.orders.some(x => x.id === o.id), t = A.ototal(o), c = A.cust(o.cid);
    A.sheet(`<form data-form="order">
      <div class="sheet-head"><h2>${isNew ? 'Nouvelle commande' : 'Commande ' + esc(o.no)}</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div>
      <div class="sheet-body">
        <div class="grid3">
          <label class="fld"><span>Client</span><select data-ch="ow:cid">${opt('', '＋ Nouveau client', o.cid)}${[...A.C.customers].sort((a, b) => a.name.localeCompare(b.name, 'fr')).map(x => opt(x.id, x.name + (x.phone ? ' · ' + x.phone : ''), o.cid)).join('')}</select></label>
          ${o.cid ? `<label class="fld"><span>Téléphone</span><input value="${esc(c ? c.phone : '')}" disabled></label><span></span>` : `<label class="fld"><span>Nom du nouveau client</span><input data-ch="ow:newName" value="${esc(o.newName || '')}"></label><label class="fld"><span>Téléphone</span><input type="tel" data-ch="ow:newPhone" value="${esc(o.newPhone || '')}"></label>`}
          <label class="fld"><span>Date</span><input type="date" data-ch="ow:date" value="${esc(o.date)}"></label>
          <label class="fld"><span>Canal</span><select data-ch="ow:channel">${CHANNELS.map(x => opt(x, x, o.channel)).join('')}</select></label>
          <label class="fld"><span>Statut</span><select data-ch="ow:status">${Object.entries(ST).map(([k, v]) => opt(k, v, o.status)).join('')}</select></label>
        </div>
        <h3>Articles</h3>
        <div class="items">${o.items.map((i, n) => { const p = i.pid && A.prod(i.pid); return `<div class="item">${p ? `<img src="${A.src(A.th(p))}" alt="">` : '<i class="noimg"></i>'}
          <input class="grow" value="${esc(i.name)}" data-ch="oi:${n}:name" placeholder="Désignation" aria-label="Désignation">
          <input class="sm" value="${esc(i.size || '')}" data-ch="oi:${n}:size" placeholder="Taille" aria-label="Taille">
          <input class="xs" type="number" min="1" value="${i.qty}" data-ch="oi:${n}:qty" aria-label="Quantité">
          <input class="sm" inputmode="decimal" value="${i.price ?? ''}" data-ch="oi:${n}:price" placeholder="Prix" aria-label="Prix unitaire">
          <b>${A.money(i.qty * (i.price || 0))}</b><button type="button" class="mini" data-act="oiDel:${n}" aria-label="Retirer">×</button></div>`; }).join('') || '<p class="mut">Aucun article.</p>'}</div>
        <div class="row"><button type="button" class="btn ghost" data-act="oiAdd">Ajouter des pièces</button><button type="button" class="btn ghost" data-act="oiFree">Ligne libre</button></div>
        <div class="grid3 mt">
          <label class="fld"><span>Remise</span><div class="join"><input inputmode="decimal" data-ch="ow:discount" value="${o.discount || ''}"><select data-ch="ow:discType">${opt('amt', A.S.shop.symbol, o.discType)}${opt('pct', '%', o.discType)}</select></div></label>
          <label class="fld"><span>Code promo</span><input data-ch="ow:promo" value="${esc(o.promo || '')}" list="promoList"><datalist id="promoList">${A.C.promos.filter(p => p.active).map(p => `<option value="${esc(p.code)}">`).join('')}</datalist>${o.promo && !A.promo(o.promo) ? '<small class="warn">Code inconnu</small>' : ''}</label>
          <label class="fld"><span>Livraison (${esc(A.S.shop.symbol)})</span><input inputmode="decimal" data-ch="ow:delivery" value="${o.delivery || ''}"></label>
          <label class="fld span2"><span>Adresse de livraison</span><input data-ch="ow:address" value="${esc(o.address || (c && c.address) || '')}"></label>
          <label class="fld"><span>Livraison prévue le</span><input type="date" data-ch="ow:due" value="${esc(o.due || '')}"></label>
          <label class="fld"><span>Mode de paiement</span><select data-ch="ow:method">${opt('', '—', o.method)}${METHODS.map(x => opt(x, x, o.method)).join('')}</select></label>
          <label class="fld"><span>Montant reçu</span><div class="join"><input inputmode="decimal" data-ch="ow:paid" value="${o.paid || ''}"><button type="button" class="mini" data-act="oPayAll">Tout</button></div></label>
          <label class="fld"><span>Note interne</span><input data-ch="ow:note" value="${esc(o.note || '')}"></label>
        </div>
        <div class="totals"><span>Sous-total <b>${A.money(t.sub)}</b></span>${t.disc ? `<span>Remise <b>− ${A.money(t.disc)}</b></span>` : ''}${o.delivery ? `<span>Livraison <b>${A.money(o.delivery)}</b></span>` : ''}<span class="big">Total <b>${A.money(t.total)}</b></span><span>${payPill(t.pay)} ${t.due ? `reste <b>${A.money(t.due)}</b>` : ''}</span></div>
      </div>
      <div class="sheet-foot">${isNew ? '' : `<button type="button" class="btn ghost danger" data-act="oDel">Supprimer</button><button type="button" class="btn ghost" data-act="oDup">Dupliquer</button><button type="button" class="btn ghost" data-act="oPrint">Reçu</button>${c && c.phone ? `<button type="button" class="btn ghost" data-act="oWa">WhatsApp</button>` : ''}`}<span class="grow"></span><button class="btn" type="submit">Enregistrer</button></div>
    </form>`, 'wide');
  }
  const blank = cid => ({ id: A.uid(), no: '', cid: cid || '', date: A.today(), channel: 'WhatsApp', status: 'nouvelle', items: [], discount: 0, discType: 'amt', promo: '', delivery: A.C.prefs.deliveryFee || 0, paid: 0, created: Date.now() });
  const itemOf = p => ({ pid: p.id, name: p.name, size: '', qty: 1, price: p.price || 0 });
  X.oNew = (el, e, cid) => { W = blank(cid); orderSheet(); };
  X.oEdit = (el, e, id) => { const o = A.C.orders.find(x => x.id === id); if (o) { W = A.clone(o); orderSheet(); } };
  X.ow = (el, e, k) => { W[k] = ['discount', 'delivery', 'paid'].includes(k) ? (A.num(el.value) || 0) : el.value; orderSheet(); };
  X.oi = (el, e, n, k) => { const i = W.items[n]; i[k] = k === 'qty' ? Math.max(1, Math.round(A.num(el.value) || 1)) : k === 'price' ? (A.num(el.value) || 0) : el.value; orderSheet(); };
  X.oiDel = (el, e, n) => { W.items.splice(+n, 1); orderSheet(); };
  X.oiAdd = async () => { const r = await A.pick({ title: 'Ajouter des pièces à la commande', selected: [] }); if (r) { r.forEach(id => W.items.push(itemOf(A.prod(id)))); orderSheet(); } };
  X.oiFree = () => { W.items.push({ pid: '', name: '', size: '', qty: 1, price: 0 }); orderSheet(); };
  X.oPayAll = () => { W.paid = A.ototal(W).total; orderSheet(); };
  FORMS.order = () => {
    const o = W;
    if (!o.cid) {
      if (!(o.newName || '').trim()) return A.toast('Choisis un client ou saisis le nom du nouveau client', true);
      const c = { id: A.uid(), created: Date.now(), notes: [], name: o.newName.trim(), phone: (o.newPhone || '').trim(), source: o.channel, address: o.address || '', tags: [] };
      A.C.customers.push(c); o.cid = c.id;
    }
    delete o.newName; delete o.newPhone;
    if (!o.items.length) return A.toast('Ajoute au moins un article', true);
    const i = A.C.orders.findIndex(x => x.id === o.id), old = i >= 0 ? A.C.orders[i] : null;
    if (old && old.stock) { applyStock(old, +1); A.saveSite(); }   // on rend l'ancien stock avant d'appliquer le nouveau
    o.stock = false;
    if (!o.no) o.no = 'T-' + (++A.C.seq);
    const st = o.status; setStatus(o, st);
    i >= 0 ? A.C.orders[i] = o : A.C.orders.push(o);
    A.log(`Commande ${o.no} ${old ? 'modifiée' : 'créée'} — ${A.money(A.ototal(o).total)}`);
    A.saveCrm(); A.closeSheet(); A.render(); A.toast('Commande enregistrée');
  };
  X.oDel = () => {
    if (!confirm(`Supprimer la commande ${W.no} ?`)) return;
    const o = A.C.orders.find(x => x.id === W.id); if (o && o.stock) { applyStock(o, +1); A.saveSite(); }
    A.C.orders = A.C.orders.filter(x => x.id !== W.id); A.log(`Commande ${W.no} supprimée`); A.saveCrm(); A.closeSheet(); A.render();
  };
  X.oDup = () => { W = { ...A.clone(W), id: A.uid(), no: '', date: A.today(), status: 'nouvelle', paid: 0, stock: false, created: Date.now() }; orderSheet(); A.toast('Copie prête — enregistre pour la créer'); };
  X.oWa = () => { const c = A.cust(W.cid), tpl = A.C.templates[0]; window.open(A.wa(c.phone, A.fill(tpl ? tpl.text : 'Bonjour {prenom}, ta commande {numero} : {total}.', c, W) + '\n' + W.items.map(i => `• ${i.qty} × ${i.name}${i.size ? ' (' + i.size + ')' : ''}`).join('\n')), '_blank', 'noopener'); };
  X.oPrint = () => {
    const o = W, c = A.cust(o.cid) || {}, t = A.ototal(o), s = A.S.shop, w = window.open('', '_blank'); if (!w) return A.toast('Autorise les fenêtres pour imprimer le reçu', true);
    w.document.write(`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>Reçu ${esc(o.no)}</title><style>
      body{font:14px/1.6 "Helvetica Neue",Helvetica,Arial,sans-serif;color:#0D1411;max-width:640px;margin:48px auto;padding:0 24px}h1{font-weight:400;letter-spacing:.3em;font-size:22px;margin:0}
      .top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid #0D1411;padding-bottom:16px;margin-bottom:26px}small{color:#69736E;display:block}
      table{width:100%;border-collapse:collapse;margin:26px 0}th{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#69736E;text-align:left;font-weight:400}td,th{padding:10px 0;border-bottom:1px solid #e2e5e3}td:last-child,th:last-child{text-align:right}
      .tot{margin-left:auto;width:260px}.tot div{display:flex;justify-content:space-between;padding:4px 0}.tot .big{border-top:1px solid #0D1411;margin-top:8px;padding-top:10px;font-size:17px;color:#006039}footer{margin-top:50px;font-size:12px;color:#69736E;text-align:center}
      </style><div class="top"><div><h1>${esc((s.name || 'TIKADO').toUpperCase())}</h1><small>${esc([s.address, s.phone || s.whatsapp, s.email].filter(Boolean).join(' · '))}</small></div><div style="text-align:right"><b>Reçu ${esc(o.no)}</b><small>${A.fdate(o.date)}</small></div></div>
      <div><small>Client</small><b>${esc(c.name || '')}</b><small>${esc([c.phone, o.address || c.address].filter(Boolean).join(' · '))}</small></div>
      <table><tr><th>Article</th><th>Qté</th><th>Prix</th><th>Montant</th></tr>${o.items.map(i => `<tr><td>${esc(i.name)}${i.size ? ` <small>Taille ${esc(i.size)}</small>` : ''}</td><td>${i.qty}</td><td>${A.money(i.price)}</td><td>${A.money(i.qty * i.price)}</td></tr>`).join('')}</table>
      <div class="tot"><div><span>Sous-total</span><span>${A.money(t.sub)}</span></div>${t.disc ? `<div><span>Remise</span><span>− ${A.money(t.disc)}</span></div>` : ''}${o.delivery ? `<div><span>Livraison</span><span>${A.money(o.delivery)}</span></div>` : ''}<div class="big"><span>Total</span><span>${A.money(t.total)}</span></div><div><span>Reçu${o.method ? ' (' + esc(o.method) + ')' : ''}</span><span>${A.money(o.paid || 0)}</span></div><div><span>Reste à payer</span><span>${A.money(t.due)}</span></div></div>
      <footer>Merci pour ta confiance.</footer><script>onload=()=>print()<\/script></html>`);
    w.document.close();
  };
  X.oImport = () => A.sheet(`<form data-form="oimport"><div class="sheet-head"><h2>Importer une sélection</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div>
    <div class="sheet-body"><p class="hint">Colle ici le message que le client t'a envoyé depuis le site (« Ma sélection TIKADO… »). Les pièces sont reconnues grâce à leur référence.</p>${A.f('Message du client', 'text', '', { rows: 8, req: 1 })}</div>
    <div class="sheet-foot"><span class="grow"></span><button class="btn" type="submit">Créer la commande</button></div></form>`);
  FORMS.oimport = d => {
    const ids = [...d.text.matchAll(/réf\.?\s*([\w-]+)/gi)].map(m => m[1]), ps = ids.map(A.prod).filter(Boolean);
    if (!ps.length) return A.toast('Aucune référence reconnue dans ce message', true);
    W = blank(); W.channel = 'Site'; W.items = ps.map(itemOf); orderSheet(); A.toast(`${ps.length} pièce${ps.length > 1 ? 's' : ''} reconnue${ps.length > 1 ? 's' : ''}`);
  };
  X.ocsv = () => A.download(`tikado-commandes-${A.today()}.csv`, A.csv([['numero', 'date', 'client', 'telephone', 'canal', 'statut', 'articles', 'sous_total', 'remise', 'livraison', 'total', 'recu', 'reste', 'paiement', 'mode'],
    ...olist().map(o => { const c = A.cust(o.cid) || {}, t = A.ototal(o); return [o.no, o.date, c.name, c.phone, o.channel, ST[o.status], o.items.map(i => `${i.qty}x ${i.name}`).join(' | '), t.sub, t.disc, o.delivery || 0, t.total, o.paid || 0, t.due, t.pay, o.method]; })]), 'text/csv');

  /* ==========================================================
     Tâches et rappels
     ========================================================== */
  V.tasks = {
    title: 'Tâches',
    render() {
      const td = A.today(), ts = [...A.C.tasks].sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
      const g = [['En retard', ts.filter(t => !t.done && t.due && t.due < td), 'late'], ['Aujourd\'hui', ts.filter(t => !t.done && t.due === td)], ['À venir', ts.filter(t => !t.done && (!t.due || t.due > td))], ['Terminées', ts.filter(t => t.done).slice(-30).reverse(), 'done']];
      return A.head('Tâches', 'Rappels, relances clients et choses à faire.', ts.some(t => t.done) ? '<button class="btn ghost" data-act="tkClear">Vider les terminées</button>' : '') +
        `<form class="bar" data-form="task"><input name="text" placeholder="Nouvelle tâche : relancer un client, préparer une livraison…" required><input type="date" name="due" value="${td}" aria-label="Échéance"><select name="cid" aria-label="Client lié">${opt('', 'Sans client', '')}${A.C.customers.map(c => opt(c.id, c.name, F.tkCid)).join('')}</select><button class="btn" type="submit">Ajouter</button></form>` +
        (ts.length ? g.filter(x => x[1].length).map(([t, l, k]) => `<section class="panel"><h2>${t} <small>${l.length}</small></h2><div class="list">${l.map(x => { const c = A.cust(x.cid); return `<div class="lrow ${k || ''}"><input type="checkbox" data-ch="tkDone:${x.id}"${x.done ? ' checked' : ''} aria-label="Terminée"><div class="grow"><strong>${esc(x.text)}</strong><small>${x.due ? A.fdate(x.due) : 'Sans date'}${c ? ` · <button class="link" data-act="cuEdit:${c.id}">${esc(c.name)}</button>` : ''}</small></div><button class="mini" data-act="tkDel:${x.id}" aria-label="Supprimer">×</button></div>`; }).join('')}</div></section>`).join('') : A.empty('Rien à faire', 'Ajoute un rappel ci-dessus.'));
    },
  };
  FORMS.task = d => { A.C.tasks.push({ id: A.uid(), text: d.text.trim(), due: d.due, cid: d.cid, done: false, created: Date.now() }); F.tkCid = ''; A.saveCrm(); A.render(); };
  X.tkDone = (el, e, id) => { const t = A.C.tasks.find(x => x.id === id); t.done = el.checked; A.saveCrm(); A.render(); };
  X.tkDel = (el, e, id) => { A.C.tasks = A.C.tasks.filter(x => x.id !== id); A.saveCrm(); A.render(); };
  X.tkClear = () => { A.C.tasks = A.C.tasks.filter(t => !t.done); A.saveCrm(); A.render(); };
  X.tkFor = (el, e, cid) => { F.tkCid = cid; A.closeSheet(); A.go('tasks'); };

  /* ==========================================================
     Promotions
     ========================================================== */
  V.promos = {
    title: 'Promotions',
    render() {
      const sale = A.S.products.filter(p => p.old > p.price).length;
      return A.head('Promotions', 'Soldes sur le site et codes promo à appliquer dans les commandes.') +
      `<section class="panel"><h2>Soldes sur le site <small>${sale} pièce${sale > 1 ? 's' : ''} en promotion</small></h2><p class="hint">Baisse le prix d'un univers entier : l'ancien prix apparaît barré sur le site, avec l'étiquette « Promo ».</p>
        <form class="bar" data-form="sale"><select name="cat">${opt('', 'Toute la boutique', '')}${A.S.cats.map(c => opt(c.id, c.label, '')).join('')}</select><div class="join"><input name="pct" type="number" min="1" max="90" placeholder="Remise" required><span>%</span></div><button class="btn" type="submit">Lancer les soldes</button>${sale ? '<button class="btn ghost" type="button" data-act="saleEnd">Terminer les soldes</button>' : ''}</form></section>
      <section class="panel"><h2>Codes promo <small>${A.C.promos.length}</small></h2>
        <form class="bar" data-form="promo"><input name="code" placeholder="CODE" required style="text-transform:uppercase"><div class="join"><input name="value" type="number" min="1" placeholder="Valeur" required><select name="type">${opt('pct', '%', 'pct')}${opt('amt', A.S.shop.symbol, '')}</select></div><input name="min" type="number" min="0" placeholder="Achat minimum"><input name="until" type="date" aria-label="Valable jusqu'au"><button class="btn" type="submit">Créer</button></form>
        ${A.C.promos.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Code</th><th>Remise</th><th>Minimum</th><th>Valable jusqu'au</th><th>Utilisations</th><th>État</th><th></th></tr></thead><tbody>${A.C.promos.map(p => { const exp = p.until && p.until < A.today(); return `<tr class="${p.active && !exp ? '' : 'off'}"><td class="main"><b>${esc(p.code)}</b></td><td>${p.type === 'pct' ? p.value + ' %' : A.money(p.value)}</td><td>${p.min ? A.money(p.min) : '—'}</td><td>${p.until ? A.fdate(p.until) : '—'}${exp ? ' <small class="warn">expiré</small>' : ''}</td><td>${A.C.orders.filter(o => live(o) && A.promo(o.promo) === p).length}</td><td><button class="tog${p.active ? ' on' : ''}" data-act="prTog:${p.id}">${p.active ? 'Actif' : 'Inactif'}</button></td><td><button class="mini" data-act="prDel:${p.id}" aria-label="Supprimer">×</button></td></tr>`; }).join('')}</tbody></table></div>` : A.empty('Aucun code promo')}
      </section>`;
    },
  };
  FORMS.sale = d => {
    const pct = A.num(d.pct), ps = A.S.products.filter(p => p.price > 0 && (!d.cat || p.cat === d.cat));
    if (!ps.length) return A.toast('Aucun produit avec un prix dans cet univers', true);
    if (!confirm(`Baisser de ${pct} % le prix de ${ps.length} pièce${ps.length > 1 ? 's' : ''} ?`)) return;
    ps.forEach(p => { const base = p.old > p.price ? p.old : p.price; p.old = base; p.price = Math.round(base * (1 - pct / 100)); });
    A.log(`Soldes : −${pct} % sur ${ps.length} pièce(s)`); A.saveSite(); A.render(); A.toast('Soldes appliquées — publie pour les mettre en ligne');
  };
  X.saleEnd = () => { if (!confirm('Remettre les prix d\'origine ?')) return; A.S.products.forEach(p => { if (p.old > p.price) { p.price = p.old; delete p.old; if (p.badge === 'Promo') delete p.badge; } }); A.log('Soldes terminées'); A.saveSite(); A.render(); };
  FORMS.promo = d => {
    const code = d.code.trim().toUpperCase(); if (A.promo(code)) return A.toast('Ce code existe déjà', true);
    A.C.promos.push({ id: A.uid(), code, type: d.type, value: A.num(d.value), min: A.num(d.min) || 0, until: d.until, active: true }); A.saveCrm(); A.render();
  };
  X.prTog = (el, e, id) => { const p = A.C.promos.find(x => x.id === id); p.active = !p.active; A.saveCrm(); A.render(); };
  X.prDel = (el, e, id) => { A.C.promos = A.C.promos.filter(x => x.id !== id); A.saveCrm(); A.render(); };

  /* ==========================================================
     Messages types
     ========================================================== */
  V.messages = {
    title: 'Messages',
    render() {
      return A.head('Messages', 'Des modèles prêts à envoyer sur WhatsApp. Variables : {prenom} {nom} {numero} {total} {solde} {boutique} {site}', '<button class="btn" data-act="tpNew">Nouveau modèle</button>') +
        `<div class="cards two">${A.C.templates.map(t => `<article class="card"><input class="line big" value="${esc(t.name)}" data-ch="tpSet:${t.id}:name" aria-label="Nom du modèle"><textarea rows="4" data-ch="tpSet:${t.id}:text" aria-label="Texte du modèle">${esc(t.text)}</textarea><div class="row"><button class="mini" data-act="tpSend:${t.id}">Envoyer à un client</button><button class="mini" data-act="tpCopy:${t.id}">Copier</button><span class="grow"></span><button class="mini" data-act="tpDel:${t.id}">Supprimer</button></div></article>`).join('')}</div>`;
    },
  };
  X.tpNew = () => { A.C.templates.push({ id: A.uid(), name: 'Nouveau modèle', text: 'Bonjour {prenom}, ' }); A.saveCrm(); A.render(); };
  X.tpSet = (el, e, id, k) => { A.C.templates.find(t => t.id === id)[k] = el.value; A.saveCrm(); };
  X.tpDel = (el, e, id) => { if (confirm('Supprimer ce modèle ?')) { A.C.templates = A.C.templates.filter(t => t.id !== id); A.saveCrm(); A.render(); } };
  X.tpCopy = async (el, e, id) => { try { await navigator.clipboard.writeText(A.C.templates.find(t => t.id === id).text); A.toast('Modèle copié'); } catch { A.toast('Copie impossible', true); } };
  function sendSheet(tid, cid) {
    const cs = A.C.customers.filter(c => c.phone);
    A.sheet(`<form data-form="send"><div class="sheet-head"><h2>Envoyer un message</h2><button class="x" type="button" data-act="closeSheet">Fermer</button></div><div class="sheet-body">
      ${cs.length ? A.f('Client', 'cid', cid, { opts: cs.map(c => [c.id, `${c.name} · ${c.phone}`]) }) + A.f('Modèle', 'tid', tid, { opts: A.C.templates.map(t => [t.id, t.name]) }) + '<p class="hint">Le message s\'ouvre dans WhatsApp, prêt à être envoyé. La dernière commande du client sert pour {numero}, {total} et {solde}.</p>' : A.empty('Aucun client avec un numéro de téléphone')}</div>
      <div class="sheet-foot"><span class="grow"></span>${cs.length ? '<button class="btn" type="submit">Ouvrir WhatsApp</button>' : ''}</div></form>`);
  }
  X.tpSend = (el, e, id) => sendSheet(id, '');
  X.msgTo = (el, e, cid) => sendSheet(A.C.templates[0] && A.C.templates[0].id, cid);
  FORMS.send = d => {
    const c = A.cust(d.cid), t = A.C.templates.find(x => x.id === d.tid), o = A.C.orders.filter(x => x.cid === c.id).sort((a, b) => b.created - a.created)[0];
    window.open(A.wa(c.phone, A.fill(t.text, c, o)), '_blank', 'noopener');
    (c.notes = c.notes || []).unshift({ t: Date.now(), text: `Message envoyé : ${t.name}` }); A.saveCrm(); A.closeSheet();
  };

  /* ==========================================================
     Dépenses
     ========================================================== */
  V.expenses = {
    title: 'Dépenses',
    render() {
      const l = [...A.C.expenses].sort((a, b) => b.date.localeCompare(a.date)), m = A.today().slice(0, 7);
      return A.head('Dépenses', `Ce mois-ci : ${A.money(l.filter(x => x.date.startsWith(m)).reduce((t, x) => t + x.amount, 0))} · Total : ${A.money(l.reduce((t, x) => t + x.amount, 0))}`, l.length ? '<button class="btn ghost" data-act="exCsv">Exporter CSV</button>' : '') +
        `<form class="bar" data-form="expense"><input type="date" name="date" value="${A.today()}" aria-label="Date"><input name="label" placeholder="Libellé" required><select name="cat">${ECATS.map(c => opt(c, c, '')).join('')}</select><input name="amount" inputmode="decimal" placeholder="Montant (${esc(A.S.shop.symbol)})" required><button class="btn" type="submit">Ajouter</button></form>` +
        (l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Libellé</th><th>Catégorie</th><th>Montant</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td>${A.fdate(x.date)}</td><td class="main">${esc(x.label)}</td><td>${esc(x.cat)}</td><td>${A.money(x.amount)}</td><td><button class="mini" data-act="exDel:${x.id}" aria-label="Supprimer">×</button></td></tr>`).join('')}</tbody></table></div>` : A.empty('Aucune dépense enregistrée', 'Elles servent à calculer ton bénéfice dans les analyses.'));
    },
  };
  FORMS.expense = d => { const a = A.num(d.amount); if (!a) return A.toast('Montant invalide', true); A.C.expenses.push({ id: A.uid(), date: d.date, label: d.label.trim(), cat: d.cat, amount: a }); A.saveCrm(); A.render(); };
  X.exDel = (el, e, id) => { A.C.expenses = A.C.expenses.filter(x => x.id !== id); A.saveCrm(); A.render(); };
  X.exCsv = () => A.download(`tikado-depenses-${A.today()}.csv`, A.csv([['date', 'libelle', 'categorie', 'montant'], ...A.C.expenses.map(x => [x.date, x.label, x.cat, x.amount])]), 'text/csv');

  /* ==========================================================
     Analyses
     ========================================================== */
  A.bars = (pairs, fmt = A.money) => { const max = Math.max(1, ...pairs.map(p => p[1])); return pairs.length ? `<div class="hbars">${pairs.map(([l, v]) => `<div><span>${esc(l)}</span><i><b style="width:${Math.max(1.5, v / max * 100)}%"></b></i><em>${fmt(v)}</em></div>`).join('')}</div>` : '<p class="mut">Pas encore de données.</p>'; };
  A.cols = pairs => { const max = Math.max(1, ...pairs.map(p => p[1])); return `<div class="vbars">${pairs.map(([l, v]) => `<div title="${esc(l)} : ${A.money(v)}"><i style="height:${v / max * 100}%"></i><span>${esc(l)}</span></div>`).join('')}</div>`; };
  A.series = (orders, days) => {
    const out = [], now = new Date(); now.setHours(12, 0, 0, 0);
    if (days <= 31) for (let i = days - 1; i >= 0; i--) { const d = A.day(now - i * 864e5); out.push([d.slice(8), orders.filter(o => o.date === d).reduce((t, o) => t + A.ototal(o).total, 0)]); }
    else { const n = days <= 100 ? Math.ceil(days / 7) : 12;
      for (let i = n - 1; i >= 0; i--) {
        if (days <= 100) { const a = A.day(now - (i * 7 + 6) * 864e5), b = A.day(now - i * 7 * 864e5); out.push([b.slice(8) + '/' + b.slice(5, 7), orders.filter(o => o.date >= a && o.date <= b).reduce((t, o) => t + A.ototal(o).total, 0)]); }
        else { const d = new Date(now.getFullYear(), now.getMonth() - i, 1), k = A.day(d).slice(0, 7); out.push([d.toLocaleDateString('fr-FR', { month: 'short' }), orders.filter(o => o.date.startsWith(k)).reduce((t, o) => t + A.ototal(o).total, 0)]); }
      } }
    return out;
  };
  const sumBy = (arr, key, val) => Object.entries(arr.reduce((m, x) => { const k = key(x); if (k != null && k !== '') m[k] = (m[k] || 0) + val(x); return m; }, {})).sort((a, b) => b[1] - a[1]);
  V.analytics = {
    title: 'Analyses',
    render() {
      const days = F.period === 'all' ? 3650 : +F.period, from = daysAgo(days - 1);
      const os = A.C.orders.filter(o => live(o) && o.date >= from), all = A.C.orders.filter(o => o.date >= from);
      const ca = os.reduce((t, o) => t + A.ototal(o).total, 0), lines = os.flatMap(o => o.items.map(i => ({ ...i, o })));
      const cost = lines.reduce((t, i) => { const p = i.pid && A.prod(i.pid); return t + (p && p.cost ? p.cost * i.qty : 0); }, 0);
      const exp = A.C.expenses.filter(x => x.date >= from).reduce((t, x) => t + x.amount, 0);
      const buyers = new Set(os.map(o => o.cid)), newB = [...buyers].filter(id => !A.C.orders.some(o => o.cid === id && live(o) && o.date < from)).length;
      const stockVal = A.S.products.reduce((t, p) => t + (p.stock > 0 ? p.stock * (p.cost || p.price || 0) : 0), 0);
      return A.head('Analyses', 'Ce que racontent tes commandes.', `<select data-ch="pf:period">${[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['365', '12 mois'], ['all', 'Tout']].map(x => opt(x[0], x[1], F.period)).join('')}</select>`) +
      `<div class="kpis"><div><small>Chiffre d'affaires</small><b>${A.money(ca)}</b></div><div><small>Commandes</small><b>${os.length}</b></div><div><small>Panier moyen</small><b>${A.money(os.length ? ca / os.length : 0)}</b></div><div><small>Bénéfice estimé</small><b>${A.money(ca - cost - exp)}</b><em>coût ${A.money(cost)} · dépenses ${A.money(exp)}</em></div><div><small>Encaissé</small><b>${A.money(os.reduce((t, o) => t + Math.min(o.paid || 0, A.ototal(o).total), 0))}</b></div><div><small>À encaisser</small><b>${A.money(os.reduce((t, o) => t + A.ototal(o).due, 0))}</b></div><div><small>Clients acheteurs</small><b>${buyers.size}</b><em>${newB} nouveau${newB > 1 ? 'x' : ''} · ${buyers.size - newB} fidèle${buyers.size - newB > 1 ? 's' : ''}</em></div><div><small>Valeur du stock</small><b>${A.money(stockVal)}</b></div></div>
      <section class="panel"><h2>Chiffre d'affaires</h2>${A.cols(A.series(os, Math.min(days, 365)))}</section>
      <div class="two">
        <section class="panel"><h2>Par univers</h2>${A.bars(sumBy(lines, i => { const p = i.pid && A.prod(i.pid); return p ? A.catLabel(p.cat) : 'Autre'; }, i => i.qty * i.price))}</section>
        <section class="panel"><h2>Par canal</h2>${A.bars(sumBy(os, o => o.channel, o => A.ototal(o).total))}</section>
        <section class="panel"><h2>Meilleures ventes</h2>${A.bars(sumBy(lines, i => i.name, i => i.qty).slice(0, 8), v => v + ' vendu' + (v > 1 ? 's' : ''))}</section>
        <section class="panel"><h2>Meilleurs clients</h2>${A.bars(sumBy(os, o => (A.cust(o.cid) || {}).name, o => A.ototal(o).total).slice(0, 8))}</section>
        <section class="panel"><h2>Modes de paiement</h2>${A.bars(sumBy(os.filter(o => o.paid > 0), o => o.method || 'Non précisé', o => o.paid))}</section>
        <section class="panel"><h2>Statut des commandes</h2>${A.bars(Object.entries(ST).map(([k, v]) => [v, all.filter(o => o.status === k).length]).filter(x => x[1]), v => v)}</section>
        <section class="panel"><h2>Villes</h2>${A.bars(sumBy(os, o => (A.cust(o.cid) || {}).city, o => A.ototal(o).total).slice(0, 8))}</section>
        <section class="panel"><h2>Dépenses par catégorie</h2>${A.bars(sumBy(A.C.expenses.filter(x => x.date >= from), x => x.cat, x => x.amount))}</section>
      </div>`;
    },
  };

  /* ==========================================================
     Journal
     ========================================================== */
  V.journal = {
    title: 'Journal',
    render() {
      const q = F.tq.trim().toLowerCase(), l = A.C.log.filter(x => !q || x.text.toLowerCase().includes(q));
      return A.head('Journal', 'L\'historique de ce qui a été fait dans l\'administration.', A.C.log.length ? '<button class="btn ghost" data-act="jClear">Vider le journal</button>' : '') +
        `<div class="bar"><input type="search" placeholder="Rechercher dans le journal" value="${esc(F.tq)}" data-in="pf:tq" data-keep="tq"></div>` +
        (l.length ? `<ul class="tl panel">${l.slice(0, 200).map(x => `<li><small>${A.ftime(x.t)}</small>${esc(x.text)}</li>`).join('')}</ul>` : A.empty('Journal vide'));
    },
  };
  X.jClear = () => { if (confirm('Vider le journal ?')) { A.C.log = []; A.saveCrm(); A.render(); } };
})();
