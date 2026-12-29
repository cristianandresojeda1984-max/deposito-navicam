'use strict';
// ============ Lista de precios para clientes (link propio: cliente.html#TOKEN) ============
// Ve solo lo suyo: precios de lista y con su descuento, stock (o disponible / no), reemplazos, NEXPRO, notas.
// Todo pasa por el servidor con la clave del link; el precio final del pedido lo vuelve a calcular el servidor.
const API = 'https://script.google.com/macros/s/AKfycbwY3sVIFHj0Nbymj8P66lrOXABlW_Knh6xIFuY-mU539xOPD8VVk-NPNpR87scLpiTJBg/exec';
// El link trae la clave después del #; queda guardada en este equipo para que el acceso directo (sin #) también entre
const TOKEN = (() => {
  let t = decodeURIComponent((location.hash || '').replace(/^#/, '')).trim();
  try { if (t.length >= 16) localStorage.setItem('navicam_cliente_link', t); else t = localStorage.getItem('navicam_cliente_link') || ''; } catch (e) {}
  if (location.hash) try { history.replaceState(null, '', location.pathname); } catch (e) {}
  return t;
})();
// Instalar como app (ventana propia sin barra de direcciones + acceso directo en la PC)
let _instalar = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); _instalar = e; const b = document.getElementById('btnInstalar'); if (b) b.style.display = ''; });
window.addEventListener('appinstalled', () => { _instalar = null; const b = document.getElementById('btnInstalar'); if (b) b.style.display = 'none'; aviso('Listo: quedó el acceso directo “Navicam precios”', 'ok'); });
async function instalar() {
  if (_instalar) { _instalar.prompt(); await _instalar.userChoice; _instalar = null; pintar(); return; }
  alert('Para crear el acceso directo: en Chrome, menú ⋮ → “Transmitir, guardar y compartir” → “Instalar página como app” (o “Crear acceso directo…” y tildar “Abrir como ventana”).');
}
const enVentana = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const IVA = 1.21;
const C = { info: null, P: new Map(), NX: new Map(), ST: new Map(), PR: new Map(), ex: null, todos: [] };
const V = { q: '', sel: 0, res: [], ficha: null, tab: 'lista', sug: false, enviando: false, dispo: {}, mas: null, hoja: null };

// ---- utilidades
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const plata = n => '$ ' + fmt(n);
const normalizar = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const limpiarCodigo = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '').replace(/^(\d+)\.0+$/, '$1');
function aviso(t, tipo) {
  const d = document.createElement('div'); d.className = tipo || ''; d.textContent = t;
  document.getElementById('toast').appendChild(d); setTimeout(() => d.remove(), tipo === 'err' ? 7000 : 3500);
}
async function bajarListaIveco() {
  aviso('Bajando la lista de precios de Iveco…');
  let d; try { d = await api('listaIveco', {}, 120000); } catch (e) { aviso('No se pudo bajar la lista: ' + e.message, 'err'); return; }
  const bin = atob(d.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = d.nombre || 'Lista de precios Iveco.xlsx';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); aviso('Lista descargada', 'ok');
}
async function api(sub, extra, ms) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms || 30000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ accion: 'portal', t: TOKEN, sub }, extra || {})), signal: ac.signal });
    const d = await r.json(); if (!d.ok) throw new Error(d.error || 'Error del servidor');
    return d;
  } finally { clearTimeout(t); }
}
function guardarLocal(k, v) { try { localStorage.setItem('nvc_' + TOKEN.slice(0, 8) + '_' + k, JSON.stringify(v)); } catch (e) {} }
function leerLocal(k, def) { try { const v = JSON.parse(localStorage.getItem('nvc_' + TOKEN.slice(0, 8) + '_' + k)); return v === null ? def : v; } catch (e) { return def; } }

// ---- copia local de la lista (IndexedDB) para no bajarla entera cada vez
function idb() { return new Promise((ok, mal) => { const r = indexedDB.open('navicam_cliente', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); }); }
async function idbLeer(k) { try { const db = await idb(); return await new Promise(ok => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }); } catch (e) { return null; } }
async function idbGuardar(k, v) { try { const db = await idb(); await new Promise(ok => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = ok; tx.onerror = ok; }); } catch (e) {} }
async function bajarTabla(tipo, meta) {
  const clave = TOKEN.slice(0, 8) + '_' + tipo;
  const cache = await idbLeer(clave);
  if (cache && meta && cache.v === meta.version) return cache.filas;
  // primera página para saber el total; el resto de a 4 en paralelo
  const nombre = tipo === 'precios' ? 'lista de precios' : tipo === 'stock' ? 'stock' : 'NEXPRO';
  estadoCarga(`Bajando ${nombre}… (la primera vez tarda un poco)`);
  const p0 = await api('pagina', { tipo, desde: 0, cuantos: 5000 }, 60000);
  const partes = [p0.filas]; const total = p0.total; let hechas = 1; const n = Math.ceil(total / 5000);
  const pendientes = []; for (let i = 1; i < n; i++) pendientes.push(i);
  async function trabajador() { while (pendientes.length) { const i = pendientes.shift(); const d = await api('pagina', { tipo, desde: i * 5000, cuantos: 5000 }, 60000); partes[i] = d.filas; hechas++; estadoCarga(`Bajando ${nombre}… ${Math.round(hechas / n * 100)} %`); } }
  await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
  const filas = [].concat(...partes);
  idbGuardar(clave, { v: meta ? meta.version : null, filas });
  return filas;
}
function estadoCarga(t) { const e = document.getElementById('carga'); if (e) e.textContent = t; }

// ---- arranque
async function arrancar() {
  if (TOKEN.length < 16) { pantallaError('Este link no es válido. Pedile a Navicam tu link de la lista de precios.'); return; }
  try {
    estadoCarga('Conectando…');
    C.info = await api('info');
    const [pr, nx, st, ex] = await Promise.all([bajarTabla('precios', C.info.metas.precios), bajarTabla('nexpro', C.info.metas.nexpro), bajarTabla('stock', C.info.metas.stock), api('extras', {}, 60000)]);
    pr.forEach(r => { C.P.set(limpiarCodigo(r[0]), { usd: Number(r[1]) || 0, desc: r[2] || '', D: String(r[3] || '').trim() }); });   // [código, USD, descripción, D]
    nx.forEach(r => { const c = limpiarCodigo(r[1]); if (!C.NX.has(c)) C.NX.set(c, { desc: r[2] || '', usd: Number(r[3]) || 0, D: String(r[4] || '').trim() }); });
    st.forEach(r => { C.ST.set(limpiarCodigo(r[0]), { desc: r[1] || '', cant: r[2], usdSist: Number(r[3]) || 0, hay: !!r[4], sto: C.info.verSto && r.length > 5 ? Number(r[5]) || 0 : null }); });
    aplicarExtras(ex);
    C.todos = [...new Set([...C.ST.keys(), ...C.P.keys(), ...C.NX.keys(), ...C.PR.keys()])];
    document.getElementById('carga').style.display = 'none';
    pintar(); const q = document.getElementById('q'); if (q) q.focus();
  } catch (e) { pantallaError(e.message === 'Failed to fetch' || e.name === 'AbortError' ? 'No hay conexión. Probá de nuevo en un rato.' : e.message); }
}
function aplicarExtras(ex) { C.ex = ex; C.PR = new Map((ex.propios || []).map(a => [limpiarCodigo(a[0]), { desc: a[1], precio: Number(a[2]) || 0 }])); }
function pantallaError(t) { const e = document.getElementById('carga'); e.style.display = 'flex'; e.innerHTML = `<div style="max-width:420px;text-align:center;padding:20px"><div style="font-size:40px">🔒</div><p>${esc(t)}</p><button class="btn" onclick="location.reload()">Reintentar</button></div>`; }

