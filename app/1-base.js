'use strict';
// ============ Almacenamiento local (IndexedDB) ============
const DB_NOMBRE = 'navicam_app';
let _db = null;
function abrirDB() {
  return new Promise((ok, mal) => {
    const rq = indexedDB.open(DB_NOMBRE, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onsuccess = () => { _db = rq.result; ok(); };
    rq.onerror = () => mal(rq.error);
  });
}
function dbLeerTodo() {
  return new Promise((ok, mal) => {
    const out = {};
    const tx = _db.transaction('kv', 'readonly');
    const cur = tx.objectStore('kv').openCursor();
    cur.onsuccess = () => { const c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } else ok(out); };
    cur.onerror = () => mal(cur.error);
  });
}
function dbGuardar(clave, valor) {
  return new Promise((ok, mal) => {
    const tx = _db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(valor, clave);
    tx.oncomplete = ok; tx.onerror = () => mal(tx.error);
  });
}
function dbBorrarTodo() {
  return new Promise((ok, mal) => {
    const tx = _db.transaction('kv', 'readwrite');
    tx.objectStore('kv').clear();
    tx.oncomplete = ok; tx.onerror = () => mal(tx.error);
  });
}

// ============ Estado ============
const CLAVES = ['dolar', 'stock', 'precios', 'sobre', 'cajones', 'notas', 'ubicCambios', 'reposicionado', 'pedidoNegocio', 'promos',
  'clientes', 'presupuestos', 'motivos', 'registro', 'ajustes', 'contador', 'borrador', 'archivos', 'agenda', 'avisados', 'versionDatos', 'nexpro', 'reemplazos', 'metas', 'propios', 'pedidos', 'sugerencias', 'nombres', 'equivNx', 'portales', 'pedidosCli', 'sugCli', 'ocs', 'ocAvisos', 'pediv', 'cliBase', 'pdAvisos', 'pdAvisados', 'pdVistos', 'pdNotif', 'vperd', 'ocPrimero', 'reservas', 'ocinf'];
const S = {
  dolar: 1520, stock: [], precios: {}, sobre: [], cajones: [], notas: {}, ubicCambios: {}, reposicionado: {}, pedidoNegocio: {}, promos: {},
  clientes: [], presupuestos: [], motivos: [], registro: [], ajustes: {}, contador: 0, borrador: null, archivos: {}, agenda: [], avisados: {}, versionDatos: 1, nexpro: {}, reemplazos: {}, metas: {}, propios: {}, pedidos: [], sugerencias: [], nombres: {}, equivNx: {}, portales: [], pedidosCli: [], sugCli: [], ocs: [], ocAvisos: [], pediv: [], cliBase: [], pdAvisos: [], pdAvisados: {}, pdVistos: {}, pdNotif: {}, vperd: [], ocPrimero: [], reservas: [], ocinf: []
};
const MOTIVOS_BASE = ['Precio', 'Plazo de entrega', 'Sin stock', 'Lo compró en otro lado', 'Otro'];
const CATEGORIAS = [
  { id: 'generales', corto: 'General', largo: 'Clientes generales' },
  { id: 'mayoristas', corto: 'Mayorista', largo: 'Repuesteros mayoristas' },
  { id: 'especiales', corto: 'Especial', largo: 'Clientes especiales' },
  { id: 'transporte', corto: 'Transporte', largo: 'Transporte y logística' }
];
const AJUSTES_BASE = {
  empresa: 'Navicam · Repuestos Rosario',
  datosEmpresa: '[Dirección · teléfono · e-mail]',
  pie: 'Precios en pesos + IVA. Se mantienen hasta la fecha de validez indicada.\n[Forma de pago y condiciones de entrega]',
  validez: 7
};
let stockIdx = new Map();   // código → fila de stock
let sobreIdx = new Map();   // código → [items sobre stock]

function guardar(...claves) {
  claves.forEach(k => dbGuardar(k, S[k]).catch(e => aviso('No se pudo guardar (' + k + '): ' + e.message, 'err')));
  if (claves.includes('stock')) indexarStock();
  if (claves.includes('sobre')) indexarSobre();
}
function indexarStock() { stockIdx = new Map(); S.stock.forEach(r => stockIdx.set(r[0], r)); }
function indexarSobre() {
  sobreIdx = new Map();
  S.sobre.forEach(x => { if (!sobreIdx.has(x.cod)) sobreIdx.set(x.cod, []); sobreIdx.get(x.cod).push(x); });
}

