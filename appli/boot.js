/* Librejo – démarrage en application web (prototype 2).
   En version fichier (file://), les réglages sont chargés par les balises <script> comme avant.
   En version web (https), le code vient du site, mais les réglages et les documents sont lus
   dans le dossier de la structure, choisi et autorisé sur ce poste. Rien n'est envoyé au site.
   Les fichiers de réglages sont lus comme des données (JSON), jamais exécutés. */
(function(){
'use strict';
/* Librejo ne s'affiche pas dans la page d'un autre site (cadre, iframe) : on ne pourrait pas y voir ce qu'on clique.
   GitHub Pages ne permet pas l'en-tête frame-ancestors ; ce test le remplace. */
if (window.top !== window.self) {
  try { window.top.location.href = window.self.location.href; } catch(e) {}
  document.documentElement.style.display = 'none'; return;
}
var WEB = location.protocol !== 'file:';
var DATA_FILES = [['app/parametres.js','DOCUBUS_PARAMETRES',true],['app/donnees.js','DOCUBUS_DONNEES',true],
                  ['app/annuaire.js','DOCUBUS_ANNUAIRE',false],['app/logo-association.js','DOCUBUS_LOGO_ASSO',false]];
var MIME = {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',
  doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',odt:'application/vnd.oasis.opendocument.text'};

/* Bibliothèques PDF (jsPDF, pdf-lib, JSZip, police de repli : ~1,3 Mo) : l'application les charge elle-même
   à la première demande (ouverture d'un formulaire, de l'administration…), pas au choix du dossier : l'accueil
   arrive plus vite. Elles restent dans le cache du service worker : Librejo marche aussi hors ligne. */
/* Le code de l'application est dans app.js (fichier à part : la politique de sécurité de la page n'autorise
   que les scripts du site, jamais un script écrit dans la page). */
var mainP = null;
function startMain(){
  if (!mainP) mainP = new Promise(function(res){
    var s = document.createElement('script'); s.src = 'app.js';
    s.onload = function(){ res(true); };
    s.onerror = function(){ mainP = null;
      if (!ui) { alert('Librejo n’a pas pu se charger : le fichier app.js est introuvable.'); res(false); return; }
      show('<h1>Librejo n’a pas pu se charger</h1><p>Le code de l’application n’a pas pu être lu. Vérifiez la connexion à Internet, puis rechargez la page.</p><button class="lj-btn" id="lj-reload">Recharger</button>');
      document.getElementById('lj-reload').onclick = function(){ location.reload(); };
      res(false); };
    document.body.appendChild(s); });
  return mainP;
}
/* ---------- Lecteur réseau (NAS) : script de réparation pour Windows ----------
   Le cas le plus fréquent chez une structure qui range ses documents sur un NAS : le lecteur réseau (Z:…) n'est pas
   reconnecté après le démarrage de Windows (identifiant non mémorisé, réseau pas prêt, démarrage rapide…).
   Une page web ne peut rien lancer sur le poste : Librejo écrit un script .cmd, réglé pour ce poste (lettre et chemin),
   que la personne télécharge et lance d'un double-clic. Il mémorise l'identifiant du NAS, connecte le lecteur,
   s'installe dans le dossier de démarrage de Windows (reconnexion avec attente du réseau), et propose de couper
   le démarrage rapide. Écrit d'après le retour d'expérience Docubus (BPM, novembre 2026) ; pas encore essayé sur un
   vrai poste Windows : l'écran le dit. Aucun mot de passe n'est écrit dans le script ni gardé par Librejo. */
var NAS_KEY = 'librejo-nas';
function nasGet(){ try { return JSON.parse(localStorage.getItem(NAS_KEY)||'null') || {}; } catch(e){ return {}; } }
function nasSet(o){ try { localStorage.setItem(NAS_KEY, JSON.stringify({lettre:o.lettre, chemin:o.chemin})); } catch(e){} }
function nasCheck(lettre, chemin){
  lettre = String(lettre||'').trim().toUpperCase().replace(/[\s:\\]+$/,'');
  chemin = String(chemin||'').trim().replace(/\//g,'\\').replace(/\\+$/,'');
  if (!/^[D-Z]$/.test(lettre)) return {err:'Choisissez la lettre du lecteur, de D à Z.', k:'lettre'};
  if (!/^\\\\/.test(chemin)) return {err:'Le chemin réseau commence par deux barres obliques inverses, par exemple \\\\192.168.1.10\\Partage.', k:'chemin'};
  var m = chemin.match(/^\\\\([^\\]+)\\[^\\]+/);
  if (!m) return {err:'Le chemin doit contenir le nom du NAS et celui du partage : \\\\NAS\\Partage.', k:'chemin'};
  if (/[%!^"&<>|]/.test(chemin)) return {err:'Le chemin contient un caractère que le script ne peut pas utiliser (% ! ^ " & < > |).', k:'chemin'};
  return {lettre:lettre+':', chemin:chemin, serveur:m[1]};
}
function nasScript(o){
  var d = new Date(), jour = ('0'+d.getDate()).slice(-2)+'/'+('0'+(d.getMonth()+1)).slice(-2)+'/'+d.getFullYear();
  var L = [
'@echo off',
'rem Librejo - lecteur reseau '+o.lettre+' vers '+o.chemin,
'rem Prepare par Librejo le '+jour+' pour ce poste. Aucun mot de passe n\'est ecrit dans ce fichier.',
'chcp 65001 >nul',
'setlocal EnableExtensions DisableDelayedExpansion',
'set "LETTRE='+o.lettre+'"',
'set "CHEMIN='+o.chemin+'"',
'set "SERVEUR='+o.serveur+'"',
'set "DEMARRAGE=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup"',
'set "COPIE=%DEMARRAGE%\\Librejo - lecteur '+o.lettre.charAt(0)+'.cmd"',
'set "TRACE=%TEMP%\\librejo-lecteur.txt"',
'if /i "%~f0"=="%COPIE%" goto demarrage',
'title Librejo - lecteur reseau %LETTRE%',
'echo.',
'echo  Librejo : rendre le lecteur %LETTRE% fiable sur ce poste',
'echo  Dossier partage : "%CHEMIN%"',
'echo.',
'echo  1/4  Identifiant du NAS',
'echo       Si Windows ne le memorise pas, le lecteur disparait au demarrage.',
'call :identifiant',
'echo.',
'echo  2/4  Connexion du lecteur %LETTRE%',
'call :connecter 5',
'if exist "%LETTRE%\\" goto connecte',
'echo       Echec. Reponse de Windows :',
'type "%TRACE%"',
'goto etape3',
':connecte',
'echo       OK : %LETTRE% est connecte.',
':etape3',
'echo.',
'echo  3/4  Reconnexion a chaque demarrage de Windows',
'copy /y "%~f0" "%COPIE%" >nul',
'if errorlevel 1 goto copieko',
'echo       OK : installee. A chaque ouverture de session, ce poste attendra le reseau',
'echo       et reconnectera %LETTRE% tout seul.',
'goto etape4',
':copieko',
'echo       Impossible de copier dans le dossier de demarrage :',
'echo       "%DEMARRAGE%"',
':etape4',
'echo.',
'echo  4/4  Demarrage rapide de Windows',
'echo       Avec lui, un arret est en fait une mise en veille : au rallumage,',
'echo       le lecteur reseau ne revient pas toujours.',
'net session >nul 2>&1',
'if errorlevel 1 goto pasadmin',
'echo       Le desactiver sur ce poste ? Reponse conseillee : O (oui).',
'echo       Tapez O pour oui, N pour non.',
'choice /c ON /n /m "      Votre choix (O conseille) : "',
'if errorlevel 2 goto fin',
'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power" /v HiberbootEnabled /t REG_DWORD /d 0 /f >nul',
'if errorlevel 1 goto fin',
'echo       OK : demarrage rapide desactive.',
'goto fin',
':pasadmin',
'echo       Pour le desactiver : relancez ce fichier par clic droit,',
'echo       "Executer en tant qu\'administrateur". Sinon : Panneau de configuration,',
'echo       Options d\'alimentation, Choisir l\'action des boutons d\'alimentation.',
':fin',
'echo.',
'echo  Termine. Ouvrez Librejo et cliquez sur "Reessayer" si besoin.',
'echo  Ce fichier a ete copie dans le demarrage de Windows : vous pouvez supprimer',
'echo  celui-ci (sur le bureau ou dans Telechargements), il ne sert plus.',
'echo  Appuyez sur une touche pour fermer cette fenetre.',
'pause >nul',
'exit /b 0',
'',
':identifiant',
'set "UTIL="',
'echo       Tapez le nom d\'utilisateur du NAS, puis Entree.',
'echo       Juste Entree s\'il n\'y en a pas, ou s\'il est deja memorise.',
'set /p "UTIL=      Nom d\'utilisateur : "',
'if not defined UTIL exit /b 0',
'echo       Tapez maintenant le mot de passe du NAS : il ne s\'affiche pas. Puis Entree.',
'cmdkey /add:%SERVEUR% /user:"%UTIL%" /pass',
'exit /b 0',
'',
':connecter',
'for /l %%i in (1,1,%1) do (',
'  if exist "%LETTRE%\\" exit /b 0',
'  net use %LETTRE% /delete /y >nul 2>&1',
'  net use %LETTRE% "%CHEMIN%" /persistent:yes <nul >"%TRACE%" 2>&1',
'  if exist "%LETTRE%\\" exit /b 0',
'  timeout /t 3 /nobreak >nul',
')',
'exit /b 1',
'',
':demarrage',
'rem Au demarrage de Windows : attendre le reseau, jusqu\'a 2 minutes. Rien ne s\'affiche si tout va bien.',
'call :connecter 40',
'if exist "%LETTRE%\\" exit /b 0',
'title Librejo - lecteur reseau %LETTRE%',
'echo.',
'echo  Librejo : le lecteur %LETTRE% n\'a pas pu etre reconnecte.',
'echo  Dossier partage : "%CHEMIN%"',
'echo  Reponse de Windows :',
'type "%TRACE%"',
'echo.',
'echo  Verifiez que le NAS est allume et que ce poste est bien sur le reseau,',
'echo  puis ouvrez Librejo et cliquez sur "Reessayer".',
'pause',
'exit /b 1',
''];
  return L.join('\r\n');
}
function nasDownload(o){
  var b = new Blob([nasScript(o)], {type:'application/octet-stream'}), u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = 'Librejo - lecteur '+o.lettre.charAt(0)+'.cmd'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); }, 60000);
  nasSet(o);
}
/* Le même outil, dans l'écran « Le dossier ne répond pas » et dans l'application (Vérifications du poste) */
window.LJ_NAS = {get:nasGet, check:nasCheck, script:nasScript, download:nasDownload};

if (!WEB) { startMain(); return; }

/* ---------- Démo en ligne : appli/?demo ----------
   La même application, ouverte sur la structure fictive « Association des Tilleuls », copiée dans le stockage privé
   du navigateur (Origin Private File System, dossier « librejo-demo »). Rien n'est envoyé, rien n'est partagé entre
   visiteurs. La démo ne touche jamais à la vraie installation du poste :
   - le dossier de la structure mémorisé en IndexedDB (« docubus » › « dossier ») n'est ni lu ni écrit ;
   - les préférences du poste (localStorage) et le mode admin (sessionStorage) sont rangés à part : pendant la démo,
     localStorage et sessionStorage sont remplacés par des vues préfixées « librejo-demo: » (comme STK_NS dans la
     démo de Stockaarud). Sans « ?demo », l'application retrouve le vrai dossier et les vraies préférences.
   La démo reste active tant que l'adresse garde « ?demo » (l'application ne change que le #ancre en naviguant). */
var DEMO = /^\?(?:.*&)?demo(?:[=&]|$)/.test(location.search);
var DEMO_NS = 'librejo-demo:', DEMO_DIR = 'librejo-demo', DEMO_ZIP = '../telechargements/Librejo-dossier-test.zip', DEMO_OK = '.demo-prete-4'; // -4 (22/12/2026) : une ancienne version dans les archives ; -3 : un doublon et un dossier « À trier » pour essayer Ranger et trier (-2 : accents du zip)
var realStore = {};
function nsStore(name){
  var real = null; try { real = window[name]; } catch(e){}
  realStore[name] = real;
  function own(){ var out=[]; if (!real) return out; for (var i=0;i<real.length;i++){ var k=real.key(i); if (k && k.indexOf(DEMO_NS)===0) out.push(k.slice(DEMO_NS.length)); } return out; }
  function need(){ if (!real) throw new DOMException('Stockage indisponible', 'SecurityError'); return real; }
  var api = {
    getItem: function(k){ return need().getItem(DEMO_NS+k); },
    setItem: function(k,v){ need().setItem(DEMO_NS+k, String(v)); },
    removeItem: function(k){ need().removeItem(DEMO_NS+k); },
    key: function(i){ var o=own(); return i<o.length ? o[i] : null; },
    clear: function(){ own().forEach(function(k){ real.removeItem(DEMO_NS+k); }); }
  };
  Object.defineProperty(api, 'length', {get:function(){ return own().length; }});
  try { Object.defineProperty(window, name, {configurable:true, enumerable:true, get:function(){ return api; }}); } catch(e){ return false; }
  return window[name] === api;
}
function nsClear(name){ var r = realStore[name]; if (!r) return; try { for (var i=r.length-1;i>=0;i--){ var k=r.key(i); if (k && k.indexOf(DEMO_NS)===0) r.removeItem(k); } } catch(e){} }
var DEMO_NS_OK = true;
if (DEMO) {
  DEMO_NS_OK = nsStore('localStorage') && nsStore('sessionStorage');
  window.LJ_DEMO = {
    dir: null, installer: '../installer.html',
    /* Remettre à zéro : efface le dossier de démo et les clés de démo de ce navigateur, puis recharge une démo neuve */
    reset: async function(){
      try { var root = await navigator.storage.getDirectory(); await root.removeEntry(DEMO_DIR, {recursive:true}); } catch(e){}
      nsClear('localStorage'); nsClear('sessionStorage');
      location.reload();
    },
    /* Quitter : l'application normale, sur ce poste (vrai dossier, vraies préférences) */
    quit: function(){ location.href = location.pathname; }
  };
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', {scope:'./', updateViaCache:'none'}).then(function(r){ r.update().catch(function(){}); }).catch(function(){});
  /* Une nouvelle version vient de s'installer pendant que Librejo est ouvert : on le propose, sans recharger
     de force (un formulaire peut être en cours). */
  var hadSw = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if (!hadSw || document.getElementById('lj-maj')) return;
    var b=document.createElement('button'); b.id='lj-maj'; b.type='button'; b.textContent='Nouvelle version de Librejo : recharger';
    b.style.cssText='position:fixed;left:16px;bottom:16px;z-index:80;padding:10px 16px;border:0;border-radius:999px;background:#E9A23B;color:#2b1d05;font:700 14px/1.2 Asap,system-ui,sans-serif;box-shadow:0 8px 24px rgba(70,45,12,.3);cursor:pointer';
    b.onclick=function(){ location.reload(); }; document.body.appendChild(b); });
}