// ---- datos de un artículo para este cliente (mismo criterio que el servidor)
function lista(s) { return String(s || '').split(/\s*[,;]\s*/).map(limpiarCodigo).filter(c => c.length >= 2); }
function art(cod) {
  const alt = /\dA$/.test(cod);
  const p = C.P.get(cod), nx = C.NX.get(cod), st = C.ST.get(cod), pr = C.PR.get(cod);
  const usdLista = alt ? 0 : (p && p.usd) || (nx && nx.usd) || 0;
  const usdSist = !usdLista && st && st.usdSist > 0 ? st.usdSist : 0;
  let D = usdLista && p ? p.D : usdLista && nx ? nx.D : ''; if (D === '-') D = '';
  const desc = (C.ex.nombres || {})[cod] || (st && st.desc) || (p && p.desc) || (nx && nx.desc) || (pr && pr.desc) || '';
  let lst = (usdLista || usdSist) * C.info.dolar; if (!lst && pr && pr.precio) lst = pr.precio;
  const pct = D ? (C.info.escala[D] !== undefined ? C.info.escala[D] : 0) : C.info.sinD;
  return { cod, desc, D, pct, lista: lst, cliente: lst * (1 - pct / 100), cant: st ? st.cant : (C.info.verStock ? 0 : null), hay: st ? st.hay : false, sto: st && st.sto !== undefined ? st.sto : null, existe: !!(p || nx || st || pr) };
}
function reemplazosDe(c) { return lista((C.ex.reemplazos || {})[c]).filter(x => x !== c); }
function finales(cod) {
  const out = [], visto = new Set([cod]);
  const seguir = (c, cam) => { const l = reemplazosDe(c).filter(x => !visto.has(x)); if (!l.length) { if (cam.length) out.push({ cod: c, cam }); return; } l.forEach(x => { visto.add(x); seguir(x, cam.concat([x])); }); };
  seguir(cod, []); return out;
}
function nexproDe(c) { return lista((C.ex.equivnx || {})[c]); }
function ivecoDe(nc) { return Object.keys(C.ex.equivnx || {}).filter(g => nexproDe(g).includes(nc)); }

// ---- búsqueda
function buscar(qTxt) {
  const q = normalizar(qTxt); if (q.length < 2) return [];
  const out = [], vistos = new Set(); const add = c => { if (!vistos.has(c)) { vistos.add(c); out.push(c); } };
  const ex = limpiarCodigo(qTxt); if (C.todos.includes(ex)) add(ex);
  const pal = q.split(' ');
  for (const c of C.todos) {
    if (out.length >= 40) break;
    const a = C.ST.get(c) || C.P.get(c) || C.NX.get(c) || C.PR.get(c) || {};
    const t = normalizar(c + ' ' + (a.desc || '') + ' ' + ((C.ex.nombres || {})[c] || ''));
    if (pal.every(p => t.includes(p))) add(c);
  }
  return out;
}

// ---- carrito
function carrito() { return leerLocal('carrito', []); }
function grabarCarrito(c) { guardarLocal('carrito', c); }
function alCarrito(cod, n) {
  const c = carrito(); const ya = c.find(x => x.cod === cod);
  if (ya) ya.cant += n; else c.push({ cod, cant: n });
  grabarCarrito(c); aviso(`${cod} × ${n} al carrito`, 'ok'); pintarCarrito(); revisarDispo();
}
function cantCarrito(i, v) { const c = carrito(); if (!c[i]) return; c[i].cant = Math.max(1, parseInt(v) || 1); grabarCarrito(c); pintarCarrito(); revisarDispo(); }
function sacarCarrito(i) { const c = carrito(); c.splice(i, 1); grabarCarrito(c); pintarCarrito(); }
let _dispoT = null;
function revisarDispo() {   // sin cantidades: el servidor dice si alcanza para lo pedido
  if (C.info.verStock) return;
  clearTimeout(_dispoT); _dispoT = setTimeout(async () => {
    const items = carrito(); if (!items.length) return;
    try { const d = await api('dispo', { items }); d.items.forEach(x => { V.dispo[x.cod + '|' + items.find(i => i.cod === x.cod).cant] = x.ok; }); pintarCarrito(); } catch (e) {}
  }, 600);
}
function txtDispo(a, n) {
  if (C.info.verStock) return a.cant === null || a.cant === undefined ? '' : (a.cant >= n ? `<span class="ok-txt">Hay ${fmt(a.cant, 0)}</span>` : `<span class="rojo-txt">Hay ${fmt(a.cant || 0, 0)}</span>`);
  const k = V.dispo[a.cod + '|' + n];
  if (k === undefined) return n <= 1 ? (a.hay ? '<span class="ok-txt">Disponible</span>' : '<span class="rojo-txt">No disponible</span>') : '<span class="muted">Consultando…</span>';
  return k ? '<span class="ok-txt">Disponible</span>' : '<span class="rojo-txt">No disponible</span>';
}

