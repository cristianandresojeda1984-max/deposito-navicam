// ============ Búsqueda masiva código + OC (pegado desde el Excel del DMS) ============
// Cada renglón pegado se busca por el par código + N° de OC; compara la cantidad con lo pendiente en la app.
Object.assign(oc, { mas: null });   // { filas: [...] } cuando hay resultado de búsqueda masiva
function ocNumLimpio(x) { return String(x || '').trim().replace(/^0+/, ''); }
function formMasivaOC() {
  abrirModal(`<h3 style="margin-top:0">📋 Búsqueda masiva: código + orden de compra</h3>
    <p class="muted" style="margin:-4px 0 8px;font-size:13px">Pegá los renglones del Excel (pueden venir todas las columnas). Por cada renglón tomo el <b>código</b>, el <b>N° de OC</b> (con o sin ceros adelante) y la <b>cantidad</b> que está justo antes de la OC.</p>
    <textarea class="in" id="masTxt" rows="12" style="font-family:monospace;font-size:12px;white-space:pre" placeholder="0001	500099176	23/04/2026	01/01/2027	1	500099176	-120435--NEXPRO-TIRO CABLE NP	PENDIENTES	1	00131689	449112,3 …"></textarea>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="buscarMasivaOC()">Buscar</button></div>`, true);
  setTimeout(() => document.getElementById('masTxt').focus(), 50);
}
// arma un índice OC → órdenes (por número sin ceros)
function ocIndicePorNumero() { const m = new Map(); S.ocs.forEach(o => { const k = ocNumLimpio(numOC(o)); if (!m.has(k)) m.set(k, []); m.get(k).push(o); }); return m; }
function parsearRenglonMasivo(linea, idx) {
  const t = linea.split('\t').map(x => x.trim());
  const toks = t.length > 1 ? t : linea.trim().split(/\s{2,}|\s+/);
  // OC: token de 6 a 8 dígitos (con ceros adelante) que sea una OC cargada; si no hay, el que tenga ceros adelante (00xxxxxx)
  let iOC = toks.findIndex(x => /^\d{5,10}$/.test(x) && idx.has(ocNumLimpio(x)) && /^0/.test(x));
  if (iOC < 0) iOC = toks.findIndex(x => /^00\d{4,8}$/.test(x));
  if (iOC < 0) iOC = toks.findIndex(x => /^\d{5,8}$/.test(x) && idx.has(ocNumLimpio(x)));
  // código: el primero que sea artículo conocido (o que esté en alguna OC), sin contar la OC
  const enOCs = c => S.ocs.some(o => (o.items || []).some(it => it.cod === c));
  let cod = '';
  for (let i = 0; i < toks.length; i++) { if (i === iOC) continue; const c = limpiarCodigo(toks[i]); if (c.length >= 5 && /\d/.test(c) && (existeArticulo(c) || enOCs(c))) { cod = c; break; } }
  if (!cod) { const k = toks.findIndex((x, i) => i !== iOC && /^[A-Z0-9]{6,}$/i.test(x) && /\d{4}/.test(x) && !/^0{3}/.test(x)); if (k >= 0) cod = limpiarCodigo(toks[k]); }
  // cantidad: el número chico justo antes de la OC
  let cant = null; if (iOC > 0 && /^\d{1,4}([.,]\d+)?$/.test(toks[iOC - 1])) cant = Number(toks[iOC - 1].replace(',', '.'));
  // fecha (la primera dd/mm/aaaa del renglón) y descripción (el texto más largo con letras)
  const fm = toks.find(x => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(x)); let fecha = '';
  if (fm) { const [d, m, y] = fm.split('/'); fecha = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; }
  // descripción: la columna que viene después del código repetido (formato DMS), o la que empieza con -número-; si no, la más larga con letras
  const iCod2 = toks.map((x, i) => limpiarCodigo(x) === cod ? i : -1).filter(i => i >= 0).pop();
  const conLetras = x => x && /[A-Za-zÁÉÍÓÚÑáéíóúñ]{3,}/.test(x);
  const desc = (conLetras(toks[iCod2 + 1]) ? toks[iCod2 + 1] : '') || toks.find(x => /^-?\d+-/.test(x) && conLetras(x)) || toks.filter(x => conLetras(x) && limpiarCodigo(x) !== cod).sort((a, b) => b.length - a.length)[0] || '';
  return { cod, oc: iOC >= 0 ? ocNumLimpio(toks[iOC]) : '', cant, fecha, desc: desc.replace(/^-?\d+-+/, '').trim(), txt: linea };
}
function buscarMasivaOC() {
  const txt = document.getElementById('masTxt').value; const idx = ocIndicePorNumero();
  const filas = renglones(txt).filter(l => l.trim()).map(l => parsearRenglonMasivo(l, idx)).filter(r => r.cod || r.oc);
  if (!filas.length) { aviso('No encontré códigos ni órdenes en lo pegado', 'err'); return; }
  filas.forEach(r => {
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
}
const EST_MAS = { ok: ['Coincide', 't-green'], dif: ['Cantidad distinta', 't-amber'], nocod: ['Código no está en la OC', 't-red'], nooc: ['OC no cargada', 't-red'], sinoc: ['Sin N° de OC', 't-gris'] };
function resMasivaOC() {
  const f = oc.mas.filas; const n = k => f.filter(r => r.est === k).length;
  const tild = f.filter(r => r.it && r.pend > 0);
  return octBarra() + `<div class="fila" style="justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px">
    <span>${f.length} renglones pegados · ${Object.keys(EST_MAS).filter(k => n(k)).map(k => `<span class="tag ${EST_MAS[k][1]}">${EST_MAS[k][0]}: ${n(k)}</span>`).join(' ')}</span>
    <span class="fila" style="gap:6px"><button class="btn" onclick="oc.mas=null;repintarCodOC()">← Volver</button><button class="btn" onclick="formMasivaOC()">📋 Pegar otra vez</button><button class="btn" onclick="excelMasivaOC()">📊 Exportar cruce</button>${n('nooc') ? `<button class="btn" onclick="formCrearMasivaOC()" title="Crea las OC que no están cargadas con los renglones pegados">＋ Crear OC no cargadas (${new Set(f.filter(r => r.est === 'nooc').map(r => r.oc)).size})</button>` : ''}
      <button class="btn verde" ${tild.length ? '' : 'disabled'} onclick="tildarMasivaOC()" title="Tilda los encontrados con pendiente, con la cantidad que alcance el stock">✔ Tildar todo lo que tiene stock</button></span></div>
    <div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th></th><th>OC</th><th>Cliente</th><th>Código</th><th class="der">DMS</th><th class="der">Pend. app</th><th class="der">Pedido</th><th>Facturado</th><th>N° pedido</th><th class="der">Stock</th><th>Resultado</th></tr>
    ${f.map(r => { const key = r.it ? r.o.id + '|' + r.it.k : '', on = key && key in octSel, d = r.cod ? octDisp(r.cod) : null; return `<tr style="${on ? 'background:rgba(245,176,65,.10)' : ''}">
      <td>${r.it && r.pend > 0 ? `<input type="checkbox" ${on ? 'checked' : ''} onchange="octTildar('${r.o.id}','${r.it.k}',this.checked)" style="width:18px;height:18px">` : ''}</td>
      <td class="num">${r.o ? `<a href="#" onclick="ir('ordenes',{abrir:'${r.o.id}'});return false"><b>${esc(numOC(r.o))}</b></a><div class="muted" style="font-size:11px">${fechaAR(r.o.fecha)}</div>` : `<b>${esc(r.oc || '—')}</b>`}</td>
      <td>${r.o ? esc(r.o.clienteNombre) : '—'}</td>
      <td class="num">${esc(r.cod || '—')}<div class="muted" style="font-size:11px">${esc((r.it && r.it.desc) || infoArticulo(r.cod).desc || '')}</div></td>
      <td class="der"><b>${r.cant === null ? '—' : fmtCant(r.cant)}</b></td><td class="der"><b>${r.it ? fmtCant(r.pend) : '—'}</b></td><td class="der">${r.it ? fmtCant(r.it.cant) : '—'}</td>
      <td style="font-size:12px">${r.it ? ((r.it.fac || []).map(x => `${esc(x.n)} × ${fmtCant(x.c)}`).join('<br>') || '—') : '—'}</td><td>${r.it ? esc(r.it.ped || '—') : '—'}</td>
      <td class="der">${d === null ? '—' : fmtCant(d)}${on ? `<div style="font-size:11px;color:var(--amber)">tildado ${fmtCant(octSel[key])}</div>` : ''}</td>
      <td><span class="tag ${EST_MAS[r.est][1]}">${EST_MAS[r.est][0]}</span>${r.est === 'dif' ? `<div class="muted" style="font-size:11px">DMS ${fmtCant(r.cant)} · app ${fmtCant(r.pend)}</div>` : ''}${r.otra ? `<div style="font-size:11px;color:var(--amber)">pendiente en la OC ${esc(r.otra)}</div>` : ''}${r.est === 'nocod' && r.cod ? `<div><button class="btn chico" style="margin-top:3px" onclick="agregarMasivaOC(${f.indexOf(r)})">＋ Agregar a la OC</button></div>` : ''}${r.o && ocFuera(r.o) ? '<div class="muted" style="font-size:11px">OC ' + EST_OC[ocEstado(r.o)][0].toLowerCase() + '</div>' : ''}</td></tr>`; }).join('')}</table></div></div>`;
}
function tildarMasivaOC() {
  let n = 0;
  oc.mas.filas.forEach(r => { if (!r.it || !(r.pend > 0)) return; const key = r.o.id + '|' + r.it.k; if (key in octSel) return;
    const q = Math.min(r.pend, Math.max(0, octDisp(r.cod) - octTildadoCod(r.cod, key))); if (q > 0) { octSel[key] = q; n++; } });
  octGrabar(); repintarCodOC(); aviso(n ? `Tildé ${n} renglones con stock` : 'No hay renglones con stock para tildar', n ? 'ok' : 'err');
}
function excelMasivaOC() {
  const aoa = [['OC', 'Fecha OC', 'Cliente', 'Código', 'Descripción', 'Cant. DMS', 'Pendiente app', 'Pedido en OC', 'Facturado', 'N° pedido', 'Stock', 'Resultado']];
  oc.mas.filas.forEach(r => aoa.push([r.o ? String(numOC(r.o)) : r.oc, r.o ? fechaAR(r.o.fecha) : '', r.o ? r.o.clienteNombre : '', r.cod, (r.it && r.it.desc) || infoArticulo(r.cod).desc || '', r.cant === null ? '' : r.cant,
    r.it ? r.pend : '', r.it ? Number(r.it.cant) || 0 : '', r.it ? (r.it.fac || []).map(x => x.n + ' x ' + x.c).join(', ') : '', r.it ? r.it.ped || '' : '', r.cod ? octDisp(r.cod) : '', EST_MAS[r.est][0] + (r.otra ? ' (pendiente en OC ' + r.otra + ')' : '')]));
  const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [10, 11, 22, 14, 36, 9, 12, 12, 18, 10, 7, 30].map(w => ({ wch: w }));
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
      <td><input class="in" type="date" id="cmF_${esc(n)}" value="${esc(l.map(r => r.fecha).filter(Boolean).sort()[0] || hoyISO())}" style="width:150px"></td>
      <td style="font-size:12px">${l.map(r => `${r.cant === null ? 1 : fmtCant(r.cant)} × <span class="num">${esc(r.cod)}</span> ${esc(r.desc || infoArticulo(r.cod).desc || '')}`).join('<br>')}</td></tr>`).join('')}</table></div>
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
    const items = l.map(r => ({ k: uid(), cod: r.cod, desc: infoArticulo(r.cod).desc || r.desc || '', cant: r.cant === null ? 1 : r.cant, ped: '', obs: '', fac: [], seg: {} }));
    const o = { id: 'oc' + uid(), oc: num, clienteId: c ? c.id : '', clienteNombre: cli, fecha: document.getElementById('cmF_' + num).value || hoyISO(), mp: false, obs: 'Creada desde la búsqueda masiva (DMS)', anulada: false, items, historial: [], creado: Date.now() + n };
    if (await ocGuardar(o, `creada desde la búsqueda masiva con ${items.length} renglones`)) n++;
  }
  cerrarModal(); aviso(`${n} OC creadas`, 'ok');
  // se vuelve a cruzar lo pegado para que ahora aparezcan como encontradas
  const txt = oc.mas.filas.map(r => r.txt).join('\n'); abrirModal('<textarea id="masTxt"></textarea>'); document.getElementById('masTxt').value = txt; buscarMasivaOC();
}

async function agregarMasivaOC(i) {
  const r = oc.mas.filas[i]; if (!r || !r.o) return;
  if (!confirm(`¿Agregar ${r.cant === null ? 1 : fmtCant(r.cant)} × ${r.cod} a la OC ${numOC(r.o)}?`)) return;
  const o = copiaOC(r.o); o.items = (o.items || []).concat([{ k: uid(), cod: r.cod, desc: infoArticulo(r.cod).desc || r.desc || '', cant: r.cant === null ? 1 : r.cant, ped: '', obs: '', fac: [], seg: {} }]);
  if (!await ocGuardar(o, `renglón agregado desde la búsqueda masiva: ${r.cod}`)) return;
  const txt = oc.mas.filas.map(x => x.txt).join('\n'); abrirModal('<textarea id="masTxt"></textarea>'); document.getElementById('masTxt').value = txt; buscarMasivaOC();
  aviso(`${r.cod} agregado a la OC ${numOC(o)}`, 'ok');
}
