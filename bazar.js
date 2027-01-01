/* « Votre dossier partagé ressemble à ça ? » (page d'accueil, 01/01/2027).
   On lit UNIQUEMENT les noms des fichiers, dans la page : aucun fichier n'est ouvert, rien n'est envoyé ni enregistré. */
(() => {
  'use strict';
  const S = document.getElementById('bazar'), scene = document.getElementById('bz-scene'), dit = document.getElementById('bz-dit'), go = document.getElementById('bz-go'), choisir = document.getElementById('bz-dossier');
  if (!S || !scene) return;
  const EXEMPLE = ['Règlement de fonctionnement.docx', 'Règlement de fonctionnement v2.docx', 'Règlement de fonctionnement FINAL.docx', 'Règlement de fonctionnement FINAL (2).docx', 'reglement fonctionnement VRAI FINAL.pdf', 'Livret d’accueil.docx', 'Livret accueil 2019.pdf', 'Copie de Livret d’accueil.docx', 'Livret d’accueil à jour.docx', 'Attestation de présence.doc', 'Attestation de présence - Copie.doc', 'Attestation présence NOUVEAU.doc', 'Charte des droits.pdf', 'Charte des droits (1).pdf', 'Planning permanences.xlsx', 'Planning permanences OK.xlsx', 'scan0047.pdf', 'Document1.docx', 'IMG_2031.jpg', 'Sans titre.docx', 'Plan d’accès.pdf', 'Liste des partenaires.xlsx', 'Personne de confiance.docx', 'Trame de réunion.docx'].map((nom) => ({ nom, dir: '' }));
  const MAX = 5000;
  const n = (x) => x.toLocaleString('fr-FR'), s = (x) => (x > 1 ? 's' : '');
  const plat = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* --- lire un nom : ce qui reste quand on enlève « v2 », « final », « copie », une date complète… --- */
  const MARQUE = /^(v\d+|version|final|finale|def|definitif|definitive|ok|new|nouveau|nouvelle|copie|copy|ancien|ancienne|old|bis|ter|corrige|corrigee|corr|modif|modifie|modifiee|maj|vrai|vraie|dernier|derniere|valide|validee|brouillon|draft|jour|mise)$/;
  const PETIT = new Set('a au aux d de des du en et l la le les un une of'.split(' '));
  const CREUX = new Set('scan scanner numerisation numerise img image images document doc documents sans titre nouveau nouvelle dsc dscn photo photos whatsapp capture ecran fichier untitled new classeur presentation feuille file pdf microsoft word excel texte page pxl screenshot'.split(' '));
  function lire(f) {
    const base = f.nom.replace(/\.[a-z0-9]{1,5}$/i, ''), ext = (f.nom.match(/\.([a-z0-9]{1,5})$/i) || ['', ''])[1].toLowerCase();
    let t = base.replace(/\(\d+\)/g, ' ').replace(/\b\d{1,2}[-_. ]\d{1,2}[-_. ](19|20)?\d\d\b/g, ' ').replace(/\b(19|20)\d\d[-_. ]?\d\d[-_. ]?\d\d\b/g, ' ');
    const M = t.split(/[\s_.,;+()[\]–—-]+|(?<=[^\d])[’'](?=[^\d])/).filter(Boolean);
    const marque = (i) => { const w = plat(M[i]); return MARQUE.test(w) || (PETIT.has(w) && M.length > 1) || (/^\d{1,2}$/.test(w) && i > 0 && /^(v|version)$/.test(plat(M[i - 1]))) || (w === 'v' && M.length > 1); };
    let a = 0, b = M.length; while (b > a && marque(b - 1)) b--; while (a < b && marque(a)) a++;
    const mots = M.slice(a, b).map(plat), an = mots.find((w) => /^(19|20)\d\d$/.test(w)) || '';
    const utiles = mots.filter((w) => !PETIT.has(w) && w !== an);
    const creux = !utiles.some((w) => !CREUX.has(w.replace(/\d+$/, '')) && /[a-z]{2}/.test(w.replace(/\d+$/, '')));
    // titre affiché une fois rangé : le nom d'origine, sans les marques du début et de la fin
    let titre = base;
    if (b > a && !creux) { const i = base.indexOf(M[a]); let j = base.length; const fin = M[b - 1], k = base.lastIndexOf(fin); if (k >= i) j = k + fin.length; titre = base.slice(i, j).replace(/_+/g, ' ').trim(); if (an && titre.endsWith(an)) titre = titre.slice(0, -an.length).replace(/[\s_-]+$/, '') || titre; titre = titre[0].toUpperCase() + titre.slice(1); }
    return { ...f, base, ext, cle: utiles.join(' '), an, creux, titre };
  }
  function analyser(fichiers) {
    const hors = (f) => /(^|\/)[^/]*(archiv|ancien|obsol|corbeille|poubelle)[^/]*(\/|$)/i.test(plat(f.dir));
    const L = fichiers.map(lire), actifs = L.filter((f) => !hors(f)), G = new Map();
    actifs.filter((f) => !f.creux).forEach((f) => { if (!G.has(f.cle)) G.set(f.cle, []); G.get(f.cle).push(f); });
    const groupes = [];
    G.forEach((g) => {
      // « Rapport 2023 » et « Rapport 2024 » sont deux documents ; « Livret » et « Livret 2019 » sont deux versions
      const ans = new Set(g.map((f) => f.an).filter(Boolean));
      if (ans.size > 1) [...ans, ''].forEach((an) => { const h = g.filter((f) => f.an === an); if (h.length) groupes.push({ f: h, an }); }); else groupes.push({ f: g, an: '' });
    });
    groupes.forEach((g) => {
      // un Word et son PDF, même nom au même endroit, ne comptent pas comme un double
      g.nb = new Set(g.f.map((f) => f.dir + '/' + f.base)).size;
      const note = (t) => t.length + (/[^\x00-\x7f]/.test(t) ? 3 : 0) - (t === t.toUpperCase() ? 6 : 0);
      g.titre = g.f.map((f) => f.titre).sort((x, y) => note(y) - note(x))[0] + (g.an ? ' ' + g.an : '');
    });
    const D = groupes.filter((g) => g.nb > 1).sort((x, y) => y.nb - x.nb), U = groupes.filter((g) => g.nb < 2), C = actifs.filter((f) => f.creux);
    return { total: L.length, archives: L.length - actifs.length, doubles: D, uniques: U, creux: C };
  }

  /* --- la table : les noms en vrac, puis rangés --- */
  let A = null, B = [], range = false, exemple = true, coupe = false;
  const hasard = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  function mesures() { const w = scene.clientWidth, h = scene.clientHeight, cols = w < 560 ? 1 : w < 980 ? 2 : 3, pas = 58; return { w, h, cols, pas, rows: Math.floor((h - 32) / pas) }; }
  function choisirBillets() {
    const m = mesures(), places = m.cols * m.rows, max = m.cols === 1 ? 14 : m.cols === 2 ? 22 : 30; let reste = max; const R = [];
    const nd = Math.min(A.doubles.length, Math.ceil(places * .6));
    A.doubles.slice(0, nd).forEach((g, i) => { const p = Math.min(g.f.length, 5, reste - (nd - 1 - i) * 2); if (p >= 2) { R.push({ g, f: g.f.slice(0, p), t: 'd' }); reste -= p; } });
    const c = A.creux.slice(0, Math.min(4, Math.max(0, reste), Math.max(0, places - R.length)));
    const u = A.uniques.slice(0, Math.max(0, Math.min(reste - c.length, places - R.length - c.length)));
    u.forEach((g) => R.push({ g, f: g.f.slice(0, 1), t: 'u' })); c.forEach((f) => R.push({ g: null, f: [f], t: 'c' }));
    return R;
  }
  function poser() {
    const m = mesures(), G = choisirBillets(); scene.textContent = ''; B = [];
    G.forEach((r, place) => r.f.forEach((f, k) => {
      const e = document.createElement('div'); e.className = 'bz-b ' + r.t + (k ? ' dessous' : ''); e.dataset.x = /^(pdf|doc|docx|odt|xls|xlsx|ods|csv|ppt|pptx|jpg|jpeg|png|heic)$/.test(f.ext) ? f.ext.replace(/^(docx?|odt)$/, 'w').replace(/^(xlsx?|ods|csv)$/, 'x').replace(/^pptx?$/, 'p').replace(/^(jpe?g|png|heic)$/, 'i') : '';
      const i = document.createElement('i'), t = document.createElement('span'), a = document.createElement('span'), b = document.createElement('span');
      i.textContent = { pdf: 'PDF', w: 'W', x: 'X', p: 'P', i: 'JPG' }[e.dataset.x] || ''; t.className = 'bz-t'; a.textContent = f.nom; b.textContent = r.t === 'c' ? f.nom : r.g.titre; t.append(a, b); e.append(i, t);
      if (!k && r.t !== 'u') { const c = document.createElement('em'); c.textContent = r.t === 'c' ? 'à renommer' : n(r.g.f.length) + (m.cols > 1 ? ' fichiers' : ' ex.'); e.append(c); }
      scene.append(e); B.push({ e, place, k, r });
    }));
    // largeur de chaque billet en vrac : celle de son nom
    B.forEach((x) => { x.w = Math.min(Math.ceil(x.e.getBoundingClientRect().width), m.cols === 1 ? Math.round(m.w * .82) : 400); });
    // place en vrac : une grille bousculée, familles dispersées
    const ordre = B.map((_, i) => i).sort((p, q) => hasard(p, 1) - hasard(q, 1)), cv = m.cols === 1 ? 2 : m.cols + 1, rv = Math.ceil(B.length / cv);
    ordre.forEach((i, o) => { const x = B[i], c = o % cv, l = Math.floor(o / cv), cw = m.w / cv, lh = (m.h - 24) / rv;
      x.vx = Math.round(Math.max(8, Math.min(m.w - x.w - 8, c * cw + (cw - x.w) / 2 + (hasard(i, 2) - .5) * cw * .55))); x.vy = Math.round(Math.max(14, Math.min(m.h - 58, 12 + l * lh + (lh - 44) / 2 + (hasard(i, 3) - .5) * lh * .7))); x.vr = ((hasard(i, 4) - .5) * 15).toFixed(1); x.vz = o + 1; });
    // rangé : une colonne par famille quand tout y tient (en double, seuls, à renommer), sinon à la suite
    const types = ['d', 'u', 'c'].map((t) => G.filter((r) => r.t === t).length), parType = m.cols === 3 && types.every((k) => k && k <= m.rows), lignes = parType ? Math.max(...types) : Math.max(1, Math.ceil(G.length / m.cols));
    const pas = Math.min(82, Math.floor((m.h - 40) / lignes)), gut = 32, bord = m.cols === 1 ? 16 : 32, lc = (m.w - bord * 2 - gut * (m.cols - 1)) / m.cols, haut = Math.round((m.h - (lignes - 1) * pas - 44) / 2);
    const base = { d: 0, u: types[0], c: types[0] + types[1] };
    B.forEach((x) => { const c = parType ? 'duc'.indexOf(x.r.t) : Math.floor(x.place / lignes), l = parType ? x.place - base[x.r.t] : x.place % lignes, d = Math.min(x.k, 4) * 3; x.rx = Math.round(bord + c * (lc + gut) + d); x.ry = haut + l * pas - d; x.rw = Math.round(lc - (x.r.t === 'd' ? 12 : 0)); x.rz = 100 - x.k; });
    placer(false);
  }
  function placer(anime) {
    scene.classList.toggle('range', range); scene.classList.toggle('sec', !anime);
    B.forEach((x) => { const k = x.e.style; k.width = (range ? x.rw : x.w) + 'px'; k.zIndex = range ? x.rz : x.vz; k.transform = range ? `translate(${x.rx}px,${x.ry}px)` : `translate(${x.vx}px,${x.vy}px) rotate(${x.vr}deg)`; k.transitionDelay = anime ? (x.place * 14 + x.k * 20) + 'ms' : '0ms'; });
    if (!anime) { void scene.offsetWidth; scene.classList.remove('sec'); }
  }
  function dire() {
    const d = A.doubles, f = d.reduce((t, g) => t + g.f.length, 0), P = [], c = A.creux.length;
    const qui = exemple ? 'Dans cet exemple' : 'Dans votre dossier';
    if (!A.total) return ecrire('Aucun fichier trouvé dans ce dossier.');
    if (!d.length) P.push(`${n(A.total)} fichier${s(A.total)}, et aucun double d’après les noms. Votre dossier est déjà bien tenu.`);
    else if (!range) P.push(`${qui}, ${n(f)} fichiers se disputent ${d.length > 1 ? n(d.length) + ' titres' : 'le même titre'}. « ${d[0].titre} » existe ${n(d[0].f.length)} fois : lequel est le bon ?`);
    else P.push(`${n(f)} fichiers deviennent ${n(d.length)} document${s(d.length)}. Librejo montre les doublons côte à côte, vous gardez le bon, les autres vont aux archives.`);
    if (c && !(range && d.length)) P.push(`${n(c)} nom${s(c)} ne di${c > 1 ? 'sen' : ''}t rien de ce qu’il y a dedans.`);
    const vus = B.length, actifs = A.total - A.archives;
    if (!exemple && A.archives && !range) P.push(`${n(A.archives)} fichier${s(A.archives)} déjà dans un dossier d’archives : ${A.archives > 1 ? 'non comptés' : 'non compté'}.`);
    if (!exemple && actifs > vus) P.push(`${coupe ? 'Lecture arrêtée aux ' + n(MAX) + ' premiers noms, ' : 'À l’écran : '}${n(vus)} fichiers${coupe ? ' affichés' : ''} sur ${n(actifs)}.`);
    ecrire(P.join(' '));
  }
  const ecrire = (t) => { dit.textContent = t; };
  function bouton() { go.textContent = range ? 'Remettre en vrac' : 'Ranger'; go.disabled = !B.length; }
  function montrer(fichiers) { A = analyser(fichiers); range = false; poser(); bouton(); dire(); }
  go.addEventListener('click', () => { range = !range; placer(true); bouton(); dire(); });
  // survol : les autres exemplaires du même document se lèvent
  scene.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse') return; const x = B.find((y) => y.e === e.target.closest?.('.bz-b')); B.forEach((y) => y.e.classList.toggle('meme', !!x && x.r.t === 'd' && y.r === x.r)); });
  scene.addEventListener('pointerleave', () => B.forEach((y) => y.e.classList.remove('meme')));

  /* --- le dossier du visiteur : des noms, rien d'autre --- */
  const garde = (nom) => !/^[.~]/.test(nom) && !/^(thumbs\.db|desktop\.ini)$/i.test(nom) && !/\.(lnk|url|tmp|ini|db|bak)$/i.test(nom);
  let tour = 0;
  async function parcourir(racines, enfants) {
    const moi = ++tour, L = [], file = racines.slice(); let vus = 0, rates = 0; coupe = false; S.setAttribute('aria-busy', 'true'); go.disabled = true; ecrire('Lecture des noms…');
    const un = async () => { while (file.length && moi === tour && L.length < MAX) { const d = file.shift(); try { for await (const x of enfants(d.h)) { if (moi !== tour) return; if (!garde(x.nom)) continue; if (x.dossier) file.push({ h: x.h, dir: d.dir + x.nom + '/' }); else { L.push({ nom: x.nom, dir: d.dir }); if (L.length >= MAX) { coupe = true; break; } } if (++vus % 200 === 0) ecrire(`Lecture des noms… ${n(L.length)}`); } } catch (e) { rates++; } } };
    while (file.length && moi === tour && L.length < MAX) await Promise.all(Array.from({ length: 6 }, un));
    if (moi !== tour) return; S.removeAttribute('aria-busy');
    if (!L.length) { bouton(); ecrire(rates ? 'Ce dossier n’a pas pu être lu. Essayez avec un autre.' : 'Aucun fichier trouvé dans ce dossier.'); return; }
    exemple = false; montrer(L);
  }
  async function* entrees(h) { const r = h.createReader(); for (;;) { const b = await new Promise((ok, ko) => r.readEntries(ok, ko)); if (!b.length) return; for (const e of b) yield { nom: e.name, dossier: e.isDirectory, h: e }; } }
  async function* poignees(h) { for await (const [nom, x] of h.entries()) yield { nom, dossier: x.kind === 'directory', h: x }; }
  async function* seuls(L) { for (const e of L) yield { nom: e.name, dossier: false, h: e }; }
  const aFichiers = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', (e) => { if (!aFichiers(e)) return; e.preventDefault(); const ici = S.contains(e.target); e.dataTransfer.dropEffect = ici ? 'copy' : 'none'; scene.classList.toggle('depot', ici); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) scene.classList.remove('depot'); });
  addEventListener('drop', (e) => {
    if (!aFichiers(e)) return; e.preventDefault(); scene.classList.remove('depot'); if (!S.contains(e.target)) return;
    const E = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), F = E.filter((x) => x.isFile), R = E.filter((x) => x.isDirectory).map((h) => ({ h, dir: h.name + '/' }));
    if (F.length) R.push({ h: F, dir: '' });
    if (R.length) parcourir(R, (h) => (Array.isArray(h) ? seuls(h) : entrees(h)));
  });
  if ('showDirectoryPicker' in window) { choisir.hidden = false; choisir.addEventListener('click', async () => {
    let h; try { h = await showDirectoryPicker({ mode: 'read' }); } catch (e) { if (e.name !== 'AbortError') ecrire('Ce poste bloque le choix d’un dossier. Glissez-le plutôt sur les fichiers ci-dessus.'); return; }
    parcourir([{ h, dir: h.name + '/' }], poignees); }); }

  let larg = 0, att = 0;
  const debut = () => { larg = scene.clientWidth; montrer(EXEMPLE); };
  (document.fonts?.ready || Promise.resolve()).then(debut);
  addEventListener('resize', () => { clearTimeout(att); att = setTimeout(() => { if (A && scene.clientWidth !== larg) { larg = scene.clientWidth; poser(); dire(); } }, 150); });
  window.LJ_BAZAR = { analyser };   // pour les essais
})();
