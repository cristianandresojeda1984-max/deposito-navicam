// ============ Reservas ============
// Se le reserva un repuesto a un cliente por unos días (7 por defecto) con un precio pactado (pesos + IVA).
// No descuenta stock: solo informa. Al vencerse queda "vencida" (en rojo) hasta que se libere, se extienda o se marque vendida.
const rv = { tab: 'activas', q: '' };
const EST_RV = { activa: ['Activa', 't-green'], vencida: ['Vencida', 't-red'], vendida: ['Vendida', 't-gris'], liberada: ['Liberada', 't-gris'], armada: ['Pedido armado', 't-violet'] };
const RV_CERR = ['vendida', 'liberada', 'armada'];   /* van al Histórico */
function rvEstado(r) { if (RV_CERR.includes(r.estado)) return r.estado; return r.vence && r.vence < hoyISO() ? 'vencida' : 'activa'; }
function rvVigentes(cod) { return (S.reservas || []).filter(r => ['activa', 'vencida'].includes(rvEstado(r)) && (!cod || r.cod === cod)); }
function rvDiasRestan(r) { return diasEntre(hoyISO(), r.vence); }
// lo que llegó de un pedido a Iveco para un cliente y todavía no se le entregó: también cuenta como reservado
function rvLlegados(cod) { return (S.pediv || []).filter(l => l.llego && !l.entr && l.cod && String(l.cliente || '').trim() && !/^\s*stock\b/i.test(l.cliente) && (!cod || l.cod === cod)); }
function rvUnidades(cod) { return rvVigentes(cod).reduce((a, r) => a + (Number(r.cant) || 0), 0) + rvLlegados(cod).reduce((a, l) => a + (Number(l.cant) || 0), 0); }

// ---------- en la ficha de la Lista de precios ----------
function rvBadgeFicha(cod) {
  const l = rvVigentes(cod), ll = rvLlegados(cod); if (!l.length && !ll.length) return '';
  const venc = l.some(r => rvEstado(r) === 'vencida');
  return `<button class="rv-badge ${venc ? 'rv-venc' : ''}" onclick="verReservasCod('${esc(cod)}')" title="${venc ? 'Hay una reserva vencida · ' : ''}Tocá para ver las reservas">🔖 Reservado</button>`;
}
function verReservasCod(cod) {
  const l = rvVigentes(cod);
  abrirModal(`<h3 style="margin-top:0">🔖 Reservas de <span class="num" style="color:var(--amber)">${esc(cod)}</span></h3>
    <div class="muted" style="margin:-4px 0 10px">${esc(infoArticulo(cod).desc || '')}</div>
    ${l.length ? rvTabla(l, true) : (rvLlegados(cod).length ? '' : '<div class="vacio">No tiene reservas vigentes.</div>')}
    ${rvLlegados(cod).length ? `<h4 style="margin:14px 0 6px">📦 Llegó de un pedido a Iveco para un cliente (sin entregar)</h4>${rvTablaLlegados(rvLlegados(cod), true)}<div class="muted" style="font-size:12px;margin-top:4px">Deja de figurar reservado cuando se marca “Entregado” en Pedidos a Iveco.</div>` : ''}
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn pri" onclick="formReserva('${esc(cod)}')">＋ Nueva reserva</button></div>`);
}

