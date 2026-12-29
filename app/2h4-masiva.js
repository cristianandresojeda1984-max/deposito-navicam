// ============ Búsqueda masiva código + OC (pegado desde el Excel del DMS) ============
// Cada renglón pegado se busca por el par código + N° de OC; compara la cantidad con lo pendiente en la app.
Object.assign(oc, { mas: null });   // { filas: [...] } cuando hay resultado de búsqueda masiva
function ocNumLimpio(x) { return String(x || '').trim().replace(/^0+/, ''); }
// grilla tipo Excel: 3 columnas (Código, Cantidad, O.C). Pegar desde Excel llena desde la celda donde estás, hacia abajo y a la derecha.
let masRows = [];
function formMasivaOC() {
  masRows = Array.from({ length: 15 }, () => ['', '', '']);
  abrirModal(`<h3 style="margin-top:0">📋 Búsqueda masiva: código + orden de compra</h3>
    <p class="muted" style="margin:-4px 0 8px;font-size:13px">Como en Excel: hacé clic en una celda y pegá (Ctrl+V). Podés pegar las tres columnas juntas o de a una. Enter o flechas para moverte. La OC puede tener ceros adelante.</p>
    <div id="masGrilla" style="max-height:56vh;overflow:auto;border:1px solid var(--line);border-radius:8px"></div>
    <div class="fila" style="justify-content:space-between;gap:8px;margin-top:10px"><span class="fila" style="gap:6px"><button class="btn chico" onclick="masRows=masRows.concat(Array.from({length:10},()=>['','','']));masPintar()">＋ 10 filas</button><button class="btn chico" onclick="masRows=Array.from({length:15},()=>['','','']);masPintar()">Limpiar</button><span class="muted" id="masCuenta" style="font-size:12px"></span></span>
      <span class="fila" style="gap:8px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="buscarMasivaOC()">Buscar</button></span></div>`, true);
  masPintar(); setTimeout(() => { const c = document.querySelector('.mas-in'); if (c) c.focus(); }, 50);
}
function masPintar() {
  const el = document.getElementById('masGrilla'); if (!el) return;
  el.innerHTML = `<table class="t mas-t" style="margin:0"><tr><th style="width:36px">#</th><th>Código</th><th style="width:110px">Cantidad</th><th style="width:150px">O.C</th></tr>
    ${masRows.map((r, i) => `<tr><td class="muted" style="font-size:11px">${i + 1}</td>${[0, 1, 2].map(j => `<td style="padding:0"><input class="mas-in" data-r="${i}" data-c="${j}" value="${esc(r[j])}" style="width:100%;border:0;background:transparent;color:inherit;padding:6px 8px;font-family:monospace;${j ? 'text-align:right' : ''}" oninput="masRows[${i}][${j}]=this.value;masContar()" onpaste="masPegar(event,${i},${j})" onkeydown="masTecla(event,${i},${j})" onfocus="this.select()"></td>`).join('')}</tr>`).join('')}</table>`;
  masContar();
}
function masContar() { const n = masRows.filter(r => r[0].trim() || r[2].trim()).length; const e = document.getElementById('masCuenta'); if (e) e.textContent = n + ' renglones cargados'; }
function masCelda(i, j) { return document.querySelector(`.mas-in[data-r="${i}"][data-c="${j}"]`); }
function masPegar(e, i, j) {
  const t = (e.clipboardData || window.clipboardData).getData('text'); if (!t || (!t.includes('\n') && !t.includes('\t'))) return;
  e.preventDefault();
  const filas = renglones(t).map(l => l.split('\t'));
  while (masRows.length < i + filas.length + 3) masRows.push(['', '', '']);
  filas.forEach((f, a) => f.forEach((v, b) => { if (j + b <= 2) masRows[i + a][j + b] = String(v).trim(); }));
  masPintar(); const c = masCelda(Math.min(i + filas.length, masRows.length - 1), j); if (c) c.focus();
}
function masTecla(e, i, j) {
  let d = null;
  if (e.key === 'Enter' || e.key === 'ArrowDown') d = [i + 1, j]; else if (e.key === 'ArrowUp') d = [i - 1, j];
  else if (e.key === 'ArrowRight' && e.target.selectionStart === e.target.value.length) d = [i, j + 1]; else if (e.key === 'ArrowLeft' && e.target.selectionStart === 0) d = [i, j - 1];
  if (!d) return; e.preventDefault();
  if (d[0] >= masRows.length) { masRows.push(['', '', '']); masPintar(); }
  const c = masCelda(Math.max(0, d[0]), Math.min(2, Math.max(0, d[1]))); if (c) c.focus();
}
// arma un índice OC → órdenes (por número sin ceros)
function ocIndicePorNumero() { const m = new Map(); S.ocs.forEach(o => { const k = ocNumLimpio(numOC(o)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }); return m; }
function buscarMasivaOC(filasDadas) {
  const idx = ocIndicePorNumero(); let filas;
  if (filasDadas) filas = filasDadas.map(r => ({ cod: r.cod, cant: r.cant, oc: r.oc }));
  else {
    if (typeof infAbierto !== 'undefined') infAbierto.cruce = null;   // pegado nuevo: no es el guardado
    const sinOC = masRows.filter(r => r[0].trim() && !r[2].trim()).length;
    if (sinOC && !confirm(`${sinOC} renglón${sinOC === 1 ? '' : 'es'} tiene${sinOC === 1 ? '' : 'n'} código pero no OC. ¿Buscar igual?`)) return;
    filas = masRows.map(r => ({ cod: limpiarCodigo(r[0]), cant: String(r[1]).trim() !== '' ? Number(String(r[1]).trim().replace(/\./g, '').replace(',', '.')) : null, oc: ocNumLimpio(r[2]) })).filter(r => r.cod || r.oc);
  }
  if (!filas.length) { aviso('Pegá al menos la columna de códigos y la de OC', 'err'); return; }
  filas.forEach(r => {
    if (r.cant !== null && isNaN(r.cant)) r.cant = null;
    const ocs = idx.get(r.oc) || [];
    if (!r.oc) { r.est = 'sinoc'; return; }
    if (!ocs.length) { r.est = 'nooc'; return; }
    let hit = null; ocs.forEach(o => (o.items || []).forEach(it => { if (!hit && it.cod === r.cod) hit = { o, it }; }));
    if (!hit) { r.o = ocs[0]; r.est = 'nocod';
      const otra = S.ocs.find(o => o !== ocs[0] && o.clienteNombre === ocs[0].clienteNombre && (o.items || []).some(it => it.cod === r.cod && ocPend(it) > 0));
      if (otra) r.otra = numOC(otra); return; }
    r.o = hit.o; r.it = hit.it; r.pend = ocFuera(hit.o) ? 0 : ocPend(hit.it);
    r.est = r.cant === null ? 'ok' : (r.cant === r.pend ? 'ok' : 'dif');
  });
  oc.mas = { filas }; cerrarModal(); repintarCodOC();
  // estado en Iveco de los que tienen N° de pedido RO (pendiente de fábrica, o remito/factura)
  const its = filas.filter(r => r.it && esRO(r.it.ped)).map(r => r.it);
  if (!its.length) return;
  const m = oc.mas; m.ivc = { estado: 'consultando', total: its.length };
  ocIvecoSeguir(its, () => {
    const falta = m.filas.filter(r => /consultando/.test(masIveco(r).est)).length;
    if (m.ivc.estado === 'consultando') m.ivc.falta = falta;
    if (oc.mas === m && vista === 'ordenes') repintarCodOC();
  }, { soloPed: true, silencioso: true }).then(() => {
    const falta = m.filas.filter(r => /consultando/.test(masIveco(r).est)).length;
    m.ivc = { estado: falta ? (ocIvecoActivo === false ? 'apagada' : 'incompleta') : 'lista', total: its.length, falta };
    if (oc.mas === m) { if (vista === 'ordenes') repintarCodOC(); aviso(falta ? `Consulta a Iveco sin terminar: faltan ${falta} de ${its.length}` : `✔ Consulta a Iveco terminada (${its.length} renglones)`, falta ? 'err' : 'ok'); }
  });
}
// texto del estado del pedido en Iveco para un renglón
function masIveco(r) {
  if (!r.it || !esRO(r.it.ped)) return { est: '', det: '' };
  const pd = ocPed[normRO(r.it.ped) + '|' + r.it.cod];
  if (!pd || pd.estado === 'pendiente') return { est: '⏳ consultando…', det: '' };
  if (pd.estado === 'error' || pd.obs) return { est: pd.obs || 'No se pudo consultar', det: '' };
  const sit = pd.situacion || '';
  if (/anulad/i.test(sit)) return { est: 'Anulado en Iveco', det: '' };
  if (/despachad/i.test(sit)) return { est: 'Despachado', det: pd.detalle || '' };
  return { est: 'Pendiente de fábrica' + (pd.estIveco && !/pendiente/i.test(pd.estIveco) ? ` (${pd.estIveco})` : '') + (/parcial/i.test(sit) ? ' · parcial' : ''), det: pd.detalle || '' };
}
function masFacturas(it) { const l = (it && it.fac) || []; return { n: l.map(x => x.n).join('\n'), c: l.map(x => fmtCant(x.c)).join('\n'), f: l.map(x => x.f ? fechaAR(x.f) : '').join('\n') }; }
function masIvcTxt() {
  const v = oc.mas && oc.mas.ivc; if (!v) return '';
  const t = v.estado === 'consultando' ? `<b style="color:var(--amber)">⏳ Consultando pedidos en Iveco…${v.falta !== undefined ? ` faltan ${v.falta} de ${v.total}` : ''}</b>`
    : v.estado === 'lista' ? '<b style="color:var(--green)">✔ Consulta a Iveco terminada</b> · ya podés exportar'
    : v.estado === 'apagada' ? `<b style="color:var(--red)">⚠ La PC del Consultor está apagada o sin sesión · faltan ${v.falta}</b>`
    : `<b style="color:var(--red)">⚠ Consulta a Iveco sin terminar · faltan ${v.falta}</b> <button class="btn chico" onclick="buscarMasivaOC(oc.mas.filas)">↻ Reintentar</button>`;
  return `<div style="margin-bottom:6px">${t}</div>`;
}
const EST_MAS = { ok: ['Coincide', 't-green'], dif: ['Cantidad distinta', 't-amber'], nocod: ['Código no está en la OC', 't-red'], nooc: ['OC no cargada', 't-red'], sinoc: ['Sin N° de OC', 't-gris'] };
function resMasivaOC() {
  const f = oc.mas.filas; const n = k => f.filter(r => r.est === k).length;
  const tild = f.filter(r => r.it && r.pend > 0);
  return octBarra() + `<div class="fila" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px">
    <span>${masIvcTxt()}${infAbiertoTxt('cruce')}${f.length} renglones pegados · ${Object.keys(EST_MAS).filter(k => n(k)).map(k => `<span class="tag ${EST_MAS[k][1]}">${EST_MAS[k][0]}: ${n(k)}</span>`).join(' ')}</span>
    <span class="fila" style="gap:6px;flex-wrap:wrap"><button class="btn" onclick="oc.mas=null;infAbierto.cruce=null;repintarCodOC()">← Volver</button><button class="btn" onclick="guardarInforme('cruce')" title="Guarda este cruce en el servidor, numerado y con fecha">💾 Guardar cruce</button><button class="btn" onclick="formMasivaOC()">📋 Pegar otra vez</button><button class="btn" onclick="excelMasivaOC()">📊 Exportar cruce</button>${n('nooc') ? `<button class="btn" onclick="formCrearMasivaOC()" title="Crea las OC que no están cargadas con los renglones pegados">＋ Crear OC no cargadas (${new Set(f.filter(r => r.est === 'nooc').map(r => r.oc)).size})</button>` : ''}
      <button class="btn verde" ${tild.length ? '' : 'disabled'} onclick="tildarMasivaOC()" title="Tilda los encontrados con pendiente, con la cantidad que alcance el stock">✔ Tildar todo lo que tiene stock</button></span></div>
    <div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th></th><th>OC</th><th>Cliente</th><th>Código</th><th class="der">DMS</th><th class="der">Pend. app</th><th class="der">Pedido</th><th>Facturado (N° · cant. · fecha)</th><th>N° pedido</th><th>Estado en Iveco</th><th class="der">Stock</th><th>Resultado</th></tr>
    ${f.map(r => { const key = r.it ? r.o.id + '|' + r.it.k : '', on = key && key in octSel, d = r.cod ? octDisp(r.cod) : null; return `<tr style="${on ? 'background:rgba(245,176,65,.10)' : ''}">
      <td>${r.it && r.pend > 0 ? `<input type="checkbox" ${on ? 'checked' : ''} onchange="octTildar('${r.o.id}','${r.it.k}',this.checked)" style="width:18px;height:18px">` : ''}</td>
      <td class="num">${r.o ? `<a href="#" onclick="ir('ordenes',{abrir:'${r.o.id}'});return false"><b>${esc(numOC(r.o))}</b></a><div class="muted" style="font-size:11px">${fechaAR(r.o.fecha)}</div>` : `<b>${esc(r.oc || '—')}</b>`}</td>
      <td>${r.o ? esc(r.o.clienteNombre) : '—'}</td>
      <td class="num">${esc(r.cod || '—')}${r.it && r.pend > 0 ? infRepTxt(r.o.id, r.it.k) : ''}<div class="muted" style="font-size:11px">${esc((r.it && r.it.desc) || infoArticulo(r.cod).desc || '')}</div></td>
      <td class="der"><b>${r.cant === null ? '—' : fmtCant(r.cant)}</b></td><td class="der"><b>${r.it ? fmtCant(r.pend) : '—'}</b></td><td class="der">${r.it ? fmtCant(r.it.cant) : '—'}</td>
      <td style="font-size:12px">${r.it && (r.it.fac || []).length ? r.it.fac.map(x => `<b>${esc(x.n)}</b> · ${fmtCant(x.c)} u. · ${x.f ? fechaAR(x.f) : ''}`).join('<br>') : '—'}</td><td>${r.it ? esc(r.it.ped || '—') : '—'}</td>
      <td style="font-size:12px">${(v => v.est ? `<span style="${/pendiente/i.test(v.est) ? 'color:var(--amber)' : /anulado/i.test(v.est) ? 'color:var(--red)' : ''}">${esc(v.est)}</span>${v.det ? `<div class="muted">${esc(v.det)}</div>` : ''}` : '—')(masIveco(r))}</td>
      <td class="der">${d === null ? '—' : (si => si.ap ? `${fmtCant(si.ex)}<div style="font-size:11px;color:var(--amber)" title="Apartado en Armar pedido (sin sacar)">${fmtCant(si.ap)} apartado · libre ${fmtCant(si.libre)}</div>` : fmtCant(si.ex))(octStockInfo(r.cod))}${on ? `<div style="font-size:11px;color:var(--amber)">tildado ${fmtCant(octSel[key])}</div>` : ''}</td>
      <td><span class="tag ${EST_MAS[r.est][1]}">${EST_MAS[r.est][0]}</span>${r.est === 'dif' ? `<div class="muted" style="font-size:11px">DMS ${fmtCant(r.cant)} · app ${fmtCant(r.pend)}</div>` : ''}${r.otra ? `<div style="font-size:11px;color:var(--amber)">pendiente en la OC ${esc(r.otra)}</div>` : ''}${r.est === 'nocod' && r.cod ? `<div><button class="btn chico" style="margin-top:3px" onclick="agregarMasivaOC(${f.indexOf(r)})">＋ Agregar a la OC</button></div>` : ''}${r.o && ocFuera(r.o) ? '<div class="muted" style="font-size:11px">OC ' + EST_OC[ocEstado(r.o)][0].toLowerCase() + '</div>' : ''}</td></tr>`; }).join('')}</table></div></div>`;
}
function tildarMasivaOC() {
  let n = 0;
  oc.mas.filas.forEach(r => { if (!r.it || !(r.pend > 0)) return; const key = r.o.id + '|' + r.it.k; if (key in octSel) return;
    const q = Math.min(r.pend, Math.max(0, octDisp(r.cod) - octTildadoCod(r.cod, key))); if (q > 0) { octSel[key] = q; n++; } });
  octGrabar(); repintarCodOC(); aviso(n ? `Tildé ${n} renglones con stock` : 'No hay renglones con stock para tildar', n ? 'ok' : 'err');
}
function excelMasivaOC() {
  const aoa = [['OC', 'Fecha OC', 'Cliente', 'Código', 'Descripción', 'Cant. DMS', 'Pendiente app', 'Pedido en OC', 'N° factura', 'Cant. facturada', 'Fecha factura', 'N° pedido', 'Estado en Iveco', 'Remito / factura Iveco', 'Stock', 'Resultado']];
  // una fila por factura: la primera con todos los datos, las siguientes repiten OC y código (para poder filtrar)
  oc.mas.filas.forEach(r => { const fac = (r.it && r.it.fac) || [], iv = masIveco(r), f0 = fac[0] || {};
    const base = [r.o ? String(numOC(r.o)) : r.oc, r.o ? fechaAR(r.o.fecha) : '', r.o ? r.o.clienteNombre : '', r.cod, (r.it && r.it.desc) || infoArticulo(r.cod).desc || ''];
    aoa.push(base.concat([r.cant === null ? '' : r.cant, r.it ? r.pend : '', r.it ? Number(r.it.cant) || 0 : '', f0.n || '', f0.c === undefined ? '' : Number(f0.c), f0.f ? fechaAR(f0.f) : '',
      r.it ? r.it.ped || '' : '', iv.est.replace('⏳ ', ''), iv.det, r.cod ? octDisp(r.cod) : '', EST_MAS[r.est][0] + (r.otra ? ' (pendiente en OC ' + r.otra + ')' : '')]));
    fac.slice(1).forEach(x => aoa.push(base.concat(['', '', '', x.n || '', Number(x.c) || 0, x.f ? fechaAR(x.f) : '', '', '', '', '', ''])));
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [9, 11, 20, 13, 32, 9, 11, 11, 16, 10, 11, 10, 20, 30, 7, 26].map(w => ({ wch: w }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: aoa[0].length - 1 } }) };
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Cruce'); XLSX.writeFile(wb, `Cruce OC ${hoyISO()}.xlsx`);
}
// ---------- crear las OC que no están cargadas, con los renglones pegados ----------
function formCrearMasivaOC() {
  const g = new Map(); oc.mas.filas.filter(r => r.est === 'nooc' && r.cod).forEach(r => { if (!g.has(r.oc)) g.set(r.oc, []); g.get(r.oc).push(r); });
  // cliente sugerido: el de las OC encontradas en lo pegado (si es uno solo)
  const cls = [...new Set(oc.mas.filas.filter(r => r.o).map(r => r.o.clienteNombre))]; const sug = cls.length === 1 ? cls[0] : '';
  abrirModal(`<h3 style="margin-top:0">＋ Crear OC no cargadas</h3>
    <div class="campo" style="max-width:420px"><span class="lbl">Cliente (para todas)</span><input class="in" id="cmCli" list="cmCliList" value="${esc(sug)}"><datalist id="cmCliList">${opcionesClientesOC()}</datalist></div>
    <div style="max-height:52vh;overflow:auto;margin-top:8px"><table class="t"><tr><th></th><th>N° OC</th><th>Fecha</th><th>Renglones</th></tr>
    ${[...g.entries()].map(([n, l]) => `<tr><td><input type="checkbox" class="cmChk" data-oc="${esc(n)}" checked></td><td class="num"><b>${esc(n)}</b></td>
      <td><input class="in" type="date" id="cmF_${esc(n)}" value="${hoyISO()}" style="width:150px"></td>
      <td style="font-size:12px">${l.map(r => `${r.cant === null ? 1 : fmtCant(r.cant)} × <span class="num">${esc(r.cod)}</span> ${esc(infoArticulo(r.cod).desc || '')}`).join('<br>')}</td></tr>`).join('')}</table></div>
    <div class="muted" style="font-size:12px;margin-top:6px">Se crean abiertas, con la cantidad del DMS como pedido y nada facturado. Después podés editarlas como cualquier OC.</div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn verde" onclick="crearMasivaOC()">Crear</button></div>`, true);
}
async function crearMasivaOC() {
  const cli = document.getElementById('cmCli').value.trim().toUpperCase(); if (!cli) { aviso('Poné el cliente', 'err'); return; }
  const c = S.clientes.find(x => normalizar(x.nombre) === normalizar(cli));
  const nums = [...document.querySelectorAll('.cmChk')].filter(x => x.checked).map(x => x.dataset.oc); if (!nums.length) { aviso('Tildá al menos una OC', 'err'); return; }
  let n = 0;
  for (const num of nums) {
    const l = oc.mas.filas.filter(r => r.est === 'nooc' && r.oc === num && r.cod);
    const items = l.map(r => ({ k: uid(), cod: r.cod, desc: infoArticulo(r.cod).desc || '', cant: r.cant === null ? 1 : r.cant, ped: '', obs: '', fac: [], seg: {} }));
    const o = { id: 'oc' + uid(), oc: num, clienteId: c ? c.id : '', clienteNombre: cli, fecha: document.getElementById('cmF_' + num).value || hoyISO(), mp: false, obs: 'Creada desde la búsqueda masiva (DMS)', anulada: false, items, historial: [], creado: Date.now() + n };
    if (await ocGuardar(o, `creada desde la búsqueda masiva con ${items.length} renglones`)) n++;
  }
  cerrarModal(); aviso(`${n} OC creadas`, 'ok');
  // se vuelve a cruzar lo pegado para que ahora aparezcan como encontradas
  buscarMasivaOC(oc.mas.filas);
}

async function agregarMasivaOC(i) {
  const r = oc.mas.filas[i]; if (!r || !r.o) return;
  if (!confirm(`¿Agregar ${r.cant === null ? 1 : fmtCant(r.cant)} × ${r.cod} a la OC ${numOC(r.o)}?`)) return;
  const o = copiaOC(r.o); o.items = (o.items || []).concat([{ k: uid(), cod: r.cod, desc: infoArticulo(r.cod).desc || '', cant: r.cant === null ? 1 : r.cant, ped: '', obs: '', fac: [], seg: {} }]);
  if (!await ocGuardar(o, `renglón agregado desde la búsqueda masiva: ${r.cod}`)) return;
  buscarMasivaOC(oc.mas.filas);
  aviso(`${r.cod} agregado a la OC ${numOC(o)}`, 'ok');
}