// ---- celular: buscador arriba, resultados en tarjetas, ficha y carrito a pantalla completa, barra del carrito abajo
const MOVIL = window.matchMedia('(max-width:760px)');
function esMovil() { return MOVIL.matches; }
MOVIL.addEventListener && MOVIL.addEventListener('change', () => { V.hoja = null; pintar(); });
function abrirHoja(h) { if (!V.hoja) history.pushState({ hoja: h }, ''); else history.replaceState({ hoja: h }, ''); V.hoja = h; pintarHojas(); }
function cerrarHoja() { if (V.hoja && history.state && history.state.hoja) history.back(); else { V.hoja = null; pintarHojas(); } }
window.addEventListener('popstate', () => { if (V.hoja) { V.hoja = null; pintarHojas(); } });
function pintarHojas() {
  document.body.style.overflow = V.hoja ? 'hidden' : '';
  pintarFicha(); pintarCarrito(); pintarRes();
}
function pintarBarra() {
  let b = document.getElementById('barraCarrito');
  if (!esMovil() || V.tab !== 'lista' || V.hoja) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'barraCarrito'; b.className = 'lp-barra'; document.body.appendChild(b); }
  const c = carrito(); let tc = 0; c.forEach(x => { const a = art(x.cod); tc += (a.cliente || 0) * x.cant; });
  b.innerHTML = `<div class="t"><b>🛒 ${c.length} artículo${c.length === 1 ? '' : 's'}</b><div class="muted" style="font-size:13px">${c.length ? plata(tc) + ' + IVA' : 'Tocá ＋ para sumar'}</div></div>
    <button class="btn" onclick="abrirMasiva()" title="Pegar lista">📋</button><button class="btn pri" onclick="abrirHoja('carrito')">Ver carrito</button>`;
}
// ---- pantalla
function pintar() {
  const n = carrito().length;
  document.getElementById('app').innerHTML = `
    <div class="lp-cab"><div><b style="font-size:17px">Lista de precios</b> <span class="muted">· Navicam</span><div class="muted" style="font-size:12px">${esc(C.info.cliente)}</div></div>
      <div class="fila" style="gap:6px;flex-wrap:nowrap">${C.info && C.info.verIveco ? '<button class="btn chico" onclick="abrirIvMas()" title="Consultar stock en Iveco (hasta 20 códigos)">🔎 Consulta masiva Iveco</button>' : ''}${C.info && C.info.listaIveco ? `<button class="btn chico" onclick="bajarListaIveco()" title="El Excel de la lista de precios de Iveco, tal cual (${esc(C.info.listaIveco.fecha || '')})">⬇ Lista Iveco</button>` : ''}${enVentana() ? '' : `<button class="btn chico" id="btnInstalar" onclick="instalar()" title="Crear acceso directo en la PC">⬇ Instalar</button>`}<button class="btn chico ${V.tab === 'pedidos' ? 'pri' : ''}" onclick="V.tab=V.tab==='pedidos'?'lista':'pedidos';pintar()">Mis pedidos</button>
        <span class="muted" style="font-size:12px">Dólar <b>$ ${fmt(C.info.dolar, 0)}</b></span></div></div>
    ${V.tab === 'pedidos' ? `<div id="pedidos"></div>` : `<div class="lp-cuerpo"><div>
      <div class="lp-buscar"><input class="in" id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Código o descripción…" oninput="V.q=this.value;V.sel=0;pintarRes()" onkeydown="tecla(event)"></div>
      <div id="res" class="lp-res"></div><div id="ficha"></div>
      <div class="lp-pie">Enter: ver ficha · ↑↓: elegir · +N Enter: agregar N al carrito · Esc: limpiar</div></div>
      <div id="carrito"></div></div>`}`;
  if (V.tab === 'pedidos') pintarPedidos(); else { pintarRes(); pintarFicha(); pintarCarrito(); }
  pintarBarra();
}
function pintarRes() {
  const el = document.getElementById('res'), fi = document.getElementById('ficha'); if (!el) return;
  const ver = !/^\s*\+/.test(V.q) && normalizar(V.q).length >= 2;
  V.res = ver ? buscar(V.q) : [];
  el.style.display = ver ? 'block' : 'none'; if (fi && !esMovil()) fi.style.display = ver ? 'none' : '';
  if (fi && esMovil() && V.hoja !== 'ficha') { if (ver) fi.style.display = 'none'; else pintarFicha(); }
  if (!ver) return;
  if (!V.res.length) { el.innerHTML = '<div class="lp-vacio">Sin resultados.</div>'; return; }
  if (V.sel >= V.res.length) V.sel = V.res.length - 1;
  if (esMovil()) {
    el.innerHTML = `<div class="lp-res-tit">${V.res.length}${V.res.length >= 40 ? '+' : ''} resultados</div>` + V.res.map(c => { const a = art(c);
      return `<div class="lp-card" onclick="verFicha('${esc(c)}')"><div class="t"><div class="c">${esc(c)}</div><div class="d">${esc(a.desc)}</div>
        <div class="p">${a.lista ? `<b class="ok-txt">${plata(a.cliente)}</b> <span class="muted">+ IVA</span>` : '<span class="muted">Consultar precio</span>'}${a.existe ? ' · ' + txtStock(a) : ''}</div></div>
        <button class="lp-mas" title="Sumar 1 al carrito" onclick="event.stopPropagation();alCarrito('${esc(c)}',1)">＋</button></div>`; }).join('');
    return;
  }
  el.innerHTML = `<div class="lp-res-tit">${V.res.length}${V.res.length >= 40 ? '+' : ''} resultados</div><div class="lp-fila lp-fila-cab" style="grid-template-columns:118px minmax(0,1fr) 96px 96px"><span>Código</span><span>Descripción</span><span class="der">Lista</span><span class="der">Tu precio</span></div>` +
    V.res.map((c, i) => { const a = art(c); return `<div class="lp-fila${i === V.sel ? ' act' : ''}" style="grid-template-columns:118px minmax(0,1fr) 96px 96px" onmousedown="event.preventDefault();verFicha('${esc(c)}')"><span class="lp-c">${esc(c)}</span><span class="lp-desc">${esc(a.desc)}</span><span class="der">${a.lista ? fmt(a.lista) : '—'}</span><span class="der" style="color:var(--green)">${a.lista ? fmt(a.cliente) : '—'}</span></div>`; }).join('');
  const act = el.querySelector('.act'); if (act) act.scrollIntoView({ block: 'nearest' });
}
function tecla(ev) {
  if (ev.key === 'ArrowDown') { ev.preventDefault(); if (V.sel < V.res.length - 1) { V.sel++; pintarRes(); } }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (V.sel > 0) { V.sel--; pintarRes(); } }
  else if (ev.key === 'Enter') {
    ev.preventDefault();
    const m = V.q.match(/^\s*\+\s*(\d*)\s*$/);
    if (m) { if (V.ficha) alCarrito(V.ficha, Math.max(1, parseInt(m[1]) || 1)); limpiar(); return; }
    if (V.res[V.sel]) verFicha(V.res[V.sel]); else if (normalizar(V.q).length >= 2) { aviso('Sin resultados'); limpiar(); }
  } else if (ev.key === 'Escape') limpiar();
}
function limpiar() { V.q = ''; V.sel = 0; const q = document.getElementById('q'); if (q) { q.value = ''; if (!esMovil()) q.focus(); else q.blur(); } pintarRes(); }
function txtStock(a) { return (C.info.verStock ? (a.cant > 0 ? `<span class="ok-txt">Stock ${fmt(a.cant, 0)}</span>` : '<span class="rojo-txt">Sin stock</span>') : (a.hay ? '<span class="ok-txt">Disponible</span>' : '<span class="rojo-txt">No disponible</span>')) + (a.sto > 0 ? ` <span class="muted">· Santo Tomé ${C.info.verStock ? fmt(a.sto, 0) : '✔'}</span>` : ''); }
// cartel de Santo Tomé en la ficha, igual que en la lista de Navicam (verde si acá no hay y allá sí)
function badgeSto(a) {
  if (!C.info.verSto || !a.existe || a.sto === null || a.sto === undefined) return '';
  const aca = C.info.verStock ? (Number(a.cant) || 0) > 0 : !!a.hay, alla = Number(a.sto) > 0;
  const val = C.info.verStock ? `<b>${fmt(a.sto || 0, 0)}</b>` : (alla ? '<b>Disponible</b>' : '<b style="color:var(--red)">No disponible</b>');
  return `<div class="lp-sto ${!aca && alla ? 'lp-sto-ok' : ''}" style="position:static;display:inline-block;margin-top:8px">${!aca && alla ? (C.info.verStock ? `✔ Santo Tomé tiene <b>${fmt(a.sto, 0)}</b> · se puede pedir allá` : '✔ Hay en Santo Tomé · se puede pedir allá') : `<span class="lp-k">Stock Santo Tomé</span> ${val}`}</div>`;
}
function txtSto(a) { return C.info.verStock ? fmt(a.sto || 0, 0) : (a.sto > 0 ? '<span class="ok-txt">Disponible</span>' : '<span class="rojo-txt">No disponible</span>'); }
function verFicha(c) {
  if (c !== V.ficha) IV.pedidos.clear();
  V.ficha = c; V.sug = false; if (V.tab !== 'lista') { V.tab = 'lista'; pintar(); }
  if (esMovil()) { abrirHoja('ficha'); const h = document.getElementById('ficha'); if (h) h.scrollTop = 0; sustCli(c); return; }
  limpiar(); pintarFicha(); sustCli(c);
}
// ---- reemplazos según Iveco (se consulta una vez por código; lo que aparece queda grabado para todos)
const SU = { res: {}, corriendo: new Set() };
async function sustCli(c, forzar) {
  if (!/^[A-Z0-9]{4,}$/i.test(c || '') || SU.corriendo.has(c)) return;
  const x = SU.res[c]; if (x && x.estado !== 'pendiente' && !forzar) return;
  SU.corriendo.add(c);
  try {
    const fin = Date.now() + 240000;
    while (Date.now() < fin) {
      let d; try { d = await api('sust', { cods: [c], forzar: !!forzar }, 25000); forzar = false; } catch (e) { break; }
      const it = (d.items || [])[0]; if (!it) break;
      SU.res[c] = it;
      if (it.estado === 'ok' && it.sucesores) { const ya = reemplazosDe(c); const n = lista(it.sucesores).filter(x => !ya.includes(x)); if (n.length) { C.ex.reemplazos = C.ex.reemplazos || {}; C.ex.reemplazos[c] = ya.concat(n).join(', '); } }
      if (V.ficha === c && !(document.activeElement && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName))) pintarFicha();
      if (it.estado !== 'pendiente' || !d.activo) break;
      await new Promise(r => setTimeout(r, 6000));
    }
  } finally { SU.corriendo.delete(c); }
}
function sustCliHtml(c) {
  const x = SU.res[c]; if (!x) return '';
  if (x.estado === 'pendiente') return '<div class="lp-chico" style="margin-top:4px">⏳ Buscando reemplazos en Iveco…</div>';
  const nota = x.nota ? esc(x.nota).replace(/\b([0-9]{7,10})\b/g, (m, k) => k === c ? k : `<a href="#" class="lp-link" onclick="verFicha('${k}');return false">${k}</a>`) : '';
  return `<div class="lp-chico" style="margin-top:4px">${x.estado === 'error' ? 'Iveco: ' + esc(x.obs || 'no se pudo consultar') : x.sucesores ? '✓ Reemplazos según Iveco' : 'Iveco: no tiene código nuevo'} <button class="btn chico" style="margin-left:6px" onclick="sustCli('${esc(c)}',true)">↻ Volver a buscar en Iveco</button></div>
    ${nota ? `<div style="margin-top:6px;padding:6px 10px;border-left:3px solid var(--amber);background:var(--panel2);font-size:13px"><b>Nota de Iveco:</b> ${nota}</div>` : ''}`;
}
function pintarFicha() {
  const el = document.getElementById('ficha'); if (!el) return;
  if (esMovil()) {
    const ab = V.hoja === 'ficha' && V.ficha;
    el.className = ab ? 'lp-hoja' : ''; el.style.display = ab ? '' : 'none';
    if (!ab) { const r = document.getElementById('res'); if (r && r.style.display === 'none') { el.style.display = ''; el.innerHTML = '<div class="lp-caja lp-vacio">Escribí un código o parte de la descripción. Tocá un artículo para ver la ficha, o ＋ para sumarlo al carrito.</div>'; } return; }
  }
  if (!V.ficha) { el.innerHTML = `<div class="lp-caja lp-vacio">Buscá un código o una descripción y apretá Enter.</div>`; return; }
  const c = V.ficha, a = art(c);
  const r = (k, v, cls) => `<div class="lp-r"><span class="lp-k">${k}</span><span class="lp-s">:</span><span class="lp-v ${cls || ''}">${v}</span></div>`;
  const link = x => `<a href="#" class="lp-link" onclick="verFicha('${esc(x)}');return false">${esc(x)}</a>`;
  const ree = finales(c), nxs = nexproDe(c), nxDe = ivecoDe(c);
  const nota = (C.ex.notas || {})[c], mia = (C.ex.misNotas || {})[c] || '';
  el.innerHTML = (esMovil() ? `<div class="lp-hoja-cab"><button class="btn" onclick="cerrarHoja()">← Volver</button><b>Ficha</b><button class="btn" onclick="abrirHoja('carrito')">🛒 ${carrito().length}</button></div>` : '') + `
    <div class="lp-caja" style="position:relative">${C.info.verIveco && !esMovil() ? `<div id="ivCaja" style="position:absolute;top:10px;right:12px;text-align:right">${ivCaja(c)}</div>` : ''}${r('Artículo', esc(c), 'lp-cod')}<div class="lp-descg">${esc(a.desc || '(sin descripción)')}</div>${badgeSto(a)}${C.info.verIveco && esMovil() ? `<div id="ivCaja">${ivCaja(c)}</div>` : ''}</div>
    ${a.existe ? `<div class="lp-dos">
      <div class="lp-caja">${r('Lista', a.lista ? plata(a.lista) : 'Consultar', 'lp-gr')}${r('Lista c/IVA', a.lista ? plata(a.lista * IVA) : '—')}
        ${r('Tu descuento', fmt(a.pct, 0) + ' %' + (a.D ? ` <span class="lp-chico">(código ${esc(a.D)})</span>` : ''))}</div>
      <div class="lp-caja">${r('Tu precio', a.lista ? plata(a.cliente) : '—', 'lp-gr ok-txt')}${r('Tu precio c/IVA', a.lista ? plata(a.cliente * IVA) : '—', 'lp-gr')}
        ${r(C.info.verSto ? 'Stock Rosario' : 'Stock', C.info.verStock ? fmt(a.cant || 0, 0) : (a.hay ? '<span class="ok-txt">Disponible</span>' : '<span class="rojo-txt">No disponible</span>'))}</div></div>` : '<div class="lp-caja">Este código no está en nuestra lista. Podés pedirlo igual y te lo cotizamos.</div>'}

    ${ree.length || nxs.length || nxDe.length || SU.res[c] ? `<div class="lp-caja">
      ${ree.length ? r('Reemplazo', ree.map(f => `${link(f.cod)} <span class="lp-chico">${esc(art(f.cod).desc)}</span>`).join('<br>')) : ''}
      ${sustCliHtml(c)}
      ${nxs.length ? r('NEXPRO', nxs.map(x => `${link(x)} <span class="lp-chico">${esc(art(x).desc)} · ${plata(art(x).cliente)}</span>`).join('<br>')) : ''}
      ${nxDe.length ? r('NEXPRO de', nxDe.map(link).join(', ')) : ''}</div>` : ''}
    ${nota ? `<div class="lp-caja">${r('Nota Navicam', esc(nota))}</div>` : ''}
    <div class="lp-caja"><div class="lp-r" style="align-items:flex-start"><span class="lp-k">Mi nota</span><span class="lp-s">:</span><span class="lp-v" style="flex:1">
      <textarea class="in" id="miNota" rows="2" placeholder="Solo la ves vos" oninput="document.getElementById('btnNota').disabled=false">${esc(mia)}</textarea>
      <button class="btn chico" id="btnNota" disabled style="margin-top:4px" onclick="guardarNota('${esc(c)}')">💾 Guardar nota</button></span></div></div>
    <div class="lp-caja">${V.sug ? `<div class="fila" style="gap:6px;flex-wrap:wrap"><span class="lp-k">Sugerir reemplazo</span><input class="in" id="sgCod" placeholder="Código" style="max-width:150px"><input class="in" id="sgCom" placeholder="Comentario (opcional)" style="flex:1;min-width:150px">
        <button class="btn chico pri" onclick="sugerir('${esc(c)}')">Enviar</button><button class="btn chico" onclick="V.sug=false;pintarFicha()">Cancelar</button></div>`
      : `<button class="btn chico" onclick="V.sug=true;pintarFicha();document.getElementById('sgCod').focus()">💡 ¿Conocés otro código para este? Sugerilo</button>`}</div>
    <div class="lp-caja fila" style="gap:8px"><span class="lp-k">Cantidad</span>
      <span class="lp-cant"><button type="button" onclick="paso(-1)">−</button><input class="in" id="cant" type="number" min="1" value="1" onkeydown="if(event.key==='Enter'){agregarFicha('${esc(c)}')}"><button type="button" onclick="paso(1)">+</button></span>
      <button class="btn pri" onclick="agregarFicha('${esc(c)}')">＋ Carrito</button></div>`;
}
function agregarFicha(c) { alCarrito(c, Math.max(1, parseInt(document.getElementById('cant').value) || 1)); if (esMovil()) cerrarHoja(); else limpiar(); }
function paso(d) { const e = document.getElementById('cant'); e.value = Math.max(1, (parseInt(e.value) || 1) + d); }
async function guardarNota(c) {
  const t = document.getElementById('miNota').value;
  try { await api('nota', { cod: c, texto: t }); C.ex.misNotas = C.ex.misNotas || {}; if (t.trim()) C.ex.misNotas[c] = t.trim(); else delete C.ex.misNotas[c]; aviso('Nota guardada', 'ok'); pintarFicha(); }
  catch (e) { aviso(e.message, 'err'); }
}
async function sugerir(c) {
  const s = limpiarCodigo(document.getElementById('sgCod').value), com = document.getElementById('sgCom').value;
  if (s.length < 2) { aviso('Poné el código que sugerís', 'err'); return; }
  try { await api('sugerir', { cod: c, sugerido: s, comentario: com }); V.sug = false; pintarFicha(); aviso('¡Gracias! Lo revisamos y te avisamos', 'ok'); }
  catch (e) { aviso(e.message, 'err'); }
}
function pintarCarrito() {
  pintarBarra();
  const el = document.getElementById('carrito'); if (!el) return;
  const mov = esMovil(), ab = mov && V.hoja === 'carrito';
  el.className = ab ? 'lp-hoja' : ''; el.style.display = mov && !ab ? 'none' : '';
  if (mov && !ab) return;
  const c = carrito(); let tl = 0, tc = 0;
  const filas = c.map((x, i) => {
    const a = art(x.cod); tl += a.lista * x.cant; tc += a.cliente * x.cant;
    return `<div class="lp-item" style="align-items:flex-start"><div style="min-width:0;flex:1"><a href="#" class="lp-link" onclick="verFicha('${esc(x.cod)}');return false">${esc(x.cod)}</a>
        <div class="muted" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.desc)}</div>
        <div style="font-size:12px">Lista ${a.lista ? plata(a.lista) : '—'} · <b class="ok-txt">Tu precio ${a.lista ? plata(a.cliente) : 'a cotizar'}</b></div>
        <div style="font-size:12px">${a.existe ? txtDispo(a, x.cant) : '<span class="rojo-txt">No encontrado — va en el pedido y lo revisamos</span>'}</div></div>
      <div style="text-align:right"><span class="lp-cant"><button type="button" onclick="cantCarrito(${i},${x.cant - 1})">−</button><input class="in" type="number" min="1" value="${x.cant}" onchange="cantCarrito(${i},this.value)"><button type="button" onclick="cantCarrito(${i},${x.cant + 1})">+</button></span>
        <div class="num" style="font-size:13px;margin-top:4px">${a.lista ? plata(a.cliente * x.cant) : '—'}</div><button class="btn chico" style="margin-top:4px" title="Sacar" onclick="sacarCarrito(${i})">✕</button></div></div>`;
  }).join('');
  el.innerHTML = (ab ? `<div class="lp-hoja-cab"><button class="btn" onclick="cerrarHoja()">← Seguir comprando</button></div>` : '') + `<div class="panel" style="${ab ? 'margin-top:8px' : 'position:sticky;top:10px'}"><div class="fila" style="justify-content:space-between"><b style="font-size:16px">🛒 Mi carrito</b><span class="fila" style="gap:6px"><span class="muted">${c.length} artículo${c.length === 1 ? '' : 's'}</span><button class="btn chico" onclick="abrirMasiva()" title="Pegar código y cantidad desde Excel">📋 Carga masiva</button></span></div>
    <div style="${ab ? '' : 'max-height:50vh;overflow:auto;'}margin:8px 0">${filas || '<div class="muted" style="padding:10px 0">Vacío. En la ficha, poné la cantidad y “＋ Carrito”, o usá “📋 Carga masiva” para pegar una lista.</div>'}</div>
    ${c.length ? `<div style="border-top:1px solid var(--line);padding-top:8px;font-size:14px">
      <div class="fila" style="justify-content:space-between"><span class="muted">Precio de lista</span><span class="num">${plata(tl)} + IVA</span></div>
      <div class="fila" style="justify-content:space-between"><b>Tu precio</b><b class="num ok-txt">${plata(tc)} + IVA</b></div>
      <div class="fila" style="justify-content:space-between"><span class="muted">Tu precio con IVA</span><b class="num">${plata(tc * IVA)}</b></div></div>
      <input class="in" id="obs" placeholder="Observaciones / N.º de orden de compra" style="margin-top:8px" value="${esc(leerLocal('obs', ''))}" oninput="guardarLocal('obs',this.value)">
      <button class="btn pri" style="width:100%;margin-top:8px" ${V.enviando ? 'disabled' : ''} onclick="enviarPedido()">${V.enviando ? 'Enviando…' : '📨 Enviar pedido'}</button>
      <div class="muted" style="font-size:11px;margin-top:4px">Precios en pesos al dólar de hoy. Te confirmamos disponibilidad y precio final.</div>` : ''}</div>`;
}
// ---- carga masiva: pegar dos columnas (código · cantidad) copiadas del Excel
function abrirMasiva() { V.mas = { txt: '', filas: null }; pintarMasiva(); setTimeout(() => { const t = document.getElementById('masTxt'); if (t) t.focus(); }, 30); }
function cerrarMasiva() { V.mas = null; const e = document.getElementById('masiva'); if (e) e.remove(); }
function leerMasiva(txt) {
  const m = new Map(), orden = [];
  String(txt || '').split(/\r?\n/).forEach(l => {
    if (!l.trim()) return;
    let p = l.split(/\t|;/).map(x => x.trim()).filter(x => x !== '');
    if (p.length < 2) p = l.trim().split(/\s+/);
    let cant = 1, codTxt = p[0];
    if (p.length >= 2) { const n = parseFloat(String(p[p.length - 1]).replace(',', '.')); if (isFinite(n)) { cant = n; codTxt = p.slice(0, -1).join(''); } else codTxt = p.join(''); }
    const cod = limpiarCodigo(codTxt);
    if (cod.length < 2) return;
    if (/^(COD|CÓD|CODIGO|CÓDIGO|ARTICULO|ARTÍCULO)/.test(cod) && !art(cod).existe) return;   // encabezado
    cant = Math.round(cant); if (cant < 1) return;
    if (m.has(cod)) m.get(cod).cant += cant; else { const f = { cod, cant }; m.set(cod, f); orden.push(f); }
  });
  return orden;
}
function previaMasiva() {
  const t = document.getElementById('masTxt'); V.mas.txt = t ? t.value : V.mas.txt;
  V.mas.filas = leerMasiva(V.mas.txt);
  if (!V.mas.filas.length) { aviso('No encontré códigos para cargar', 'err'); return; }
  pintarMasiva();
}
function corregirMasiva(i, v) { const f = V.mas.filas[i]; const c = limpiarCodigo(v); if (!f || c.length < 2) return; f.cod = c; pintarMasiva(); }
function cantMasiva(i, v) { const f = V.mas.filas[i]; if (f) { f.cant = Math.max(1, parseInt(v) || 1); pintarMasiva(); } }
function sacarMasiva(i) { V.mas.filas.splice(i, 1); if (!V.mas.filas.length) V.mas.filas = null; pintarMasiva(); }
function confirmarMasiva() {
  const fs = V.mas.filas || []; if (!fs.length) return;
  const c = carrito();
  fs.forEach(f => { const ya = c.find(x => x.cod === f.cod); if (ya) ya.cant += f.cant; else c.push({ cod: f.cod, cant: f.cant }); });
  grabarCarrito(c); const nf = fs.filter(f => !art(f.cod).existe).length;
  cerrarMasiva(); pintarCarrito(); revisarDispo();
  aviso(`${fs.length} renglones al carrito` + (nf ? ` · ${nf} no encontrado${nf === 1 ? '' : 's'} (van igual, los revisamos)` : ''), 'ok');
}
function pintarMasiva() {
  let el = document.getElementById('masiva');
  if (!V.mas) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'masiva'; el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:40;display:flex;align-items:flex-start;justify-content:center;padding:4vh 10px;overflow:auto'; el.onmousedown = e => { if (e.target === el) cerrarMasiva(); }; document.body.appendChild(el); }
  const fs = V.mas.filas;
  let cuerpo;
  if (!fs) cuerpo = `<div class="muted" style="font-size:13px;margin:6px 0">Copiá en tu Excel las dos columnas <b>código</b> y <b>cantidad</b> y pegalas acá (Ctrl+V). También podés escribir una por renglón, por ejemplo <span class="num">5801403243 2</span>.</div>
      <textarea class="in" id="masTxt" rows="12" style="font-family:monospace" placeholder="5801403243&#9;2&#10;504210136&#9;4">${esc(V.mas.txt)}</textarea>
      <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn" onclick="cerrarMasiva()">Cancelar</button><button class="btn pri" onclick="previaMasiva()">Revisar ›</button></div>`;
  else {
    let tc = 0, ok = 0, nf = 0;
    const filas = fs.map((f, i) => { const a = art(f.cod); if (a.existe) { ok++; tc += a.cliente * f.cant; } else nf++;
      return `<tr${a.existe ? '' : ' style="background:rgba(239,68,68,.10)"'}><td>${a.existe ? '✅' : '❌'}</td>
        <td class="num">${a.existe ? esc(f.cod) : `<input class="in" style="width:130px;padding:3px 6px" value="${esc(f.cod)}" title="Corregí el código y apretá Enter" onkeydown="if(event.key==='Enter')corregirMasiva(${i},this.value)" onchange="corregirMasiva(${i},this.value)">`}</td>
        <td>${a.existe ? esc(a.desc) : '<span class="rojo-txt">No encontrado</span> <span class="muted" style="font-size:12px">— si lo dejás, va igual en el pedido y lo revisamos</span>'}</td>
        <td class="der"><input class="in" type="number" min="1" style="width:64px;padding:3px 6px;text-align:right" value="${f.cant}" onchange="cantMasiva(${i},this.value)"></td>
        <td class="der num">${a.existe && a.lista ? plata(a.cliente) : '—'}</td><td style="font-size:12px">${a.existe ? txtDispo(a, f.cant) : ''}</td>
        <td><button class="btn chico" title="Sacar" onclick="sacarMasiva(${i})">✕</button></td></tr>`; }).join('');
    cuerpo = `<div class="fila" style="gap:10px;margin:6px 0;font-size:13px"><span class="ok-txt">✅ ${ok} encontrados</span>${nf ? `<span class="rojo-txt">❌ ${nf} no encontrados</span>` : ''}<span class="muted">Códigos repetidos: se suman.</span></div>
      <div class="tabla-scroll" style="max-height:55vh;overflow:auto"><table class="t"><tr><th></th><th>Código</th><th>Descripción</th><th class="der">Cant.</th><th class="der">Tu precio c/u</th><th>Stock</th><th></th></tr>${filas}</table></div>
      <div class="fila" style="justify-content:space-between;gap:6px;margin-top:8px;flex-wrap:wrap"><span><b>Total encontrados:</b> <b class="num ok-txt">${plata(tc)} + IVA</b></span>
        <span class="fila" style="gap:6px"><button class="btn" onclick="V.mas.filas=null;pintarMasiva()">‹ Volver a pegar</button><button class="btn pri" onclick="confirmarMasiva()">🛒 Agregar ${fs.length} al carrito</button></span></div>`;
  }
  el.innerHTML = `<div class="panel" style="width:min(920px,100%)"><div class="fila" style="justify-content:space-between"><b style="font-size:16px">📋 Carga masiva</b><button class="btn chico" onclick="cerrarMasiva()">✕</button></div>${cuerpo}</div>`;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && V.mas) cerrarMasiva(); });
