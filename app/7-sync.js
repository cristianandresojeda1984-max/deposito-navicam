// ============ Conexión con la planilla de Google (servidor compartido) ============
// Todo lo compartido vive en la planilla "Navicam App Datos". Este dispositivo guarda una copia para abrir rápido y sin señal.
const URL_API_PROD = 'https://script.google.com/macros/s/AKfycbwY3sVIFHj0Nbymj8P66lrOXABlW_Knh6xIFuY-mU539xOPD8VVk-NPNpR87scLpiTJBg/exec';
const URL_API = (() => { try { const u = new URLSearchParams(location.search).get('api'); if (u && /^http:\/\/localhost(:\d+)?\//.test(u)) return u; } catch (e) {} return URL_API_PROD; })();
const TABLAS_DOCS = ['clientes', 'presupuestos', 'agenda', 'notas', 'reemplazos', 'motivos', 'ajustes', 'articulos', 'pedidos', 'sugerencias', 'nombres', 'equivnx', 'portales', 'pedidoscli', 'sugcli', 'ocs', 'pediv', 'vperd', 'reservas', 'ocinf'];

// Clave del equipo: se guarda en este equipo y va en cada pedido al servidor (en el cuerpo, nunca en la dirección)
function claveEquipo() { try { return localStorage.getItem('navicam_clave') || ''; } catch (e) { return _claveMem; } }
let _claveMem = '';
function fetchConLimite(url, opciones, ms) {
  if (url === URL_API && opciones && opciones.method === 'POST' && typeof opciones.body === 'string') {
    try { const b = JSON.parse(opciones.body); if (!b.k && b.accion !== 'portal') { b.k = claveEquipo(); opciones = Object.assign({}, opciones, { body: JSON.stringify(b) }); } } catch (e) {}
  }
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms || 15000);
  return fetch(url, Object.assign({}, opciones, { signal: ac.signal })).finally(() => clearTimeout(t));
}
async function apiGet(params, ms) {
  // las lecturas van por POST para que la clave viaje en el cuerpo
  const p = {}; Object.entries(params).forEach(([k, v]) => { p[k] = String(v); });
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'get', p }) }, ms || 20000);
  const d = await r.json();
  if (d && d.error === 'clave') { pedirClave(); throw new Error('Falta la clave del equipo'); }
  return d;
}
const esperar = ms => new Promise(res => setTimeout(res, ms));
function nombreDispositivo() { return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Celular' : 'PC'; }

// Envía una operación. Si la respuesta de Google no llega, confirma consultando el registro (como en la app anterior).
async function enviarOp(op, ms) {
  op.id = op.id || 'op' + Date.now() + Math.random().toString(36).slice(2, 8);   // al reintentar se usa el mismo id: el servidor no lo aplica dos veces
  op.dispositivo = nombreDispositivo() + (usuarioActual() ? ' · ' + usuarioActual() : '');
  const limite = ms || 30000;
  let terminado = false, envioFallidoEn = 0;
  const viaEnvio = (async () => {
    try {
      const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'sobre', op }) }, limite);
      return { tipo: 'envio', resp: await r.json() };
    } catch (e) { envioFallidoEn = Date.now(); return { tipo: 'fallo' }; }
  })();
  const viaConsulta = (async () => {
    await esperar(1500);
    const fin = Date.now() + limite + 10000;
    while (!terminado && Date.now() < fin) {
      if (envioFallidoEn && Date.now() - envioFallidoEn > 6000) break;
      try { const v = await apiGet({ accion: 'op', id: op.id }, 15000); if (v.aplicada) return { tipo: 'consulta', v }; } catch (e) {}
      await esperar(2000);
    }
    return { tipo: 'fallo' };
  })();
  const res = await Promise.race([
    viaEnvio.then(x => x.tipo === 'envio' ? x : viaConsulta),
    viaConsulta.then(x => x.tipo === 'consulta' ? x : viaEnvio)
  ]);
  terminado = true;
  let resp;
  if (res.tipo === 'envio') { resp = res.resp; if (!resp.ok) { if (resp.error === 'clave') { pedirClave(); throw new Error('Falta la clave del equipo: el cambio NO se guardó'); } throw new Error(resp.error || 'Error del servidor'); } }
  else if (res.tipo === 'consulta') resp = { ok: true, resultado: res.v.entrada.resultado || null, entrada: res.v.entrada, sobre: res.v.sobre };
  else { const e = new Error('No hay conexión con Google. El cambio NO se guardó.'); e.sinConexion = true; throw e; }
  aplicarRespuesta(resp);
  return resp;
}
function aplicarRespuesta(resp) {
  if (resp.sobre) aplicarSobre(resp.sobre);
  if (resp.entrada && !S.registro.some(r => r.id === resp.entrada.id)) { S.registro.unshift(resp.entrada); guardar('registro'); }
  if (resp.resultado && resp.resultado.ubicaciones) { S.ubicCambios = resp.resultado.ubicaciones; guardar('ubicCambios'); }
}
// Envoltorio con aviso: devuelve la respuesta o null si falló (y avisa)
let escribiendo = 0;   // mientras hay un guardado en camino no se baja nada, para no pisar lo recién cambiado
async function remoto(op, textoEspera, ms) {
  const t = textoEspera ? avisoFijo(textoEspera) : null;
  escribiendo++;
  try {
    if (colaLeer().length && colaEncolable(op)) { colaAgregar(op); setTimeout(colaSubir, 500); return { ok: true, encolado: true }; }   // hay cola: va detrás, para respetar el orden
    return await enviarOp(op, ms);
  }
  catch (e) {
    if (e.sinConexion && colaEncolable(op)) { colaAgregar(op); aviso('📴 Sin conexión con Google: el cambio quedó guardado en esta PC y se sube solo cuando vuelva.', ''); return { ok: true, encolado: true }; }
    aviso('❌ ' + e.message, 'err'); return null;
  }
  finally { escribiendo--; if (t) t.remove(); }
}
// ===== Cola de cambios sin subir (se guarda en la PC; se reintenta sola, en orden, con el mismo id) =====
const COLA_K = 'navicam_cola_cambios';
function colaLeer() { try { const v = JSON.parse(localStorage.getItem(COLA_K) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function colaGrabar(l) { try { localStorage.setItem(COLA_K, JSON.stringify(l)); } catch (e) { aviso('⚠ No se pudo guardar el cambio en la PC (memoria llena)', 'err'); } colaPintar(); }
// solo cambios de datos; no importaciones grandes, ni movimientos de stock que el servidor controla, ni altas que esperan un número del servidor
function colaEncolable(op) {
  if (!['guardarDocs', 'guardarDoc', 'borrarDoc'].includes(op.tipo)) return false;
  if (op.tipo === 'guardarDoc' && ['pedidos', 'presupuestos'].includes(op.tabla) && op.doc && !op.doc.num) return false;
  return JSON.stringify(op).length < 3000000;
}
function colaAgregar(op) { op.id = op.id || 'op' + Date.now() + Math.random().toString(36).slice(2, 8); op.encolado = Date.now(); const l = colaLeer(); if (!l.some(x => x.id === op.id)) l.push(op); colaGrabar(l); }
let _colaSubiendo = false;
async function colaSubir() {
  if (_colaSubiendo) return; const l0 = colaLeer(); if (!l0.length) return;
  _colaSubiendo = true; colaPintar(); let subidos = 0;
  try {
    while (colaLeer().length) {
      const op = colaLeer()[0];
      try { await enviarOp(Object.assign({}, op), 60000); subidos++; }
      catch (e) {
        if (e.sinConexion) break;   // sigue sin conexión: se vuelve a probar después
        aviso(`❌ Un cambio guardado en la PC no se pudo subir: ${e.message} (${(op.reg && op.reg.detalle) || op.tipo})`, 'err');
        const f = JSON.parse(localStorage.getItem(COLA_K + '_fallidos') || '[]'); f.push(Object.assign({ error: e.message }, op)); try { localStorage.setItem(COLA_K + '_fallidos', JSON.stringify(f.slice(-50))); } catch (x) {}
      }
      colaGrabar(colaLeer().filter(x => x.id !== op.id));
    }
  } finally { _colaSubiendo = false; colaPintar(); }
  if (subidos && !colaLeer().length) { aviso(`✔ Todo subido (${subidos} cambio${subidos === 1 ? '' : 's'} que estaba${subidos === 1 ? '' : 'n'} en la PC)`, 'ok'); setTimeout(() => sincronizar && sincronizar(true), 1500); }
}
function colaPintar() {
  const n = colaLeer().length; let c = document.getElementById('colaChip');
  if (!n) { if (c) c.remove(); return; }
  if (!c) { c = document.createElement('button'); c.id = 'colaChip'; c.className = 'btn'; c.onclick = verCola; c.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;border-color:var(--amber);color:var(--amber);font-weight:600'; document.body.appendChild(c); }
  c.textContent = (_colaSubiendo ? '⏳ Subiendo… ' : '📴 ') + `${n} cambio${n === 1 ? '' : 's'} sin subir`;
}
function verCola() {
  const l = colaLeer();
  abrirModal(`<h3 style="margin-top:0">📴 Cambios guardados en esta PC</h3>
    <p class="muted" style="font-size:13px;margin:-4px 0 8px">No se pudieron subir porque no había conexión con Google. Se suben solos, en orden, apenas vuelve la conexión (se prueba cada 20 segundos). No cierres la sesión del navegador ni borres los datos de la app.</p>
    <div style="max-height:50vh;overflow:auto">${l.length ? `<table class="t"><tr><th>Hora</th><th>Cambio</th></tr>${l.map(x => `<tr><td style="white-space:nowrap">${new Date(x.encolado || Date.now()).toLocaleString('es-AR').slice(0, 17)}</td><td style="font-size:12px">${esc((x.reg && x.reg.detalle) || (x.tipo + ' · ' + (x.tabla || '')))}</td></tr>`).join('')}</table>` : '<div class="vacio">No hay cambios pendientes.</div>'}</div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn pri" onclick="cerrarModal();colaSubir()">↻ Probar ahora</button></div>`);
}
setInterval(colaSubir, 20000);
window.addEventListener('online', () => setTimeout(colaSubir, 1500));
setTimeout(() => { colaPintar(); colaSubir(); }, 4000);
function avisoFijo(texto) { const d = document.createElement('div'); d.textContent = '⏳ ' + texto; document.getElementById('toast').appendChild(d); return d; }

// --- documentos (clientes, presupuestos, agenda, notas, reemplazos, motivos, ajustes)
async function docGuardar(tabla, doc, reg, nota) { return remoto({ tipo: 'guardarDoc', tabla, doc, reg, nota: nota || '' }, 'Guardando…'); }
async function docBorrar(tabla, docId, reg, nota) { return remoto({ tipo: 'borrarDoc', tabla, docId, reg, nota: nota || '' }, 'Borrando…'); }

function clienteADoc(c) { return { id: c.id, nombre: c.nombre, categoria: c.categoria, d5: c.desc[5] || '', d6: c.desc[6] || '', d7: c.desc[7] || '', d8: c.desc[8] || '', d9: c.desc[9] || '', cuit: c.cuit, localidad: c.localidad, contacto: c.contacto, cumple: c.cumple, whatsapp: c.whatsapp, pago: c.pago, notas: c.notas }; }
function docACliente(d) { return { id: d.id, nombre: String(d.nombre || '').toUpperCase(), categoria: CATEGORIAS.some(c => c.id === d.categoria) ? d.categoria : categoriaDeTexto(d.categoria), cuit: d.cuit || '', localidad: d.localidad || '', contacto: d.contacto || '', cumple: d.cumple || '', whatsapp: d.whatsapp || '', pago: d.pago || '', notas: d.notas || '', desc: { 5: d.d5 || '', 6: d.d6 || '', 7: d.d7 || '', 8: d.d8 || '', 9: d.d9 || '' } }; }
function categoriaDeTexto(t) { const n = normalizar(t); const c = CATEGORIAS.find(x => normalizar(x.corto) === n || normalizar(x.largo) === n || n.startsWith(normalizar(x.corto).slice(0, 5))); return c ? c.id : 'generales'; }
function presuADoc(p) {
  const d = Object.assign({}, p);
  delete d.sub; delete d.borrador;
  d.estadoTxt = ESTADO_TXT[estadoPresu(p)] || ''; d.totalSinIva = montoPresu(p); d.vendidoSinIva = montoVendido(p); d.motivos = motivosDe(p).join(', ');
  return d;
}
function docAPresu(d) {
  const p = Object.assign({}, d);
  delete p.estadoTxt; delete p.totalSinIva; delete p.vendidoSinIva; delete p.motivos;
  p.items = Array.isArray(p.items) ? p.items : []; p.historial = Array.isArray(p.historial) ? p.historial : []; p.escala = p.escala || {};
  p.estado = p.estado === 'cerrado' ? 'cerrado' : 'abierto';
  if (!p.cierre) delete p.cierre;
  p.validezDias = Number(p.validezDias) || 7; p.dolar = Number(p.dolar) || S.dolar; p.num = Number(p.num) || 0;
  return p;
}
function aplicarTabla(t, docs) {
  if (t === 'clientes') S.clientes = docs.map(docACliente);
  else if (t === 'presupuestos') S.presupuestos = docs.map(docAPresu);
  else if (t === 'agenda') S.agenda = docs.map(d => ({ id: d.id, fecha: d.fecha, texto: d.texto, clienteId: d.clienteId || '', anual: !!d.anual }));
  else if (t === 'notas') { S.notas = {}; docs.forEach(d => { if (d.texto) S.notas[d.id] = { texto: d.texto, fecha: d.fecha, ts: d.ts || 0 }; }); }
  else if (t === 'reemplazos') { S.reemplazos = {}; docs.forEach(d => { if (d.nuevo) S.reemplazos[d.id] = d.nuevo; }); }
  else if (t === 'motivos') { const l = docs.slice().sort((a, b) => (a.orden || 0) - (b.orden || 0)).map(d => d.id); S.motivos = l.length ? l : MOTIVOS_BASE.slice(); }
  else if (t === 'pedidos') { S.pedidos = docs.map(d => Object.assign({}, d, { items: Array.isArray(d.items) ? d.items : [] })); marcarPedidos(); }
  else if (t === 'articulos') { S.propios = {}; docs.forEach(d => { S.propios[d.id] = { desc: d.desc || '', tipo: d.tipo || '', ubic: d.ubic || '', stock: d.stock, precio: d.precio, fecha: d.fecha || '' }; }); }
  else if (t === 'sugerencias') S.sugerencias = docs.slice();
  else if (t === 'portales') S.portales = docs.slice();
  else if (t === 'pedidoscli') S.pedidosCli = docs.slice();
  else if (t === 'sugcli') S.sugCli = docs.slice();
  else if (t === 'reservas') { S.reservas = docs.map(d => Object.assign({}, d, { cant: Number(d.cant) || 0, precio: Number(d.precio) || 0, lista: Number(d.lista) || 0, dias: Number(d.dias) || 0 })); setTimeout(pintarAvisoRv, 300); }
  else if (t === 'ocinf') S.ocinf = docs.map(d => Object.assign({}, d, { num: Number(d.num) || 0, datos: Array.isArray(d.datos) ? d.datos : [] }));
  else if (t === 'vperd') S.vperd = docs.map(d => Object.assign({}, d, { pedida: Number(d.pedida) || 0, perdida: Number(d.perdida) || 0, usd: Number(d.usd) || 0, valorUsd: Number(d.valorUsd) || 0 }));
  else if (t === 'pediv') { S.pediv = docs.map(d => Object.assign({}, d, { cant: Number(d.cant) || 0 })); marcarPedidos(); setTimeout(() => { pdNotificar(); pintarAvisoPd(); }, 500); }
  else if (t === 'ocs') { S.ocs = docs.map(d => Object.assign({}, d, { items: Array.isArray(d.items) ? d.items : [], historial: Array.isArray(d.historial) ? d.historial : [] })); marcarPedidos(); }
  else if (t === 'equivnx') { S.equivNx = {}; docs.forEach(d => { if (d.nexpro) S.equivNx[d.id] = d.nexpro; }); }
  else if (t === 'nombres') { S.nombres = {}; docs.forEach(d => { if (d.desc) S.nombres[d.id] = d; }); }
  else if (t === 'ajustes') { const a = { ...AJUSTES_BASE }; docs.forEach(d => { a[d.id] = d.id === 'validez' ? Number(d.valor) || 7 : d.valor; }); S.ajustes = a; }
  guardar({ articulos: 'propios', pedidoscli: 'pedidosCli', sugcli: 'sugCli', equivnx: 'equivNx' }[t] || t);
}
function aplicarSobre(sobre) {
  if (!sobre) return;
  S.sobre = (sobre.items || []).map(x => ({ id: x.CAJON + '|' + x.CODIGO, cod: x.CODIGO, cant: x.CANTIDAD, ubic: x.UBICACION, cajon: x.CAJON }));
  S.cajones = sobre.cajones || [];
  S.metas.sobre = sobre.version;
  guardar('sobre', 'cajones', 'metas');
}

// --- descarga en partes de las tablas grandes
async function bajarPorPartes(tipo, nombre) {
  const tam = tipo === 'precios' ? 2500 : 1500;
  const pedir = async desde => {
    let ultimo = null;
    for (let i = 0; i < 3; i++) {
      try { const r = await apiGet({ accion: 'pagina', tipo, desde, cuantos: tam }, 45000); if (r && Array.isArray(r.filas)) return r; ultimo = new Error('respuesta inválida'); }
      catch (e) { ultimo = e; }
      await esperar(1500 * (i + 1));
    }
    throw ultimo || new Error('No se pudo descargar ' + nombre);
  };
  const primera = await pedir(0);
  const total = primera.total || 0, version = primera.meta ? primera.meta.version : null;
  const partes = [primera], desdes = [];
  for (let d = tam; d < total; d += tam) desdes.push(d);
  let hechas = 1; const n = desdes.length + 1;
  estadoSync({ ok: null, msg: `Descargando ${nombre} ${hechas}/${n}…` });
  for (let i = 0; i < desdes.length; i += 3) {
    const lote = await Promise.all(desdes.slice(i, i + 3).map(pedir));
    lote.forEach(p => { if (p.meta && version !== null && p.meta.version !== version) throw new Error('Los datos cambiaron durante la descarga'); partes.push(p); });
    hechas += lote.length; estadoSync({ ok: null, msg: `Descargando ${nombre} ${hechas}/${n}…` });
  }
  partes.sort((a, b) => a.desde - b.desde);
  return { meta: primera.meta, filas: [].concat(...partes.map(p => p.filas)) };
}
const GRANDES = { stock: 'stock', precios: 'lista de precios', repos: 'reposicionados', nexpro: 'equivalencias NEXPRO', clibase: 'base de clientes' };
async function bajarGrande(tipo, forzar) {
  const d = await bajarPorPartes(tipo, GRANDES[tipo]);
  if (!aceptarDatos(tipo === 'repos' ? 'repos' : tipo, d.filas.length, forzar)) return false;
  if (tipo === 'stock') { ocAntesDeStock(d.filas); pdAntesDeStock(d.filas); S.stock = d.filas; }
  else if (tipo === 'clibase') S.cliBase = d.filas;
  else if (tipo === 'precios') { const o = {}; d.filas.forEach(r => { o[r[0]] = [r[1], r[2], r[3]]; }); S.precios = o; }
  else if (tipo === 'repos') { const o = {}; d.filas.forEach(r => { o[r[0]] = r[1]; }); S.reposicionado = o; }
  else { const o = {}; d.filas.forEach(r => { const [usd, D] = nexproPrecioYD(r[3], r[4]); (o[r[0]] = o[r[0]] || []).push([r[1], r[2], usd, D, r[5]]); }); S.nexpro = o; }
  S.archivos[tipo] = d.meta ? ((d.meta.archivo || '') + (d.meta.fecha ? ' · ' + d.meta.fecha : '')).replace(/^ · /, '') : '';
  S.metas[tipo] = d.meta ? d.meta.version : null;
  guardar(tipo === 'repos' ? 'reposicionado' : tipo === 'clibase' ? 'cliBase' : tipo, 'metas', 'archivos');
  return true;
}

// --- sincronización
let _sync = { ok: null, msg: 'Conectando…', hora: '' }, sincronizando = false, planillaUrl = '';
function estadoSync(e) {
  _sync = Object.assign({ hora: _sync.hora }, e);
  const el = document.getElementById('estadoSync'); if (!el) return;
  const color = _sync.ok === true ? 'var(--green)' : _sync.ok === false ? 'var(--red)' : 'var(--amber)';
  const m = document.getElementById('syncMovil'); if (m) { m.style.background = color; m.title = _sync.ok === true ? 'Sincronizado ' + _sync.hora : _sync.ok === false ? 'Sin conexión con Google' : _sync.msg; }
  el.innerHTML = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>${esc(_sync.ok === true ? 'Sincronizado ' + _sync.hora : _sync.ok === false ? (_sync.alerta ? '⚠ Datos protegidos: no se bajó nada' : 'Sin conexión con Google') : _sync.msg)}`
    + (planillaUrl ? ` · <a href="${esc(planillaUrl)}" target="_blank">planilla</a>` : '');
}
// ---- Protección: este dispositivo nunca se vacía por una respuesta rara del servidor ----
const NOMBRE_DATO = { clientes: 'clientes', presupuestos: 'presupuestos', reemplazos: 'reemplazos', notas: 'anotaciones', agenda: 'fechas de agenda', stock: 'artículos de stock', precios: 'precios', repos: 'reposicionados', nexpro: 'equivalencias NEXPRO', sobre: 'renglones de sobre stock', articulos: 'artículos propios', pedidos: 'pedidos', sugerencias: 'sugerencias', nombres: 'nombres editados', equivnx: 'equivalencias NEXPRO', portales: 'listas de clientes', pedidoscli: 'pedidos de clientes', sugcli: 'sugerencias de clientes', ocs: 'órdenes de compra', pediv: 'renglones de pedidos a Iveco', vperd: 'ventas perdidas', reservas: 'reservas', ocinf: 'informes de OC', clibase: 'clientes de la base' };
function cantidadLocal(t) {
  const n = o => Array.isArray(o) ? o.length : o ? Object.keys(o).length : 0;
  return { clientes: n(S.clientes), presupuestos: n(S.presupuestos), reemplazos: n(S.reemplazos), notas: n(S.notas), agenda: n(S.agenda), stock: n(S.stock), precios: n(S.precios), repos: n(S.reposicionado), nexpro: n(S.nexpro), sobre: n(S.sobre), articulos: n(S.propios), pedidos: n(S.pedidos), ocs: n(S.ocs), pediv: n(S.pediv), vperd: n(S.vperd), reservas: n(S.reservas), ocinf: n(S.ocinf), clibase: n(S.cliBase) }[t] || 0;
}
let alertasDatos = [];
// true = se puede aplicar. Si llegan muchos menos datos que los que hay acá (menos de la mitad), no se toca nada.
function aceptarDatos(t, nuevos, forzar) {
  const hay = cantidadLocal(t);
  if (hay < 5 || nuevos >= hay * 0.5) return true;
  const txt = `La planilla trae ${nuevos} ${NOMBRE_DATO[t] || t} y en este dispositivo hay ${hay}.`;
  if (forzar && confirm(txt + '\n\n¿Reemplazar igual lo de este dispositivo? (Si no estás seguro, poné Cancelar: no se borra nada.)')) return true;
  alertasDatos.push(txt);
  return false;
}
function idPlanilla(url) { const m = String(url || '').match(/\/d\/([^/]+)/); return m ? m[1] : ''; }
async function sincronizar(forzar) {
  if (sincronizando || escribiendo) return;
  if (colaLeer().length) { colaSubir(); return; }   // primero se suben los cambios guardados en la PC, así no se pisan
  sincronizando = true;
  let cambio = false; alertasDatos = [];
  // arreglo: estas tablas no quedaban guardadas en el equipo; se vuelven a bajar una vez
  if (!S.metas.claves2) { ['t_pedidoscli', 't_sugcli', 't_equivnx'].forEach(k => delete S.metas[k]); S.metas.claves2 = 1; guardar('metas'); }
  try {
    const d = await apiGet({ accion: 'estado' });
    if (!d.servidor) throw new Error('El servidor de Google todavía es la versión anterior');
    // Si el servidor empezara a usar otra planilla, no se baja nada de ella
    const pid = idPlanilla(d.planillaUrl);
    if (pid && S.metas.planillaId && pid !== S.metas.planillaId && !(forzar && confirm('El servidor está usando una planilla de datos distinta a la de siempre. ¿Pasar a usar la nueva? (Si no estás seguro, poné Cancelar: no se toca nada.)')))
      throw new Error('ALERTA: el servidor está usando otra planilla. No se bajó nada y tus datos siguen como estaban. Avisá antes de seguir.');
    if (pid && pid !== S.metas.planillaId) { S.metas.planillaId = pid; guardar('metas'); }
    if (d.dolar > 0 && d.dolar !== S.dolar) { S.dolar = Number(d.dolar); guardar('dolar'); pintarDolar(); cambio = true; }
    if (d.sobre && d.sobre.version !== S.metas.sobre && aceptarDatos('sobre', (d.sobre.items || []).length, forzar)) { aplicarSobre(d.sobre); cambio = true; }
    if (d.ubicaciones && JSON.stringify(d.ubicaciones) !== JSON.stringify(S.ubicCambios)) { S.ubicCambios = d.ubicaciones; guardar('ubicCambios'); cambio = true; }
    if (d.planillaUrl) planillaUrl = d.planillaUrl;
    const m = d.metas || {};
    for (const t of TABLAS_DOCS) {
      const v = m['t_' + t] ? m['t_' + t].version : 0;
      if (forzar || v !== (S.metas['t_' + t] || 0) || S.metas['t_' + t] === undefined) {
        const r = await apiGet({ accion: 'tabla', t }, 30000);
        if (r && Array.isArray(r.docs) && aceptarDatos(t, r.docs.length, forzar)) { aplicarTabla(t, r.docs); S.metas['t_' + t] = r.meta ? r.meta.version : 0; cambio = true; }
      }
    }
    for (const g of Object.keys(GRANDES)) {
      const v = m[g] ? m[g].version : null;
      if (v !== null && (forzar || v !== S.metas[g]) && await bajarGrande(g, forzar)) cambio = true;
    }
    guardar('metas');
    if (cambio) { indexarStock(); indexarSobre(); }
    _sync.hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    if (alertasDatos.length) throw new Error('ALERTA: ' + alertasDatos.join(' '));
    estadoSync({ ok: true });
    if (!S.metas.notasViejas) await migrarNotasViejas();
  } catch (e) {
    console.warn('Sincronización fallida', e);
    const alerta = /^ALERTA/.test(e.message);
    estadoSync({ ok: false, alerta, msg: e.message });
    if (alerta) avisarAlerta(e.message.replace(/^ALERTA: /, ''));
  }
  sincronizando = false;
  if (cambio) pintarSeguro();
  avisarVencimientos();
}
// No redibujar mientras alguien escribe
let repintarPendiente = false;
function pintarSeguro() {
  const a = document.activeElement;
  if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && document.getElementById('main').contains(a)) { repintarPendiente = true; return; }
  if (document.getElementById('modal').classList.contains('on')) { repintarPendiente = true; return; }
  pintar();
}
document.addEventListener('focusout', () => { if (repintarPendiente) { repintarPendiente = false; setTimeout(pintarSeguro, 400); } });
// Aviso fijo (no se va solo) cuando se frenó una descarga sospechosa
let alertaMostrada = '';
function avisarAlerta(txt) {
  if (alertaMostrada === txt) return; alertaMostrada = txt;
  const d = document.createElement('div'); d.className = 'err';
  d.innerHTML = `<b>⚠ Datos protegidos</b><br>${esc(txt)}<br><span style="font-size:12px">No se borró nada de este dispositivo. Avisá antes de seguir cargando.</span> <button class="btn chico" style="margin-left:6px" onclick="this.parentNode.remove()">Entendido</button>`;
  document.getElementById('toast').appendChild(d);
}
async function refrescarRegistro() {
  try { const d = await apiGet({ accion: 'registro' }); if (Array.isArray(d.registro)) { S.registro = d.registro; guardar('registro'); if (vista === 'historial') pintarSeguro(); } } catch (e) {}
}
// Las anotaciones de la app anterior estaban guardadas solo en cada teléfono: se suben una vez
async function migrarNotasViejas() {
  let viejas = null;
  try { viejas = JSON.parse(localStorage.getItem('navicam_notas_v2') || 'null'); } catch (e) {}
  const docs = [];
  if (viejas) Object.keys(viejas).forEach(c => { const n = viejas[c]; if (n && n.texto && n.texto.trim() && !S.notas[c]) docs.push({ id: c, texto: n.texto, fecha: n.fecha || '', ts: Date.now() }); });
  if (docs.length) {
    const r = await remoto({ tipo: 'guardarDocs', tabla: 'notas', docs, reg: { tipo: 'Anotaciones', detalle: `${docs.length} anotaciones de la app anterior de este ${nombreDispositivo().toLowerCase()}` } });
    if (!r) return;
    docs.forEach(d => { S.notas[d.id] = { texto: d.texto, fecha: d.fecha, ts: d.ts }; }); guardar('notas');
  }
  // liberar el espacio que usaba la app anterior
  ['navicam_precios', 'navicam_stock', 'navicam_sobre', 'navicam_cajones', 'navicam_registro', 'navicam_historial'].forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  S.metas.notasViejas = true; guardar('metas');
}