// ---------- alta / edición ----------
function formReserva(cod, id) {
  const r = id ? S.reservas.find(x => x.id === id) : null; if (r) cod = r.cod;
  const a = infoArticulo(cod), pr = precioLista(a);
  // el descuento que se le cotizó en la ficha (casillero Descuento %) pasa solo a la reserva
  const dtoFicha = !r && typeof lp !== 'undefined' && lp.ficha === cod ? Math.min(100, Math.max(0, Number(lp.dto) || 0)) : 0;
  abrirModal(`<h3 style="margin-top:0">🔖 ${r ? 'Editar reserva' : 'Reservar'}</h3>
    <div style="margin-bottom:10px"><b class="num" style="color:var(--amber)">${esc(cod)}</b> ${esc(a.desc || '')} <span class="muted">· existencia ${fmt(Math.max(0, numStock(a.stock) || 0), 0)}${pr ? ' · P.Vta. ' + plata(pr) : ''}</span></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div class="campo" style="grid-column:span 2"><span class="lbl">Cliente *</span><input class="in" id="rvCli" list="rvCliList" autocomplete="off" value="${esc(r ? r.cliente : '')}" oninput="rvSugCli()"><datalist id="rvCliList"></datalist></div>
      <div class="campo"><span class="lbl">Teléfono (opcional)</span><input class="in" id="rvTel" value="${esc(r ? r.tel || '' : '')}"></div>
      <div class="campo"><span class="lbl">Cantidad</span><input class="in" id="rvCant" type="number" min="1" step="1" value="${r ? r.cant : 1}"></div>
      <div class="campo"><span class="lbl">Descuento %</span><input class="in num" id="rvDto" inputmode="decimal" value="${r ? String(rvDto(r) || 0).replace('.', ',') : String(dtoFicha).replace('.', ',')}" oninput="rvDesdeDto()"></div>
      <div class="campo"><span class="lbl">Precio pactado c/u ($ + IVA)</span><input class="in num" id="rvPrecio" inputmode="decimal" value="${r ? String(r.precio).replace('.', ',') : (pr ? String(r2(pr * (1 - dtoFicha / 100))).replace('.', ',') : '')}" oninput="rvDesdePrecio()"><span class="muted" style="font-size:12px">lista ${plata(r && r.lista ? r.lista : pr)}</span></div>
      <div class="campo"><span class="lbl">Días de reserva</span><input class="in" id="rvDias" type="number" min="1" step="1" value="${r ? r.dias : 7}" oninput="rvPintarVence()"><span class="muted" id="rvVenceTxt" style="font-size:12px"></span></div>
      <div class="campo"><span class="lbl">Vendedor</span><input class="in" id="rvVend" value="${esc(r ? r.vend || '' : (typeof pdVendedor === 'function' ? pdVendedor() : usuarioActual() || ''))}"></div>
      <div class="campo"><span class="lbl">Observación (opcional)</span><input class="in" id="rvObs" value="${esc(r ? r.obs || '' : '')}"></div></div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="guardarReserva('${esc(cod)}','${r ? r.id : ''}')">${r ? 'Guardar' : '🔖 Reservar'}</button></div>`);
  document.getElementById('rvDias').dataset.desde = r ? r.desde : hoyISO();
  document.getElementById('rvPrecio').dataset.lista = (r && r.lista) || pr || 0;
  rvPintarVence(); setTimeout(() => document.getElementById('rvCli').focus(), 50);
}
// descuento sobre el P.Vta. de lista (el de cuando se reservó)
function rvDto(r) { const l = Number(r.lista) || precioLista(infoArticulo(r.cod)); return l > 0 && r.precio > 0 ? r2((1 - r.precio / l) * 100) : null; }
function rvNum(v) { return Number(String(v).trim().replace(/\./g, '').replace(',', '.')) || 0; }
function rvDesdeDto() { const p = document.getElementById('rvPrecio'), l = Number(p.dataset.lista) || 0; if (!l) return; const d = rvNum(document.getElementById('rvDto').value); p.value = String(r2(l * (1 - d / 100))).replace('.', ','); }
function rvDesdePrecio() { const p = document.getElementById('rvPrecio'), l = Number(p.dataset.lista) || 0; if (!l) return; const v = rvNum(p.value); document.getElementById('rvDto').value = v > 0 ? String(r2((1 - v / l) * 100)).replace('.', ',') : ''; }
function rvPintarVence() {
  const d = document.getElementById('rvDias'), t = document.getElementById('rvVenceTxt'); if (!d || !t) return;
  const n = Math.max(1, Math.round(Number(d.value) || 0)); t.textContent = 'vence el ' + fechaAR(sumarDias(d.dataset.desde || hoyISO(), n));
}
function rvSugCli() {
  const v = document.getElementById('rvCli').value, q = normalizar(v), dl = document.getElementById('rvCliList');
  if (q.length >= 2 && typeof nombresClientesPd === 'function') { const l = []; for (const [n, nom] of nombresClientesPd()) { if (n.includes(q)) { l.push(nom); if (l.length >= 15) break; } } dl.innerHTML = l.map(n => `<option value="${esc(n)}">`).join(''); }
  const tel = document.getElementById('rvTel'); const t = typeof telDeCliente === 'function' ? telDeCliente(v) : ''; if (t && !tel.value) tel.value = t;
}
async function guardarReserva(cod, id) {
  const ant = id ? S.reservas.find(x => x.id === id) : null;
  const g = k => document.getElementById(k).value.trim();
  const cliente = g('rvCli').toUpperCase(), cant = Math.round(Number(g('rvCant')) || 0), dias = Math.round(Number(g('rvDias')) || 0);
  const precio = r2(rvNum(g('rvPrecio'))), lista = r2(Number(document.getElementById('rvPrecio').dataset.lista) || 0);
  if (!cliente) { aviso('Poné el cliente', 'err'); return; }
  if (!(cant > 0)) { aviso('Poné la cantidad', 'err'); return; }
  if (!(dias > 0)) { aviso('Poné los días de reserva', 'err'); return; }
  const desde = ant ? ant.desde : hoyISO();
  const d = Object.assign({}, ant || {}, { id: ant ? ant.id : 'rv' + uid(), cod, desc: infoArticulo(cod).desc || (ant && ant.desc) || '', cliente, tel: g('rvTel'), cant, precio, lista, dto: lista > 0 && precio > 0 ? r2((1 - precio / lista) * 100) : '', dias, desde, vence: sumarDias(desde, dias),
    vend: g('rvVend').toUpperCase(), obs: g('rvObs'), estado: ant && RV_CERR.includes(ant.estado) ? ant.estado : 'activa', cerrado: ant ? ant.cerrado || '' : '', creado: ant ? ant.creado : Date.now() });
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'reservas', fusionar: true, docs: [d], reg: { tipo: 'Reserva', detalle: `${ant ? 'Editada' : 'Nueva'}: ${cant} × ${cod} para ${cliente} · ${plata(precio)} c/u${lista > 0 ? ` (${fmt(r2((1 - precio / lista) * 100))}% dto)` : ''} · hasta ${fechaAR(d.vence)}` } }, 'Guardando reserva…')) return;
  const k = S.reservas.findIndex(x => x.id === d.id); if (k === -1) S.reservas.push(d); else S.reservas[k] = d;
  guardar('reservas'); cerrarModal(); pintarAvisoRv(); aviso(`🔖 Reservado hasta el ${fechaAR(d.vence)}`, 'ok');
  if (typeof lpFicha === 'function' && document.getElementById('lpFicha')) lpFicha(); if (vista === 'reservas') pintar();
}
async function rvCambiar(id, cambio, txt) {
  const r = S.reservas.find(x => x.id === id); if (!r) return;
  const d = Object.assign({}, r, cambio);
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'reservas', fusionar: true, docs: [d], reg: { tipo: 'Reserva', detalle: `${txt}: ${r.cant} × ${r.cod} · ${r.cliente}` } }, 'Guardando…')) return;
  Object.assign(r, d); guardar('reservas'); pintarAvisoRv(); aviso(txt, 'ok');
  if (document.querySelector('.modal-fondo,#modal') && typeof cerrarModal === 'function' && cambio.estado) { cerrarModal(); if (rvVigentes(r.cod).length) verReservasCod(r.cod); }
  if (typeof lpFicha === 'function' && document.getElementById('lpFicha')) lpFicha(); if (vista === 'reservas') pintar();
}
function rvVendida(id) { if (confirm('¿Marcar la reserva como vendida?')) rvCambiar(id, { estado: 'vendida', cerrado: hoyISO() }, 'Reserva marcada como vendida'); }
function rvLiberar(id) { if (confirm('¿Liberar la reserva? Deja de figurar como reservado.')) rvCambiar(id, { estado: 'liberada', cerrado: hoyISO() }, 'Reserva liberada'); }
function rvExtender(id) { const r = S.reservas.find(x => x.id === id); if (!r) return; const base = r.vence && r.vence > hoyISO() ? r.vence : hoyISO(); const vence = sumarDias(base, 7); rvCambiar(id, { vence, dias: diasEntre(r.desde, vence), estado: 'activa' }, `Reserva extendida hasta el ${fechaAR(vence)}`); }
async function rvBorrar(id) {
  const r = S.reservas.find(x => x.id === id); if (!r || !confirm(`¿Borrar la reserva de ${r.cliente}?`)) return;
  if (!await remoto({ tipo: 'borrarDoc', tabla: 'reservas', docId: id, reg: { tipo: 'Reserva', detalle: `Borrada: ${r.cant} × ${r.cod} · ${r.cliente}` } }, 'Borrando…')) return;
  S.reservas = S.reservas.filter(x => x.id !== id); guardar('reservas'); pintarAvisoRv(); cerrarModal(); if (vista === 'reservas') pintar(); if (typeof lpFicha === 'function' && document.getElementById('lpFicha')) lpFicha();
}