// ============ Utilidades ============
function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function r2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function fmt(n, dec = 2) { return Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
// Cantidades: enteras, salvo la mano de obra (código MO), que va en horas con fracción (1,5 · 0,25)
function esFraccionable(cod) { return limpiarCodigo(cod) === 'MO'; }
function leerCant(v, cod, min) {
  if (min === undefined) min = 1;
  let n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.'));
  if (!isFinite(n)) n = min || 1;
  n = esFraccionable(cod) ? Math.round(n * 100) / 100 : Math.round(n);
  return Math.max(esFraccionable(cod) && min > 0 ? 0.01 : min, n);
}
function fmtCant(n) { n = Number(n) || 0; return Number.isInteger(n) ? String(n) : fmt(n, 2).replace(/,?0+$/, ''); }
function pasoDe(cod) { return esFraccionable(cod) ? 0.5 : 1; }
function plata(n) { return '$ ' + fmt(n); }
function plata0(n) { return '$ ' + fmt(Math.round(n), 0); }
function masIva(n) { return plata(n) + ' <span class="iva">+ IVA</span>'; }
function masIva0(n) { return plata0(n) + ' <span class="iva">+ IVA</span>'; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function hoyISO() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function sumarDias(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + Number(n || 0)); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function fechaAR(iso) { if (!iso) return ''; const [a, m, d] = iso.slice(0, 10).split('-'); return d + '/' + m + '/' + a; }
function ahoraTxt() { return new Date().toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
function mesDe(iso) { return iso.slice(0, 7); }
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function nombreMes(ym) { const [a, m] = ym.split('-'); return MESES[Number(m) - 1].replace(/^./, c => c.toUpperCase()) + ' ' + a; }
function normalizar(v) { return String(v === undefined || v === null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase(); }
function limpiarCodigo(v) {
  if (v === undefined || v === null) return '';
  let s = String(v).trim().toUpperCase();
  if (/^\d+\.0+$/.test(s)) s = s.split('.')[0];
  return s;
}
function marcaDe(l) { const m = l.marca || 'IVECO'; return m === 'OTRO' ? (l.marcaTxt || 'OTRA MARCA') : m === 'PROPIO' ? (l.marcaTxt || '—') : m; }
function existeArticulo(cod) { return !!(S.precios[cod] || stockIdx.has(cod) || S.propios[cod]); }
function numPresu(p) { return p.num ? String(p.num).padStart(4, '0') : '(pend.)'; }

// El registro de cambios lo lleva el servidor (hoja Registro de la planilla)

// ============ Avisos y ventana ============
function aviso(texto, tipo) {
  const d = document.createElement('div');
  d.className = tipo || '';
  d.textContent = texto;
  document.getElementById('toast').appendChild(d);
  setTimeout(() => d.remove(), tipo === 'err' ? 7000 : 4000);
}
function abrirModal(html, ancha) {
  const c = document.getElementById('modalCaja');
  c.className = 'caja' + (ancha ? ' ancha' : '');
  c.innerHTML = html;
  document.getElementById('modal').classList.add('on');
  const f = c.querySelector('[autofocus]'); if (f) f.focus();
}
function cerrarModal() { document.getElementById('modal').classList.remove('on'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { cerrarModal(); cerrarSug(); } });

// ============ Navegación ============
let vista = 'inicio', vistaPrevia = '';
const VISTAS = {};
function ir(v, opciones) {
  if (vista === 'pedido' && v !== 'pedido' && typeof salirDelPedido === 'function' && !salirDelPedido()) return;
  if (vista !== v) vistaPrevia = vista;
  vista = v;
  document.querySelectorAll('.nav').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  document.getElementById('side').classList.remove('abierto');
  const fn = VISTAS[v];
  document.getElementById('main').innerHTML = '';
  if (fn) fn(opciones || {});
  window.scrollTo(0, 0);
  if (typeof pintarAvisoSug === 'function') pintarAvisoSug(); if (typeof pintarAvisoPedCli === 'function') pintarAvisoPedCli(); if (typeof pintarAvisoPd === 'function') pintarAvisoPd(); if (typeof pintarAvisoRv === 'function') pintarAvisoRv();
}
function pintar() {
  const fn = VISTAS[vista]; if (!fn) return;
  const sc = [...document.querySelectorAll('#main .lista-scroll')].map(e => e.scrollTop);   // conservar la posición de las listas
  fn({ repintar: true });
  document.querySelectorAll('#main .lista-scroll').forEach((e, i) => { if (sc[i]) e.scrollTop = sc[i]; });
  if (typeof pintarNumerito === 'function') pintarNumerito();
  if (typeof pintarAvisoSug === 'function') pintarAvisoSug(); if (typeof pintarAvisoPedCli === 'function') pintarAvisoPedCli(); if (typeof pintarAvisoPd === 'function') pintarAvisoPd(); if (typeof pintarAvisoRv === 'function') pintarAvisoRv();
  pintarUsuario();
}
function menuMovil() { document.getElementById('side').classList.toggle('abierto'); }
function main(html) { document.getElementById('main').innerHTML = html; }

// ============ Dólar ============
function pintarDolar() {
  document.getElementById('dolarTxt').textContent = '$ ' + fmt(S.dolar, S.dolar % 1 ? 2 : 0);
  document.getElementById('dolarMovil').textContent = 'USD $ ' + fmt(S.dolar, 0);
}
function editarDolar() {
  abrirModal(`<h3 style="margin-top:0">Cotización del dólar</h3>
    <p class="muted">Se usa para todos los precios nuevos. Los presupuestos ya guardados conservan el dólar con el que se hicieron.</p>
    <div class="fila"><input class="in" id="dolarNuevo" type="number" step="0.01" style="max-width:200px" value="${S.dolar}" autofocus
      onkeydown="if(event.key==='Enter')guardarDolar()"><button class="btn pri" onclick="guardarDolar()">Guardar</button><button class="btn" onclick="cerrarModal()">Cancelar</button></div>`);
}
async function guardarDolar() {
  const v = parseFloat(String(document.getElementById('dolarNuevo').value).replace(',', '.'));
  if (!(v > 0)) { aviso('Poné un valor válido', 'err'); return; }
  cerrarModal();
  if (v === S.dolar) return;
  const anterior = S.dolar; S.dolar = v; pintarDolar(); pintar();
  const t = avisoFijo('Guardando dólar…');
  let ok = false;
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ dolar: v }) }, 20000);
    const d = await r.json(); ok = !!d.ok;
  } catch (e) {}
  for (let i = 0; !ok && i < 3; i++) { try { const d = await apiGet({ accion: 'dolar' }); ok = Number(d.dolar) === v; } catch (e) {} if (!ok) await esperar(2000); }
  t.remove();
  if (ok) { guardar('dolar'); aviso('Dólar actualizado en todos los dispositivos: $ ' + fmt(v), 'ok'); }
  else { S.dolar = anterior; pintarDolar(); pintar(); aviso('❌ No se pudo guardar el dólar (sin conexión con Google).', 'err'); }
}

