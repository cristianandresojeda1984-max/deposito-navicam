// ============ Ventas perdidas ============
// Lo que un cliente pidió y no se pudo vender: entra solo desde los presupuestos (lo pedido que supera nuestro stock)
// y a mano desde la Lista de precios. El valor va en USD de lista.
const MOTIVOS_VP = ['Faltante Navicam', 'Faltante Iveco', 'Precio elevado', 'Otro'];
const vp = { tab: 'lista', desde: '', hasta: '', q: '', mot: '' };
function vpStock(cod) { const n = numStock(infoArticulo(cod).stock); return n === null ? 0 : Math.max(0, n); }
function vpUsd(cod) { return Number(infoArticulo(cod).usd) || 0; }

// ---------- desde el presupuesto (al guardarlo) ----------
// Cada renglón donde lo pedido supera el stock genera (o actualiza) su venta perdida. Si después se vende, queda igual.
async function vpDesdePresupuesto(p) {
  try {
    const hoy = hoyISO(), ya = new Map(S.vperd.filter(v => v.presuId === p.id).map(v => [v.cod, v]));
    const docs = [], vivos = new Set();
    (p.items || []).forEach(l => {
      if (!l.cod || l.marca === 'OTRO' || esFraccionable(l.cod)) return;
      const cant = Number(l.cant) || 0, st = vpStock(l.cod), perd = r2(cant - st);
      vivos.add(l.cod);
      const ant = ya.get(l.cod);
      if (!(perd > 0)) return;   // alcanza: no es venta perdida (si ya estaba registrada, queda como estaba)
      const iv = l.iveco && l.iveco.stock !== undefined && l.iveco.stock !== null ? Number(l.iveco.stock) : null;
      const motivo = ant ? ant.motivo : (iv !== null && iv < perd ? 'Faltante Iveco' : 'Faltante Navicam');   // si ya estaba, se respeta el motivo (pudo cambiarse a mano)
      const usd = Number(l.usd) || vpUsd(l.cod);
      const d = Object.assign({}, ant || {}, { id: ant ? ant.id : 'vp' + uid(), fecha: ant ? ant.fecha : hoy, cliente: p.clienteNombre || '', clienteId: p.clienteId || '', cod: l.cod, desc: l.desc || infoArticulo(l.cod).desc || '',
        pedida: cant, stock: st, perdida: perd, usd: r2(usd), valorUsd: r2(usd * perd), motivo, origen: 'Presupuesto ' + numPresu(p), presuId: p.id, por: (ant && ant.por) || usuarioActual() || '',
        obs: ant ? ant.obs || '' : (iv !== null ? `Iveco tenía ${fmt(iv, 0)}` : ''), creado: ant ? ant.creado : Date.now() });
      if (!ant || ['pedida', 'stock', 'perdida', 'usd', 'motivo', 'cliente', 'desc'].some(k => String(ant[k]) !== String(d[k]))) docs.push(d);
    });
    const quitar = [...ya.values()].filter(v => !vivos.has(v.cod));   // códigos que se sacaron del presupuesto
    if (docs.length) {
      const r = await remoto({ tipo: 'guardarDocs', tabla: 'vperd', fusionar: true, docs, reg: { tipo: 'Venta perdida', detalle: `Presupuesto ${numPresu(p)} (${p.clienteNombre}): ${docs.map(d => fmtCant(d.perdida) + ' × ' + d.cod).join(', ')}` } });
      if (r) { docs.forEach(d => { const k = S.vperd.findIndex(x => x.id === d.id); if (k === -1) S.vperd.push(d); else S.vperd[k] = d; }); guardar('vperd');
        const nuevos = docs.filter(d => !ya.has(d.cod)).length; if (nuevos) setTimeout(() => aviso(`📉 ${nuevos} venta${nuevos > 1 ? 's' : ''} perdida${nuevos > 1 ? 's' : ''} registrada${nuevos > 1 ? 's' : ''} (lo pedido supera el stock)`, ''), 1200); }
    }
    for (const v of quitar) await vpBorrarDoc(v, 'código sacado del presupuesto');
  } catch (e) { console.warn('Ventas perdidas', e); }
}
async function vpBorrarDePresupuesto(presuId) {
  for (const v of S.vperd.filter(x => x.presuId === presuId)) await vpBorrarDoc(v, 'presupuesto eliminado');
}
async function vpBorrarDoc(v, por) {
  if (!await remoto({ tipo: 'borrarDoc', tabla: 'vperd', docId: v.id, reg: { tipo: 'Venta perdida', detalle: `Borrada (${por}): ${fmtCant(v.perdida)} × ${v.cod} · ${v.cliente}` } })) return false;
  S.vperd = S.vperd.filter(x => x.id !== v.id); guardar('vperd'); return true;
}