// ---------- tabla y panel ----------
function rvTabla(l, enModal) {
  return `<div class="tabla-scroll"><table class="t"><tr><th>Vence</th><th>Cliente</th>${enModal ? '' : '<th>Código</th>'}<th class="der">Cant.</th><th class="der">Dto.</th><th class="der">Precio pactado</th><th class="der">Total + IVA</th><th>Estado</th>${enModal ? '' : '<th></th>'}</tr>
    ${l.map(r => { const e = rvEstado(r), dr = rvDiasRestan(r); return `<tr>
      <td>${fechaAR(r.vence)}<div class="muted" style="font-size:11px">${['activa', 'vencida'].includes(e) ? (dr >= 0 ? (dr === 0 ? 'vence hoy' : `faltan ${dr} día${dr === 1 ? '' : 's'}`) : `vencida hace ${-dr} día${dr === -1 ? '' : 's'}`) : (e === 'armada' ? 'pedido armado ' + fechaAR(r.cerrado) : e === 'vendida' ? 'vendida ' + fechaAR(r.cerrado) : e === 'liberada' ? 'liberada ' + fechaAR(r.cerrado) : 'desde ' + fechaAR(r.desde))}</div></td>
      <td><b>${esc(r.cliente)}</b>${r.tel ? `<div class="muted" style="font-size:11px">📞 ${esc(r.tel)}</div>` : ''}${r.vend ? `<div class="muted" style="font-size:11px">${esc(r.vend)}</div>` : ''}${r.obs ? `<div class="muted" style="font-size:11px">${esc(r.obs)}</div>` : ''}</td>
      ${enModal ? '' : `<td><a href="#" class="num" style="color:var(--amber)" onclick="verReservasCod('${esc(r.cod)}');return false">${esc(r.cod)}</a><div class="muted" style="font-size:11px">${esc(r.desc || infoArticulo(r.cod).desc || '')}</div></td>`}
      <td class="der"><b>${fmtCant(r.cant)}</b></td><td class="der"><b>${(d => d === null ? '—' : fmt(d) + '%')(rvDto(r))}</b></td><td class="der num">${plata(r.precio)}${r.lista ? `<div class="muted" style="font-size:11px">lista ${plata(r.lista)}</div>` : ''}</td><td class="der num">${plata(r2(r.precio * r.cant))}</td>
      <td><span class="tag ${EST_RV[e][1]}">${EST_RV[e][0]}</span></td>
      ${enModal ? `</tr><tr><td colspan="7" style="border-top:0;padding-top:0">` : '<td>'}<div class="fila" style="gap:4px;flex-wrap:wrap;justify-content:flex-end;${enModal ? '' : 'min-width:150px'}">${['activa', 'vencida'].includes(e) ? `<button class="btn chico verde" title="Se vendió" onclick="rvVendida('${r.id}')">✔ Vendida</button> <button class="btn chico" title="Sumar 7 días" onclick="rvExtender('${r.id}')">+7 días</button> <button class="btn chico" onclick="rvLiberar('${r.id}')">Liberar</button> ` : e === 'armada' ? `<button class="btn chico" title="Volver a Activas (si el pedido no se hizo)" onclick="rvReactivar('${r.id}')">↩ Reactivar</button> ` : ''}<button class="btn chico" title="Editar" onclick="formReserva('${esc(r.cod)}','${r.id}')">✎</button> <button class="btn chico" title="Borrar" onclick="rvBorrar('${r.id}')">✕</button></div></td></tr>`; }).join('')}</table></div>`;
}
function rvTablaLlegados(l, enModal) {
  return `<div class="tabla-scroll"><table class="t"><tr><th>Llegó</th><th>Cliente</th>${enModal ? '' : '<th>Código</th>'}<th class="der">Cant.</th><th>Pedido</th><th>Vendedor</th></tr>
    ${l.map(x => `<tr><td>${fechaAR(x.llego)}<div class="muted" style="font-size:11px">hace ${Math.max(0, diasEntre(x.llego, hoyISO()))} día${diasEntre(x.llego, hoyISO()) === 1 ? '' : 's'}</div></td><td><b>${esc(x.cliente)}</b>${x.tel ? `<div class="muted" style="font-size:11px">📞 ${esc(x.tel)}</div>` : ''}</td>
      ${enModal ? '' : `<td><a href="#" class="num" style="color:var(--amber)" onclick="verReservasCod('${esc(x.cod)}');return false">${esc(x.cod)}</a><div class="muted" style="font-size:11px">${esc(x.desc || infoArticulo(x.cod).desc || '')}</div></td>`}
      <td class="der"><b>${fmtCant(x.cant)}</b></td><td>${esc(x.ro)}</td><td>${esc(x.vend || '')}</td></tr>`).join('')}</table></div>`;
}
VISTAS.reservas = function () {
  const q = normalizar(rv.q);
  const todas = (S.reservas || []).slice();
  const n = k => todas.filter(r => k === 'cerradas' ? RV_CERR.includes(rvEstado(r)) : rvEstado(r) === (k === 'activas' ? 'activa' : 'vencida')).length;
  if (rv.tab === 'llegados') {
    let ll = rvLlegados(); if (q) ll = ll.filter(x => normalizar(x.cliente + ' ' + x.cod + ' ' + (x.desc || '') + ' ' + x.ro + ' ' + (x.vend || '')).includes(q));
    ll.sort((a, b) => String(a.llego).localeCompare(String(b.llego)));
    return rvPintarPanel(n, ll.length ? `<div class="panel" style="padding:0">${rvTablaLlegados(ll)}</div><div class="muted" style="font-size:12px;margin-top:6px">Mercadería pedida para un cliente que ya llegó y todavía no se entregó: cuenta como reservada. Se libera al marcarla “Entregado” en Pedidos a Iveco.</div>` : '<div class="vacio">No hay mercadería llegada para clientes sin entregar.</div>');
  }
  let l = todas.filter(r => rv.tab === 'cerradas' ? RV_CERR.includes(rvEstado(r)) : rv.tab === 'vencidas' ? rvEstado(r) === 'vencida' : rv.tab === 'todas' ? true : rvEstado(r) === 'activa');
  if (q) l = l.filter(r => normalizar(r.cliente + ' ' + r.cod + ' ' + (r.desc || '') + ' ' + (r.tel || '') + ' ' + (r.vend || '')).includes(q));
  l.sort((a, b) => rv.tab === 'cerradas' ? String(b.cerrado || b.desde).localeCompare(String(a.cerrado || a.desde)) : String(a.vence).localeCompare(String(b.vence)));
  rvPintarPanel(n, l.length ? rvAgrupado(l) : `<div class="vacio">${todas.length ? 'No hay reservas con ese filtro.' : 'Todavía no hay reservas. Se cargan con el botón “🔖 Reservar” de la ficha en la Lista de precios.'}</div>`);
};
// agrupado por cliente, con "Armar pedido" para cuando viene a retirar
function rvAgrupado(l) {
  const g = new Map(); l.forEach(r => { const k = normalizar(r.cliente); if (!g.has(k)) g.set(k, { cliente: r.cliente, l: [] }); g.get(k).l.push(r); });
  return [...g.values()].map(({ cliente, l }) => { const tot = l.reduce((a, r) => a + r2(r.precio * r.cant), 0), vig = l.filter(r => ['activa', 'vencida'].includes(rvEstado(r)));
    return `<div class="panel" style="padding:0;margin-bottom:10px"><div class="fila" style="gap:10px;flex-wrap:wrap;padding:10px 12px;border-bottom:1px solid var(--line)">
      <b style="font-size:15px">${esc(cliente)}</b><span class="muted">${l.length} reserva${l.length === 1 ? '' : 's'} · ${fmtCant(l.reduce((a, r) => a + r.cant, 0))} u. · ${plata(tot)} + IVA</span>
      ${vig.length ? `<button class="btn chico azul" style="margin-left:auto" title="Pasa estas reservas a Armar pedido, para cuando viene a retirar" onclick="rvArmarPedido('${esc(normalizar(cliente))}')">☑ Armar pedido para retirar</button>` : ''}</div>
      ${rvTabla(l)}</div>`; }).join('');
}
function rvArmarPedido(k) {
  const l = rvVigentes().filter(r => normalizar(r.cliente) === k); if (!l.length) return;
  if (!cargarEnPedido(l.map(r => ({ cod: r.cod, cant: Number(r.cant) || 1, obs: `Reserva · ${plata(r.precio)} c/u` + (rvDto(r) ? ` (${fmt(rvDto(r))}% dto)` : '') })), l[0].cliente, `las reservas de ${l[0].cliente}`)) return;
  rvPasarHistorico(l);
}
/* al armar el pedido, las reservas salen de Activas y quedan en el Histórico */
async function rvPasarHistorico(l) {
  const docs = l.map(r => Object.assign({}, r, { estado: 'armada', cerrado: hoyISO() }));
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'reservas', fusionar: true, docs, reg: { tipo: 'Reserva', detalle: `Pedido armado para ${l[0].cliente}: ${l.map(r => r.cant + ' × ' + r.cod).join(', ')}` } })) return;
  docs.forEach(d => { const r = S.reservas.find(x => x.id === d.id); if (r) Object.assign(r, d); });
  guardar('reservas'); pintarAvisoRv();
}
function rvReactivar(id) { if (confirm('¿Volver la reserva a Activas?')) rvCambiar(id, { estado: 'activa', cerrado: '' }, 'Reserva reactivada'); }
function rvPintarPanel(n, cuerpo) {
  const t = (k, txt) => `<button class="btn ${rv.tab === k ? 'pri' : ''}" onclick="rv.tab='${k}';pintar()">${txt}</button>`;
  main(`<div class="cab"><div><h1>Reservas</h1><p>Repuestos reservados para un cliente con precio pactado. No descuentan stock acá (los clientes del portal sí lo ven como sin stock, salvo lo que sobre). Se cargan desde la ficha de la Lista de precios (🔖 Reservar).</p></div>
    <div class="acciones">${t('activas', `Activas (${n('activas')})`)}${t('vencidas', `Vencidas (${n('vencidas')})`)}${t('llegados', `Llegó para clientes (${rvLlegados().length})`)}${t('cerradas', `Histórico (${n('cerradas')})`)}${t('todas', 'Todas')}</div></div>
    <div class="panel" style="margin-bottom:10px;padding:10px 12px"><input class="in" id="rvQ" style="max-width:320px" placeholder="Cliente, código, teléfono o vendedor" value="${esc(rv.q)}" oninput="rv.q=this.value;clearTimeout(window._rvq);window._rvq=setTimeout(()=>{pintar();const i=document.getElementById('rvQ');i.focus();i.setSelectionRange(i.value.length,i.value.length)},300)"></div>
    ${cuerpo}`);
}
// numerito en el menú: reservas vigentes (rojo si hay vencidas)
function pintarAvisoRv() {
  const b = document.querySelector('.nav[data-v=reservas]'); if (!b) return;
  const l = rvVigentes(), venc = l.filter(r => rvEstado(r) === 'vencida').length;
  let c = b.querySelector('.nav-cuenta');
  if (!l.length) { if (c) c.remove(); return; }   // lo llegado para clientes se ve en su pestaña (ya avisa Pedidos a Iveco)
  if (!c) { c = document.createElement('span'); c.className = 'nav-cuenta'; b.appendChild(c); }
  c.textContent = l.length; c.style.color = venc ? 'var(--red)' : ''; c.style.borderColor = venc ? 'var(--red)' : '';   // discreto, como Pedidos a Iveco; en rojo si hay vencidas
  c.title = venc ? `${venc} reserva${venc > 1 ? 's' : ''} vencida${venc > 1 ? 's' : ''} (de ${l.length} vigentes)` : `${l.length} reserva${l.length > 1 ? 's' : ''} vigente${l.length > 1 ? 's' : ''}`;
}