// ============ Artículos y precios ============
function infoArticulo(cod) {
  const p = S.precios[cod];
  const st = stockIdx.get(cod);
  const sob = sobreIdx.get(cod) || [];
  // Artículo propio (no es de Iveco): lo cargaron ellos, con precio en pesos
  const pr = !p && !st ? S.propios[cod] : null;
  const desc = st ? descuentoPedidos(cod) : 0;
  if (pr) return { cod, desc: pr.desc || '', usd: 0, D: '', enLista: false, propio: true, precioArs: Number(pr.precio) || 0, tipo: pr.tipo || '',
    stock: pr.stock === null || pr.stock === undefined || pr.stock === '' ? null : pr.stock, ubic: pr.ubic || '-',
    sobre: sob.reduce((a, x) => a + (x.cant || 0), 0), sobreDet: sob, repos: false, reposMes: '' };
  // Precio: lista Iveco (o NEXPRO); si no está o es alternativo (termina en A), el del sistema de gestión (guardado en USD)
  const usdLista = precioListaIveco(cod);
  const usdSist = !usdLista && st && Number(st[4]) > 0 ? Number(st[4]) : 0;
  const alt = esAlternativo(cod);
  return {
    cod,
    desc: (S.nombres[cod] && S.nombres[cod].desc) || (st && st[1]) || (p && p[1]) || '',
    descSistema: (st && st[1]) || (p && p[1]) || '', descEditada: !!(S.nombres[cod] && S.nombres[cod].desc),
    usd: usdLista || usdSist || (!alt && p ? Number(p[0]) || 0 : 0),
    D: p && !alt && !usdSist ? String(p[2] || '').trim() : (usdLista && !p ? (nexproDeCodigo(cod) || [])[3] || '' : ''),
    precioSistema: !!usdSist,
    enLista: !!p && !alt,
    stock: st ? (desc ? Math.round(((parseFloat(String(st[2]).replace(',', '.')) || 0) - desc) * 100) / 100 : st[2]) : null, stockDesc: desc,
    ubic: st ? (S.ubicCambios[cod] || st[3]) : (S.ubicCambios[cod] || null),   // sin stock: la que se puso en la app
    sobre: sob.reduce((a, x) => a + (x.cant || 0), 0),
    sobreDet: sob,
    repos: S.reposicionado[cod] !== undefined,
    reposMes: S.reposicionado[cod] || ''
  };
}
// Descuento provisorio: lo que se sacó para pedidos armados desde la última importación del stock (al importar un Excel nuevo, manda el Excel)
let _revPedidos = 0, _claveDesc = '', _desc = new Map();
function marcarPedidos() { _revPedidos++; }
function descuentoPedidos(cod) {
  const clave = S.metas.stock + '|' + _revPedidos;
  if (clave !== _claveDesc) {
    _claveDesc = clave; _desc = new Map();
    (S.pedidos || []).forEach(p => (p.items || []).forEach(l => (l.sacado || []).forEach(x => {
      if (x.stockV === S.metas.stock) _desc.set(l.cod, (_desc.get(l.cod) || 0) + (Number(x.cant) || 0));
    })));
    // renglones de Pedidos a Iveco marcados "Entregado" desde la última importación del stock
    (S.pediv || []).forEach(l => { if (l.entr && l.cod && Number(l.entrSv) === Number(S.metas.stock)) _desc.set(l.cod, (_desc.get(l.cod) || 0) + (Number(l.cant) || 0)); });
    // facturas de órdenes de compra registradas desde la última importación del stock
    (S.ocs || []).forEach(o => { if (!o.anulada) (o.items || []).forEach(it => (it.fac || []).forEach(f => {
      if (f.sv && f.sv === S.metas.stock) { const d = f.d === undefined || f.d === null ? Number(f.c) || 0 : Number(f.d) || 0; if (d > 0) _desc.set(it.cod, (_desc.get(it.cod) || 0) + d); }
    })); });
  }
  return _desc.get(cod) || 0;
}
function buscarArticulos(q, max = 12) {
  q = normalizar(q);
  if (q.length < 2) return [];
  const qU = q.toUpperCase();
  const out = []; const vistos = new Set();
  const agregar = c => { if (!vistos.has(c)) { vistos.add(c); out.push(c); } };
  if (S.precios[qU] || stockIdx.has(qU) || S.propios[qU]) agregar(qU);
  // artículos propios (son pocos: se buscan primero por código y por descripción)
  const palabrasP = q.split(/\s+/).filter(Boolean);
  for (const c in S.propios) { if (out.length >= max) break; const t = normalizar(c + ' ' + (S.propios[c].desc || '')); if (c.startsWith(qU) || palabrasP.every(x => t.includes(x))) agregar(c); }
  // prefijo de código
  for (const r of S.stock) { if (out.length >= max) break; if (r[0].startsWith(qU)) agregar(r[0]); }
  if (out.length < max) for (const c in S.precios) { if (out.length >= max) break; if (c.startsWith(qU)) agregar(c); }
  // descripción (todas las palabras)
  const palabras = q.split(/\s+/).filter(Boolean);
  if (out.length < max) for (const r of S.stock) {
    if (out.length >= max) break;
    const d = normalizar(r[1]); if (palabras.every(p => d.includes(p))) agregar(r[0]);
  }
  if (out.length < max) for (const c in S.precios) {
    if (out.length >= max) break;
    const d = normalizar(S.precios[c][1]); if (palabras.every(p => d.includes(p))) agregar(c);
  }
  return out;
}

