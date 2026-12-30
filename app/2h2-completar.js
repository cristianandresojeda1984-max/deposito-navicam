// ============ Completar órdenes: todo lo pendiente de las OC contra nuestro stock actual ============
// Reparte el stock disponible entre las OC según el orden elegido (o las marcadas con ⭐ primero) y ofrece parciales.
const OC_ORDENES = { mp: 'Máquina parada primero, después la más vieja', vieja: 'La más vieja primero', nueva: 'La más nueva primero', completa: 'Las que más se completan', cliente: 'Por cliente' };
Object.assign(oc, { cOrden: 'mp', cCli: '', cSel: new Set(), cSolo: false });
function ocPrimeros() { return Array.isArray(S.ocPrimero) ? S.ocPrimero : []; }
function ocMarcarPrimero(id) {
  const l = ocPrimeros().filter(x => x !== id); S.ocPrimero = ocPrimeros().includes(id) ? l : [id].concat(l);
  guardar('ocPrimero'); pintarSeguro();
}
// lo que ya está tomado para esta OC en Armar pedido (y todavía no se facturó)
function ocYaEnPedido(o, it) {
  const re = new RegExp('^OC ' + String(numOC(o)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\b|\\s|$)');
  let n = 0;
  (S.pedidos || []).forEach(p => (p.items || []).forEach(l => { if (l.cod !== it.cod || !re.test(String(l.obs || ''))) return;
    n += p.estado === 'armado' ? (l.sacado || []).filter(x => x.stockV === S.metas.stock).reduce((a, x) => a + (Number(x.cant) || 0), 0) : (Number(l.cant) || 0); }));
  const cubierto = (it.fac || []).filter(x => x.sv === S.metas.stock).reduce((a, x) => a + (Number(x.c) || 0) - (Number(x.d) || 0), 0);
  return Math.max(0, n - cubierto);
}
// stock que ya está comprometido en pedidos que se están armando (lo que falta sacar)
let _resPed = null, _resPedClave = null;
function reservadoEnPedidos(cod) {
  const clave = S.metas.stock + '|' + (S.pedidos || []).length + '|' + (typeof _revPedidos !== 'undefined' ? _revPedidos : '');
  if (clave !== _resPedClave) { _resPedClave = clave; _resPed = new Map();
    (S.pedidos || []).forEach(p => { if (p.estado === 'armado') return; (p.items || []).forEach(l => { const f = Math.max(0, (Number(l.cant) || 0) - sacadoDe(l)); if (f > 0) _resPed.set(l.cod, (_resPed.get(l.cod) || 0) + f); }); }); }
  return _resPed.get(cod) || 0;
}
function repartoCompletarOC() {
  const ocs = S.ocs.filter(o => !ocFuera(o) && (!oc.cCli || o.clienteNombre === oc.cCli)).map(o => {
    const lin = (o.items || []).map(it => ({ it, falta: Math.max(0, ocPend(it) - ocYaEnPedido(o, it)) })).filter(x => x.falta > 0);
    return { o, lin };
  }).filter(x => x.lin.length);
  const disp = new Map(); const dispDe = c => { if (!disp.has(c)) { const n = numStock(infoArticulo(c).stock); disp.set(c, Math.max(0, n === null ? 0 : n)); /* lo de Armar pedido no se descuenta (solo se avisa) */ } return disp.get(c); };
  // "las que más se completan": cuánto de lo que falta hay en stock, sin contar a las demás
  ocs.forEach(x => { const f = x.lin.reduce((a, l) => a + l.falta, 0); x.cob = f ? x.lin.reduce((a, l) => a + Math.min(l.falta, dispDe(l.it.cod)), 0) / f : 0; });
  const pri = ocPrimeros();
  const cmp = {
    mp: (a, b) => (b.o.mp ? 1 : 0) - (a.o.mp ? 1 : 0) || String(a.o.fecha).localeCompare(String(b.o.fecha)),
    vieja: (a, b) => String(a.o.fecha).localeCompare(String(b.o.fecha)),
    nueva: (a, b) => String(b.o.fecha).localeCompare(String(a.o.fecha)),
    completa: (a, b) => b.cob - a.cob || String(a.o.fecha).localeCompare(String(b.o.fecha)),
    cliente: (a, b) => String(a.o.clienteNombre).localeCompare(String(b.o.clienteNombre)) || String(a.o.fecha).localeCompare(String(b.o.fecha))
  }[oc.cOrden] || ((a, b) => 0);
  ocs.sort((a, b) => { const ia = pri.indexOf(a.o.id), ib = pri.indexOf(b.o.id); if (ia !== -1 || ib !== -1) return (ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib); return cmp(a, b); });
  ocs.forEach(x => { x.lin.forEach(l => { const d = dispDe(l.it.cod); l.hay = d; l.toca = Math.min(l.falta, d); disp.set(l.it.cod, d - l.toca); });
    x.dar = x.lin.filter(l => l.toca > 0); x.entera = x.lin.every(l => l.toca >= l.falta); x.u = x.dar.reduce((a, l) => a + l.toca, 0); });
  return ocs.filter(x => x.dar.length);
}
function vistaCompletarOC() {
  const r = repartoCompletarOC(), cls = clientesOC(), pri = ocPrimeros();
  const ent = r.filter(x => x.entera).length, u = r.reduce((a, x) => a + x.u, 0);
  const selN = r.filter(x => oc.cSel.has(x.o.id)).length, todas = r.length && selN === r.length;
  return `<div class="panel" style="margin-bottom:12px"><div class="fila" style="gap:10px;flex-wrap:wrap;justify-content:space-between">
      <span class="fila" style="gap:10px;flex-wrap:wrap"><span class="muted">Orden</span><select class="in" style="max-width:330px" onchange="oc.cOrden=this.value;pintarSeguro()">${Object.entries(OC_ORDENES).map(([k, v]) => `<option value="${k}" ${oc.cOrden === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select class="in" style="max-width:220px" onchange="oc.cCli=this.value;pintarSeguro()"><option value="">Todos los clientes</option>${cls.map(c => `<option ${c === oc.cCli ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
        <button class="btn chico" title="Cambiar el orden por fecha" onclick="oc.cOrden=oc.cOrden==='vieja'?'nueva':'vieja';pintarSeguro()">⇅ ${oc.cOrden === 'nueva' ? 'Más nueva primero' : oc.cOrden === 'vieja' ? 'Más vieja primero' : 'Por fecha'}</button>
        ${pri.length ? `<button class="btn chico" onclick="S.ocPrimero=[];guardar('ocPrimero');pintarSeguro()">Quitar las ⭐ (${pri.length})</button>` : ''}</span>
      <span class="fila" style="gap:8px"><button class="btn" onclick="excelCompletarOC()">⬇ Excel</button><button class="btn" onclick="pdfCompletarOC()">🖨 Imprimir</button>
        <button class="btn pri" ${selN ? '' : 'disabled'} onclick="armarCompletarOC()">Armar pedido con las tildadas (${selN})</button></span></div>
    <div class="fila" style="gap:18px;flex-wrap:wrap;margin-top:10px">
      <label class="fila" style="gap:6px;cursor:pointer"><input type="checkbox" ${todas ? 'checked' : ''} ${r.length ? '' : 'disabled'} onchange="oc.cSel=this.checked?new Set(repartoCompletarOC().map(x=>x.o.id)):new Set();pintarSeguro()"> <b>Tildar todas</b> <span class="muted">(${r.length})</span></label>
      <label class="fila" style="gap:6px;cursor:pointer"><input type="checkbox" ${oc.cSolo ? 'checked' : ''} onchange="oc.cSolo=this.checked;pintarSeguro()"> <b>Solo lo que se completa con nuestro stock</b> <span class="muted">(oculta los renglones sin stock)</span></label></div>
    <div style="margin-top:8px;font-size:14px">${r.length ? `Con el stock de hoy se pueden <b>completar ${ent} OC enteras</b>${r.length - ent ? ` y <b>avanzar ${r.length - ent} parciales</b>` : ''} · <b>${fmtCant(u)} unidades</b>` : ''}
      <span class="muted" style="font-size:12px"> · Stock disponible = estantería + sobre stock, menos lo tomado en pedidos que se están armando y lo facturado desde la última actualización.</span></div></div>
    ${!r.length ? '<div class="vacio">Con el stock de hoy no hay nada para completar en las OC pendientes.</div>' : r.map(x => { const o = x.o, es = pri.includes(o.id);
      return `<div class="panel" style="margin-bottom:10px;padding:10px 12px;${es ? 'border-color:var(--amber)' : ''}">
        <div class="fila" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><label class="fila" style="gap:8px;cursor:pointer"><input type="checkbox" ${oc.cSel.has(o.id) ? 'checked' : ''} onchange="this.checked?oc.cSel.add('${o.id}'):oc.cSel.delete('${o.id}');pintarSeguro()">
          <span><b>OC ${esc(numOC(o))}</b>${o.mp ? ' <span class="tag t-red">🚨 MP</span>' : ''} · ${esc(o.clienteNombre)} <span class="muted">· ${fechaAR(o.fecha)}</span></span></label>
          <span class="fila" style="gap:6px">${x.entera ? '<span class="tag t-green">✅ se completa entera</span>' : `<span class="tag t-amber">parcial · ${x.dar.length} de ${x.lin.length} renglones</span>`}
            <button class="btn chico ${es ? 'pri' : ''}" title="${es ? 'Sacar de los primeros' : 'Pasarla adelante de todas'}" onclick="ocMarcarPrimero('${o.id}')">⭐ ${es ? 'Primera' : 'Primero'}</button>
            <button class="btn chico" onclick="ir('ordenes',{abrir:'${o.id}'})">Ver OC</button><button class="btn chico" onclick="oc.cSel=new Set(['${o.id}']);armarCompletarOC()">Armar pedido</button></span></div>
        <table class="t" style="margin-top:6px"><tr><th>Código</th><th>Descripción</th><th>Ubicación</th><th class="der">Falta</th><th class="der">Hay</th><th class="der">Le toca</th><th></th></tr>
        ${x.lin.filter(l => !oc.cSolo || l.toca > 0).map(l => { const a = infoArticulo(l.it.cod); return `<tr style="${l.toca ? '' : 'opacity:.5'}"><td class="num" style="color:var(--amber)">${esc(l.it.cod)}</td><td style="font-size:12px">${esc(l.it.desc || a.desc || '')}</td><td class="num">${esc(a.ubic || '—')}</td>
          <td class="der">${fmtCant(l.falta)}</td><td class="der">${fmtCant(l.hay)}</td><td class="der"><b>${l.toca ? fmtCant(l.toca) : '—'}</b></td>
          <td>${!l.toca ? '<span class="muted" style="font-size:12px">sin stock</span>' : l.toca < l.falta ? `<span class="tag t-amber">faltan ${fmtCant(l.falta - l.toca)}</span>` : ''}</td></tr>`; }).join('')}</table></div>`; }).join('')}`;
}
function armarCompletarOC() {
  const r = repartoCompletarOC().filter(x => oc.cSel.has(x.o.id));
  if (!r.length) { aviso('Tildá al menos una OC', 'err'); return; }
  const cls = [...new Set(r.map(x => x.o.clienteNombre))];
  if (cls.length > 1) { aviso('Armar pedido va por cliente: tildá OC de un solo cliente (' + cls.join(', ') + ')', 'err'); return; }
  const filas = []; r.forEach(x => x.dar.forEach(l => filas.push({ cod: l.it.cod, cant: l.toca, obs: `OC ${numOC(x.o)}` + (l.it.ped ? ' · ' + l.it.ped : '') })));
  oc.cSel = new Set();
  cargarEnPedido(filas, cls[0], r.length === 1 ? `la OC ${numOC(r[0].o)}` : `${r.length} OC (${r.map(x => numOC(x.o)).join(', ')})`);
}
function filasExportCompletar() {
  let r = repartoCompletarOC(); if (r.some(x => oc.cSel.has(x.o.id))) r = r.filter(x => oc.cSel.has(x.o.id));   /* con tildadas: solo esas */
  const out = []; r.forEach(x => x.lin.forEach(l => { if (l.toca > 0) { const a = infoArticulo(l.it.cod); out.push([numOC(x.o), x.o.clienteNombre, fechaAR(x.o.fecha), x.o.mp ? 'MP' : '', l.it.cod, l.it.desc || a.desc || '', a.ubic || '', l.falta, l.toca, l.falta - l.toca, x.entera ? 'Entera' : 'Parcial', a.D || '']); } }));
  return out;
}
function excelCompletarOC() {
  const f = filasExportCompletar(); if (!f.length) { aviso('No hay nada para completar', 'err'); return; }
  const ws = XLSX.utils.aoa_to_sheet([['OC', 'Cliente', 'Fecha OC', 'MP', 'Código', 'Descripción', 'Ubicación', 'Falta', 'Le toca', 'Sigue faltando', 'OC', 'Cód. desc.']].concat(f.map(r => { r[4] = valorCelda(r[4]); return r; })));
  ws['!cols'] = [10, 26, 10, 5, 14, 34, 10, 7, 8, 9, 8, 9].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Completar órdenes'); XLSX.writeFile(wb, 'Completar ordenes ' + hoyISO() + '.xlsx');
}
function pdfCompletarOC() {
  const f = filasExportCompletar(); if (!f.length) { aviso('No hay nada para completar', 'err'); return; }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFontSize(14); doc.text('Completar órdenes de compra · ' + new Date().toLocaleDateString('es-AR'), 40, 40);
  doc.setFontSize(9); doc.text('Orden: ' + OC_ORDENES[oc.cOrden] + (oc.cCli ? ' · Cliente: ' + oc.cCli : ''), 40, 56);
  doc.autoTable({ startY: 66, head: [['OC', 'Cliente', 'Código', 'D', 'Descripción', 'Ubic.', 'Le toca', 'OK']], body: f.map(r => [r[0] + (r[3] ? ' MP' : ''), r[1], r[4], r[11] || '—', r[5], r[6], fmtCant(r[8]) + (r[9] ? ` (faltan ${fmtCant(r[9])})` : ''), '']),
    styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [40, 50, 70] }, columnStyles: { 2: { font: 'courier', fontStyle: 'bold' }, 3: { halign: 'center', fontStyle: 'bold', cellWidth: 22 }, 7: { cellWidth: 26 } } });
  pieDePagina(doc, 'Completar órdenes · ' + new Date().toLocaleString('es-AR'));
  doc.save('Completar ordenes ' + hoyISO() + '.pdf');
}
