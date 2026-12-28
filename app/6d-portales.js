// ============ Listas de precios para clientes (portal con link propio) y panel "Pedidos de clientes" ============
const ESTADOS_PC = { nuevo: ['Recibido', 't-amber'], preparacion: ['En preparación', 't-blue'], listo: ['Listo', 't-green'], rechazado: ['Rechazado', 't-red'] };
function portalDe(cid) { return (S.portales || []).find(p => p.id === cid); }
function linkPortal(po) { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'cliente.html#' + po.token; }
function nuevoToken() { const b = new Uint8Array(18); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

// Bloque en la ficha del cliente
function bloquePortalCliente(c) {
  const po = portalDe(c.id);
  if (!po) return `<div class="fila" style="justify-content:space-between"><div><b>Lista de precios para el cliente</b><div class="muted" style="font-size:12px">Un link propio para que vea precios con su descuento y haga pedidos.</div></div><button class="btn azul" onclick="activarPortal('${c.id}')">🔗 Crear link</button></div>`;
  return `<div><div class="fila" style="justify-content:space-between"><b>Lista de precios para el cliente</b><span class="tag ${po.activo ? 't-green' : 't-red'}">${po.activo ? 'Activa' : 'Desactivada'}</span></div>
    ${po.activo ? `<div class="fila" style="gap:6px;margin-top:6px;flex-wrap:nowrap"><input class="in" readonly value="${esc(linkPortal(po))}" style="font-size:12px" onclick="this.select()"><button class="btn chico pri" onclick="copiarLinkPortal('${c.id}')">Copiar</button></div>` : ''}
    <div class="fila" style="gap:12px;margin-top:8px;flex-wrap:wrap">
      <label class="fila" style="gap:6px;cursor:pointer"><input type="checkbox" ${po.verStock ? 'checked' : ''} onchange="cambiarPortal('${c.id}',{verStock:this.checked})"> Ve cantidades de stock</label>
      <label class="fila" style="gap:6px;cursor:pointer" title="Puede consultar el stock en Iveco (solo la cantidad, sin precios)"><input type="checkbox" ${po.verIveco ? 'checked' : ''} onchange="cambiarPortal('${c.id}',{verIveco:this.checked})"> Puede consultar stock Iveco</label>
      <label class="fila" style="gap:6px;cursor:pointer" title="Ve también el stock del depósito de Santo Tomé (cantidad o disponible / no, igual que el de Rosario)"><input type="checkbox" ${po.verSto ? 'checked' : ''} onchange="cambiarPortal('${c.id}',{verSto:this.checked})"> Ve stock Santo Tomé</label>
      <span class="fila" style="gap:4px">Sin código de desc.: <input class="in" type="number" min="0" max="100" value="${po.sinD === null || po.sinD === undefined || po.sinD === '' ? 10 : po.sinD}" style="width:64px;padding:3px 6px" onchange="cambiarPortal('${c.id}',{sinD:Number(this.value)||0})"> %</span></div>
    <div class="muted" style="font-size:12px;margin-top:4px">Los descuentos por código (D5…D9) son los de esta ficha.${po.verStock ? '' : ' Sin cantidades: ve solo “Disponible / No disponible” para lo que pide.'}</div>
    <div class="fila" style="gap:6px;margin-top:8px">${po.activo ? `<button class="btn chico" onclick="nuevoLinkPortal('${c.id}')">Generar link nuevo</button><button class="btn chico rojo" onclick="cambiarPortal('${c.id}',{activo:false},'Link desactivado: el cliente ya no puede entrar')">Desactivar</button>`
      : `<button class="btn chico verde" onclick="cambiarPortal('${c.id}',{activo:true},'Link activado de nuevo')">Activar</button>`}</div></div>`;
}
async function guardarPortal(po, detalle) {
  if (!await docGuardar('portales', po, { tipo: 'Lista de cliente', detalle })) return false;
  const i = S.portales.findIndex(x => x.id === po.id); if (i >= 0) S.portales[i] = po; else S.portales.push(po);
  guardar('portales'); return true;
}
async function activarPortal(cid) {
  const c = cliente(cid); if (!c) return;
  const po = { id: cid, nombre: c.nombre, token: nuevoToken(), activo: true, verStock: true, sinD: 10, creado: Date.now() };
  if (!await guardarPortal(po, `Link creado para ${c.nombre}`)) return;
  pintar(); copiarLinkPortal(cid);
}
async function cambiarPortal(cid, cambios, msg) {
  const po = portalDe(cid); if (!po) return;
  const n = Object.assign({}, po, cambios);
  if (!await guardarPortal(n, `${po.nombre}: ${JSON.stringify(cambios)}`)) return;
  if (msg) aviso(msg, 'ok'); pintar();
}
async function nuevoLinkPortal(cid) {
  if (!confirm('¿Generar un link nuevo? El link anterior deja de funcionar y hay que mandarle el nuevo al cliente.')) return;
  await cambiarPortal(cid, { token: nuevoToken() }, 'Link nuevo generado'); copiarLinkPortal(cid);
}
async function copiarLinkPortal(cid) {
  const po = portalDe(cid); if (!po) return;
  try { await navigator.clipboard.writeText(linkPortal(po)); aviso('Link copiado: mandáselo al cliente', 'ok'); }
  catch (e) { aviso('Copialo del recuadro (seleccionado)'); }
}

// ---- panel "Pedidos de clientes"
let pcTab = 'pedidos', pcFiltro = 'abiertos';
function pendientesPortal() { return (S.pedidosCli || []).filter(p => !p.leido).length + (S.sugCli || []).filter(s => s.estado === 'nueva').length; }
function pintarAvisoPedCli() {
  const b = document.querySelector('.nav[data-v=pedidoscli]'); if (!b) return;
  const n = pendientesPortal();
  b.classList.toggle('nav-alerta', n > 0);
  let s = b.querySelector('.badge-nav');
  if (!n) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge-nav'; b.appendChild(s); }
  s.textContent = n; b.title = n + ' pedido(s) sin abrir o sugerencia(s) de clientes sin ver';
}
VISTAS.pedidoscli = function () {
  const ps = (S.pedidosCli || []).slice().sort((a, b) => (b.creado || 0) - (a.creado || 0))
    .filter(p => pcFiltro === 'todos' || (pcFiltro === 'abiertos' ? ['nuevo', 'preparacion'].includes(p.estado) : p.estado === pcFiltro));
  const sg = (S.sugCli || []).filter(s => s.estado === 'nueva').sort((a, b) => (b.creado || 0) - (a.creado || 0));
  const cuenta = e => (S.pedidosCli || []).filter(p => p.estado === e).length;
  const sinLeer = (S.pedidosCli || []).filter(p => !p.leido).length;
  main(`<div class="cab"><div><h1>Pedidos de clientes</h1><p>Lo que mandan los clientes desde su lista de precios. Los links se crean en Clientes → ficha del cliente.</p></div></div>
    <div class="fila" style="gap:6px;margin-bottom:10px">
      <button class="btn ${pcTab === 'pedidos' ? 'pri' : ''}" onclick="pcTab='pedidos';pintar()">Pedidos${sinLeer ? ` (${sinLeer} sin abrir)` : ''}</button>
      <button class="btn ${pcTab === 'sug' ? 'pri' : ''}" onclick="pcTab='sug';pintar()">Sugerencias de reemplazo${sg.length ? ` (${sg.length})` : ''}</button>
      <button class="btn ${pcTab === 'links' ? 'pri' : ''}" onclick="pcTab='links';pintar()">Clientes con link (${(S.portales || []).filter(p => p.activo).length})</button></div>
    ${pcTab === 'pedidos' ? `<div class="fila" style="gap:6px;margin-bottom:10px">${[['abiertos', `Abiertos (${cuenta('nuevo') + cuenta('preparacion')})`], ['listo', `Listos (${cuenta('listo')})`], ['rechazado', `Rechazados (${cuenta('rechazado')})`], ['todos', 'Todos']].map(f => `<button class="btn chico ${pcFiltro === f[0] ? 'pri' : ''}" onclick="pcFiltro='${f[0]}';pintar()">${f[1]}</button>`).join('')}</div>
      ${ps.length ? `<div class="panel" style="padding:0;overflow:hidden">${ps.map(tarjetaPedCli).join('')}</div>` : '<div class="vacio">No hay pedidos acá.</div>'}`
    : pcTab === 'sug' ? (sg.length ? sg.map(s => `<div class="panel" style="margin-bottom:8px"><div class="muted" style="font-size:12px">${esc(s.fecha)} · <b style="color:var(--txt)">${esc(s.clienteNombre)}</b></div>
        <div style="margin-top:4px">Para <b class="num">${esc(s.cod)}</b> <span class="muted">${esc(infoArticulo(s.cod).desc || '')}</span> sugiere <b class="num" style="color:var(--amber)">${esc(s.sugerido)}</b> <span class="muted">${esc(infoArticulo(s.sugerido).desc || '(no está en la lista ni en el stock)')}</span></div>
        ${s.comentario ? `<div style="margin-top:4px;white-space:pre-wrap">“${esc(s.comentario)}”</div>` : ''}
        <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:6px"><button class="btn chico verde" onclick="resolverSugCli('${s.id}',true)">✔ Cargar como reemplazo</button><button class="btn chico" onclick="resolverSugCli('${s.id}',false)">Descartar</button></div></div>`).join('') : '<div class="vacio">No hay sugerencias pendientes.</div>')
    : `<div class="panel tabla-scroll"><table class="t"><tr><th>Cliente</th><th>Estado</th><th>Ve stock</th><th class="der">Sin D</th><th></th></tr>${(S.portales || []).map(po => `<tr><td>${esc((cliente(po.id) || {}).nombre || po.nombre)}</td><td><span class="tag ${po.activo ? 't-green' : 't-red'}">${po.activo ? 'Activa' : 'Desactivada'}</span></td><td>${po.verStock ? 'Cantidades' : 'Disponible / No'}</td><td class="der">${po.sinD === null || po.sinD === undefined || po.sinD === '' ? 10 : po.sinD} %</td><td class="der" style="white-space:nowrap"><button class="btn chico ${po.verIveco ? 'verde' : ''}" title="${po.verIveco ? 'Puede consultar stock Iveco. Tocá para desactivar' : 'No consulta stock Iveco. Tocá para activar'}" onclick="cambiarPortal('${po.id}',{verIveco:${!po.verIveco}},'${po.verIveco ? 'Consulta Iveco desactivada' : 'Consulta Iveco activada'}')">${po.verIveco ? '🔎 Iveco: Sí' : '🔎 Iveco: No'}</button> <button class="btn chico ${po.verSto ? 'verde' : ''}" title="${po.verSto ? 'Ve el stock de Santo Tomé. Tocá para desactivar' : 'No ve el stock de Santo Tomé. Tocá para activar'}" onclick="cambiarPortal('${po.id}',{verSto:${!po.verSto}},'${po.verSto ? 'Stock Santo Tomé desactivado' : 'Stock Santo Tomé activado'}')">${po.verSto ? '🏬 Sto. Tomé: Sí' : '🏬 Sto. Tomé: No'}</button> <button class="btn chico" onclick="ir('clientes',{sel:'${po.id}'})">Ficha</button>${po.activo ? ` <button class="btn chico verde" onclick="formPedidoPorCliente('${po.id}')" title="Cargar un pedido a nombre del cliente: le queda en su historial">🛒 Cargar pedido</button> <button class="btn chico pri" onclick="copiarLinkPortal('${po.id}')">Copiar link</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Todavía no hay clientes con link. Se crean en Clientes → ficha del cliente → “Crear link”.</td></tr>'}</table></div>`}`);
};
function tarjetaPedCli(p) {
  const e = ESTADOS_PC[p.estado] || ESTADOS_PC.nuevo;
  const filas = (p.items || []).map(l => {
    const a = infoArticulo(l.cod); const st = numStock(a.stock);
    const caj = (a.sobreDet || []).filter(x => x.cant > 0).map(x => x.cajon.replace(/^CAJON SOBRE STOCK\s*/i, 'Caj. ') + ': ' + x.cant).join(', ');
    return `<tr><td class="num" style="color:var(--amber)">${esc(l.cod)}</td><td>${l.desc || a.desc ? esc(l.desc || a.desc) : '<span class="tag t-red">No encontrado</span> <span class="muted" style="font-size:12px">(lo cargó el cliente así)</span>'}</td><td class="der num"><b>${fmt(l.cant, 0)}</b></td>
      <td class="der num">${plata(l.lista)}</td><td class="der">${l.D ? 'D' + esc(l.D) + ' · ' : ''}${fmt(l.pct, 0)} %</td><td class="der num">${plata(l.cliente)}</td><td class="der num">${plata(l.cliente * l.cant)}</td>
      <td class="num">${esc(a.ubic && a.ubic !== '-' ? a.ubic : '—')}${caj ? `<div class="muted" style="font-size:11px">${esc(caj)}</div>` : ''}</td><td class="der num ${st !== null && st < l.cant ? 'rojo-txt' : ''}">${st === null ? '—' : fmt(st, 0)}</td></tr>`;
  }).join('');
  const abierto = pcAbiertos.has(p.id), nuevo = !p.leido, n = String(p.num || '').padStart(4, '0');
  const renglon = `<div class="pc-fila${nuevo ? ' pc-nuevo' : ''}${abierto ? ' pc-abierto' : ''}" onclick="abrirPedCli('${p.id}')" title="${abierto ? 'Plegar' : 'Ver el pedido'}">
      <span class="pc-punto">${nuevo ? '●' : ''}</span><span class="pc-num">Pedido ${n}</span><span class="pc-cli">${esc(p.clienteNombre)}${p.cargadoPor ? ` <span class="muted" style="font-size:11px" title="Lo cargó ${esc(p.cargadoPor)} desde la app">· cargado por ${esc(p.cargadoPor)}</span>` : ''}</span>
      <span class="pc-fecha">${esc(p.fecha)}</span><span class="pc-ren muted">${(p.items || []).length} renglones</span><span class="pc-tot num">${plata(p.totalCliente)}</span>
      <span class="tag ${e[1]}">${e[0]}</span><span class="pc-flecha">${abierto ? '▾' : '▸'}</span></div>`;
  if (!abierto) return renglon;
  return renglon + `<div class="pc-cuerpo">
    <div class="fila" style="justify-content:space-between;align-items:flex-start;gap:8px">
      <div>${p.obs ? `<div><span class="muted">Obs. / OC:</span> <b>${esc(p.obs)}</b></div>` : ''}
        ${p.cargadoPor ? `<div style="font-size:12px"><span class="tag t-violet">Cargado por ${esc(p.cargadoPor)}</span></div>` : ''}
        <div class="muted" style="font-size:12px">${p.leidoPor || p.leidoEn ? `Abierto${p.leidoPor ? ' por ' + esc(p.leidoPor) : ''}${p.leidoEn ? ' · ' + esc(p.leidoEn) : ''}` : ''}</div></div>
      <div class="fila" style="gap:6px"><button class="btn chico" onclick="noLeidoPedCli('${p.id}')" title="Vuelve a quedar resaltado como nuevo">✉ Marcar como no leído</button><select class="in" style="width:auto;padding:3px 6px;font-size:12px" onchange="estadoPedCli('${p.id}',this.value)">${Object.keys(ESTADOS_PC).map(k => `<option value="${k}" ${k === p.estado ? 'selected' : ''}>${ESTADOS_PC[k][0]}</option>`).join('')}</select></div></div>
    <div class="tabla-scroll" style="margin-top:8px"><table class="t"><tr><th>Código</th><th>Descripción</th><th class="der">Cant.</th><th class="der">Lista c/u</th><th class="der">Desc.</th><th class="der">Cliente c/u</th><th class="der">Subtotal</th><th>Ubicación</th><th class="der">Stock hoy</th></tr>${filas}</table></div>
    <div class="fila" style="justify-content:space-between;margin-top:8px;flex-wrap:wrap;gap:8px">
      <div class="muted" style="font-size:13px">Lista ${plata(p.totalLista)} · <b style="color:var(--txt)">Cliente ${plata(p.totalCliente)} + IVA</b> (${plata(p.totalCliente * 1.21)} con IVA)</div>
      <div class="fila" style="gap:6px"><button class="btn chico" onclick="responderPedCli('${p.id}')">✎ Respuesta al cliente</button><button class="btn chico azul" onclick="pedCliAPedido('${p.id}')">☑ Armar pedido</button><button class="btn chico pri" onclick="pedCliAPresupuesto('${p.id}')">＄ Pasar a presupuesto</button></div></div>
    ${p.respuesta ? `<div style="margin-top:6px;padding:6px 10px;border-left:3px solid var(--green);background:var(--panel2);font-size:13px"><b>Respuesta:</b> ${esc(p.respuesta)}</div>` : ''}
  </div>`;
}
const pcAbiertos = new Set();

// ---------- cargar un pedido a nombre del cliente (como si lo hiciera desde su link) ----------
let _pcc = null;
function precioParaCliente(cod, po) {
  const a = infoArticulo(cod); const cli = cliente(po.id);
  const lista = a.propio ? (a.precioArs || 0) : (a.usd || 0) * S.dolar;
  const D = String(a.D || '').trim() === '-' ? '' : String(a.D || '').trim();
  const sinD = po.sinD === null || po.sinD === undefined || po.sinD === '' ? 10 : Number(po.sinD);
  const pct = D ? (descCliente(cli, D).pct || 0) : sinD;
  return { a, lista, D, pct, cliente: lista * (1 - pct / 100), stock: numStock(a.stock) };
}
function formPedidoPorCliente(cid) {
  const po = portalDe(cid); if (!po) return;
  _pcc = { cid, txt: '', obs: '' };
  abrirModal(`<h3 style="margin-top:0">🛒 Cargar pedido para ${esc((cliente(cid) || {}).nombre || po.nombre)}</h3>
    <p class="muted" style="font-size:13px;margin-top:-4px">Queda en su historial de “Mis pedidos” como cargado por <b>${esc(usuarioActual() || 'Navicam')}</b>, con sus precios y descuentos.</p>
    <div class="grid" style="grid-template-columns:260px 1fr;gap:12px;align-items:start">
      <div><span class="lbl">Código y cantidad, uno por renglón (se puede pegar desde Excel)</span>
        <textarea class="in" id="pccTxt" rows="12" style="font-family:monospace" placeholder="504187294&#9;2&#10;5801483583 1" oninput="_pcc.txt=this.value;clearTimeout(window._pccT);window._pccT=setTimeout(pintarPrevPcc,250)"></textarea>
        <span class="lbl" style="margin-top:8px">Observaciones / OC</span><input class="in" id="pccObs" maxlength="500" oninput="_pcc.obs=this.value"></div>
      <div id="pccPrev" style="max-height:52vh;overflow:auto"></div></div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn verde" id="pccEnviar" onclick="enviarPedidoPorCliente()">✔ Enviar pedido</button></div>`, true);
  pintarPrevPcc(); setTimeout(() => document.getElementById('pccTxt').focus(), 50);
}
function itemsPcc() {
  const m = new Map(); const orden = [];
  renglones(_pcc.txt || '').forEach(l => {
    const p = String(l).trim().split(/[\t;]+|\s{1,}/).filter(Boolean); if (!p.length) return;
    let cod = limpiarCodigo(p[0]), cant = p.length > 1 ? parseFloat(String(p[1]).replace(',', '.')) : 1;
    if (p.length > 1 && /^\d{1,4}$/.test(p[0]) && limpiarCodigo(p[1]).length >= 6) { cod = limpiarCodigo(p[1]); cant = parseFloat(p[0]); }   // "2  504187294"
    if (!cod) return; if (!(cant > 0)) cant = 1;
    if (!m.has(cod)) { m.set(cod, 0); orden.push(cod); } m.set(cod, m.get(cod) + cant);
  });
  return orden.map(cod => ({ cod, cant: m.get(cod) }));
}
function pintarPrevPcc() {
  const el = document.getElementById('pccPrev'); if (!el || !_pcc) return; const po = portalDe(_pcc.cid);
  const its = itemsPcc();
  if (!its.length) { el.innerHTML = '<div class="vacio" style="padding:30px 10px">Los artículos aparecen acá con el precio del cliente.</div>'; return; }
  let tl = 0, tc = 0;
  const filas = its.map(x => { const r = precioParaCliente(x.cod, po); tl += r.lista * x.cant; tc += r.cliente * x.cant;
    return `<tr><td class="num" style="color:var(--amber)">${esc(x.cod)}</td><td style="font-size:12px">${r.a.desc ? esc(r.a.desc) : '<span class="tag t-red">No encontrado</span>'}</td><td class="der">${fmt(x.cant, 0)}</td>
      <td class="der num">${r.lista ? plata(r.lista) : '—'}</td><td class="der" style="font-size:12px">${r.D ? 'D' + esc(r.D) + ' · ' : ''}${fmt(r.pct, 0)} %</td><td class="der num">${r.lista ? plata(r.cliente) : '—'}</td>
      <td class="der num ${r.stock !== null && r.stock < x.cant ? 'rojo-txt' : ''}">${r.stock === null ? '—' : fmt(r.stock, 0)}</td></tr>`; }).join('');
  el.innerHTML = `<table class="t"><tr><th>Código</th><th>Descripción</th><th class="der">Cant.</th><th class="der">Lista</th><th class="der">Desc.</th><th class="der">Cliente</th><th class="der">Stock</th></tr>${filas}</table>
    <div class="fila" style="justify-content:flex-end;margin-top:6px;font-size:13px"><span class="muted">${its.length} artículos · Lista ${plata(tl)} ·</span>&nbsp;<b>Cliente ${plata(tc)} + IVA</b></div>`;
}
async function enviarPedidoPorCliente() {
  const po = portalDe(_pcc.cid); const its = itemsPcc();
  if (!its.length) { aviso('Cargá al menos un código', 'err'); return; }
  const nf = its.filter(x => { const a = infoArticulo(x.cod); return !a.desc && !a.usd; }).map(x => x.cod);
  if (nf.length && !confirm(`Estos códigos no están en la lista ni en el stock: ${nf.join(', ')}. ¿Mandar igual?`)) return;
  const b = document.getElementById('pccEnviar'); if (b) b.disabled = true;
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'portal', t: po.token, sub: 'pedido', items: its, obs: _pcc.obs || '', cargadoPor: usuarioActual() || 'Navicam' }) }, 60000);
    const d = await r.json(); if (!d.ok) throw new Error(d.error || 'Error del servidor');
    cerrarModal(); aviso(`Pedido ${String(d.num || '').padStart(4, '0')} cargado para ${(cliente(_pcc.cid) || {}).nombre || po.nombre}: ya figura en su historial`, 'ok');
    pcTab = 'pedidos'; pcFiltro = 'abiertos'; await sincronizar(); pintar();
  } catch (e) { aviso('No se pudo cargar el pedido: ' + e.message, 'err'); if (b) b.disabled = false; }
}
function abrirPedCli(id) {
  const p = (S.pedidosCli || []).find(x => x.id === id); if (!p) return;
  if (pcAbiertos.has(id)) { pcAbiertos.delete(id); pintar(); return; }
  pcAbiertos.add(id);
  if (!p.leido) { p.leido = true; p.leidoPor = usuarioActual() || nombreDispositivo(); p.leidoEn = ahoraTxt(); guardarPedCli(p, `Pedido web ${String(p.num).padStart(4, '0')} (${p.clienteNombre}): abierto`); }
  else pintar();
}
function noLeidoPedCli(id) {
  const p = (S.pedidosCli || []).find(x => x.id === id); if (!p) return;
  p.leido = false; p.leidoPor = ''; p.leidoEn = ''; pcAbiertos.delete(id);
  guardarPedCli(p, `Pedido web ${String(p.num).padStart(4, '0')} (${p.clienteNombre}): marcado como no leído`);
}
async function guardarPedCli(p, detalle) {
  if (!await docGuardar('pedidoscli', p, { tipo: 'Pedido de cliente', detalle })) return false;
  guardar('pedidosCli'); pintar(); return true;
}
function estadoPedCli(id, v) { const p = S.pedidosCli.find(x => x.id === id); if (!p) return; p.estado = v; guardarPedCli(p, `Pedido web ${p.num} (${p.clienteNombre}): ${ESTADOS_PC[v][0]}`); }
function responderPedCli(id) {
  const p = S.pedidosCli.find(x => x.id === id); if (!p) return;
  const r = prompt('Respuesta que ve el cliente en “Mis pedidos”:', p.respuesta || ''); if (r === null) return;
  p.respuesta = r.trim(); guardarPedCli(p, `Pedido web ${p.num}: respuesta`);
}
function pedCliAPedido(id) {
  const p = S.pedidosCli.find(x => x.id === id); if (!p) return;
  const ok = cargarEnPedido((p.items || []).map(l => ({ cod: l.cod, cant: l.cant })), p.clienteNombre, `el pedido web ${p.num}`);
  if (ok) { if (p.obs) { pedido.observaciones = (p.items || []).map(() => p.obs).join('\n'); armarPedido(); } if (p.estado === 'nuevo') { p.estado = 'preparacion'; docGuardar('pedidoscli', p, { tipo: 'Pedido de cliente', detalle: `Pedido web ${p.num}: En preparación` }).then(() => guardar('pedidosCli')); } }
}
function pedCliAPresupuesto(id) {
  const p = S.pedidosCli.find(x => x.id === id); if (!p) return;
  if (S.borrador && S.borrador.items.length && !confirm(`El cotizador ya tiene ${S.borrador.items.length} artículos. ¿Reemplazarlos por el pedido web ${p.num}?`)) return;
  if (vista === 'pedido' && typeof salirDelPedido === 'function' && !salirDelPedido()) return;
  S.borrador = borradorVacio(); if (cliente(p.clienteId)) S.borrador.clienteId = p.clienteId;
  const po = portalDe(p.clienteId); const sinD = po && po.sinD !== null && po.sinD !== undefined && po.sinD !== '' ? Number(po.sinD) : 10;
  (p.items || []).forEach(l => agregarSinPintar(l.cod, l.cant));
  S.borrador.items.forEach(l => { if (!l.D && sinD) { l.descPct = sinD; l.manual = true; calcularLinea(l, S.borrador.dolar); } });
  guardar('borrador'); ir('cotizador');
  aviso(`Pedido web ${p.num} pasado al cotizador con los descuentos del cliente. Revisá y guardá el presupuesto.`, 'ok');
}
async function resolverSugCli(id, aceptar) {
  const s = S.sugCli.find(x => x.id === id); if (!s) return;
  if (aceptar) {
    if (!confirm(`¿Cargar ${s.sugerido} como reemplazo de ${s.cod}? Se ofrece en el cotizador para todos.`)) return;
    if (!await sumarReemplazo(s.cod, s.sugerido)) return;
  }
  s.estado = aceptar ? 'aceptada' : 'descartada';
  if (!await docGuardar('sugcli', s, { tipo: 'Sugerencia de cliente', detalle: `${s.clienteNombre}: ${s.cod} → ${s.sugerido} ${s.estado}` })) return;
  guardar('sugCli'); pintar(); aviso(aceptar ? 'Reemplazo cargado' : 'Sugerencia descartada', 'ok');
}