// ============ Clientes y descuentos ============
function catCorto(id) { const c = CATEGORIAS.find(x => x.id === id); return c ? c.corto : id; }
function cliente(id) { return S.clientes.find(c => c.id === id); }
// "30" → [30]; "25/27" → [25,27]; "" → [] (sin descuento); "+11" → sin interpretar
function opcionesDesc(txt) {
  const s = String(txt || '').trim();
  if (!s || s === '-' || s === '—') return { valores: [], raro: false };
  if (/^\+/.test(s)) return { valores: [], raro: true };
  const m = s.match(/\d+(?:[.,]\d+)?/g);
  if (!m) return { valores: [], raro: true };
  return { valores: m.map(x => Number(x.replace(',', '.'))), raro: false };
}
function descCliente(cli, D) {
  if (!cli || !/^[5-9]$/.test(D)) return { pct: 0, alternativas: [], raro: false, txt: '' };
  const txt = (cli.desc || {})[D] || '';
  const o = opcionesDesc(txt);
  return { pct: o.valores[0] || 0, alternativas: o.valores, raro: o.raro, txt };
}
function textoDesc(txt) { const s = String(txt || '').trim(); return s ? (/^\d+(?:[.,]\d+)?$/.test(s) ? s + '%' : s) : '—'; }
function chipsEscala(cli) {
  if (!cli) return '';
  return ['5', '6', '7', '8', '9'].map(d => `<span class="chip">D${d} <b>${esc(textoDesc((cli.desc || {})[d]))}</b></span>`).join(' ');
}
function convertirClientePortal(c) {
  const d = v => { const s = String(v || '').trim(); if (!s || s === '-') return ''; return s.replace(/%/g, '').replace(/\s*\/\s*/g, '/').trim(); };
  return {
    id: 'c' + c.id, nombre: String(c.name || '').trim(), categoria: c.category || 'generales',
    cuit: c.cuit || '', localidad: c.address || '', contacto: c.contact || '', cumple: c.birthday || '', whatsapp: c.phone || '',
    notas: c.notes || '', pago: '', desc: { 5: d(c.d5), 6: d(c.d6), 7: d(c.d7), 8: d(c.d8), 9: d(c.d9) }
  };
}

