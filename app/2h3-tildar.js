// ============ Tildar artículos de varias OC (desde "Buscar código") ============
// Se van tildando renglones de distintas órdenes; la cantidad arranca con lo que alcanza el stock (editable).
// Después: PDF para el depósito, Excel para el cliente y "Facturar": una factura por OC.
const _octK = 'navicam_octild';
function octLeer() { try { const v = JSON.parse(localStorage.getItem(_octK) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
let octSel = octLeer();   // { 'ocId|k': cant }
function octGrabar() { try { localStorage.setItem(_octK, JSON.stringify(octSel)); } catch (e) {} }
function octLista() {   // tildados que siguen existiendo y pendientes
  const out = [];
  Object.entries(octSel).forEach(([key, cant]) => { const [id, k] = key.split('|'); const o = ocDe(id); const it = o && itemDe(o, k); if (o && it && !ocFuera(o) && ocPend(it) > 0) out.push({ key, o, it, cant: Number(cant) || 0 }); });
  return out.sort((a, b) => String(a.o.fecha).localeCompare(String(b.o.fecha)) || String(numOC(a.o)).localeCompare(String(numOC(b.o))));
}
// stock para entregar: la existencia entera. Lo que está en Armar pedido no se descuenta (es como un presupuesto hasta que se saca); solo se muestra.
function octDisp(cod) { const n = numStock(infoArticulo(cod).stock); return Math.max(0, n === null ? 0 : n); }
// existencia, lo apartado en Armar pedido (pedidos sin terminar de sacar) y lo que queda libre
function octStockInfo(cod) { const n = numStock(infoArticulo(cod).stock), ex = n === null ? 0 : n, ap = typeof reservadoEnPedidos === 'function' ? reservadoEnPedidos(cod) : 0; return { ex, ap }; }
function octStockTxt(cod) { const s = octStockInfo(cod); return `stock ${fmtCant(s.ex)}` + (s.ap ? ` · <span style="color:var(--amber)" title="Está en pedidos de Armar pedido que todavía no se sacaron (no se descuenta)">separado ${fmtCant(s.ap)} en Armar pedido</span>` : ''); }
function octTildadoCod(cod, sinKey) { return octLista().filter(x => x.it.cod === cod && x.key !== sinKey).reduce((a, x) => a + x.cant, 0); }
function octTildar(id, k, on) {
  const key = id + '|' + k;
  if (!on) delete octSel[key];
  else { const it = itemDe(ocDe(id), k); octSel[key] = Math.min(ocPend(it), Math.max(0, octDisp(it.cod) - octTildadoCod(it.cod, key)));
    const en = typeof infRepetido === 'function' ? infRepetido(id, k) : []; if (en.length) aviso(`⚠ OC ${numOC(ocDe(id))} · ${it.cod} ya está en ${en.map(x => 'Entrega N° ' + x.num + ' (' + fechaAR(x.fecha) + ')').join(', ')}`, 'err'); }
  octGrabar(); repintarCodOC();
}
function octCant(id, k, v) { const key = id + '|' + k; if (key in octSel) { octSel[key] = Math.max(0, Number(v) || 0); octGrabar(); const b = document.getElementById('octBarra'); if (b) b.outerHTML = octBarra(); } }
function octVaciar() { if (!confirm('¿Destildar todo?')) return; octSel = {}; if (typeof infAbierto !== 'undefined') infAbierto.entrega = null; octGrabar(); cerrarModal(); repintarCodOC(); }
// faltas de stock entre todo lo tildado (por código)
function octFaltas() {
  const por = {}; octLista().forEach(x => { por[x.it.cod] = (por[x.it.cod] || 0) + x.cant; });
  return Object.entries(por).filter(([c, q]) => q > octDisp(c)).map(([c, q]) => ({ cod: c, q, disp: octDisp(c) }));
}
function octBarra() {
  const l = octLista(); if (!l.length) return '<div id="octBarra"></div>';
  const nOC = new Set(l.map(x => x.o.id)).size, u = l.reduce((a, x) => a + x.cant, 0), f = octFaltas();
  return `<div id="octBarra" class="panel" style="margin-bottom:12px;border-color:var(--amber);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <span>${infAbiertoTxt('entrega')}<b>✔ ${l.length} renglón${l.length === 1 ? '' : 'es'} tildado${l.length === 1 ? '' : 's'}</b> de ${nOC} OC · ${fmtCant(u)} u.
      ${f.length ? `<span style="color:var(--red)"> · ⚠ falta stock en ${f.map(x => esc(x.cod)).join(', ')}</span>` : '<span style="color:var(--green)"> · todo con stock</span>'}</span>
    <span class="fila" style="gap:6px;margin-left:auto;flex-wrap:wrap"><button class="btn" onclick="octVer()">Ver tildados</button><button class="btn" onclick="octPdf()">📄 PDF depósito</button><button class="btn" onclick="octExcel()">📊 Excel cliente</button>
      <button class="btn verde" onclick="octFacturar()" title="Una factura por OC">🧾 Vendido · facturar</button><button class="btn" onclick="guardarInforme('entrega')" title="Guarda esta entrega en el servidor, numerada y con fecha">💾 Guardar</button><button class="btn chico" onclick="octVaciar()">Vaciar</button></span></div>`;
}
function octGrupos(conCero) { const g = new Map(); octLista().filter(x => conCero || x.cant > 0).forEach(x => { if (!g.has(x.o.id)) g.set(x.o.id, { o: x.o, l: [] }); g.get(x.o.id).l.push(x); }); return [...g.values()]; }
function octVer() {
  const g = octGrupos(true);
  abrirModal(`<h3 style="margin-top:0">Tildados para entregar</h3>
    <div style="max-height:60vh;overflow:auto">${g.map(({ o, l }) => `<div style="margin-bottom:12px"><b>OC ${esc(numOC(o))}</b> · ${esc(o.clienteNombre)} <span class="muted">${fechaAR(o.fecha)}</span>${o.mp ? ' <span class="tag t-red">🚨 MP</span>' : ''}
      <table class="t" style="margin-top:4px">${l.map(x => { const a = infoArticulo(x.it.cod); return `<tr><td class="num" style="color:var(--amber)">${esc(x.it.cod)}${infRepTxt(o.id, x.it.k)}</td><td class="der" title="Código de descuento"><b>${esc(a.D || '—')}</b></td><td style="font-size:12px">${esc(x.it.desc || a.desc || '')}</td><td class="num">${esc(a.ubic || '—')}${octSobre(a) ? `<div class="muted" style="font-size:11px">${esc(octSobre(a)).replace(/\n/g, ' · ')}</div>` : ''}</td>
        <td class="der"><input class="in" type="number" min="0" step="any" value="${x.cant}" style="width:70px;text-align:right" onchange="octCant('${o.id}','${x.it.k}',this.value)"> <span class="muted" style="font-size:11px">de ${fmtCant(ocPend(x.it))}</span></td>
        <td><button class="btn chico" title="Destildar" onclick="octTildar('${o.id}','${x.it.k}',false);cerrarModal();octLista().length&&octVer()">✕</button></td></tr>`; }).join('')}</table></div>`).join('')}</div>
    <div class="fila" style="justify-content:space-between;margin-top:10px"><button class="btn chico" onclick="octVaciar()">Destildar todo</button><button class="btn" onclick="cerrarModal();repintarCodOC()">Cerrar</button></div>`, true);
}
// cajones de sobre stock del artículo, como en la ficha: 'Cajón 15: 2'
function octSobre(a) { return (a.sobreDet || []).filter(x => x.cant > 0).map(x => String(x.cajon).replace(/^CAJON SOBRE STOCK\s*/i, 'Cajón ') + ': ' + fmtCant(x.cant)).join('\n'); }
function octNombre(ext, pre) { const cl = [...new Set(octLista().map(x => x.o.clienteNombre))]; return (pre + ' ' + (cl.length === 1 ? cl[0] : 'OC') + ' ' + hoyISO()).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext; }
// PDF para el depósito: agrupado por OC (una factura por OC), con ubicación, stock y casillero para tildar
function octPdf() {
  const g = octGrupos(); if (!g.length) { aviso('Todo lo tildado tiene cantidad 0', 'err'); return; }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4' }); const W = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); doc.text('PREPARAR ENTREGA · ' + (S.ajustes.empresa || 'Navicam'), 40, 40); doc.text(new Date().toLocaleString('es-AR').slice(0, 17), W - 40, 40, { align: 'right' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(10); doc.text(`${g.length} ${g.length === 1 ? 'orden' : 'órdenes'} · ${g.reduce((a, x) => a + x.l.length, 0)} renglones`, 40, 64);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(70); doc.text('Una factura por cada orden de compra.', 40, 80);
  const body = [];
  g.forEach(({ o, l }) => {
    body.push([{ content: `OC ${numOC(o)}${o.mp ? '  ·  MÁQUINA PARADA' : ''}   ·   ${o.clienteNombre}   ·   ${fechaAR(o.fecha)}   ·   Factura N°: ____________`, colSpan: 8, styles: { fillColor: [215, 222, 235], fontStyle: 'bold', fontSize: 10 } }]);
    l.forEach(x => { const a = infoArticulo(x.it.cod); const st = numStock(a.stock); body.push(['', x.it.cod, a.D || '—', x.it.desc || a.desc || '', a.ubic || '—', octSobre(a) || '—', fmtCant(x.cant), st === null ? '—' : fmtCant(st)]); });
  });
  doc.autoTable(Object.assign({}, ESTILO_TABLA, { startY: 90, head: [['', 'Código', 'D', 'Descripción', 'Ubicación', 'Sobre stock', 'Cant.', 'Exist.']], body,
    styles: Object.assign({}, ESTILO_TABLA.styles, { fontSize: 9.5, cellPadding: 4 }), alternateRowStyles: {},
    columnStyles: { 0: { cellWidth: 22 }, 1: { font: 'courier', fontStyle: 'bold', cellWidth: 78 }, 2: { halign: 'center', fontStyle: 'bold', fontSize: 11, cellWidth: 24 }, 4: { font: 'courier', fontStyle: 'bold', cellWidth: 70 }, 5: { cellWidth: 76, fontSize: 8.5 }, 6: { halign: 'center', fontStyle: 'bold', fontSize: 12, cellWidth: 38 }, 7: { halign: 'center', cellWidth: 38 } },
    didDrawCell: d => { if (d.section === 'body' && d.column.index === 0 && d.row.raw.length === 8) { doc.setDrawColor(60); doc.rect(d.cell.x + 6, d.cell.y + d.cell.height / 2 - 5, 10, 10); } } }));
  const n = doc.internal.getNumberOfPages();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`Desarrollado por Cristian Ojeda · pág. ${i}/${n}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: 'center' }); }
  doc.save(octNombre('pdf', 'Preparar'));
}
// Excel para mandarle al cliente: qué se le entrega de cada OC
function octExcel() {
  const l = octLista().filter(x => x.cant > 0); if (!l.length) { aviso('Todo lo tildado tiene cantidad 0', 'err'); return; }
  const aoa = [['OC', 'Fecha OC', 'Código', 'Descripción', 'Cantidad', 'Pedido en la OC']];
  l.forEach(x => aoa.push([String(numOC(x.o)), fechaAR(x.o.fecha), x.it.cod, x.it.desc || infoArticulo(x.it.cod).desc || '', x.cant, Number(x.it.cant) || 0]));
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 10 }, { wch: 11 }, { wch: 14 }, { wch: 44 }, { wch: 10 }, { wch: 15 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Entrega'); XLSX.writeFile(wb, octNombre('xlsx', 'Entrega'));
}
// Vendido: una factura por OC
function octFacturar() {
  const g = octGrupos(); if (!g.length) return; const f = octFaltas();
  abrirModal(`<h3 style="margin-top:0">🧾 Vendido · una factura por OC</h3>
    ${f.length ? `<div style="color:var(--red);margin-bottom:8px">⚠ No alcanza el stock para: ${f.map(x => `${esc(x.cod)} (tildado ${fmtCant(x.q)}, hay ${fmtCant(x.disp)})`).join(', ')}</div>` : ''}
    <div class="campo" style="max-width:200px"><span class="lbl">Fecha</span><input class="in" type="date" id="octF" value="${hoyISO()}"></div>
    <div style="max-height:52vh;overflow:auto;margin-top:8px"><table class="t"><tr><th>OC</th><th>Cliente</th><th class="der">Renglones</th><th>N° de factura</th></tr>
    ${g.map(({ o, l }) => `<tr><td class="num"><b>${esc(numOC(o))}</b></td><td>${esc(o.clienteNombre)}<div class="muted" style="font-size:11px">${l.map(x => fmtCant(x.cant) + ' × ' + esc(x.it.cod)).join(' · ')}</div></td><td class="der">${l.length}</td>
      <td><input class="in octFac" data-id="${o.id}" placeholder="N° factura" style="width:170px"></td></tr>`).join('')}</table></div>
    <div class="muted" style="font-size:12px;margin-top:6px">Las OC sin número quedan tildadas para después. Se descuenta del stock hasta la próxima actualización, igual que al registrar una factura en la OC.</div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn verde" onclick="octGuardarFacturas()">🧾 Registrar facturas</button></div>`, true);
  setTimeout(() => { const i = document.querySelector('.octFac'); if (i) i.focus(); }, 50);
}
async function octGuardarFacturas() {
  const fch = document.getElementById('octF').value || hoyISO();
  const pares = [...document.querySelectorAll('.octFac')].map(i => [i.dataset.id, i.value.trim()]).filter(p => p[1]);
  if (!pares.length) { aviso('Poné al menos un N° de factura', 'err'); return; }
  const rep = pares.map(p => p[1]).filter((n, i, a) => a.indexOf(n) !== i);
  if (rep.length && !confirm(`La factura ${rep[0]} está en más de una OC (normalmente es una por OC). ¿Seguir?`)) return;
  let ok = 0;
  for (const [id, n] of pares) {
    const o = copiaOC(ocDe(id)); let ren = 0, u = 0; const hechos = [];
    octLista().filter(x => x.o.id === id && x.cant > 0).forEach(x => {
      const it = itemDe(o, x.it.k); const q = Math.min(x.cant, ocPend(it)); if (!(q > 0)) return;
      const ya = Math.max(0, sacadoParaOC(o, it.cod) - (it.fac || []).filter(z => z.sv === S.metas.stock).reduce((a, z) => a + (Number(z.c) || 0) - (Number(z.d) || 0), 0));
      it.fac = (it.fac || []).concat([{ n, c: q, f: fch, sv: S.metas.stock, d: Math.max(0, q - ya) }]); ren++; u += q; hechos.push(x.key);
      if (it.seg && it.seg.e === 'llego') it.seg.e = '';
    });
    if (!ren) continue;
    if (await ocGuardar(o, `factura ${n}: ${ren} renglones, ${fmtCant(u)} u. (entrega tildada)`)) { hechos.forEach(k => delete octSel[k]); ok++; }
  }
  octGrabar(); cerrarModal(); pintar(); aviso(ok ? `Facturas registradas en ${ok} OC` : 'No se registró nada: las OC con número tenían cantidad 0', ok ? 'ok' : 'err');
}