/* même base que le reste de l'application : la poignée du dossier est partagée */
function idbOpen(){ return new Promise(function(res,rej){ var r=indexedDB.open('docubus',1); r.onupgradeneeded=function(){ r.result.createObjectStore('h'); }; r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
function idbGet(k){ return idbOpen().then(function(db){ return new Promise(function(res){ var t=db.transaction('h').objectStore('h').get(k); t.onsuccess=function(){ res(t.result||null); }; t.onerror=function(){ res(null); }; }); }).catch(function(){ return null; }); }
function idbSet(k,v){ return idbOpen().then(function(db){ return new Promise(function(res){ var t=db.transaction('h','readwrite'); t.objectStore('h').put(v,k); t.oncomplete=function(){ res(true); }; t.onerror=function(){ res(false); }; }); }); }

var dir = null;
/* Mode « formulaires seulement » : choisi sur ce poste (ou imposé quand le navigateur n'a pas l'accès aux dossiers) */
var SD_KEY = 'librejo-sans-dossier';
var KIT_DSI = 'https://github.com/librejoapp/librejo#si-lacc%C3%A8s-aux-dossiers-est-bloqu%C3%A9';
function sdSet(v){ try { if (v) localStorage.setItem(SD_KEY, v); else localStorage.removeItem(SD_KEY); } catch(e){} }
function sdGet(){ try { return localStorage.getItem(SD_KEY); } catch(e){ return null; } }
async function sub(parts, h){ var d=h||dir; for (var i=0;i<parts.length;i++) d=await d.getDirectoryHandle(parts[i]); return d; }
/* Ce qui a été lu au démarrage (date et contenu) : avant d'écrire un fichier de réglages, l'application
   vérifie qu'il n'a pas été modifié entre-temps sur un autre poste */
window.LJ_LUS = {};
async function readText(rel){ var p=rel.split('/'), n=p.pop(); var d=await sub(p); var f=await (await d.getFileHandle(n)).getFile(); var t=await f.text(); window.LJ_LUS[rel]={t:f.lastModified, txt:t}; return t; }
function parseData(text, name){
  var m = text.match(new RegExp('window\\.'+name+'\\s*=\\s*([\\s\\S]*?);?\\s*$'));
  if (!m) throw new Error('format');
  return JSON.parse(m[1]);
}
async function looksRight(h){
  var app=false, docs=false;
  for await (var e of h.values()){ var l=e.name.toLowerCase(); if(e.kind==='directory'&&l==='app') app=true; if(e.kind==='directory'&&l==='documents') docs=true; }
  return app && docs;
}

/* ---------- écran d'ouverture ---------- */
var ui = document.getElementById('lj-boot');
/* Tant que l'écran d'ouverture est affiché, l'application (cachée dessous) est inerte : ni Tab, ni clic,
   ni lecteur d'écran. Le premier arrêt de Tab est le premier bouton de l'écran d'ouverture. */
function cover(on){
  for (var i=0, k=document.body.children; i<k.length; i++){ var el=k[i];
    if (el===ui || el.id==='lj-load' || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) continue;
    if (on && !el.inert){ el.inert=true; el.setAttribute('data-lj-boot-inert',''); }
    else if (!on && el.hasAttribute('data-lj-boot-inert')){ el.inert=false; el.removeAttribute('data-lj-boot-inert'); } }
  if (!on && window.LJ_LAYERS_SYNC) window.LJ_LAYERS_SYNC();
}
cover(true);
function done(){ ui.hidden = true; cover(false); cacheSuite(); }
/* Service worker : second temps de la mise en cache (aperçus, polices arabe et géorgienne), une fois l'application ouverte */
function cacheSuite(){ if (!('serviceWorker' in navigator)) return;
  setTimeout(function(){ navigator.serviceWorker.ready.then(function(r){ if (!r.active) return; r.active.postMessage('librejo-cache-suite');
    if (DEMO) r.active.postMessage('librejo-cache-demo'); /* le zip de la démo : « Remettre à zéro » marche aussi hors ligne */ }).catch(function(){}); }, 4000); }
function show(html){ if (window.LJ_LOADED) LJ_LOADED(); ui.hidden=false; cover(true); ui.querySelector('.lj-in').innerHTML = html;
  var h=ui.querySelector('.lj-in h1'); if (h) { h.id='lj-t';
    /* titre de l'onglet : l'écran affiché (« Accès au dossier refusé – Librejo ») ; l'application prend ensuite le relais */
    var t=h.textContent.trim(); document.title = /Librejo/.test(t) ? t : t+' – Librejo'; } }
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
/* Entrée « Remplir un formulaire sans dossier », sous le choix du dossier (raison : refus, introuvable, choix) */
function sdOffer(raison){
  var b=document.createElement('div'); b.className='lj-sd';
  b.innerHTML='<button class="lj-btn lj-sec" id="lj-sd">Remplir un formulaire sans dossier</button>'
    +'<p class="lj-aide">Sans le dossier, vous n’aurez pas les documents, l’annuaire ni les réglages de la structure : seulement les formulaires, avec l’en-tête que vous saisissez. Utilisez ce mode quand le navigateur ou le service informatique bloque l’accès aux dossiers. <a href="'+KIT_DSI+'" target="_blank" rel="noopener">Ce qu’il faut demander à l’informatique</a></p>';
  ui.querySelector('.lj-in').appendChild(b);
  document.getElementById('lj-sd').onclick=function(){ formsOnly(raison||'choix'); };
}
/* Lancer l'application sans dossier : formulaires intégrés et modèles de la bibliothèque, en-tête saisi sur ce poste */
async function formsOnly(raison){
  if (raison!=='api') sdSet(raison==='choix'?'choix':'refus');
  window.LJ_SANS_DOSSIER = {raison:raison, api:!!window.showDirectoryPicker};
  window.DOCUBUS_PARAMETRES = {assistant:'fait'}; window.DOCUBUS_DONNEES = {categories:[],documents:[],formulaires:[]};
  window.DOCUBUS_ANNUAIRE = {partenaires:[],types:[]}; window.DOCUBUS_LOGO_ASSO = null;
  if (!(await startMain())) return;
  done();
}

async function load(){
  /* Le dossier connu ne répond plus (lecteur réseau pas reconnecté, NAS éteint, dossier déplacé) : on le dit,
     au lieu de parler de réglages manquants */
  /* Un NAS qui se réveille peut laisser la demande en attente très longtemps : au-delà de 12 s, on affiche
     « Le dossier ne répond pas » (avec les essais automatiques) plutôt qu'une page blanche */
  if (!DEMO) { try { await Promise.race([dir.getDirectoryHandle('app'), new Promise(function(_,ko){ setTimeout(function(){ ko({name:'délai dépassé'}); }, 12000); })]); }
    catch(e){ unreachable(e); return; } }
  var missing = [];
  for (var i=0;i<DATA_FILES.length;i++){
    var f=DATA_FILES[i];
    try { window[f[1]] = parseData(await readText(f[0]), f[1]); }
    catch(e){ if (f[2]) missing.push(f[0]+(e.message==='format'||e instanceof SyntaxError?' (illisible)':' (introuvable)')); }
  }
  if (missing.length && DEMO) { demoFailed({name:'format'}); return; }
  if (missing.length) {
    show('<h1>Le dossier ne contient pas les réglages attendus</h1><p>Fichiers manquants ou illisibles :</p><ul>'+missing.map(function(m){ return '<li>'+esc(m)+'</li>'; }).join('')+'</ul><p>Choisissez le dossier qui contient <b>app</b> et <b>Documents</b>.</p><button class="lj-btn" id="lj-pick">Choisir un autre dossier</button>');
    document.getElementById('lj-pick').onclick = pick; sdOffer('introuvable');
    return;
  }
  sdSet(null);
  /* copie de secours des réglages (paramètres, liste des formulaires, annuaire, logo : rien sur les personnes accompagnées),
     dans le navigateur de ce poste : si le dossier ne répond pas un jour, Librejo s'ouvre quand même avec elle */
  if (!DEMO) { var cp={}; DATA_FILES.forEach(function(f){ if (window.LJ_LUS[f[0]]) cp[f[0]]=window.LJ_LUS[f[0]].txt; }); idbSet('secours',{date:Date.now(),files:cp}).catch(function(){}); }
  if (!(await startMain())) return;
  done();
  try { var n=(window.DOCUBUS_PARAMETRES||{}).attestation; var f=document.getElementById('lj-foot'); if(f&&n&&n.nom) f.textContent='Librejo · '+n.nom; } catch(e){}
  /* D3 (22/12/2026) : le nom et le logo de la structure, gardés sur ce poste pour dire bonjour la prochaine fois (rien sur les personnes) */
  if (!DEMO) try { var PP=window.DOCUBUS_PARAMETRES||{}, A=PP.attestation||{}, L=(PP.apparence&&PP.apparence.logo)||window.DOCUBUS_LOGO_ASSO, lg=typeof L==='string'?L:(L&&(L.dataUrl||L.data||L.src))||'';
    localStorage.setItem(ME_KEY, JSON.stringify({nom:String(A.nom||'').slice(0,80), logo:/^data:image\//.test(lg)&&lg.length<150000?lg:''})); } catch(e){}
}
async function pick(){
  try {
    var h = await window.showDirectoryPicker({id:'docubus', mode:'read'});
    if (!(await looksRight(h))) {
      var inner = null;
      for await (var e of h.values()) if (e.kind==='directory' && (await looksRight(e).catch(function(){ return false; }))) { inner=e; break; }
      if (!inner) { show('<h1>Ce n’est pas le bon dossier</h1><p>Le dossier <b>'+esc(h.name)+'</b> ne contient pas les sous-dossiers <b>app</b> et <b>Documents</b>. Choisissez le dossier de votre structure.</p><button class="lj-btn" id="lj-pick">Choisir le dossier</button>'); document.getElementById('lj-pick').onclick=pick; sdOffer('choix'); return; }
      h = inner;
    }
    if (!(await ljPreview(h))) return;
    dir = h; window.LJ_CHOIX = 'dossier'; await idbSet('dossier', h); await load();
  } catch(e) {
    if (e && e.name === 'AbortError') return;
    refused(e);
  }
}
/* Première installation : prépare un dossier vide (app + Documents) ; l'assistant s'ouvre ensuite */
async function create(){
  try {
    var h = await window.showDirectoryPicker({id:'docubus', mode:'readwrite'});
    if (await looksRight(h)) { dir=h; window.LJ_CHOIX='dossier'; await idbSet('dossier', h); return load(); }
    var empty=true; for await (var e of h.values()){ if (e.name.charAt(0)!=='.') { empty=false; break; } }
    var root = empty ? h : await h.getDirectoryHandle('Librejo', {create:true});
    var app = await root.getDirectoryHandle('app', {create:true}); await root.getDirectoryHandle('Documents', {create:true});
    var files = [['parametres.js','window.DOCUBUS_PARAMETRES = {"assistant":"a-faire"};\n'],['donnees.js','window.DOCUBUS_DONNEES = {"categories":[],"documents":[],"formulaires":[]};\n'],['annuaire.js','window.DOCUBUS_ANNUAIRE = {"partenaires":[],"types":[]};\n']];
    for (var i=0;i<files.length;i++){ var ex=true; try { await app.getFileHandle(files[i][0]); } catch(_){ ex=false; }
      if (!ex) { var w=await (await app.getFileHandle(files[i][0], {create:true})).createWritable(); await w.write('// Librejo (créé à l\'installation)\n'+files[i][1]); await w.close(); } }
    dir = root; window.LJ_CHOIX = 'creation'; await idbSet('dossier', root); await ljTree(root.name); await load();
  } catch(e) {
    if (e && e.name === 'AbortError') return;
    show('<h1>Création impossible</h1><p>Le navigateur n’a pas pu écrire dans ce dossier ('+esc(e && e.name || 'erreur')+'). Choisissez un dossier où vous avez le droit d’écrire.</p><button class="lj-btn" id="lj-pick">Réessayer</button>');
    document.getElementById('lj-pick').onclick = create; sdOffer('refus');
  }
}
/* Accès refusé (navigateur, stratégie de l'informatique, ou réponse « Bloquer ») : on le dit, et les formulaires restent possibles */
function refused(e){
  var n = e && e.name || '';
  if ((n==='NotFoundError'||n==='NotReadableError') && dir) return unreachable(e);
  show('<h1>Accès au dossier refusé</h1><p>Le navigateur n’a pas pu ouvrir le dossier'+(n?' ('+esc(n)+')':'')+'. Si le dossier est sur le réseau, vérifiez qu’il est bien connecté. Si votre service informatique bloque l’accès aux dossiers dans le navigateur, il peut l’autoriser pour Librejo seulement.</p><button class="lj-btn" id="lj-pick">Réessayer</button>');
  document.getElementById('lj-pick').onclick = pick; sdOffer('refus');
}
/* Essais automatiques toutes les 10 secondes tant que l'écran « Le dossier ne répond pas » est affiché :
   dès que le lecteur réseau revient, Librejo s'ouvre sans clic. Seulement si l'accord de lecture est déjà donné
   (le navigateur n'accepte de le redemander qu'après un clic). */
var AR_T = null;
function autoRetry(){
  clearInterval(AR_T); var n = 10, busy = false, mark = document.getElementById('lj-retry');
  var p = document.createElement('p'); p.className = 'lj-aide'; p.id = 'lj-auto'; p.setAttribute('aria-live','polite');
  if (mark) mark.parentNode.insertBefore(p, mark);
  AR_T = setInterval(async function(){
    if (!document.getElementById('lj-auto')) { clearInterval(AR_T); return; }
    if (busy) return;
    if (--n > 0) { p.textContent = 'Nouvel essai automatique dans '+n+' s…'; return; }
    busy = true; p.textContent = 'Nouvel essai…';
    var st = 'prompt'; try { st = await dir.queryPermission({mode:'read'}); } catch(x){}
    var ok = false;
    if (st === 'granted') { try { await Promise.race([dir.getDirectoryHandle('app'), new Promise(function(_,ko){ setTimeout(ko, 8000); })]); ok = true; } catch(x){} }
    if (ok) { clearInterval(AR_T); p.textContent = 'Le dossier répond, ouverture…'; try { await load(); } catch(x){ unreachable(x); } return; }
    busy = false; n = 10; p.textContent = st === 'granted' ? 'Toujours pas de réponse. Nouvel essai dans 10 s…' : 'Cliquez sur « Réessayer » pour redonner l’accord au navigateur.';
    if (st !== 'granted') clearInterval(AR_T);
  }, 1000);
}
/* Le dossier mémorisé ne répond pas : un message clair, « Réessayer », et l'outil du lecteur réseau */
/* Mode secours : le dossier ne répond pas, mais une copie des réglages existe sur ce poste. Librejo s'ouvre avec elle
   (formulaires, annuaire, guides, liens web) ; les documents du dossier et l'administration attendent le retour du dossier.
   Librejo vérifie toutes les 10 s et propose de recharger dès que le dossier répond. Rien n'est écrit pendant ce temps. */
var SEC_DONE = false;
async function secoursOpen(e){
  var s = await idbGet('secours'); if (!s || !s.files) return false;
  try { DATA_FILES.forEach(function(f){ var t=s.files[f[0]]; if (t) window[f[1]] = parseData(t, f[1]); else if (f[2]) throw new Error('manque'); else window[f[1]] = null; }); }
  catch(x){ return false; }
  var D = window.DOCUBUS_DONNEES; if (D && D.documents) D.documents = D.documents.filter(function(d){ return d.ext==='lien'; });
  window.LJ_SECOURS = {date:s.date, err:(e&&e.name)||''};
  window.LJ_SECOURS_AIDE = function(){ try { sessionStorage.setItem('lj-sans-secours','1'); } catch(x){} location.reload(); };
  if (!(await startMain())) return true;
  done(); secoursWatch(); return true;
}
function secoursWatch(){ var busy=false, t=setInterval(async function(){ if (busy) return; busy=true;
    var st='prompt'; try { st = await dir.queryPermission({mode:'read'}); } catch(x){}
    var ok=false; if (st==='granted') { try { await Promise.race([dir.getDirectoryHandle('app'), new Promise(function(_,ko){ setTimeout(ko, 8000); })]); ok=true; } catch(x){} }
    busy=false; if (!ok) return; clearInterval(t);
    if (window.LJ_SECOURS_OK) { window.LJ_SECOURS_OK(); return; }
    var b=document.createElement('button'); b.type='button'; b.textContent='Le dossier de la structure répond : recharger Librejo';
    b.style.cssText='position:fixed;left:16px;bottom:16px;z-index:80;padding:10px 16px;border:0;border-radius:999px;background:#E9A23B;color:#2b1d05;font:700 14px/1.2 Asap,system-ui,sans-serif;box-shadow:0 8px 24px rgba(70,45,12,.3);cursor:pointer';
    b.onclick=function(){ location.reload(); }; document.body.appendChild(b); }, 10000); }
function unreachable(e){
  var noSec = false; try { noSec = sessionStorage.getItem('lj-sans-secours')==='1'; sessionStorage.removeItem('lj-sans-secours'); } catch(x){}
  if (!SEC_DONE && !mainP && !noSec) { SEC_DONE = true; secoursOpen(e).then(function(ok){ if (!ok) unreachable(e); }); return; }
  SEC_DONE = true;
  var n = e && e.name || '';
  show('<h1>Le dossier ne répond pas</h1><p>Librejo ne trouve pas le dossier <b>'+esc(dir&&dir.name||'')+'</b>'+(n?' ('+esc(n)+')':'')+'.</p>'
    +'<p>Le plus souvent, le lecteur réseau n’est pas encore reconnecté après le démarrage de l’ordinateur. Ou bien le NAS est éteint, la synchronisation (OneDrive…) n’est pas lancée, ou le dossier a été déplacé.</p>'
    +'<p class="lj-aide">Ouvrez l’Explorateur de fichiers et cliquez sur le lecteur réseau&nbsp;: Windows le reconnecte souvent. Revenez ensuite ici.</p>'
    +'<button class="lj-btn" id="lj-retry">Réessayer</button> <button class="lj-btn lj-sec" id="lj-other">Choisir un autre dossier</button>'
    +uncHelp()+'<details class="lj-nas"><summary>Le lecteur réseau disparaît à chaque démarrage ?</summary><div id="lj-nasbox"></div></details>');
  document.getElementById('lj-retry').onclick = async function(){ this.disabled = true; this.textContent = 'Vérification…';
    var st = 'prompt'; try { st = await dir.queryPermission({mode:'read'}); } catch(x){}
    if (st !== 'granted') { try { st = await dir.requestPermission({mode:'read'}); } catch(x){ return unreachable(x); } }
    if (st !== 'granted') return refused({name:'NotAllowedError'});
    try { await load(); } catch(x){ unreachable(x); } };
  document.getElementById('lj-other').onclick = pick;
  nasForm(document.getElementById('lj-nasbox'));
  autoRetry();
  sdOffer('refus');
}
/* Formulaire du script de réparation (écran d'ouverture) */
/* Conseil NAS : choisir le dossier par son adresse réseau (\\NAS\Partage) plutôt que par la lettre du lecteur (Z:).
   Windows se reconnecte alors au partage à la demande, même quand la lettre n'a pas été remontée au démarrage.
   Chrome et Edge acceptent les adresses réseau dans le sélecteur de dossier depuis la version 110. À vérifier sur le NAS de la structure. */
function uncHelp(){ var c = nasGet().chemin || '';
  return '<details class="lj-nas"><summary>Pour l’informatique : choisir le dossier par son adresse réseau</summary><div>'
    +'<p>Au lieu de passer par la lettre du lecteur (Z:…), donnez à Librejo l’adresse du NAS : Windows s’y reconnecte tout seul quand il en a besoin.</p>'
    +'<ol class="lj-steps"><li>Cliquez sur «&nbsp;Choisir un autre dossier&nbsp;».</li><li>Dans la barre d’adresse en haut de la fenêtre, tapez l’adresse du partage'+(c?'&nbsp;: <code>'+esc(c)+'</code> <button type="button" class="lj-btn lj-sec" data-ljcopy="'+esc(c)+'">Copier</button>':', par exemple <code>\\\\192.168.1.10\\Partage</code>')+', puis Entrée.</li><li>En général, Windows ne demande rien : il réutilise l’identifiant déjà enregistré pour le lecteur. S’il demande un identifiant, c’est celui du NAS, que connaît la personne qui s’occupe de l’informatique : elle le saisit une fois en cochant «&nbsp;Mémoriser mes informations&nbsp;».</li><li>Ouvrez le dossier de la structure (celui qui contient <b>app</b> et <b>Documents</b>) et validez.</li></ol>'
    +'<p class="lj-aide">À faire une fois par poste. L’adresse se lit dans l’Explorateur : clic droit sur le lecteur › Propriétés.</p></div></details>'; }
function nasForm(box){
  var o = nasGet();
  box.innerHTML = '<p>Librejo peut préparer pour ce poste un petit programme Windows qui mémorise l’identifiant du NAS, reconnecte le lecteur, le reconnecte ensuite à chaque démarrage (en attendant que le réseau soit prêt) et propose de couper le «&nbsp;démarrage rapide&nbsp;».</p>'
    +'<p class="lj-row"><label>Lettre du lecteur<br><input id="lj-nl" size="3" maxlength="2" autocomplete="off" value="'+esc((o.lettre||'Z:').charAt(0))+'"></label>'
    +'<label class="lj-grow">Chemin réseau du dossier partagé<br><input id="lj-nc" autocomplete="off" spellcheck="false" placeholder="\\\\192.168.1.10\\Partage" value="'+esc(o.chemin||'')+'"></label></p>'
    +'<p class="lj-aide">Le chemin se lit dans l’Explorateur de fichiers : clic droit sur le lecteur › Propriétés, ou dans la barre d’adresse.</p>'
    +'<p class="lj-err" id="lj-nerr" role="alert" hidden></p>'
    +'<button class="lj-btn lj-sec" id="lj-ndl">Télécharger le programme de réparation</button>'
    +'<p class="lj-aide">Ouvrez ensuite le fichier «&nbsp;Librejo - lecteur….cmd&nbsp;» depuis vos téléchargements. Si Windows affiche «&nbsp;Windows a protégé votre ordinateur&nbsp;», cliquez sur «&nbsp;Informations complémentaires&nbsp;» puis «&nbsp;Exécuter quand même&nbsp;». Aucun mot de passe n’est écrit dans le fichier. Pas encore essayé sur un vrai poste Windows : dites-nous si quelque chose ne marche pas.</p>';
  box.querySelector('#lj-ndl').onclick = function(){
    var r = nasCheck(box.querySelector('#lj-nl').value, box.querySelector('#lj-nc').value), er = box.querySelector('#lj-nerr');
    ['#lj-nl','#lj-nc'].forEach(function(q){ box.querySelector(q).removeAttribute('aria-invalid'); });
    if (r.err) { er.textContent = r.err; er.hidden = false; var f = box.querySelector(r.k==='lettre'?'#lj-nl':'#lj-nc'); f.setAttribute('aria-invalid','true'); f.focus(); return; }
    er.hidden = true; nasDownload(r);
  };
}
async function reauth(){
  var st = 'prompt';
  try { st = await dir.requestPermission({mode:'read'}); } catch(e){ return refused(e); }
  if (st==='granted') { try { return await load(); } catch(e){ return refused(e); } }
  if (st==='denied') return refused({name:'NotAllowedError'});
  pick();
}

/* ---------- Démo : préparation du dossier fictif dans le stockage privé du navigateur ---------- */
function demoScreen(title, html){
  show('<h1>'+title+'</h1>'+html+'<p class="lj-aide"><a href="'+DEMO_ZIP+'" download>Télécharger le dossier de test</a> · <a href="../installer.html">Installer Librejo pour votre structure</a></p><a class="lj-btn lj-sec" href="./">Ouvrir Librejo sans la démo</a>');
}
function demoUnsupported(){
  demoScreen('La démo ne marche pas dans ce navigateur',
    '<p>Elle a besoin du stockage privé des navigateurs récents : Google Chrome, Microsoft Edge, Firefox ou Safari à jour, sur ordinateur. Ce navigateur ne le propose pas (ou la navigation privée le bloque).</p>'
    +'<p class="lj-aide">Vous pouvez aussi télécharger le dossier de test et le choisir dans Librejo, avec Chrome ou Edge.</p>');
}
function demoFailed(e){
  var n = e && e.name || '';
  demoScreen('La démo n’a pas pu démarrer',
    '<p>'+(n==='QuotaExceededError'?'Le navigateur manque de place pour la démo (environ 100 Ko).'
      :n==='reseau'?'Le dossier fictif n’a pas pu être téléchargé. Vérifiez la connexion à Internet, puis réessayez.'
      :n==='SecurityError'||n==='NotAllowedError'?'Le navigateur refuse le stockage privé (navigation privée, ou stockage bloqué pour ce site).'
      :'Le dossier fictif n’a pas pu être préparé dans ce navigateur'+(n?' ('+esc(n)+')':'')+'.')+'</p>'
    +'<button class="lj-btn" id="lj-demo-again">Recommencer la démo</button>');
  document.getElementById('lj-demo-again').onclick = function(){ window.LJ_DEMO.reset(); };
}
function loadScript(src){ return new Promise(function(res,rej){ var s=document.createElement('script'); s.src=src; s.onload=res; s.onerror=function(){ rej({name:'reseau'}); }; document.head.appendChild(s); }); }
/* le dossier de la structure dans librejo-demo (celui qui contient app et Documents) */
async function demoFind(base){ for await (var e of base.values()) if (e.kind==='directory' && await looksRight(e).catch(function(){ return false; })) return e; return null; }
/* Une seule source : le zip du site (telechargements/Librejo-dossier-test.zip, le même que la page « Télécharger »),
   décompressé avec JSZip. Le repère « .demo-prete » n'est écrit qu'une fois tout copié : une copie interrompue
   est refaite au lancement suivant. */
async function demoInstall(root){
  try { await root.removeEntry(DEMO_DIR, {recursive:true}); } catch(e){}
  var base = await root.getDirectoryHandle(DEMO_DIR, {create:true});
  var r; try { r = await fetch(DEMO_ZIP); } catch(e){ throw {name:'reseau'}; }
  if (!r.ok) throw {name:'reseau'};
  var buf = await r.arrayBuffer();
  if (!window.JSZip) await loadScript('app/lib/jszip.min.js');
  var zip = await window.JSZip.loadAsync(buf), files = [];
  zip.forEach(function(path, f){ if (!f.dir) files.push(f); });
  for (var i=0;i<files.length;i++){
    var parts = files[i].name.normalize('NFC').split('/').filter(function(p){ return p && p!=='.' && p!=='..'; }), name = parts.pop(), d = base;
    for (var j=0;j<parts.length;j++) d = await d.getDirectoryHandle(parts[j], {create:true});
    var w = await (await d.getFileHandle(name, {create:true})).createWritable(); await w.write(await files[i].async('blob')); await w.close();
  }
  var h = await demoFind(base); if (!h) throw {name:'format'};
  var m = await (await base.getFileHandle(DEMO_OK, {create:true})).createWritable(); await m.write(new Date().toISOString()); await m.close();
  return h;
}
async function demoBoot(){
  document.title = 'Démo – Librejo';
  var ok = DEMO_NS_OK && navigator.storage && typeof navigator.storage.getDirectory === 'function'
    && typeof FileSystemFileHandle !== 'undefined' && 'createWritable' in FileSystemFileHandle.prototype;
  if (!ok) { demoUnsupported(); return; }
  try {
    var root = await navigator.storage.getDirectory(), h = null;
    try { var base = await root.getDirectoryHandle(DEMO_DIR); await base.getFileHandle(DEMO_OK); h = await demoFind(base); } catch(e){ h = null; }
    if (!h) {
      show('<h1>Préparation de la démo</h1><p role="status">Librejo copie la structure fictive « Association des Tilleuls » dans ce navigateur…</p>');
      h = await demoInstall(root);
    }
    dir = h; window.LJ_DEMO.dir = h; window.LJ_CHOIX = 'demo';
    await load();
  } catch(e) {
    console.warn('démo', e);
    demoFailed(e);
  }
}

/* L'icône Librejo pour Windows : un petit fichier .cmd qui ouvre Librejo dans Edge ou Chrome, profil séparé,
   sans aucune extension (même texte que « Vérifications du poste › Protéger Librejo des extensions »). */
var LJ_WIN = /Windows/.test(navigator.userAgent), LJ_LANCEUR = /[?&]lanceur(?:[=&]|$)/.test(location.search);
/* Fenêtre ouverte par l'icône du bureau : on l'agrandit à tout l'écran si elle est petite (anciens raccourcis sans
   --start-maximized, ou taille gardée en mémoire par le navigateur). Une fenêtre d'application accepte resizeTo. */
if (LJ_LANCEUR) { try { var aw=screen.availWidth, ah=screen.availHeight;
  if (window.outerWidth < aw*0.9 || window.outerHeight < ah*0.85) { window.moveTo(screen.availLeft||0, screen.availTop||0); window.resizeTo(aw, ah); } } catch(e){} }
/* Texte du lanceur Librejo.cmd (partagé avec app.js). Il ouvre Librejo sans extensions, puis, la première fois,
   pose sur le bureau un vrai raccourci « Librejo » avec le logo (qui lance le navigateur directement : plus de fenêtre
   noire) et s'efface. Si le raccourci n'a pas pu être créé, le fichier reste et continue de marcher comme avant. */
window.ljCmdText = function(edge, url){
  var exe=edge?'msedge':'chrome', dir=edge?'Librejo-Edge':'Librejo-Chrome';
  var ico=encodeURI(decodeURI(location.origin+location.pathname.replace(/[^\/]*$/,'')))+'librejo.ico';
  return ['@echo off',
'rem Librejo : ouvre Librejo dans '+(edge?'Microsoft Edge':'Google Chrome')+', avec un profil separe et SANS AUCUNE EXTENSION.',
'rem Les extensions installees dans le navigateur habituel ne voient donc pas ce qui est tape dans Librejo.',
'rem Premiere fois : pose sur le bureau un raccourci "Librejo" avec le logo, puis ce fichier s\'efface.',
'rem Profil : %LOCALAPPDATA%\\'+dir+' (a supprimer pour tout remettre a zero). Logo : %LOCALAPPDATA%\\Librejo.',
'setlocal',
'set "EXE='+exe+'"',
'set "PROFIL=%LOCALAPPDATA%\\'+dir+'"',
'set "URL='+url+'"',
'set "ICO=%LOCALAPPDATA%\\Librejo\\librejo.ico"',
'start "" %EXE% --user-data-dir="%PROFIL%" --disable-extensions --start-maximized --no-first-run --no-default-browser-check --app="%URL%"',
'if not exist "%LOCALAPPDATA%\\Librejo" mkdir "%LOCALAPPDATA%\\Librejo" >nul 2>&1',
'curl.exe -s -f -o "%ICO%" "'+ico+'" >nul 2>&1',
'powershell -NoProfile -ExecutionPolicy Bypass -Command "$k=\'\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\\'+$env:EXE+\'.exe\'; $e=(Get-ItemProperty (\'HKLM:\'+$k) -EA 0).\'(default)\'; if(-not $e){$e=(Get-ItemProperty (\'HKCU:\'+$k) -EA 0).\'(default)\'}; if(-not $e){exit 1}; $q=[char]34; $l=Join-Path ([Environment]::GetFolderPath(\'Desktop\')) \'Librejo.lnk\'; $s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath=$e; $s.Arguments=\'--user-data-dir=\'+$q+$env:PROFIL+$q+\' --disable-extensions --start-maximized --no-first-run --no-default-browser-check --app=\'+$q+$env:URL+$q; if(Test-Path $env:ICO){$s.IconLocation=$env:ICO+\',0\'}; $s.Description=\'Librejo, sans extensions\'; $s.Save(); if(Test-Path $l){exit 0}else{exit 1}" >nul 2>&1',
'if errorlevel 1 goto :eof',
'(goto) 2>nul & del "%~f0"',
''].join('\r\n');
};
async function ljLanceur(){
  var edge=/Edg\//.test(navigator.userAgent), exe=edge?'msedge':'chrome', dir=edge?'Librejo-Edge':'Librejo-Chrome', url=encodeURI(decodeURI(location.origin+location.pathname))+'?lanceur';
  var txt=window.ljCmdText(edge,url);
  if (window.showSaveFilePicker) { try { var h=await showSaveFilePicker({suggestedName:'Librejo.cmd',startIn:'desktop',types:[{description:'Lanceur de Librejo',accept:{'application/octet-stream':['.cmd']}}]}); var w=await h.createWritable(); await w.write(txt); await w.close(); return true; } catch(e){ if (e && e.name==='AbortError') return false; } }
  var u=URL.createObjectURL(new Blob([txt],{type:'application/octet-stream'})), a=document.createElement('a'); a.href=u; a.download='Librejo.cmd'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },4000);
  return 'dl';
}
/* « Ça ne fonctionne pas ? » : ce qu'il faut faire si Windows bloque le fichier, et le raccourci Windows fait à la main
   (pas de fenêtre noire, pas d'avertissement). Le raccourci ouvre Librejo dans un profil « Librejo » à part, qui n'a
   aucune extension. Partagé avec app.js (bouton « Installer Librejo sur ce poste », Vérifications du poste). */
window.ljLanceurAide = function(){
  var url=encodeURI(decodeURI(location.origin+location.pathname))+'?lanceur';
  var ed='"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --profile-directory="Librejo" --start-maximized --no-first-run --app="'+url+'"';
  var ch='"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --profile-directory="Librejo" --start-maximized --no-first-run --app="'+url+'"';
  var row=function(t,l){ return '<p class="lj-cmdl"><b>'+t+'</b><code>'+esc(l)+'</code><button type="button" class="lj-btn lj-sec" data-ljcopy="'+esc(l)+'">Copier</button></p>'; };
  return '<details class="lj-aidel"><summary>Ça ne fonctionne pas ? Cliquez ici</summary>'
    +'<p><b>Windows affiche « Windows a protégé votre ordinateur »</b> : cliquez sur <b>Informations complémentaires</b>, puis sur <b>Exécuter quand même</b>. C’est le fichier que vous venez d’enregistrer, il ne fait qu’ouvrir Librejo.</p>'
    +'<p><b>Le fichier est bloqué</b> (« bloqué par votre administrateur », ou rien ne se passe) : faites le raccourci à la main, une fois par poste. Pas de fenêtre noire, pas d’avertissement.</p>'
    +'<ol><li>Cliquez sur <b>Copier</b> à côté de votre navigateur.</li>'
    +'<li>Sur le bureau : clic droit › <b>Nouveau</b> › <b>Raccourci</b>. Collez (Ctrl+V), puis <b>Suivant</b>.</li>'
    +'<li>Nom : <b>Librejo</b>, puis <b>Terminer</b>. Double-cliquez sur ce raccourci pour ouvrir Librejo.</li></ol>'
    +row('Edge',ed)+row('Chrome',ch)
    +'<p class="lj-aide">Le raccourci ouvre Librejo dans un profil « Librejo » séparé, qui n’a aucune extension (ne vous connectez pas à un compte dans ce profil : il récupérerait vos extensions). Si Windows ne trouve pas le navigateur, essayez l’autre ligne, ou montrez cette page à la personne qui s’occupe de l’informatique.</p></details>';
};
document.addEventListener('click', async function(e){ var b=e.target.closest&&e.target.closest('[data-ljcopy]'); if(!b) return; e.preventDefault();
  var t=b.getAttribute('data-ljcopy'), ok=false; try{ await navigator.clipboard.writeText(t); ok=true; }catch(_){ var x=document.createElement('textarea'); x.value=t; document.body.appendChild(x); x.select(); try{ ok=document.execCommand('copy'); }catch(__){} x.remove(); }
  var old=b.textContent; b.textContent=ok?'Copié ✓':'Copie impossible : sélectionnez la ligne'; setTimeout(function(){ b.textContent=old; },2500); });
async function boot(){
  if (DEMO) { demoBoot(); return; }
  /* Navigateur sans accès aux dossiers (Firefox, Safari…) : les formulaires marchent quand même */
  if (!window.showDirectoryPicker) { formsOnly('api'); return; }
  dir = await idbGet('dossier');
  /* « Formulaires seulement » choisi sur ce poste, sans dossier connu : on y retourne directement
     (le bandeau propose « Choisir le dossier ») */
  if (!dir && sdGet()) { formsOnly(sdGet()==='refus'?'refus':'choix'); return; }
  if (dir) {
    var st = 'prompt'; try { st = await dir.queryPermission({mode:'read'}); } catch(e){}
    if (st === 'granted') { try { await load(); return; } catch(e){} }
    var me = ljMe();
    show((me.logo?'<img class="lj-me" src="'+esc(me.logo)+'" alt="">':'')+'<h1>Bonjour'+(me.nom?', '+esc(me.nom):'')+'</h1><p>Pour ouvrir les documents'+(me.nom?' de la structure':' de votre structure')+', Librejo a besoin de votre accord pour lire le dossier <b>'+esc(dir.name)+'</b>. Il ne voit que celui-là, et rien n’est envoyé sur Internet.</p><p class="lj-aide">Si le navigateur propose <b>« Autoriser à chaque visite »</b>, choisissez-le : vous n’aurez plus à le refaire.</p><button class="lj-btn" id="lj-go">Ouvrir le dossier</button> <button class="lj-btn lj-sec" id="lj-other">Choisir un autre dossier</button>');
    document.getElementById('lj-go').onclick = reauth;
    document.getElementById('lj-other').onclick = pick;
    sdOffer('choix');
    return;
  }
  /* Windows, premier passage hors du lanceur : on propose d'abord l'icône Librejo (fenêtre à part, sans extension) ;
     le dossier se choisit ensuite dans cette fenêtre (l'autorisation y est propre au profil du lanceur). */
  if (LJ_WIN && !LJ_LANCEUR && location.protocol!=='file:' && !sessionStorage.getItem('lj-sans-icone')) {
    show('<h1>Bienvenue dans Librejo</h1><p><b>1. Installez Librejo sur ce poste.</b> Librejo pose une icône sur le bureau : elle ouvre Librejo dans sa propre fenêtre, <b>sans les extensions du navigateur</b>, qui pourraient lire ce qui est tapé.</p><button class="lj-btn" id="lj-lan">Mettre l’icône Librejo sur le bureau</button><p class="lj-aide">Dans la fenêtre « Enregistrer », cliquez sur <b>Enregistrer</b>. Une fenêtre noire s’affiche une seconde au lancement : c’est normal. Windows peut demander une confirmation la première fois : <b>Exécuter</b>.</p><p id="lj-st2"><b>2. Double-cliquez sur Librejo</b>, sur le bureau, puis choisissez le dossier de votre structure dans la fenêtre qui s’ouvre.</p>'+window.ljLanceurAide()+'<p class="lj-aide"><button class="lj-link" id="lj-lan-non">Continuer ici sans l’icône</button></p>');
    document.getElementById('lj-lan').onclick = async function(){ var ok = await ljLanceur(); if (ok) { var p=document.createElement('p'); p.className='lj-ok'; p.textContent=ok==='dl'?'Le fichier « Librejo.cmd » est dans vos Téléchargements : déplacez-le sur le bureau, puis double-cliquez dessus.':'Icône posée. Vous pouvez fermer cet onglet et double-cliquer sur « Librejo », sur le bureau.'; this.insertAdjacentElement('afterend',p); this.disabled=true; ljDesk(this, ok); } };
    document.getElementById('lj-lan-non').onclick = function(){ try{ sessionStorage.setItem('lj-sans-icone','1'); }catch(e){} boot(); };
    return;
  }
  /* 22/12/2026 : deux choix de même poids ; l'admin qui installe n'a plus à chercher un petit lien */
  show('<h1>Bienvenue dans Librejo</h1><p class="lj-aide">Les documents restent dans le dossier de votre structure. Rien n’est envoyé sur Internet.<br>Le navigateur va vous demander votre accord pour ce dossier : Librejo ne voit que celui-là.</p><ul class="lj-chk" id="lj-chk" aria-label="Ce poste"></ul>'
    +'<div class="lj-choix"><button class="lj-ch" id="lj-new"><b>J’installe Librejo pour la première fois</b><span>Librejo crée le dossier de la structure, puis un assistant vous guide (quelques minutes).</span></button>'
    +'<button class="lj-ch" id="lj-pick"><b>Le dossier Librejo existe déjà</b><span>Choisissez le dossier qui contient <b>app</b> et <b>Documents</b> : sur ce poste, un NAS, un lecteur réseau ou OneDrive.</span></button></div>');
  document.getElementById('lj-pick').onclick = pick;
  document.getElementById('lj-new').onclick = create;
  sdOffer('choix'); ljCheck(document.getElementById('lj-chk'));
}
/* Depuis le bandeau « formulaires seulement » : revenir à l'écran de choix du dossier */
/* ---------- 22/12/2026 : touches de l'installation ---------- */
var ME_KEY = 'librejo-structure-accueil';
function ljMe(){ try { return JSON.parse(localStorage.getItem(ME_KEY)||'{}')||{}; } catch(e){ return {}; } }
var RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
/* O2 : ce poste peut-il faire tourner Librejo ? (navigateur, accès aux dossiers, stockage) ; vérifié ici, rien n'est envoyé */
async function ljCheck(ul){ if (!ul) return;
  var ua=navigator.userAgent, ed=/Edg\//.test(ua), ch=!ed&&/Chrome\//.test(ua), v=(ua.match(ed?/Edg\/(\d+)/:/Chrome\/(\d+)/)||[])[1]||'';
  var st=false; try { st = await new Promise(function(r){ var q=indexedDB.open('librejo-essai'); q.onsuccess=function(){ q.result.close(); r(true); }; q.onerror=function(){ r(false); }; }); } catch(e){}
  var sp=''; try { var es=navigator.storage&&await navigator.storage.estimate(); if (es&&es.quota) sp=es.quota>=1e9?Math.round(es.quota/1e9)+' Go':Math.round(es.quota/1e6)+' Mo'; } catch(e){}
  var L=[[ed||ch,(ed?'Edge':ch?'Chrome':'Navigateur')+(v?' '+v:''),ed||ch?'':'Chrome ou Edge conseillés'],[!!window.showDirectoryPicker,'Accès aux dossiers',''],[st,'Stockage sur ce poste',sp?sp+' disponibles':''],[navigator.onLine,navigator.onLine?'Connecté':'Hors connexion','']];
  L.forEach(function(x,i){ var li=document.createElement('li'); li.className=x[0]?'ok':'ko'; li.style.setProperty('--i',i);
    li.innerHTML='<span class="lj-chk-d" aria-hidden="true">'+(x[0]?'✓':'!')+'</span><span>'+esc(x[1])+(x[2]?' <small>'+esc(x[2])+'</small>':'')+'</span><span class="lj-sr">'+(x[0]?' : prêt':' : à vérifier')+'</span>'; ul.appendChild(li); });
  if (L.every(function(x){ return x[0]; })) { var li=document.createElement('li'); li.className='lj-chk-all'; li.style.setProperty('--i',L.length); li.textContent='Ce poste est prêt'; ul.appendChild(li); } }
/* D1 : le dossier qui vient d'être créé se dessine, ligne après ligne, avant l'assistant */
function ljTree(nom){ return new Promise(function(res){
  var T=[[0,'📁',nom||'Librejo',''],[1,'📁','app','les réglages'],[2,'📄','parametres.js',''],[2,'📄','donnees.js',''],[2,'📄','annuaire.js',''],[1,'📁','Documents','vos documents, rangés par dossier']];
  show('<h1>Le dossier de la structure est prêt</h1><p class="lj-aide">Librejo vient de le préparer. Les dossiers de documents se créent avec l’assistant.</p><ul class="lj-tree">'+T.map(function(t,i){ return '<li style="--d:'+t[0]+';--i:'+i+'"><span aria-hidden="true">'+t[1]+'</span><b>'+esc(t[2])+'</b>'+(t[3]?'<small>'+esc(t[3])+'</small>':'')+'</li>'; }).join('')+'</ul><p class="lj-aide lj-tree-n" style="--i:'+T.length+'">L’assistant s’ouvre…</p>');
  setTimeout(res, RM?600:2600); }); }
/* D2 : l'icône se pose sur un petit bureau dessiné ; l'étape 2 passe au premier plan */
function ljDesk(btn, ok){ try { var d=document.createElement('div'); d.className='lj-desk'; d.setAttribute('aria-hidden','true');
  d.innerHTML='<svg viewBox="0 0 240 110"><rect x="2" y="2" width="236" height="106" rx="10" fill="#1F6F6B"/><rect x="2" y="92" width="236" height="16" fill="#174f4c"/><rect x="108" y="95" width="24" height="10" rx="3" fill="#2d8a84"/>'
    +'<g class="lj-desk-ic"><rect x="20" y="16" width="36" height="36" rx="8" fill="#FBF6EC"/><rect x="27" y="24" width="4.5" height="20" rx="1" fill="#1F6F6B"/><rect x="33" y="24" width="4.5" height="20" rx="1" fill="#1F6F6B"/><rect x="39" y="24" width="4.5" height="20" rx="1" fill="#1F6F6B"/><rect x="45" y="23" width="4.5" height="21" rx="1" fill="#E9A23B" transform="rotate(-14 47 34)"/><text x="38" y="66" text-anchor="middle" font-size="9.5" font-family="Asap,sans-serif" font-weight="700" fill="#fff">Librejo</text></g>'
    +'<path class="lj-desk-cur" d="M74 64v17l4.3-4.2 3.2 7.2 3.1-1.4-3.2-7.1h6z" fill="#fff" stroke="#17302F" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  var after=btn.parentNode.querySelector('.lj-ok')||btn; after.insertAdjacentElement('afterend',d);
  var s2=document.getElementById('lj-st2'); if (s2) { s2.classList.add('lj-now'); if (ok==='dl') s2.innerHTML='<b>2. Déplacez « Librejo.cmd » sur le bureau</b>, puis double-cliquez dessus et choisissez le dossier de votre structure.'; } } catch(e){} }
/* O3 : avant d'ouvrir un dossier existant, ce que Librejo y trouve, pour ne pas ouvrir le mauvais */
async function ljPreview(h){ var info={};
  try { var app=await h.getDirectoryHandle('app'); var rd=async function(n,k){ try { var f=await (await app.getFileHandle(n)).getFile(); return parseData(await f.text(),k); } catch(e){ return null; } };
    var P=await rd('parametres.js','DOCUBUS_PARAMETRES'), D=await rd('donnees.js','DOCUBUS_DONNEES'), A=await rd('annuaire.js','DOCUBUS_ANNUAIRE');
    if (!P&&!D) return true;
    info={nom:P&&P.attestation&&P.attestation.nom||'', docs:D&&D.documents?D.documents.filter(function(d){ return d.ext!=='lien'; }).length:null, forms:D&&D.formulaires?D.formulaires.length:null, parts:A&&A.partenaires?A.partenaires.length:null, neuf:!!(P&&P.assistant==='a-faire')}; } catch(e){ return true; }
  return new Promise(function(res){
    var n=function(x,a,b){ return x==null?'':'<li><b>'+x+'</b> '+(x>1?b:a)+'</li>'; };
    show('<p class="lj-kick">Le dossier choisi</p><h1>'+(info.nom?esc(info.nom):esc(h.name))+'</h1><p class="lj-aide">Dossier <b>'+esc(h.name)+'</b>'+(info.neuf?' · l’installation n’est pas terminée : l’assistant reprendra':'')+'</p>'
      +'<ul class="lj-found">'+n(info.docs,'document','documents')+n(info.forms,'formulaire de la structure','formulaires de la structure')+n(info.parts,'partenaire dans l’annuaire','partenaires dans l’annuaire')+'</ul>'
      +'<button class="lj-btn" id="lj-ok">C’est le bon dossier</button> <button class="lj-btn lj-sec" id="lj-again">Choisir un autre dossier</button>');
    document.getElementById('lj-ok').onclick=function(){ res(true); };
    document.getElementById('lj-again').onclick=function(){ res(false); pick(); };
    document.getElementById('lj-ok').focus(); }); }
/* OS (22/12/2026) : depuis « formulaires seulement », retenter l'accès au dossier ; si ça marche, on recharge avec lui */
window.LJ_RETEST = async function(){
  try { var h = await window.showDirectoryPicker({id:'docubus', mode:'read'});
    if (!(await looksRight(h))) { var inner=null; for await (var e of h.values()) if (e.kind==='directory' && (await looksRight(e).catch(function(){ return false; }))) { inner=e; break; } if (!inner) return 'mauvais'; h=inner; }
    await idbSet('dossier', h); sdSet(null); setTimeout(function(){ location.reload(); }, 900); return 'ok';
  } catch(e) { return e && e.name==='AbortError' ? 'abort' : 'bloque'; } };
window.LJ_CHOISIR_DOSSIER = function(){ sdSet(null); location.reload(); };

/* ---------- liens vers les documents : lus dans le dossier, pas sur le site ---------- */
document.addEventListener('click', async function(ev){
  var a = ev.target.closest && ev.target.closest('a[href]');
  if (!a || !dir) return;
  var href = a.getAttribute('href');
  if (!href || /^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href) || /^app\//.test(href)) return;
  ev.preventDefault(); ev.stopPropagation();
  try {
    var parts = href.split('?')[0].split('/').map(decodeURIComponent), name = parts.pop();
    var d = await sub(parts); var f = await (await d.getFileHandle(name)).getFile();
    var ext = (name.split('.').pop()||'').toLowerCase();
    var url = URL.createObjectURL(new Blob([f], {type: MIME[ext] || f.type || 'application/octet-stream'}));
    if (['pdf','png','jpg','jpeg','webp','txt'].indexOf(ext) >= 0) window.open(url, '_blank');
    else { var l=document.createElement('a'); l.href=url; l.download=name; document.body.appendChild(l); l.click(); l.remove(); }
    setTimeout(function(){ URL.revokeObjectURL(url); }, 300000);
  } catch(e) {
    alert('Document introuvable dans le dossier : ' + decodeURIComponent(href));
  }
}, true);

/* ---------- miniatures (app/miniatures) : lues dans le dossier ---------- */
var thumbs = {};
async function fixImg(img){
  var src = img.getAttribute('src');
  if (!src || !/^app\/miniatures\//.test(src) || !dir) return;
  img.removeAttribute('src');
  try {
    /* le nom est encodé dans l'adresse (accents, espaces : « h%C3%A9bergement… ») : on le décode avant de le chercher
       dans le dossier. La clé garde le ?v= pour qu'une miniature refaite remplace l'ancienne. */
    var key = src, path = decodeURIComponent(src.split('?')[0]);
    if (!thumbs[key]) { var p=path.split('/'), n=p.pop(); var d=await sub(p); thumbs[key] = URL.createObjectURL(await (await d.getFileHandle(n)).getFile()); }
    img.src = thumbs[key];
  } catch(e) { img.dispatchEvent(new Event('error')); }
}
new MutationObserver(function(ms){
  ms.forEach(function(m){
    if (m.type === 'attributes') fixImg(m.target);
    m.addedNodes && m.addedNodes.forEach(function(n){ if (n.nodeType!==1) return; if (n.tagName==='IMG') fixImg(n); n.querySelectorAll && n.querySelectorAll('img[src^="app/miniatures/"]').forEach(fixImg); });
  });
}).observe(document.documentElement, {subtree:true, childList:true, attributes:true, attributeFilter:['src']});

boot();
})();