// ---- stock en Iveco (solo clientes habilitados; ven la cantidad, sin precios)
const IV = { res: {}, activo: null, mas: null, sig: new Set(), pedidos: new Set() };
async function ivPedir(cods) { const d = await api('iveco', { cods }, 25000); IV.activo = !!d.activo; (d.items || []).forEach(x => { IV.res[x.cod] = x; }); return d; }
async function ivSeguir(cods, pint) {
  const k = cods.join(','); if (IV.sig.has(k)) return; IV.sig.add(k);
  try { const fin = Date.now() + 180000;
    while (Date.now() < fin) { let d; try { d = await ivPedir(cods); } catch (e) { aviso('Stock Iveco: ' + e.message, 'err'); break; }
      pint(); if (!d.items.some(x => x.estado === 'pendiente') || !d.activo) break; await new Promise(r => setTimeout(r, 5000)); }
  } finally { IV.sig.delete(k); pint(); }
}
function ivTxt(x) {
  if (!x) return '<span class="muted">—</span>';
  if (x.estado === 'pendiente') return IV.activo === false ? '<span class="muted">La consulta a Iveco no está disponible en este momento. Probá más tarde.</span>' : '<span class="muted">⏳ Consultando en Iveco…</span>';
  if (x.estado === 'error') return `<span class="rojo-txt">${esc(/no existe/i.test(x.obs || '') ? 'No existe en Iveco' : 'No se pudo consultar')}</span>`;
  return `<b class="${x.stock > 0 ? 'ok-txt' : 'rojo-txt'}">${x.stock > 0 ? fmt(x.stock, 0) + ' unid.' : 'Sin stock en Iveco'}</b>`;
}
function ivCaja(c) {
  // solo cuando el cliente lo pide: el botón se reemplaza por el stock
  if (!IV.pedidos.has(c)) return `<button class="btn chico" style="border-color:var(--amber);color:var(--amber)" onclick="ivFicha('${esc(c)}')">🔎 Ver stock en Iveco</button>`;
  const x = IV.res[c] || { estado: 'pendiente' };
  return `<div style="font-size:13px"><span class="muted">Stock Iveco:</span> ${ivTxt(x)}</div>${x.estado === 'ok' && x.respondido ? `<div class="lp-chico">consultado ${new Date(x.respondido).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</div>` : ''}`;
}
function ivPintarFicha() { const e = document.getElementById('ivCaja'); if (e && V.ficha) e.innerHTML = ivCaja(V.ficha); }
function ivFicha(c) {
  IV.pedidos.add(c);
  const x = IV.res[c];
  if (x && x.estado !== 'pendiente' && x.respondido && Date.now() - x.respondido < 7200000) { ivPintarFicha(); return; }
  IV.res[c] = Object.assign({}, x || {}, { estado: 'pendiente', cod: c }); ivPintarFicha(); ivSeguir([c], ivPintarFicha);
}
function abrirIvMas() { IV.mas = { txt: '', cods: null }; pintarIvMas(); setTimeout(() => { const t = document.getElementById('ivTxt'); if (t) t.focus(); }, 30); }
function cerrarIvMas() { IV.mas = null; const e = document.getElementById('ivMas'); if (e) e.remove(); }
function consultarIvMas() {
  const t = document.getElementById('ivTxt'); IV.mas.txt = t ? t.value : '';
  const cods = []; IV.mas.txt.split(/[\r\n;,\t]+/).forEach(l => { const c = limpiarCodigo((l.trim().split(/\s+/)[0]) || ''); if (c.length >= 2 && !/^(COD|CÓD)/.test(c) && !cods.includes(c)) cods.push(c); });
  if (!cods.length) { aviso('Pegá al menos un código', 'err'); return; }
  if (cods.length > 20) aviso(`Se consultan los primeros 20 (pegaste ${cods.length})`, 'err');
  IV.mas.cods = cods.slice(0, 20); IV.mas.cods.forEach(c => { IV.res[c] = Object.assign({}, IV.res[c] || {}, { estado: 'pendiente', cod: c }); });
  pintarIvMas(); ivSeguir(IV.mas.cods, pintarIvMas);
}
function pintarIvMas() {
  if (!IV.mas) return;
  let el = document.getElementById('ivMas');
  if (!el) { el = document.createElement('div'); el.id = 'ivMas'; el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:40;display:flex;align-items:flex-start;justify-content:center;padding:4vh 10px;overflow:auto'; el.onmousedown = e => { if (e.target === el) cerrarIvMas(); }; document.body.appendChild(el); }
  const m = IV.mas; let cuerpo;
  if (!m.cods) cuerpo = `<div class="muted" style="font-size:13px;margin:6px 0">Pegá hasta <b>20 códigos</b>, uno por renglón.</div>
    <textarea class="in" id="ivTxt" rows="10" style="font-family:monospace">${esc(m.txt)}</textarea>
    <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn" onclick="cerrarIvMas()">Cancelar</button><button class="btn pri" onclick="consultarIvMas()">🔎 Consultar</button></div>`;
  else {
    const pend = m.cods.filter(c => (IV.res[c] || {}).estado === 'pendiente').length;
    cuerpo = `<div class="muted" style="font-size:13px;margin:6px 0">${pend ? (IV.activo === false ? 'La consulta a Iveco no está disponible en este momento. Probá más tarde.' : `⏳ Faltan ${pend} de ${m.cods.length}…`) : `✔ ${m.cods.length} consultados`}</div>
      <div class="tabla-scroll" style="max-height:60vh;overflow:auto"><table class="t"><tr><th>Código</th><th>Descripción</th><th>Stock Iveco</th><th></th></tr>
      ${m.cods.map(c => { const a = art(c); return `<tr><td class="num">${esc(c)}</td><td>${esc(a.desc || '')}</td><td>${ivTxt(IV.res[c])}</td>
        <td><button class="btn chico" title="Sumar 1 al carrito" onclick="alCarrito('${esc(c)}',1)">＋ 🛒</button></td></tr>`; }).join('')}</table></div>
      <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn" onclick="IV.mas.cods=null;pintarIvMas()">‹ Otra consulta</button><button class="btn pri" onclick="cerrarIvMas()">Cerrar</button></div>`;
  }
  el.innerHTML = `<div class="panel" style="width:min(820px,100%)"><div class="fila" style="justify-content:space-between"><b style="font-size:16px">🔎 Stock Iveco</b><button class="btn chico" onclick="cerrarIvMas()">✕</button></div>${cuerpo}</div>`;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && IV.mas) cerrarIvMas(); });