// ============ Cálculo de líneas ============
function calcularLinea(l, dolar) {
  l.listaArs = l.listaManual ? r2(l.listaManual) : r2(l.usd * dolar);
  l.unit = r2(l.listaArs * (1 - (Number(l.descPct) || 0) / 100));
  l.sub = r2(l.unit * (Number(l.cant) || 0));
  return l;
}
function totales(items, campoCant) {
  let sub = 0, lista = 0;
  items.forEach(l => {
    const q = campoCant ? (Number(l[campoCant]) || 0) : (Number(l.cant) || 0);
    sub += r2(l.unit * q); lista += r2(l.listaArs * q);
  });
  sub = r2(sub);
  return { sub, lista: r2(lista), ahorro: r2(lista - sub) };
}
// Montos de un presupuesto: siempre sin IVA
function montoPresu(p) { return totales(p.items).sub; }
function montoVendido(p) { return p.estado === 'cerrado' ? totales(p.items, 'vendido').sub : 0; }
function estadoPresu(p) {
  if (p.estado === 'cerrado') {
    const vend = p.items.filter(l => (l.vendido || 0) > 0);
    const completos = p.items.every(l => (l.vendido || 0) >= l.cant);
    if (!vend.length) return 'novendido';
    return completos ? 'vendido' : 'parcial';
  }
  const h = hoyISO();
  return h > p.hasta ? 'vencido' : h === p.hasta ? 'vencehoy' : 'abierto';
}
const ESTADO_TXT = { abierto: 'Vigente', vencehoy: 'Vence hoy', vencido: 'Vencido', vendido: 'Vendido', parcial: 'Vendido parcial', novendido: 'No vendido' };
function chipEstado(p) {
  const e = estadoPresu(p);
  let t = ESTADO_TXT[e];
  if (e === 'novendido') { const m = motivosDe(p)[0]; if (m) t += ' · ' + m.toLowerCase(); }
  return `<span class="estado e-${e}">${esc(t)}</span>`;
}
function motivosDe(p) { return [...new Set(p.items.filter(l => (l.vendido || 0) < l.cant && l.motivo).map(l => l.motivo))]; }