// ---------- a mano (Lista de precios o el panel) ----------
function formVentaPerdida(cod, cant, id, motivo) {
  const v = id ? S.vperd.find(x => x.id === id) : null;
  if (v) cod = v.cod;
  const a = infoArticulo(cod), st = vpStock(cod);
  abrirModal(`<h3 style="margin-top:0">📉 ${v ? 'Editar' : 'Agregar'} venta perdida</h3>
    <div style="margin-bottom:10px"><b class="num" style="color:var(--amber)">${esc(cod)}</b> ${esc(a.desc || '')} <span class="muted">· stock hoy ${fmt(st, 0)}${a.usd ? ' · lista USD ' + fmt(a.usd) : ''}</span></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div class="campo" style="grid-column:span 2"><span class="lbl">Cliente</span><input class="in" id="vpCli" list="vpCliList" value="${esc(v ? v.cliente : '')}" oninput="vpSugCli()"><datalist id="vpCliList"></datalist></div>
      ${v ? `<div class="campo"><span class="lbl">Cantidad pedida</span><input class="in" id="vpPed" type="number" min="0" step="any" value="${v.pedida}"></div>` : ''}
      <div class="campo"><span class="lbl">Cantidad perdida</span><input class="in" id="vpCant" type="number" min="0" step="any" value="${v ? v.perdida : cant || 1}"></div>
      <div class="campo"><span class="lbl">Motivo</span><select class="in" id="vpMot">${MOTIVOS_VP.map(m => `<option ${(v ? v.motivo : motivo || 'Faltante Navicam') === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div class="campo" style="grid-column:span 2"><span class="lbl">Observación (opcional)</span><input class="in" id="vpObs" value="${esc(v ? v.obs || '' : '')}"></div></div>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="guardarVentaPerdida('${esc(cod)}','${v ? v.id : ''}')">Guardar</button></div>`);
  setTimeout(() => document.getElementById(v ? 'vpCant' : 'vpCli').focus(), 50);
}
function vpSugCli() {
  const q = normalizar(document.getElementById('vpCli').value); const dl = document.getElementById('vpCliList'); if (q.length < 2) return;
  const l = []; for (const [n, nom] of nombresClientesPd()) { if (n.includes(q)) { l.push(nom); if (l.length >= 15) break; } }
  dl.innerHTML = l.map(n => `<option value="${esc(n)}">`).join('');
}
async function guardarVentaPerdida(cod, id) {
  const ant = id ? S.vperd.find(x => x.id === id) : null;
  const cli = document.getElementById('vpCli').value.trim().toUpperCase(), perd = r2(Number(String(document.getElementById('vpCant').value).replace(',', '.')) || 0);
  if (!cli) { aviso('Poné el cliente', 'err'); return; }
  if (!(perd > 0)) { aviso('Poné la cantidad perdida', 'err'); return; }
  const usd = ant ? ant.usd || vpUsd(cod) : vpUsd(cod), st = ant ? ant.stock : vpStock(cod);
  const c = S.clientes.find(x => normalizar(x.nombre) === normalizar(cli));
  const mot = document.getElementById('vpMot').value;
  const d = Object.assign({}, ant || {}, { id: ant ? ant.id : 'vp' + uid(), fecha: ant ? ant.fecha : hoyISO(), cliente: cli, clienteId: c ? c.id : (ant ? ant.clienteId : ''), cod, desc: ant ? ant.desc : infoArticulo(cod).desc || '',
    pedida: ant ? r2(Number(String(document.getElementById('vpPed').value).replace(',', '.')) || 0) || perd : r2(perd + st), stock: st, perdida: perd, usd: r2(usd), valorUsd: r2(usd * perd), motivo: mot, origen: ant ? ant.origen : 'Lista de precios', presuId: ant ? ant.presuId || '' : '',
    por: ant ? ant.por : usuarioActual() || '', obs: document.getElementById('vpObs').value.trim(), creado: ant ? ant.creado : Date.now() });
  if (!await docGuardar('vperd', d, { tipo: 'Venta perdida', detalle: `${ant ? 'Editada' : 'Nueva'}: ${fmtCant(perd)} × ${cod} · ${cli} · ${mot}` })) return;
  const k = S.vperd.findIndex(x => x.id === d.id); if (k === -1) S.vperd.push(d); else S.vperd[k] = d; guardar('vperd');
  cerrarModal(); aviso(ant ? 'Venta perdida actualizada' : `Venta perdida registrada: ${fmtCant(perd)} × ${cod} para ${cli}`, 'ok'); if (vista === 'vperd') pintar();
}
async function borrarVentaPerdida(id) {
  const v = S.vperd.find(x => x.id === id); if (!v) return;
  if (!confirm(`¿Borrar la venta perdida de ${fmtCant(v.perdida)} × ${v.cod} (${v.cliente})?`)) return;
  if (await vpBorrarDoc(v, 'a mano')) pintar();
}

// ---------- panel ----------
function vpFiltradas() {
  const q = normalizar(vp.q), c = limpiarCodigo(vp.q);
  return S.vperd.filter(v => (!vp.desde || v.fecha >= vp.desde) && (!vp.hasta || v.fecha <= vp.hasta) && (!vp.mot || v.motivo === vp.mot)
    && (!q || normalizar(v.cliente).includes(q) || (c.length >= 3 && String(v.cod).includes(c)) || normalizar(v.desc).includes(q)))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || (b.creado || 0) - (a.creado || 0));
}
const usdTxt = x => 'USD ' + fmt(x || 0);
VISTAS.vperd = function (op) {
  const l = vpFiltradas();
  const tu = l.reduce((a, v) => a + (Number(v.perdida) || 0), 0), tv = l.reduce((a, v) => a + (Number(v.valorUsd) || 0), 0);
  const t = (k, txt) => `<button class="btn ${vp.tab === k ? 'pri' : ''}" onclick="vp.tab='${k}';pintar()">${txt}</button>`;
  const rep = 'const c=document.getElementById(\'vpCuerpo\');if(c){c.innerHTML=vpCuerpo();}';
  main(`<div class="cab"><div><h1>Ventas perdidas</h1><p>Lo que pidieron y no teníamos. Entra solo desde los presupuestos (lo pedido que supera el stock) y a mano desde la Lista de precios.</p></div>
    <div class="acciones">${t('lista', 'Listado')}${t('rep', 'Por repuesto')}${t('cli', 'Por cliente')}<button class="btn" onclick="excelVperd()">⬇ Excel</button></div></div>
    <div class="panel" style="margin-bottom:10px;padding:10px 12px"><div class="fila" style="gap:8px;flex-wrap:wrap">
      <input class="in" id="vpQ" style="max-width:260px" placeholder="Cliente, código o descripción" value="${esc(vp.q)}" oninput="vp.q=this.value;clearTimeout(window._vpq);window._vpq=setTimeout(()=>{pintar();const i=document.getElementById('vpQ');i.focus();i.setSelectionRange(i.value.length,i.value.length)},300)">
      <span class="muted">Desde</span><input class="in" type="date" style="width:150px" value="${vp.desde}" onchange="vp.desde=this.value;pintar()">
      <span class="muted">Hasta</span><input class="in" type="date" style="width:150px" value="${vp.hasta}" onchange="vp.hasta=this.value;pintar()">
      <select class="in" style="width:170px" onchange="vp.mot=this.value;pintar()"><option value="">Todos los motivos</option>${MOTIVOS_VP.map(m => `<option ${vp.mot === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <span style="margin-left:auto"><b>${fmt(l.length, 0)}</b> <span class="muted">registros ·</span> <b>${fmtCant(tu)}</b> <span class="muted">unidades ·</span> <b>${usdTxt(tv)}</b></span></div></div>
    <div id="vpCuerpo">${vpCuerpo(l)}</div>`);
};
function vpCuerpo(l) {
  l = l || vpFiltradas();
  if (!l.length) return `<div class="vacio">${S.vperd.length ? 'No hay ventas perdidas con ese filtro.' : 'Todavía no hay ventas perdidas. Entran solas al guardar un presupuesto con algo que no alcanza el stock, o con el botón “📉 Venta perdida” de la Lista de precios.'}</div>`;
  const tag = m => `<span class="tag ${m === 'Faltante Iveco' ? 't-red' : m === 'Precio elevado' ? 't-violet' : m === 'Otro' ? 't-gris' : 't-amber'}">${esc(m || '—')}</span>`;
  if (vp.tab === 'rep' || vp.tab === 'cli') {
    const por = vp.tab === 'rep' ? (v => v.cod) : (v => v.cliente || '(sin cliente)');
    const m = new Map(); l.forEach(v => { const k = por(v); if (!m.has(k)) m.set(k, []); m.get(k).push(v); });
    const g = [...m.entries()].map(([k, x]) => ({ k, x, u: x.reduce((a, v) => a + (Number(v.perdida) || 0), 0), usd: x.reduce((a, v) => a + (Number(v.valorUsd) || 0), 0) })).sort((a, b) => b.usd - a.usd || b.u - a.u);
    if (vp.tab === 'rep') return `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th>Código</th><th>Descripción</th><th class="der">Unidades perdidas</th><th class="der">Veces</th><th class="der">Clientes</th><th class="der">Valor USD</th><th class="der">Stock hoy</th><th>Motivos</th></tr>
      ${g.map(r => { const cls = new Set(r.x.map(v => v.cliente)); const mots = [...new Set(r.x.map(v => v.motivo))]; return `<tr class="click" onclick="vp.tab='lista';vp.q='${esc(r.k)}';pintar()"><td class="num" style="color:var(--amber)">${esc(r.k)}</td><td>${esc(r.x[0].desc || infoArticulo(r.k).desc || '')}</td>
        <td class="der"><b>${fmtCant(r.u)}</b></td><td class="der">${r.x.length}</td><td class="der" title="${esc([...cls].join(', '))}">${cls.size}</td><td class="der num">${usdTxt(r.usd)}</td><td class="der">${fmt(vpStock(r.k), 0)}</td><td>${mots.map(tag).join('')}</td></tr>`; }).join('')}</table></div></div>`;
    return `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th>Cliente</th><th class="der">Renglones</th><th class="der">Unidades</th><th class="der">Valor USD</th><th>Qué se perdió (lo más caro primero)</th></tr>
      ${g.map(r => `<tr class="click" onclick="vp.tab='lista';vp.q='${esc(r.k).replace(/'/g, '')}';pintar()"><td><b>${esc(r.k)}</b></td><td class="der">${r.x.length}</td><td class="der">${fmtCant(r.u)}</td><td class="der num"><b>${usdTxt(r.usd)}</b></td>
        <td style="font-size:12px">${r.x.slice().sort((a, b) => b.valorUsd - a.valorUsd).slice(0, 6).map(v => `${fmtCant(v.perdida)} × ${esc(v.cod)}`).join(' · ')}${r.x.length > 6 ? ` y ${r.x.length - 6} más` : ''}</td></tr>`).join('')}</table></div></div>`;
  }
  return `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th>Fecha</th><th>Cliente</th><th>Código</th><th class="der">Pedido</th><th class="der">Había</th><th class="der">Perdido</th><th class="der">USD</th><th>Motivo</th><th>Origen</th><th></th></tr>
    ${l.slice(0, 1000).map(v => `<tr><td>${fechaAR(v.fecha)}</td><td>${esc(v.cliente)}</td><td><span class="num" style="color:var(--amber)">${esc(v.cod)}</span><div class="muted" style="font-size:11px">${esc(v.desc || '')}</div></td>
      <td class="der">${fmtCant(v.pedida)}</td><td class="der">${fmtCant(v.stock)}</td><td class="der"><b>${fmtCant(v.perdida)}</b></td><td class="der num">${usdTxt(v.valorUsd)}</td><td>${tag(v.motivo)}${v.obs ? `<div class="muted" style="font-size:11px">${esc(v.obs)}</div>` : ''}</td>
      <td style="font-size:12px">${v.presuId && S.presupuestos.some(p => p.id === v.presuId) ? `<a href="#" onclick="ir('presupuestos',{sel:'${v.presuId}'});return false">${esc(v.origen)}</a>` : esc(v.origen || '')}${v.por ? `<div class="muted" style="font-size:11px">${esc(v.por)}</div>` : ''}</td>
      <td style="white-space:nowrap"><button class="btn chico" onclick="formVentaPerdida('${esc(v.cod)}',0,'${v.id}')">✎</button> <button class="btn chico" onclick="borrarVentaPerdida('${v.id}')">✕</button></td></tr>`).join('')}</table></div></div>
    ${l.length > 1000 ? '<div class="muted" style="margin-top:6px">Se muestran 1000. Filtrá por fecha o cliente.</div>' : ''}`;
}
function excelVperd() {
  const l = vpFiltradas(); if (!l.length) { aviso('No hay nada para exportar', 'err'); return; }
  const wb = XLSX.utils.book_new();
  const f1 = [['Fecha', 'Cliente', 'Código', 'Descripción', 'Pedido', 'Stock que había', 'Perdido', 'Lista USD c/u', 'Valor perdido USD', 'Motivo', 'Origen', 'Cargó', 'Observación']]
    .concat(l.map(v => [fechaAR(v.fecha), v.cliente, valorCelda(v.cod), v.desc, v.pedida, v.stock, v.perdida, v.usd, v.valorUsd, v.motivo, v.origen, v.por, v.obs || '']));
  const ws1 = XLSX.utils.aoa_to_sheet(f1); ws1['!cols'] = [10, 30, 14, 34, 8, 8, 8, 11, 13, 16, 22, 12, 30].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws1, 'Ventas perdidas');
  const m = new Map(); l.forEach(v => { if (!m.has(v.cod)) m.set(v.cod, { d: v.desc, u: 0, n: 0, usd: 0, c: new Set() }); const x = m.get(v.cod); x.u += v.perdida; x.n++; x.usd += v.valorUsd; x.c.add(v.cliente); });
  const f2 = [['Código', 'Descripción', 'Unidades perdidas', 'Veces', 'Clientes', 'Valor USD', 'Stock hoy']].concat([...m.entries()].sort((a, b) => b[1].usd - a[1].usd).map(([c, x]) => [valorCelda(c), x.d, x.u, x.n, x.c.size, r2(x.usd), vpStock(c)]));
  const ws2 = XLSX.utils.aoa_to_sheet(f2); ws2['!cols'] = [14, 34, 10, 7, 8, 12, 9].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws2, 'Por repuesto');
  XLSX.writeFile(wb, 'Ventas perdidas ' + hoyISO() + '.xlsx');
}