async function enviarPedido() {
  const items = carrito(); if (!items.length) return;
  if (!confirm(`¿Enviar el pedido de ${items.length} artículos a Navicam?`)) return;
  V.enviando = true; pintarCarrito();
  try {
    const d = await api('pedido', { items, obs: leerLocal('obs', '') }, 60000);
    grabarCarrito([]); guardarLocal('obs', ''); V.enviando = false;
    try { aplicarExtras(await api('extras', {}, 60000)); } catch (e) {}
    V.hoja = null; document.body.style.overflow = ''; V.tab = 'pedidos'; pintar(); aviso(`Pedido ${String(d.num).padStart(4, '0')} enviado. ¡Gracias!`, 'ok');
  } catch (e) { V.enviando = false; pintarCarrito(); aviso('No se pudo enviar: ' + e.message, 'err'); }
}
const EST = { nuevo: ['Recibido', 't-amber'], preparacion: ['En preparación', 't-blue'], listo: ['Listo', 't-green'], rechazado: ['Rechazado', 't-red'] };
function detallePedidoCli(p) {
  return `${p.cargadoPor ? `<div style="font-size:12px;margin-top:2px"><span class="tag t-violet">Lo cargó ${esc(p.cargadoPor)} (Navicam)</span></div>` : ''}${p.obs ? `<div class="muted" style="font-size:12px">Obs.: ${esc(p.obs)}</div>` : ''}
      ${esMovil() ? `<div style="margin-top:6px">${(p.items || []).map(l => `<div class="lp-ped-l"><div class="fila" style="justify-content:space-between;gap:8px"><b class="num" style="color:var(--amber)">${esc(l.cod)}</b><span class="num">${fmt(l.cant, 0)} × ${plata(l.cliente)}</span></div>
        <div>${l.desc || l.lista ? esc(l.desc) : '<span class="rojo-txt">No encontrado</span>'}</div></div>`).join('')}</div>` : `<div class="tabla-scroll" style="margin-top:6px"><table class="t"><tr><th>Código</th><th>Descripción</th><th class="der">Cant.</th><th class="der">Lista</th><th class="der">Tu precio</th></tr>${(p.items || []).map(l => `<tr><td class="num">${esc(l.cod)}</td><td>${l.desc || l.lista ? esc(l.desc) : '<span class="rojo-txt">No encontrado</span>'}</td><td class="der">${fmt(l.cant, 0)}</td><td class="der num">${plata(l.lista)}</td><td class="der num">${plata(l.cliente)}</td></tr>`).join('')}</table></div>`}
      <div class="fila" style="justify-content:flex-end;margin-top:6px;font-size:13px"><span class="muted">Lista ${plata(p.totalLista)} ·</span> <b>Tu precio ${plata(p.totalCliente)} + IVA</b></div>
      ${p.respuesta ? `<div style="margin-top:6px;padding:6px 10px;border-left:3px solid var(--green);background:var(--panel2);font-size:13px"><b>Navicam:</b> ${esc(p.respuesta)}</div>` : ''}`;
}
const numPedCli = p => String(p.num || '').padStart(4, '0');
// en curso: abiertos con el detalle; cerrados (listos o rechazados): un renglón que se abre con un clic
async function pintarPedidos() {
  const el = document.getElementById('pedidos'); if (!el) return;
  const ps = C.ex.misPedidos || [];
  const abiertos = ps.filter(p => !['listo', 'rechazado'].includes(p.estado)), cerrados = ps.filter(p => ['listo', 'rechazado'].includes(p.estado));
  el.innerHTML = `<div class="fila" style="justify-content:space-between;margin-bottom:8px"><b style="font-size:17px">Mis pedidos</b><span class="fila" style="gap:6px"><button class="btn chico" onclick="refrescarPedidos()">↻ Actualizar</button><button class="btn chico" onclick="V.tab='lista';pintar()">← Volver a la lista</button></span></div>` +
    (!ps.length ? '<div class="vacio">Todavía no enviaste pedidos.</div>' :
      (abiertos.length ? `<div class="muted" style="margin:4px 0 6px;font-size:13px">En curso</div>` + abiertos.map(p => { const e = EST[p.estado] || EST.nuevo; return `<div class="panel" style="margin-bottom:8px">
      <div class="fila" style="justify-content:space-between"><b>Pedido ${numPedCli(p)} · ${esc(p.fecha)}</b><span class="tag ${e[1]}">${e[0]}</span></div>${detallePedidoCli(p)}</div>`; }).join('') : '')
      + (cerrados.length ? `<div class="muted" style="margin:14px 0 6px;font-size:13px">Pedidos cerrados (${cerrados.length}) · tocá uno para verlo</div>` + cerrados.map(p => { const e = EST[p.estado] || EST.nuevo; return `<details class="panel ped-cerrado" style="margin-bottom:6px;padding:0">
      <summary class="fila" style="justify-content:space-between;gap:8px;padding:10px 14px;cursor:pointer;list-style:none"><span><b>Pedido ${numPedCli(p)}</b> <span class="muted">· ${esc(p.fecha)} · ${(p.items || []).length} artículo${(p.items || []).length === 1 ? '' : 's'}</span></span>
        <span class="fila" style="gap:8px"><span class="num" style="font-size:13px">${plata(p.totalCliente)} + IVA</span><span class="tag ${e[1]}">${e[0]}</span><span class="muted ped-flecha">▸</span></span></summary>
      <div style="padding:0 14px 12px">${detallePedidoCli(p)}</div></details>`; }).join('') : ''));
}
async function refrescarPedidos() { try { aplicarExtras(await api('extras', {}, 60000)); pintarPedidos(); aviso('Actualizado', 'ok'); } catch (e) { aviso(e.message, 'err'); } }
window.addEventListener('hashchange', () => location.reload());
arrancar();