// ============ Buscador de clientes (reemplaza los desplegables): escribís y aparecen las opciones ============
// Busca por cualquier parte del nombre (ej. "gabri" encuentra "CRISTIAN GABRIELLI"). El id elegido queda en <input hidden id=...>.
const _combo = {};
function comboCliente(id, actual, alElegir, opts) {
  opts = opts || {};
  const c = actual ? cliente(actual) : null;
  return `<div class="combo">
    <input type="hidden" id="${id}" value="${esc(actual || '')}" data-fn="${esc(alElegir || '')}">
    <input class="in" id="${id}_q" autocomplete="off" spellcheck="false" placeholder="${esc(opts.placeholder || 'Escribí el nombre del cliente…')}" value="${esc(c ? c.nombre : '')}"
      onfocus="this.select();comboAbrir('${id}',true)" oninput="comboAbrir('${id}')" onkeydown="comboTecla(event,'${id}')" onblur="setTimeout(()=>comboCerrar('${id}'),180)">
    <div class="combo-lista" id="${id}_l"></div></div>`;
  // alElegir: nombre de función global que recibe el id elegido (opcional)
}
function comboAbrir(id, alEnfocar) {
  const q = document.getElementById(id + '_q'), l = document.getElementById(id + '_l'); if (!q || !l) return;
  const actual = cliente(document.getElementById(id).value);
  const txt = alEnfocar && actual && q.value === actual.nombre ? '' : q.value;   // al entrar, muestra todos
  const pal = normalizar(txt).split(/\s+/).filter(Boolean);
  const res = [...S.clientes].filter(c => { const t = normalizar(c.nombre + ' ' + (c.localidad || '')); return pal.every(p => t.includes(p)); })
    .sort((a, b) => { const qa = pal.length && normalizar(a.nombre).startsWith(pal[0]) ? 0 : 1, qb = pal.length && normalizar(b.nombre).startsWith(pal[0]) ? 0 : 1; return qa - qb || a.nombre.localeCompare(b.nombre); });
  const st = _combo[id] = { res, sel: 0 };
  l.innerHTML = res.length ? res.slice(0, 80).map((c, i) => `<div class="combo-op${i === st.sel ? ' act' : ''}" onmousedown="event.preventDefault();comboElegir('${id}',${i})">${esc(c.nombre)}<small>${esc(catCorto(c.categoria))}${c.localidad ? ' · ' + esc(c.localidad) : ''}</small></div>`).join('')
    : '<div class="combo-op muted">No hay clientes con ese nombre</div>';
  l.style.display = 'block';
}
function comboPintarSel(id) {
  const l = document.getElementById(id + '_l'); if (!l) return;
  l.querySelectorAll('.combo-op').forEach((e, i) => e.classList.toggle('act', i === _combo[id].sel));
  const a = l.querySelector('.act'); if (a) a.scrollIntoView({ block: 'nearest' });
}
function comboTecla(ev, id) {
  const st = _combo[id]; if (!st) return;
  if (ev.key === 'ArrowDown') { ev.preventDefault(); st.sel = Math.min(st.sel + 1, Math.min(st.res.length, 80) - 1); comboPintarSel(id); }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); st.sel = Math.max(st.sel - 1, 0); comboPintarSel(id); }
  else if (ev.key === 'Enter') { ev.preventDefault(); if (st.res.length) comboElegir(id, st.sel); }
  else if (ev.key === 'Escape') { ev.stopPropagation(); document.getElementById(id + '_q').blur(); }
}
function comboElegir(id, i) {
  const c = (_combo[id] || {}).res[i]; if (!c) return;
  const h = document.getElementById(id), q = document.getElementById(id + '_q');
  h.value = c.id; q.value = c.nombre; comboCerrar(id, true); q.blur();
  const fn = h.dataset.fn; if (fn && typeof window[fn] === 'function') window[fn](c.id);
}
function comboCerrar(id, elegido) {
  const l = document.getElementById(id + '_l'); if (l) l.style.display = 'none';
  if (elegido) return;
  const h = document.getElementById(id), q = document.getElementById(id + '_q'); if (!h || !q) return;
  if (!q.value.trim() && h.value) { h.value = ''; const fn = h.dataset.fn; if (fn && typeof window[fn] === 'function') window[fn](''); return; }   // borró el nombre: sin cliente
  const c = cliente(h.value); q.value = c ? c.nombre : '';   // si no eligió, vuelve a mostrar el que estaba
}

