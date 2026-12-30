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
/* repinta sin mover la pantalla de lugar */
function ocQuieto() {
  const els = [document.scrollingElement, document.getElementById('main'), document.querySelector('.contenido')].filter(Boolean), pos = els.map(e => e.scrollTop);
  pintar(); els.forEach((e, i) => { e.scrollTop = pos[i]; });
}
function vistaCompletarOC() {
  const r = repartoCompletarOC(), cls = clientesOC(), pri = ocPrimeros();
  const ent = r.filter(x => x.entera).length, u = r.reduce((a, x) => a + x.u, 0);
  const selN = r.filter(x => oc.cSel.has(x.o.id)).length, todas = r.length && selN === r.length;
  return `<div class="panel" style="margin-bottom:12px">
    <div class="fila" style="gap:8px;flex-wrap:wrap;align-items:center">
      <span class="muted">Orden</span><select class="in" style="width:250px;flex:none" onchange="oc.cOrden=this.value;this.blur();ocQuieto()">${Object.entries(OC_ORDENES).map(([k, v]) => `<option value="${k}" ${oc.cOrden === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <button class="btn chico" style="flex:none;width:150px" title="Invertir el orden por fecha" onclick="oc.cOrden=oc.cOrden==='vieja'?'nueva':'vieja';ocQuieto()">⇅ ${oc.cOrden === 'nueva' ? 'Más nueva primero' : 'Más vieja primero'}</button>
      <select class="in" style="width:200px;flex:none" onchange="oc.cCli=this.value;oc.cSel=new Set();this.blur();ocQuieto()"><option value="">Todos los clientes</option>${cls.map(c => `<option ${c === oc.cCli ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      ${pri.length ? `<button class="btn chico" style="flex:none" onclick="S.ocPrimero=[];guardar('ocPrimero');pintarSeguro()">Quitar las ⭐ (${pri.length})</button>` : ''}
</div>
    <div class="fila" style="gap:18px;flex-wrap:wrap;margin-top:10px;align-items:center">
      <label class="fila" style="gap:6px;cursor:pointer"><input type="checkbox" ${todas ? 'checked' : ''} ${r.length ? '' : 'disabled'} onchange="oc.cSel=this.checked?new Set(repartoCompletarOC().map(x=>x.o.id)):new Set();this.blur();ocQuieto()"> <b>Tildar todas</b> <span class="muted">(${r.length})</span></label>
      <label class="fila" style="gap:6px;cursor:pointer"><input type="checkbox" ${oc.cSolo ? 'checked' : ''} onchange="oc.cSolo=this.checked;this.blur();ocQuieto()"> <b>Solo lo que se completa con nuestro stock</b> <span class="muted">(oculta los renglones sin stock)</span></label>
      <span style="flex:1"></span>
      <span class="fila" style="gap:8px;flex:none"><button class="btn" style="flex:none" onclick="excelCompletarOC()">⬇ Excel</button><button class="btn" style="flex:none" onclick="pdfCompletarOC()">🖨 Imprimir</button><button class="btn verde" style="flex:none" title="Poner el N° de factura de cada OC (como en la búsqueda masiva)" onclick="facturarCompletarOC()">🧾 Poner N° de factura</button>
      <button class="btn pri" style="flex:none" ${selN ? '' : 'disabled'} onclick="armarCompletarOC()">Armar pedido con las tildadas (${selN})</button></span></div>
    <div style="margin-top:8px;font-size:14px">${r.length ? `Con el stock de hoy se pueden <b>completar ${ent} OC enteras</b>${r.length - ent ? ` y <b>avanzar ${r.length - ent} parciales</b>` : ''} · <b>${fmtCant(u)} unidades</b>` : ''}
      <span class="muted" style="font-size:12px"> · Stock disponible = estantería + sobre stock, menos lo tomado en pedidos que se están armando y lo facturado desde la última actualización.</span></div></div>
    ${!r.length ? '<div class="vacio">Con el stock de hoy no hay nada para completar en las OC pendientes.</div>' : r.map(x => { const o = x.o, es = pri.includes(o.id);
      return `<div class="panel" style="margin-bottom:10px;padding:10px 12px;${es ? 'border-color:var(--amber)' : ''}">
        <div class="fila" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><label class="fila" style="gap:8px;cursor:pointer"><input type="checkbox" ${oc.cSel.has(o.id) ? 'checked' : ''} onchange="this.checked?oc.cSel.add('${o.id}'):oc.cSel.delete('${o.id}');this.blur();ocQuieto()">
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
/* pasa lo que se entrega (tildadas o todas) al rejunte y abre "Vendido · facturar": un N° de factura por OC */
function facturarCompletarOC() {
  const g = gruposExportCompletar(); if (!g.length) { aviso('No hay nada para facturar', 'err'); return; }
  const nuevo = {}; g.forEach(({ x, l }) => l.forEach(({ l: v }) => { nuevo[x.o.id + '|' + v.it.k] = v.toca; }));
  const otros = Object.keys(octSel).filter(k => !(k in nuevo));
  if (otros.length && !confirm(`Hay ${otros.length} renglón(es) tildados en otro rejunte (Buscar código / búsqueda masiva). ¿Los reemplazo por estas ${g.length} OC?`)) return;
  octSel = nuevo; octGrabar(); octFacturar();
}
/* lo que se exporta: las tildadas (si hay) o todas, agrupado por OC, solo lo que se entrega con stock */
function gruposExportCompletar() {
  let r = repartoCompletarOC(); if (r.some(x => oc.cSel.has(x.o.id))) r = r.filter(x => oc.cSel.has(x.o.id));
  return r.map(x => { const cli = (x.o.clienteId && cliente(x.o.clienteId)) || S.clientes.find(c => normalizar(c.nombre) === normalizar(x.o.clienteNombre));
    return { x, l: x.dar.map(l => { const a = infoArticulo(l.it.cod), D = String(a.D || '').trim(), pct = cli && D && D !== '-' ? descCliente(cli, D).pct : null;
      return { l, a, D: D && D !== '-' ? D : '', pct: pct === null || pct === undefined ? null : Number(pct) }; }) }; }).filter(g => g.l.length);
}
function txtPct(v) { return v === null ? '—' : fmt(v, v % 1 ? 1 : 0) + '%'; }
function nombreCompletar(ext, g) { const cl = [...new Set(g.map(x => x.x.o.clienteNombre))]; return ('Completar ordenes ' + (cl.length === 1 ? cl[0] : '') + ' ' + hoyISO()).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext; }
/* Excel con el formato del cruce de la búsqueda masiva: una fila por renglón, con filtro, en el orden elegido */
function excelCompletarOC() {
  const g = gruposExportCompletar(); if (!g.length) { aviso('No hay nada para completar', 'err'); return; }
  const aoa = [['OC', 'Fecha OC', 'Cliente', 'MP', 'Código', 'Descripción', 'N° desc.', '% desc.', 'Pedido en OC', 'Pendiente', 'Cantidad a facturar', 'Sigue faltando', 'Ubicación', 'Ubic. sobre stock', 'Disponible', 'Resultado']];
  g.forEach(({ x, l }) => l.forEach(({ l: v, a, D, pct }) => { const st = numStock(a.stock);
    aoa.push([String(numOC(x.o)), fechaAR(x.o.fecha), x.o.clienteNombre, x.o.mp ? 'MP' : '', valorCelda(v.it.cod), v.it.desc || a.desc || '', D, pct === null ? '' : pct / 100,
      Number(v.it.cant) || 0, v.falta, v.toca, v.falta - v.toca, a.ubic || '', octSobre(a).replace(/\n/g, ' · '), st === null ? '' : st, x.entera ? 'Se completa entera' : 'Parcial']); }));
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [9, 11, 22, 5, 13, 32, 9, 8, 11, 9, 10, 12, 11, 22, 7, 18].map(w => ({ wch: w }));
  for (let r = 1; r < aoa.length; r++) { const c = ws[XLSX.utils.encode_cell({ r, c: 7 })]; if (c && typeof c.v === 'number') c.z = '0.0%'; }
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Completar órdenes'); XLSX.writeFile(wb, nombreCompletar('xlsx', g));
}
/* PDF para el depósito: una sección por OC (como el de "Preparar entrega"), con código y % de descuento */
function pdfCompletarOC() {
  const g = gruposExportCompletar(); if (!g.length) { aviso('No hay nada para completar', 'err'); return; }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4' }); const W = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); doc.text('COMPLETAR ÓRDENES · ' + (S.ajustes.empresa || 'Navicam'), 40, 40); doc.text(new Date().toLocaleString('es-AR').slice(0, 17), W - 40, 40, { align: 'right' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(10); doc.text(`${g.length} ${g.length === 1 ? 'orden' : 'órdenes'} · ${g.reduce((a, x) => a + x.l.length, 0)} renglones`, 40, 64);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(70); doc.text('Orden: ' + OC_ORDENES[oc.cOrden] + (oc.cCli ? ' · Cliente: ' + oc.cCli : '') + ' · Una factura por cada orden de compra.', 40, 80);
  const body = [];
  g.forEach(({ x, l }) => { const o = x.o;
    body.push([{ content: `OC ${numOC(o)}${o.mp ? '  ·  MÁQUINA PARADA' : ''}   ·   ${o.clienteNombre}   ·   ${fechaAR(o.fecha)}   ·   ${x.entera ? 'SE COMPLETA ENTERA' : 'PARCIAL'}   ·   Factura N°: ____________`, colSpan: 9, styles: { fillColor: [215, 222, 235], fontStyle: 'bold', fontSize: 10 } }]);
    l.forEach(({ l: v, a, D, pct }) => { const st = numStock(a.stock); body.push(['', v.it.cod, D || '—', txtPct(pct), v.it.desc || a.desc || '', a.ubic || '—', octSobre(a) || '—', fmtCant(v.toca) + (v.toca < v.falta ? `\n(faltan ${fmtCant(v.falta - v.toca)})` : ''), st === null ? '—' : fmtCant(st)]); });
  });
  doc.autoTable(Object.assign({}, ESTILO_TABLA, { startY: 90, head: [['', 'Código', 'N° desc.', '% desc.', 'Descripción', 'Ubicación', 'Ubic. sobre stock', 'Cantidad', 'Dispon.']], body,
    styles: Object.assign({}, ESTILO_TABLA.styles, { fontSize: 9.5, cellPadding: 4 }), alternateRowStyles: {},
    columnStyles: { 0: { cellWidth: 22 }, 1: { font: 'courier', fontStyle: 'bold', cellWidth: 74 }, 2: { halign: 'center', fontStyle: 'bold', fontSize: 11, cellWidth: 34 }, 3: { halign: 'center', fontStyle: 'bold', cellWidth: 40 }, 5: { font: 'courier', fontStyle: 'bold', cellWidth: 62 }, 6: { cellWidth: 70, fontSize: 8.5 }, 7: { halign: 'center', fontStyle: 'bold', fontSize: 12, cellWidth: 52 }, 8: { halign: 'center', cellWidth: 54 } },
    didDrawCell: d => { if (d.section === 'body' && d.column.index === 0 && d.row.raw.length === 9) { doc.setDrawColor(60); doc.rect(d.cell.x + 6, d.cell.y + d.cell.height / 2 - 5, 10, 10); } } }));
  const n = doc.internal.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`Desarrollado por Cristian Ojeda · pág. ${i}/${n}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: 'center' }); }
  doc.save(nombreCompletar('pdf', g));
}