// ============ Quién usa este equipo (presupuestador): se elige una vez y queda en cada presupuesto que hace ============
function usuarioActual() { try { return localStorage.getItem('navicam_usuario') || ''; } catch (e) { return _usuarioMem || ''; } }
let _usuarioMem = '';
function nombresConocidos() {
  const n = new Set();
  (S.presupuestos || []).forEach(p => p.vendedor && n.add(p.vendedor));
  return [...n].sort((a, b) => a.localeCompare(b));
}
function pintarUsuario() {
  const el = document.getElementById('usuarioTxt'); if (!el) return;
  const u = usuarioActual(); el.textContent = u ? '👤 ' + u : '👤 ¿Quién sos?'; el.classList.toggle('falta', !u);
}
let _trasUsuario = null;
function elegirUsuario(despues) {
  _trasUsuario = despues || null;
  const u = usuarioActual(); const otros = nombresConocidos();
  abrirModal(`<h3 style="margin-top:0">¿Quién usa este equipo?</h3>
    <p class="muted" style="margin-top:0">Queda guardado en los presupuestos que hagas, para ver las métricas de cada uno y del grupo. Alcanza con el nombre.</p>
    ${otros.length ? `<div class="fila" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">${otros.map(n => `<button class="btn chico ${n === u ? 'pri' : ''}" onclick="guardarUsuario('${esc(n).replace(/'/g, "\\'")}')">${esc(n)}</button>`).join('')}</div>` : ''}
    <input class="in" id="usuIn" placeholder="Tu nombre" value="${esc(u)}" onkeydown="if(event.key==='Enter')guardarUsuario(this.value)">
    <div class="fila" style="justify-content:flex-end;margin-top:10px;gap:6px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="guardarUsuario(document.getElementById('usuIn').value)">Guardar</button></div>`);
  setTimeout(() => { const i = document.getElementById('usuIn'); if (i) { i.focus(); i.select(); } }, 50);
}
function guardarUsuario(v) {
  const n = String(v || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (n.length < 2) { aviso('Escribí tu nombre', 'err'); return; }
  try { localStorage.setItem('navicam_usuario', n); } catch (e) { _usuarioMem = n; }
  cerrarModal(); pintarUsuario(); aviso('Listo: este equipo es de ' + n, 'ok');
  const f = _trasUsuario; _trasUsuario = null; if (f) f();
}

// ============ Reemplazos: un código puede tener varios (se guardan "A, B") y se siguen las cadenas (A→B→C) ============
function reemplazosDe(cod) { return String(S.reemplazos[cod] || '').split(/\s*[,;]\s*/).map(limpiarCodigo).filter(c => c.length >= 2 && c !== cod); }
// Códigos finales siguiendo la cadena (los que ya no tienen otro reemplazo), con el camino recorrido
function reemplazosFinales(cod) {
  const out = []; const visto = new Set([cod]);
  const seguir = (c, camino) => {
    const l = reemplazosDe(c).filter(x => !visto.has(x));
    if (!l.length) { if (camino.length) out.push({ cod: c, camino }); return; }
    l.forEach(x => { visto.add(x); seguir(x, camino.concat([x])); });
  };
  seguir(cod, []); return out;
}
function viaTxt(f) { return f.camino.length > 1 ? ' (vía ' + f.camino.slice(0, -1).join(' → ') + ')' : ''; }
function textoReemplazos(cod) { return reemplazosFinales(cod).map(f => f.cod + viaTxt(f)).join(', '); }
function reemplazadoPor(cod) { return Object.keys(S.reemplazos).filter(k => reemplazosDe(k).includes(cod)); }
async function guardarListaReemplazos(viejo, lista, detalle) {
  if (!lista.length) {
    if (!await docBorrar('reemplazos', viejo, { tipo: 'Reemplazo', detalle })) return false;
    delete S.reemplazos[viejo];
  } else {
    const txt = lista.join(', ');
    if (!await docGuardar('reemplazos', { id: viejo, nuevo: txt }, { tipo: 'Reemplazo', detalle })) return false;
    S.reemplazos[viejo] = txt;
  }
  guardar('reemplazos'); return true;
}
async function sumarReemplazo(viejo, nuevo) {
  const l = reemplazosDe(viejo); if (l.includes(nuevo)) return true;
  return guardarListaReemplazos(viejo, l.concat([nuevo]), `${viejo} → ${nuevo}${l.length ? ' (además de ' + l.join(', ') + ')' : ''}`);
}
async function sacarReemplazo(viejo, nuevo) {
  return guardarListaReemplazos(viejo, reemplazosDe(viejo).filter(x => x !== nuevo), `Borrado ${viejo} → ${nuevo}`);
}

// ============ Equivalencias NEXPRO (segunda marca de Iveco): tabla editable en la app ============
// S.equivNx[codIveco] = "NX1, NX2". Si todavía no se migró (tabla vacía), se usa la hoja NEXPRO de la lista.
let _nxInfo = null, _nxInfoVer = null;
// En algunas listas de Iveco la hoja NEXPRO trae el precio y el código de descuento con los títulos cruzados:
// si el "precio" es un código de descuento (5 a 9) y el "código" es un precio, se dan vuelta.
function nexproPrecioYD(usd, D) {
  const u = Number(usd), dn = parseFloat(String(D).replace(',', '.'));
  if (/^[5-9]$/.test(String(usd).trim()) && u >= 5 && u <= 9 && dn > 0 && !/^[5-9]$/.test(String(D).trim())) return [dn, String(u)];
  return [u || 0, D];
}
// arregla en el lugar los datos NEXPRO ya guardados en el equipo (una vez por carga)
let _nxArreglado = null;
function arreglarNexpro() { if (_nxArreglado === S.nexpro) return; Object.values(S.nexpro || {}).forEach(l => (l || []).forEach(x => { const [u, D] = nexproPrecioYD(x[2], x[3]); x[2] = u; x[3] = D; })); _nxArreglado = S.nexpro; }
function infoNexproLista(nc) {   // [código, descripción, USD, D, aplicación] según la hoja NEXPRO de la lista
  if (_nxInfoVer !== S.nexpro) { arreglarNexpro(); _nxInfo = new Map(); Object.values(S.nexpro || {}).forEach(l => (l || []).forEach(x => { const c = limpiarCodigo(x[0]); if (!_nxInfo.has(c)) _nxInfo.set(c, x); })); _nxInfoVer = S.nexpro; }
  return _nxInfo.get(nc) || null;
}
function nexproDe(cod) {
  if (!Object.keys(S.equivNx || {}).length) return (S.nexpro[cod] || []).map(x => limpiarCodigo(x[0]));
  return String(S.equivNx[cod] || '').split(/\s*[,;]\s*/).map(limpiarCodigo).filter(c => c.length >= 2 && c !== cod);
}
// Lista con el formato de la hoja NEXPRO (para el cotizador): [código, descripción, USD, D, aplicación]
function nexproFilas(cod) {
  return nexproDe(cod).map(nc => { const x = infoNexproLista(nc); if (x) return x; const a = infoArticulo(nc); return [nc, a.desc || '', a.usd || 0, a.D || '-', '']; });
}
function ivecoDeNexpro(nc) {
  if (!Object.keys(S.equivNx || {}).length) return Object.keys(S.nexpro || {}).filter(g => (S.nexpro[g] || []).some(x => limpiarCodigo(x[0]) === nc));
  return Object.keys(S.equivNx).filter(g => nexproDe(g).includes(nc));
}
async function guardarEquivNx(cod, lista, detalle) {
  if (!lista.length) {
    if (!await docBorrar('equivnx', cod, { tipo: 'Equivalencia NEXPRO', detalle })) return false;
    delete S.equivNx[cod];
  } else {
    const txt = lista.join(', ');
    if (!await docGuardar('equivnx', { id: cod, nexpro: txt, fecha: fechaAR(hoyISO()) }, { tipo: 'Equivalencia NEXPRO', detalle })) return false;
    S.equivNx[cod] = txt;
  }
  guardar('equivNx'); return true;
}
async function sumarEquivNx(cod, nc) { const l = nexproDe(cod); if (l.includes(nc)) return true; return guardarEquivNx(cod, l.concat([nc]), `${cod} → NEXPRO ${nc}`); }
async function sacarEquivNx(cod, nc) { return guardarEquivNx(cod, nexproDe(cod).filter(x => x !== nc), `Sacado NEXPRO ${nc} de ${cod}`); }
