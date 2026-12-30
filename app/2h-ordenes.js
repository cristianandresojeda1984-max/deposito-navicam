// ============ Órdenes de compra de clientes ============
// Circuito: Presupuesto → Orden de compra → Armar pedido → Factura (del otro sistema).
// Cada renglón lleva: N° de pedido (RO… a Iveco, "Nuestro stock" o nada), observación, seguimiento de lo que falta
// y las facturas con que se entregó (entregado = facturado).
const EST_OC = { abierta: ['Abierta', 't-red'], parcial: ['Parcial', 't-amber'], completa: ['Completa', 't-green'], historica: ['Histórica', 't-gris'], anulada: ['Anulada', 't-gris'] };
// OC fuera de los pendientes: anulada, u "histórica" (orden vieja cargada para tenerla, no se le debe mercadería ni da alertas)
function ocFuera(o) { return !!(o && (o.anulada || o.historica)); }
const SEG_OC = { '': '—', stock: 'Nuestro stock', apedir: 'A pedir', pedido: 'Pedido', llego: 'Llegó · para facturar', nosecons: 'No se consigue', cancelado: 'Cancelado' };
const oc = { orden: '', dir: 1, tab: 'lista', q: '', cli: '', est: 'pendientes', mp: false, sel: new Set(), abierta: null, selIt: new Set(), cod: '', pCli: '', pDem: false, pMp: false };
const ocPed = {};          // 'RO4822|CODIGO' → estado del pedido en Iveco (lo responde el Consultor CSPS)
let ocIvecoActivo = null;  // ¿la PC del consultor está atendiendo?

// ---- cálculos
function ocFact(it) { return (it.fac || []).reduce((a, f) => a + (Number(f.c) || 0), 0); }
function ocCancelado(it) { return !!(it.seg && it.seg.e === 'cancelado'); }
function ocPend(it) { return ocCancelado(it) ? 0 : Math.max(0, (Number(it.cant) || 0) - ocFact(it)); }
function ocEstado(o) {
  if (o.anulada) return 'anulada';
  const its = o.items || [];
  if (its.length && its.every(it => ocPend(it) === 0)) return 'completa';
  if (o.historica) return 'historica';
  if (!its.length) return 'abierta';
  return its.some(it => ocFact(it) > 0) ? 'parcial' : 'abierta';
}
function ocPendUnid(o) { return ocFuera(o) ? 0 : (o.items || []).reduce((a, it) => a + ocPend(it), 0); }
function normRO(v) { return String(v || '').trim().toUpperCase().replace(/\s+/g, ''); }
// N° de pedido a Iveco que se puede buscar en CSPS: RO4822 o del tipo 26MAR8
function esRO(v) { return /^(RO\d+|\d{2}[A-Z]{3}\d+)$/.test(normRO(v)); }
function ocSeg(it) {
  if (it.seg && it.seg.e) return it.seg.e;
  if (esRO(it.ped)) return 'pedido';
  if (/stock/i.test(it.ped || '')) return 'stock';
  return '';
}
function diasDemora() { return Number(S.ajustes.ocDemora) || 7; }
function diasEntre(iso1, iso2) { if (!iso1 || !iso2) return 0; return Math.round((new Date(iso2 + 'T12:00:00') - new Date(iso1 + 'T12:00:00')) / 86400000); }
function ocDemorado(o, it) {
  if (ocFuera(o) || ocPend(it) === 0 || ocSeg(it) !== 'pedido') return false;
  const eta = it.seg && it.seg.eta;
  if (eta) return eta < hoyISO();
  return diasEntre((it.seg && it.seg.f) || o.fecha, hoyISO()) > diasDemora();
}
function stockNum(cod) { const a = infoArticulo(cod); const n = parseFloat(String(a.stock === null || a.stock === undefined ? '' : a.stock).replace(',', '.')); return isNaN(n) ? null : n; }
function numOC(o) { return o.oc || '(sin N°)'; }
function ocDe(id) { return S.ocs.find(x => x.id === id); }
function itemDe(o, k) { return (o.items || []).find(x => x.k === k); }
function fechaCorta(iso) { return iso ? fechaAR(iso).slice(0, 5) : ''; }

// ---- guardar
async function ocGuardar(o, detalle) {
  o.estado = EST_OC[ocEstado(o)][0]; o.pendientes = ocPendUnid(o);
  o.historial = (o.historial || []).concat([{ fecha: ahoraTxt(), texto: detalle, por: usuarioActual() || '' }]).slice(-80);
  if (JSON.stringify(o.items || []).length > 48000) { aviso('❌ La OC tiene demasiados renglones para una sola celda de la planilla. Dividila en dos.', 'err'); return false; }
  const r = await docGuardar('ocs', o, { tipo: 'Orden de compra', detalle: `OC ${numOC(o)} (${o.clienteNombre}): ${detalle}` });
  if (!r) return false;
  const i = S.ocs.findIndex(x => x.id === o.id);
  if (i === -1) S.ocs.push(o); else S.ocs[i] = o;
  guardar('ocs'); marcarPedidos();
  return true;
}
function copiaOC(o) { return JSON.parse(JSON.stringify(o)); }

// ================== vista ==================
VISTAS.ordenes = function (op) {
  if (op && op.abrir) { oc.abierta = op.abrir; oc.tab = 'oc'; oc.selIt = new Set(); setTimeout(() => ocAutoIveco(op.abrir), 300); }
  if (oc.tab === 'oc' && !ocDe(oc.abierta)) oc.tab = 'lista';
  const n = S.ocs.filter(o => ['abierta', 'parcial'].includes(ocEstado(o))).length;
  const nPend = S.ocs.reduce((a, o) => a + (ocFuera(o) ? 0 : (o.items || []).filter(it => ocPend(it) > 0).length), 0);
  const t = (k, txt) => `<button class="btn ${oc.tab === k || (k === 'lista' && oc.tab === 'oc') ? 'pri' : ''}" onclick="oc.tab='${k}';pintar()">${txt}</button>`;
  main(`<div class="cab" style="flex-direction:column;align-items:stretch;gap:10px"><div><h1>Órdenes de compra</h1><p>Lo que pidió cada cliente, qué se facturó y qué falta. ${n} abiertas o parciales.</p></div>
    <div class="acciones">${t('lista', 'Órdenes')}${t('pend', `Pendientes (${nPend})`)}${t('comp', '📦 Completar órdenes')}${t('cod', 'Buscar código')}<button class="btn verde" onclick="formNuevaOC()">＋ Nueva OC</button></div></div>
    ${bannerOcAvisos()}
    <div id="ocCuerpo" style="overflow-x:auto">${oc.tab === 'oc' ? vistaOC(ocDe(oc.abierta)) : oc.tab === 'pend' ? vistaPendOC() : oc.tab === 'comp' ? vistaCompletarOC() : oc.tab === 'cod' ? vistaCodOC() : vistaListaOC()}</div>`);
  if (oc.tab === 'cod') { const i = document.getElementById('ocCodQ'); if (i && !op.repintar) i.focus(); }
};

// ---------- lista ----------
function clientesOC() { return [...new Set(S.ocs.map(o => o.clienteNombre).filter(Boolean))].sort(); }
function ocCoincide(o, q) {
  if (!q) return true;
  const n = normalizar(q), c = limpiarCodigo(q);
  if (normalizar(o.oc).includes(n) || normalizar(o.clienteNombre).includes(n) || normalizar(o.obs).includes(n)) return true;
  return (o.items || []).some(it => (c.length >= 3 && String(it.cod).includes(c)) || normalizar(it.ped) === n || (it.fac || []).some(f => normalizar(f.n).includes(n)));
}
function ocFiltradas() {
  return S.ocs.filter(o => {
    const e = ocEstado(o);
    if (oc.est === 'pendientes' && !['abierta', 'parcial', 'historica'].includes(e)) return false;   // las históricas se ven (en gris), pero no cuentan como deuda
    if (!['pendientes', 'todas'].includes(oc.est) && e !== oc.est) return false;
    if (oc.cli && o.clienteNombre !== oc.cli) return false;
    if (oc.mp && !o.mp) return false;
    return ocCoincide(o, oc.q);
  }).sort((a, b) => oc.orden ? cmpOC(a, b) * oc.dir || String(b.fecha).localeCompare(String(a.fecha)) : (b.mp ? 1 : 0) - (a.mp ? 1 : 0) || String(b.fecha).localeCompare(String(a.fecha)) || String(b.oc).localeCompare(String(a.oc)));
}
// Orden por columna (clic en el encabezado; otro clic invierte). Sin orden elegido: máquina parada primero y después las más nuevas.
const ORDEN_EST_OC = { abierta: 0, parcial: 1, completa: 2, historica: 3, anulada: 4 };
function cmpOC(a, b) {
  const num = v => { const n = parseFloat(String(v || '').replace(/[^\d.]/g, '')); return isNaN(n) ? Infinity : n; };
  const facs = o => [...new Set((o.items || []).flatMap(it => (it.fac || []).map(f => f.n)))].sort()[0] || '';
  switch (oc.orden) {
    case 'oc': return num(a.oc) - num(b.oc) || String(a.oc).localeCompare(String(b.oc));
    case 'cli': return String(a.clienteNombre).localeCompare(String(b.clienteNombre));
    case 'fecha': return String(a.fecha).localeCompare(String(b.fecha));
    case 'ren': return (a.items || []).length - (b.items || []).length;
    case 'pend': return ocPendUnid(a) - ocPendUnid(b);
    case 'fac': return facs(a).localeCompare(facs(b));
    case 'est': return ORDEN_EST_OC[ocEstado(a)] - ORDEN_EST_OC[ocEstado(b)];
    case 'mp': return (b.mp ? 1 : 0) - (a.mp ? 1 : 0);
  }
  return 0;
}
function ordenarOC(k) { if (oc.orden === k) oc.dir = -oc.dir; else { oc.orden = k; oc.dir = ['fecha', 'pend', 'ren'].includes(k) ? -1 : 1; } repintarListaOC(); }
function thOC(k, txt, cls) { const on = oc.orden === k; return `<th class="${cls || ''}" style="cursor:pointer;white-space:nowrap;user-select:none" title="Ordenar por ${txt.toLowerCase()}" onclick="ordenarOC('${k}')">${txt} <span class="muted" style="font-size:11px">${on ? (oc.dir > 0 ? '▲' : '▼') : '↕'}</span></th>`; }
function vistaListaOC() {
  const cls = clientesOC();
  return `<div class="panel" style="margin-bottom:12px"><div class="fila" style="gap:8px;flex-wrap:wrap">
      <input class="in" id="ocQ" style="max-width:300px" placeholder="Buscar OC, cliente, código o N° de factura" value="${esc(oc.q)}" oninput="oc.q=this.value;repintarListaOC()">
      <select class="in" style="max-width:220px" onchange="oc.cli=this.value;repintarListaOC()"><option value="">Todos los clientes</option>${cls.map(c => `<option ${c === oc.cli ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="in" style="max-width:200px" onchange="oc.est=this.value;repintarListaOC()">${[['pendientes', 'Abiertas, parciales e históricas'], ['abierta', 'Abiertas'], ['parcial', 'Parciales'], ['completa', 'Completas'], ['historica', 'Históricas'], ['anulada', 'Anuladas'], ['todas', 'Todas']].map(([k, v]) => `<option value="${k}" ${k === oc.est ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label class="fila" style="gap:4px;font-size:13px"><input type="checkbox" ${oc.mp ? 'checked' : ''} onchange="oc.mp=this.checked;repintarListaOC()"> Solo máquina parada</label></div></div>
    <div id="ocLista">${tablaListaOC()}</div>`;
}
function repintarListaOC() { const el = document.getElementById('ocLista'); if (el) el.innerHTML = tablaListaOC(); }
function tablaListaOC() {
  const l = ocFiltradas();
  const nSel = oc.sel.size;
  const barra = `<div class="panel" style="margin-bottom:10px;padding:10px 12px"><div class="fila" style="gap:8px;flex-wrap:wrap;justify-content:space-between">
    <span class="fila" style="gap:8px;flex-wrap:wrap"><b>${nSel} tildada${nSel === 1 ? '' : 's'}</b>
      <button class="btn chico" onclick="tildarFiltroOC(true)">Tildar las ${l.length} de la lista</button>
      ${nSel ? `<button class="btn chico" onclick="oc.sel.clear();repintarListaOC()">Destildar todas</button>` : ''}
      ${oc.orden ? `<button class="btn chico" onclick="oc.orden='';repintarListaOC()" title="Vuelve al orden de siempre: máquina parada primero y las más nuevas arriba">Orden original</button>` : ''}
      <button class="btn chico" onclick="formPegarOCs()">Pegar lista de N° de OC</button></span>
    <span class="fila" style="gap:8px"><button class="btn pri" ${nSel ? '' : 'disabled'} onclick="abrirInformeOC({ids:[...oc.sel]})">📄 Informe de las tildadas${nSel ? ` (${nSel})` : ''}</button>
      ${oc.cli ? `<button class="btn" onclick="informeClienteOC()">📄 Todo lo pendiente de ${esc(oc.cli)}</button>` : ''}</span></div></div>`;
  if (!l.length) return barra + `<div class="vacio">${S.ocs.length ? 'No hay órdenes con ese filtro.' : 'Todavía no hay órdenes de compra. Cargá la primera con “＋ Nueva OC”.'}</div>`;
  return barra + `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th style="width:28px"><input type="checkbox" ${l.every(o => oc.sel.has(o.id)) ? 'checked' : ''} onchange="tildarFiltroOC(this.checked)"></th>
    ${thOC('oc', 'OC')}${thOC('cli', 'Cliente')}${thOC('fecha', 'Fecha')}${thOC('ren', 'Renglones', 'der')}${thOC('pend', 'Pendiente', 'der')}${thOC('fac', 'Facturas')}${thOC('est', 'Estado')}</tr>
    ${l.map(o => {
      const e = ocEstado(o), its = o.items || [];
      const pendR = ocFuera(o) ? 0 : its.filter(it => ocPend(it) > 0).length, dem = its.filter(it => ocDemorado(o, it)).length;
      const facs = [...new Set(its.flatMap(it => (it.fac || []).map(f => f.n)))];
      const llego = (S.ocAvisos || []).some(a => a.ocId === o.id);
      return `<tr class="click" onclick="if(event.target.type!=='checkbox')ir('ordenes',{abrir:'${o.id}'})">
        <td><input type="checkbox" ${oc.sel.has(o.id) ? 'checked' : ''} onchange="tildarOC('${o.id}',this.checked)"></td>
        <td class="num"><b>${esc(numOC(o))}</b>${o.mp ? ' <span class="tag t-red" title="Máquina parada">🚨 MP</span>' : ''}${llego ? ' <span class="tag t-green" title="Llegó stock para esta OC">📦</span>' : ''}</td>
        <td>${esc(o.clienteNombre)}</td><td>${fechaAR(o.fecha)}</td><td class="der">${its.length}</td>
        <td class="der">${pendR ? `${pendR} ren. · ${fmtCant(ocPendUnid(o))} u.` : '—'}${dem ? ` <span class="tag t-red" title="Pedidos demorados">${dem} demorado${dem === 1 ? '' : 's'}</span>` : ''}</td>
        <td class="muted" style="font-size:12px">${facs.length ? esc(facs.slice(0, 3).join(', ')) + (facs.length > 3 ? ` y ${facs.length - 3} más` : '') : '—'}</td>
        <td><span class="tag ${EST_OC[e][1]}">${EST_OC[e][0]}</span></td></tr>`;
    }).join('')}</table></div></div>`;
}
function tildarOC(id, on) { if (on) oc.sel.add(id); else oc.sel.delete(id); repintarListaOC(); }
function tildarFiltroOC(on) { ocFiltradas().forEach(o => on ? oc.sel.add(o.id) : oc.sel.delete(o.id)); repintarListaOC(); }
function formPegarOCs() {
  abrirModal(`<h3 style="margin-top:0">Tildar por lista de N° de OC</h3>
    <p class="muted" style="margin-top:0">Pegá los números (la columna de un Excel o un mail del cliente). ${oc.cli ? `Se buscan entre las de <b>${esc(oc.cli)}</b>.` : 'Se buscan en todos los clientes.'}</p>
    <textarea class="in" id="ocPegar" rows="8" placeholder="130774&#10;131152&#10;…"></textarea>
    <div class="fila" style="justify-content:flex-end;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="pegarOCs()">Tildar</button></div>`);
  setTimeout(() => document.getElementById('ocPegar').focus(), 50);
}
function claveOC(v) { return String(v || '').toUpperCase().replace(/\bMP\b/g, '').replace(/[^0-9A-Z]/g, ''); }
function pegarOCs() {
  const nums = [...new Set(String(document.getElementById('ocPegar').value).split(/[\s,;]+/).map(claveOC).filter(Boolean))];
  const base = S.ocs.filter(o => !oc.cli || o.clienteNombre === oc.cli);
  const no = [];
  nums.forEach(n => { const m = base.filter(o => claveOC(o.oc) === n); if (m.length) m.forEach(o => oc.sel.add(o.id)); else no.push(n); });
  cerrarModal(); oc.est = 'todas'; oc.q = ''; pintar();
  aviso(`${nums.length - no.length} tildadas` + (no.length ? ` · No están cargadas: ${no.join(', ')}` : ''), no.length ? 'err' : 'ok');
}
function informeClienteOC() {
  const ids = S.ocs.filter(o => o.clienteNombre === oc.cli && ['abierta', 'parcial'].includes(ocEstado(o))).map(o => o.id);
  if (!ids.length) { aviso('Ese cliente no tiene órdenes con pendientes', 'err'); return; }
  abrirInformeOC({ ids, titulo: oc.cli, soloPend: true });
}

// ---------- una OC ----------
function vistaOC(o) {
  const e = ocEstado(o), its = o.items || [];
  const facs = {}; its.forEach(it => (it.fac || []).forEach(f => { facs[f.n] = facs[f.n] || { n: f.n, f: f.f, u: 0 }; facs[f.n].u += Number(f.c) || 0; }));
  const lf = Object.values(facs).sort((a, b) => String(a.f).localeCompare(String(b.f)));
  const nSel = oc.selIt.size;
  const tot = its.reduce((a, it) => a + (Number(it.cant) || 0), 0), totF = its.reduce((a, it) => a + ocFact(it), 0);
  return `<div class="panel" style="margin-bottom:12px">
    <div class="fila" style="justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
      <div><button class="btn chico" onclick="oc.tab='lista';pintar()">← Órdenes</button>
        <h2 style="margin:8px 0 2px">OC ${esc(numOC(o))} ${o.mp ? '<span class="tag t-red" style="font-size:13px">🚨 Máquina parada</span>' : ''} <span class="tag ${EST_OC[e][1]}" style="font-size:13px">${EST_OC[e][0]}</span></h2>
        <div class="muted">${esc(o.clienteNombre)} · ${fechaAR(o.fecha)}${o.obs ? ' · ' + esc(o.obs) : ''}</div>
        <div style="margin-top:6px;font-size:13px">${its.length} renglones · pedido ${fmtCant(tot)} u. · facturado ${fmtCant(totF)} u. · <b>pendiente ${fmtCant(ocPendUnid(o))} u.</b></div>
        ${lf.length ? `<div class="muted" style="font-size:12px;margin-top:4px">Facturas: ${lf.map(f => `<b>${esc(f.n)}</b>${f.f ? ' (' + fechaCorta(f.f) + ')' : ''} ${fmtCant(f.u)} u.`).join(' · ')}</div>` : ''}</div>
      <div class="fila" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:560px">
        <button class="btn verde" onclick="formFacturaOC('${o.id}')" ${o.anulada ? 'disabled' : ''}>🧾 Registrar factura</button>
        <button class="btn azul" onclick="ocAPedido('${o.id}')" ${o.anulada ? 'disabled' : ''}>☑ Armar pedido${nSel ? ` (${nSel})` : ' con lo pendiente'}</button>
        <button class="btn" onclick="ocConsultarIveco('${o.id}')">🔎 Consultar en Iveco${nSel ? ` (${nSel})` : ''}</button>
        <button class="btn pri" onclick="abrirInformeOC({ids:['${o.id}']})">📄 Informe</button>
        <button class="btn" onclick="formRenglonesOC('${o.id}')" ${o.anulada ? 'disabled' : ''}>＋ Agregar renglones</button>
        <button class="btn" onclick="formDatosOC('${o.id}')">✎ Datos de la OC</button>
        <button class="btn" onclick="historialOC('${o.id}')">Historial</button>
        <button class="btn" title="${o.historica ? 'Vuelve a contar como pendiente y a dar alertas' : 'Orden vieja: queda cargada, pero no figura como mercadería que se debe ni da alertas'}" onclick="historicaOC('${o.id}')">${o.historica ? '↩ Quitar histórica' : '📦 Marcar histórica'}</button>
        <button class="btn ${o.anulada ? '' : 'rojo'}" onclick="anularOC('${o.id}')">${o.anulada ? 'Reabrir' : 'Anular'}</button>
        <button class="btn rojo" onclick="borrarOC('${o.id}')">🗑</button></div></div></div>
    ${nSel ? `<div class="panel" style="margin-bottom:10px;padding:8px 12px"><div class="fila" style="gap:8px;flex-wrap:wrap"><b>${nSel} ${nSel === 1 ? 'renglón' : 'renglones'} tildado${nSel === 1 ? '' : 's'}</b>
      <span class="muted" style="font-size:13px">Poner en todos:</span>
      <input class="in" style="width:130px;padding:4px 8px" placeholder="N° de pedido" onkeydown="if(event.key==='Enter')masivoOC('${o.id}','ped',this.value)" onchange="masivoOC('${o.id}','ped',this.value)">
      <select class="in" style="width:190px;padding:4px 8px" onchange="masivoOC('${o.id}','seg',this.value)"><option value="">Seguimiento…</option>${Object.keys(SEG_OC).filter(k => k).map(k => `<option value="${k}">${SEG_OC[k]}</option>`).join('')}</select>
      <input class="in" style="width:200px;padding:4px 8px" placeholder="Observación" onchange="masivoOC('${o.id}','obs',this.value)">
      <button class="btn chico" onclick="oc.selIt.clear();pintar()">Destildar</button></div></div>` : ''}
    <div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t oc-t">
      <tr><th style="width:26px"><input type="checkbox" ${its.length && its.every(it => oc.selIt.has(it.k)) ? 'checked' : ''} onchange="tildarItemsOC('${o.id}',this.checked)"></th><th>Código</th><th class="der">Pedido</th><th>Facturado</th><th class="der">Pend.</th>
        <th>N° pedido</th><th>Seguimiento</th><th>Observación</th><th class="der">Stock hoy</th><th>Iveco</th><th></th></tr>
      ${its.map((it, i) => filaItemOC(o, it, i)).join('')}</table></div></div>`;
}
function filaItemOC(o, it, i) {
  const p = ocPend(it), s = ocSeg(it), dem = ocDemorado(o, it);
  const st = stockNum(it.cod);
  const llego = (S.ocAvisos || []).find(a => a.ocId === o.id && a.k === it.k);
  const desc = it.desc || infoArticulo(it.cod).desc || '';
  const segHtml = p > 0 || s === 'cancelado' ? `<select class="in chico-in" onchange="cambiarItemOC('${o.id}','${it.k}','seg',this.value)">${Object.keys(SEG_OC).map(k => `<option value="${k}" ${k === s ? 'selected' : ''}>${SEG_OC[k]}</option>`).join('')}</select>
      ${s === 'pedido' ? `<div class="fila" style="gap:4px;margin-top:3px;font-size:11px"><span class="muted">llega</span><input type="date" class="in chico-in" style="width:120px" value="${esc((it.seg && it.seg.eta) || '')}" onchange="cambiarItemOC('${o.id}','${it.k}','eta',this.value)"></div>` : ''}
      ${dem ? '<span class="tag t-red">Demorado</span>' : ''}` : '<span class="tag t-green">Entregado</span>';
  return `<tr class="${p === 0 ? 'oc-ok' : ''}">
    <td><input type="checkbox" ${oc.selIt.has(it.k) ? 'checked' : ''} onchange="tildarItemOC('${it.k}',this.checked)"></td>
    <td><span class="num" style="color:var(--amber)">${esc(it.cod)}</span><div class="muted" style="font-size:12px;max-width:230px">${esc(desc)}</div>${it.presu ? `<div class="muted" style="font-size:11px">Presupuesto ${esc(it.presu)}</div>` : ''}</td>
    <td class="der num">${fmtCant(it.cant)}</td>
    <td style="font-size:12px">${(it.fac || []).length ? (it.fac || []).map((f, j) => `<div style="white-space:nowrap"><b>${esc(f.n)}</b> × ${fmtCant(f.c)}${f.f ? ' <span class="muted">' + fechaCorta(f.f) + '</span>' : ''} <a href="#" title="Quitar esta factura del renglón" onclick="quitarFacturaOC('${o.id}','${it.k}',${j});return false" style="color:var(--red)">✕</a></div>`).join('') : '<span class="muted">—</span>'}</td>
    <td class="der num"><b>${p ? fmtCant(p) : '—'}</b></td>
    <td><input class="in chico-in" style="width:105px" value="${esc(it.ped || '')}" placeholder="RO…" onchange="cambiarItemOC('${o.id}','${it.k}','ped',this.value)"></td>
    <td>${segHtml}</td>
    <td><input class="in chico-in" style="min-width:140px" value="${esc(it.obs || '')}" placeholder="Ej. pedido a Moreno" onchange="cambiarItemOC('${o.id}','${it.k}','obs',this.value)"></td>
    <td class="der">${st === null ? '<span class="muted">—</span>' : `<span class="${st >= p && p > 0 ? 'ok-txt' : ''}">${fmtCant(st)}</span>`}${llego ? '<div><span class="tag t-green" title="Llegó stock con la última carga">📦 Llegó</span></div>' : ''}</td>
    <td style="font-size:12px;min-width:120px">${p > 0 ? ivecoCeldaOC(it) : ''}</td>
    <td style="white-space:nowrap"><button class="btn chico" title="Mini estado del artículo (para copiar)" onclick="miniEstadoOC('${o.id}','${it.k}')" style="opacity:1">📋</button> <button class="btn chico" title="Editar código y cantidad" onclick="formItemOC('${o.id}','${it.k}')">✎</button></td></tr>`;
}
// mini estado de un renglón: artículo, pedido, facturado y cada factura con su fecha (para copiar y mandar)
function miniEstadoTxt(o, it) {
  const desc = it.desc || infoArticulo(it.cod).desc || '', fac = it.fac || [], facU = fac.reduce((a, f) => a + (Number(f.c) || 0), 0), p = ocPend(it);
  const l = [`OC ${numOC(o)} · ${o.clienteNombre}`, `${it.cod} ${desc}`.trim(), `Cantidad pedida: ${fmtCant(it.cant)}`, `Cantidad facturada: ${fmtCant(facU)}`];
  fac.forEach(f => l.push(`Factura ${f.n}${f.f ? ' del ' + fechaAR(f.f) : ''}: ${fmtCant(f.c)} ${Number(f.c) === 1 ? 'unidad' : 'unidades'}`));
  if (ocFuera(o)) l.push(o.anulada ? 'OC anulada' : 'OC histórica');
  else if (p > 0) l.push(`Pendiente: ${fmtCant(p)}${esRO(it.ped) ? ' · pedido a Iveco ' + it.ped : ''}`);
  else l.push('Entregado completo');
  return l.join('\n');
}
function miniEstadoOC(id, k) {
  const o = ocDe(id), it = o && itemDe(o, k); if (!it) return;
  const t = miniEstadoTxt(o, it);
  abrirModal(`<h3 style="margin-top:0">📋 Estado de ${esc(it.cod)}</h3>
    <pre id="miniTxt" style="white-space:pre-wrap;background:var(--panel2,rgba(255,255,255,.04));border:1px solid var(--line);border-radius:8px;padding:12px;font-size:14px;margin:0">${esc(t)}</pre>
    <div class="fila" style="justify-content:flex-end;gap:8px;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cerrar</button><button class="btn pri" onclick="copiarMiniEstado()">📋 Copiar</button></div>`);
}
async function copiarMiniEstado() {
  const t = document.getElementById('miniTxt').textContent;
  try { await navigator.clipboard.writeText(t); aviso('Copiado ✓', 'ok'); }
  catch (e) { const r = document.createRange(); r.selectNodeContents(document.getElementById('miniTxt')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('copy'); aviso('Copiado ✓', 'ok'); }
}
function ivecoCeldaOC(it) {
  const x = ivc.res[it.cod], pd = esRO(it.ped) ? ocPed[normRO(it.ped) + '|' + it.cod] : null;
  const partes = [];
  if (pd) partes.push(textoPedIveco(pd, true));
  if (x) partes.push(x.estado === 'pendiente' ? '<span class="muted">⏳ stock…</span>' : x.estado === 'error' ? `<span class="rojo-txt">${esc(x.obs || 'error')}</span>` : `Stock Iveco: <b class="${x.stock > 0 ? 'ok-txt' : 'rojo-txt'}">${x.stock > 0 ? fmtCant(x.stock) : 'sin stock'}</b>`);
  return partes.join('<br>') || '<span class="muted">—</span>';
}
function textoPedIveco(pd, html) {
  if (!pd) return '';
  if (pd.estado === 'pendiente') return html ? '<span class="muted">⏳ pedido…</span>' : 'Consultando…';
  if (pd.estado === 'error') return html ? `<span class="rojo-txt">${esc(pd.obs || 'No se pudo consultar')}</span>` : (pd.obs || 'No se pudo consultar');
  const cant = pd.pedida ? ` ${fmtCant(pd.despachada || 0)} de ${fmtCant(pd.pedida)}` : '';
  const t = `${pd.situacion}${pd.situacion === 'No está en el pedido' ? '' : cant}${pd.detalle ? ' · ' + pd.detalle : ''}${pd.obs && pd.situacion !== 'No está en el pedido' ? ' · ' + pd.obs : ''}`;
  if (!html) return 'Iveco: ' + t;
  const cl = pd.situacion === 'Despachado' ? 'ok-txt' : pd.situacion === 'Parcial' ? '' : 'rojo-txt';
  return `<span class="${cl}">Iveco: <b>${esc(pd.situacion)}</b>${pd.situacion === 'No está en el pedido' ? '' : esc(cant)}</span>${pd.detalle ? `<div class="muted">${esc(pd.detalle)}</div>` : ''}`;
}
function tildarItemOC(k, on) { if (on) oc.selIt.add(k); else oc.selIt.delete(k); pintar(); }
function tildarItemsOC(id, on) { const o = ocDe(id); (o.items || []).forEach(it => on ? oc.selIt.add(it.k) : oc.selIt.delete(it.k)); pintar(); }

async function cambiarItemOC(id, k, campo, v) {
  const o = copiaOC(ocDe(id)); const it = itemDe(o, k); if (!it) return;
  v = String(v || '').trim();
  let det = '';
  if (campo === 'ped') { const ant = it.ped || ''; it.ped = esRO(v) ? normRO(v) : v; if (esRO(it.ped) && !(it.seg && it.seg.f)) it.seg = Object.assign({}, it.seg || {}, { f: hoyISO() }); det = `${it.cod}: N° de pedido ${ant || '—'} → ${it.ped || '—'}`; }
  else if (campo === 'seg') { it.seg = Object.assign({}, it.seg || {}, { e: v }); if (v === 'pedido' && !it.seg.f) it.seg.f = hoyISO(); det = `${it.cod}: seguimiento → ${SEG_OC[v]}`; }
  else if (campo === 'eta') { it.seg = Object.assign({}, it.seg || {}, { eta: v }); det = `${it.cod}: llegada estimada ${v ? fechaAR(v) : '—'}`; }
  else if (campo === 'obs') { it.obs = v; det = `${it.cod}: observación “${v}”`; }
  if (await ocGuardar(o, det)) { if (campo !== 'obs') pintar(); }
  else pintar();
}
async function masivoOC(id, campo, v) {
  v = String(v || '').trim(); if (!v && campo !== 'obs') return;
  const o = copiaOC(ocDe(id)); const its = o.items.filter(it => oc.selIt.has(it.k)); if (!its.length) return;
  its.forEach(it => {
    if (campo === 'ped') { it.ped = esRO(v) ? normRO(v) : v; if (esRO(it.ped)) it.seg = Object.assign({}, it.seg || {}, { f: (it.seg && it.seg.f) || hoyISO() }); }
    else if (campo === 'seg') { it.seg = Object.assign({}, it.seg || {}, { e: v }); if (v === 'pedido' && !it.seg.f) it.seg.f = hoyISO(); }
    else it.obs = v;
  });
  const txt = campo === 'ped' ? `N° de pedido ${v}` : campo === 'seg' ? `seguimiento ${SEG_OC[v]}` : `observación “${v}”`;
  if (await ocGuardar(o, `${its.length} renglones: ${txt}`)) { aviso(`Listo: ${its.length} renglones`, 'ok'); pintar(); }
}
function formItemOC(id, k) {
  const o = ocDe(id), it = itemDe(o, k);
  abrirModal(`<h3 style="margin-top:0">Renglón ${esc(it.cod)}</h3>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div class="campo"><span class="lbl">Código</span><input class="in" id="itCod" value="${esc(it.cod)}"></div>
      <div class="campo"><span class="lbl">Cantidad pedida</span><input class="in" id="itCant" type="number" min="0" step="any" value="${it.cant}"></div></div>
    <div class="campo" style="margin-top:8px"><span class="lbl">Descripción (vacío = la del sistema)</span><input class="in" id="itDesc" value="${esc(it.desc || '')}"></div>
    <div class="fila" style="justify-content:space-between;margin-top:14px"><button class="btn rojo" onclick="quitarItemOC('${id}','${k}')">Quitar renglón</button>
      <span class="fila" style="gap:8px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="guardarItemOC('${id}','${k}')">Guardar</button></span></div>`);
}
async function guardarItemOC(id, k) {
  const o = copiaOC(ocDe(id)); const it = itemDe(o, k);
  const c = limpiarCodigo(document.getElementById('itCod').value), n = Number(document.getElementById('itCant').value);
  if (!c || !(n > 0)) { aviso('Revisá código y cantidad', 'err'); return; }
  const det = `${it.cod} ${fmtCant(it.cant)} u. → ${c} ${fmtCant(n)} u.`;
  it.cod = c; it.cant = n; it.desc = document.getElementById('itDesc').value.trim();
  if (await ocGuardar(o, 'renglón editado: ' + det)) { cerrarModal(); pintar(); }
}
async function quitarItemOC(id, k) {
  const o = copiaOC(ocDe(id)); const it = itemDe(o, k);
  if ((it.fac || []).length && !confirm(`${it.cod} ya tiene facturas cargadas. ¿Quitarlo igual?`)) return;
  if (!confirm(`¿Quitar ${it.cod} de la OC ${numOC(o)}?`)) return;
  o.items = o.items.filter(x => x.k !== k);
  if (await ocGuardar(o, `quitado ${it.cod} (${fmtCant(it.cant)} u.)`)) { oc.selIt.delete(k); cerrarModal(); pintar(); }
}
async function quitarFacturaOC(id, k, j) {
  const o = copiaOC(ocDe(id)); const it = itemDe(o, k); const f = it.fac[j];
  if (!confirm(`¿Sacar la factura ${f.n} (${fmtCant(f.c)} u.) del renglón ${it.cod}?`)) return;
  it.fac.splice(j, 1);
  if (await ocGuardar(o, `${it.cod}: quitada factura ${f.n} × ${fmtCant(f.c)}`)) pintar();
}
function historialOC(id) {
  const o = ocDe(id);
  abrirModal(`<h3 style="margin-top:0">Historial de la OC ${esc(numOC(o))}</h3>
    <div style="max-height:60vh;overflow:auto">${(o.historial || []).slice().reverse().map(h => `<div style="padding:6px 0;border-bottom:1px solid var(--line);font-size:13px"><span class="muted">${esc(h.fecha)}${h.por ? ' · ' + esc(h.por) : ''}</span><br>${esc(h.texto)}</div>`).join('') || '<div class="vacio">Sin movimientos</div>'}</div>
    <div class="fila" style="justify-content:flex-end;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`, true);
}
async function historicaOC(id) {
  const o = ocDe(id); if (!o) return;
  if (!o.historica && !confirm(`¿Marcar la OC ${numOC(o)} como histórica? Queda cargada, pero no figura como mercadería que se debe ni da alertas (se puede quitar).`)) return;
  o.historica = !o.historica;
  if (await ocGuardar(o, o.historica ? 'marcada como histórica' : 'histórica quitada')) pintar();
}
async function anularOC(id) {
  const o = copiaOC(ocDe(id));
  if (!o.anulada && !confirm(`¿Anular la OC ${numOC(o)}? Deja de figurar en pendientes (se puede reabrir).`)) return;
  o.anulada = !o.anulada;
  if (await ocGuardar(o, o.anulada ? 'anulada' : 'reabierta')) pintar();
}
async function borrarOC(id) {
  const o = ocDe(id);
  if (!confirm(`¿Borrar la OC ${numOC(o)} de ${o.clienteNombre}? Queda en la Papelera por si hace falta recuperarla.`)) return;
  if (!await docBorrar('ocs', id, { tipo: 'Orden de compra', detalle: `OC ${numOC(o)} (${o.clienteNombre}) borrada` })) return;
  S.ocs = S.ocs.filter(x => x.id !== id); guardar('ocs'); oc.sel.delete(id); oc.tab = 'lista'; pintar(); aviso('OC borrada (está en la Papelera)', 'ok');
}

// ---------- nueva OC / datos / renglones ----------
function opcionesClientesOC() { return [...new Set(S.clientes.map(c => c.nombre).concat(clientesOC()))].sort().map(n => `<option value="${esc(n)}">`).join(''); }
function formNuevaOC(pre) {
  pre = pre || {};
  abrirModal(`<h3 style="margin-top:0">Nueva orden de compra</h3>
    <div class="grid" style="grid-template-columns:2fr 1fr 1fr;gap:10px">
      <div class="campo"><span class="lbl">Cliente</span><input class="in" id="ocCli" list="ocCliList" value="${esc(pre.cliente || oc.cli || '')}" placeholder="Nombre del cliente"><datalist id="ocCliList">${opcionesClientesOC()}</datalist></div>
      <div class="campo"><span class="lbl">N° de OC del cliente</span><input class="in" id="ocNum" value="${esc(pre.oc || '')}"></div>
      <div class="campo"><span class="lbl">Fecha</span><input class="in" id="ocFecha" type="date" value="${hoyISO()}"></div></div>
    <div class="fila" style="gap:16px;margin-top:8px;flex-wrap:wrap"><label class="fila" style="gap:6px"><input type="checkbox" id="ocMp"> <b>🚨 Máquina parada</b></label>
      <div class="campo" style="flex:1;min-width:200px"><span class="lbl">Observaciones de la OC</span><input class="in" id="ocObs"></div></div>
    ${camposRenglonesOC(pre.texto || '')}
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="crearOC()">Crear OC</button></div>`, true);
  setTimeout(() => document.getElementById(pre.cliente ? 'ocNum' : 'ocCli').focus(), 50);
}
function camposRenglonesOC(texto) {
  return `<div class="campo" style="margin-top:10px"><span class="lbl">Renglones · pegá las columnas del Excel en este orden: <b>código</b>, cantidad, N° de pedido, observación (solo el código es obligatorio)</span>
      <textarea class="in" id="ocRen" rows="9" style="font-family:monospace" placeholder="500058310&#9;10&#9;RO4822&#10;41200567&#9;2&#10;…">${esc(texto)}</textarea></div>
    <div class="campo" style="margin-top:6px;max-width:320px"><span class="lbl">N° de pedido para los renglones que no tienen (opcional)</span><input class="in" id="ocPedTodos" placeholder="RO4822 o Nuestro stock"></div>`;
}
function leerRenglonesOC() {
  const pedTodos = (document.getElementById('ocPedTodos') || {}).value || '';
  const out = [], malos = [];
  renglones(document.getElementById('ocRen').value).forEach((l, i) => {
    if (!l.trim()) return;
    let p = l.includes('\t') ? l.split('\t') : l.includes(';') ? l.split(';') : l.trim().split(/\s+/);
    if (!l.includes('\t') && !l.includes(';') && p.length > 3) p = [p[0], p[1], p[2], p.slice(3).join(' ')];
    const cod = limpiarCodigo(p[0]); const cant = p[1] && String(p[1]).trim() ? Number(String(p[1]).replace(',', '.')) : 1;
    if (!cod || !(cant > 0)) { malos.push(i + 1); return; }
    const ped = String(p[2] || pedTodos || '').trim();
    out.push({ k: uid(), cod, desc: '', cant, ped: esRO(ped) ? normRO(ped) : ped, obs: String(p[3] || '').trim(), fac: [], seg: esRO(ped) ? { f: hoyISO() } : {} });
  });
  return { out, malos };
}
async function crearOC() {
  const cli = document.getElementById('ocCli').value.trim().toUpperCase(), num = document.getElementById('ocNum').value.trim();
  if (!cli) { aviso('Poné el cliente', 'err'); return; }
  if (!num && !confirm('¿Crear la OC sin número?')) return;
  const { out, malos } = leerRenglonesOC();
  if (malos.length && !confirm(`Las filas ${malos.join(', ')} no tienen un código o una cantidad válida y no se cargan. ¿Seguir?`)) return;
  if (num && S.ocs.some(o => claveOC(o.oc) === claveOC(num) && o.clienteNombre === cli) && !confirm(`Ya hay una OC ${num} de ${cli}. ¿Crear otra igual?`)) return;
  const c = S.clientes.find(x => normalizar(x.nombre) === normalizar(cli));
  const o = { id: 'oc' + uid(), oc: num, clienteId: c ? c.id : '', clienteNombre: cli, fecha: document.getElementById('ocFecha').value || hoyISO(), mp: document.getElementById('ocMp').checked,
    obs: document.getElementById('ocObs').value.trim(), anulada: false, items: out, historial: [], creado: Date.now() };
  if (await ocGuardar(o, `creada con ${out.length} renglones`)) { cerrarModal(); ir('ordenes', { abrir: o.id }); aviso(`OC ${numOC(o)} creada`, 'ok'); }
}
function formDatosOC(id) {
  const o = ocDe(id);
  abrirModal(`<h3 style="margin-top:0">Datos de la OC</h3>
    <div class="grid" style="grid-template-columns:2fr 1fr 1fr;gap:10px">
      <div class="campo"><span class="lbl">Cliente</span><input class="in" id="ocCli" list="ocCliList" value="${esc(o.clienteNombre)}"><datalist id="ocCliList">${opcionesClientesOC()}</datalist></div>
      <div class="campo"><span class="lbl">N° de OC</span><input class="in" id="ocNum" value="${esc(o.oc)}"></div>
      <div class="campo"><span class="lbl">Fecha</span><input class="in" id="ocFecha" type="date" value="${esc(o.fecha)}"></div></div>
    <div class="fila" style="gap:16px;margin-top:8px;flex-wrap:wrap"><label class="fila" style="gap:6px"><input type="checkbox" id="ocMp" ${o.mp ? 'checked' : ''}> <b>🚨 Máquina parada</b></label>
      <div class="campo" style="flex:1;min-width:200px"><span class="lbl">Observaciones</span><input class="in" id="ocObs" value="${esc(o.obs || '')}"></div></div>
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="guardarDatosOC('${id}')">Guardar</button></div>`, true);
}
async function guardarDatosOC(id) {
  const o = copiaOC(ocDe(id));
  const cli = document.getElementById('ocCli').value.trim().toUpperCase(); if (!cli) { aviso('Poné el cliente', 'err'); return; }
  const c = S.clientes.find(x => normalizar(x.nombre) === normalizar(cli));
  Object.assign(o, { clienteNombre: cli, clienteId: c ? c.id : o.clienteId, oc: document.getElementById('ocNum').value.trim(), fecha: document.getElementById('ocFecha').value || o.fecha,
    mp: document.getElementById('ocMp').checked, obs: document.getElementById('ocObs').value.trim() });
  if (await ocGuardar(o, 'datos editados' + (o.mp ? ' (máquina parada)' : ''))) { cerrarModal(); pintar(); }
}
function formRenglonesOC(id) {
  const o = ocDe(id);
  abrirModal(`<h3 style="margin-top:0">Agregar renglones a la OC ${esc(numOC(o))}</h3>${camposRenglonesOC('')}
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="agregarRenglonesOC('${id}')">Agregar</button></div>`, true);
  setTimeout(() => document.getElementById('ocRen').focus(), 50);
}
async function agregarRenglonesOC(id) {
  const { out, malos } = leerRenglonesOC();
  if (!out.length) { aviso('No hay renglones válidos', 'err'); return; }
  if (malos.length && !confirm(`Las filas ${malos.join(', ')} no se cargan (código o cantidad inválidos). ¿Seguir?`)) return;
  const o = copiaOC(ocDe(id)); o.items = (o.items || []).concat(out);
  if (await ocGuardar(o, `agregados ${out.length} renglones`)) { cerrarModal(); pintar(); aviso(`${out.length} renglones agregados`, 'ok'); }
}

// ---------- facturas ----------
// lo sacado en Armar pedido (desde la última importación del stock) en pedidos que vienen de esta OC
function sacadoParaOC(o, cod) {
  const re = new RegExp('^OC ' + String(numOC(o)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\b|\\s|$)');
  let n = 0;
  (S.pedidos || []).forEach(p => (p.items || []).forEach(l => { if (l.cod === cod && re.test(String(l.obs || ''))) (l.sacado || []).forEach(x => { if (x.stockV === S.metas.stock) n += Number(x.cant) || 0; }); }));
  return n;
}
function formFacturaOC(id) {
  const o = ocDe(id);
  const its = (o.items || []).filter(it => ocPend(it) > 0);
  if (!its.length) { aviso('No queda nada pendiente en esta OC', 'err'); return; }
  const marcar = it => oc.selIt.size ? oc.selIt.has(it.k) : false;
  abrirModal(`<h3 style="margin-top:0">Registrar factura · OC ${esc(numOC(o))}</h3>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px;max-width:420px">
      <div class="campo"><span class="lbl">N° de factura (del otro sistema)</span><input class="in" id="facN" placeholder="Ej. A-0001-00012345"></div>
      <div class="campo"><span class="lbl">Fecha</span><input class="in" type="date" id="facF" value="${hoyISO()}"></div></div>
    <div class="fila" style="justify-content:space-between;margin:10px 0 4px"><span class="muted" style="font-size:13px">Tildá lo que entra en esta factura y la cantidad. Se descuenta del stock hasta la próxima actualización (lo ya sacado en Armar pedido no se descuenta dos veces).</span>
      <span class="fila" style="gap:6px"><button class="btn chico" onclick="document.querySelectorAll('.facChk').forEach(c=>c.checked=true)">Todo</button><button class="btn chico" onclick="document.querySelectorAll('.facChk').forEach(c=>c.checked=false)">Nada</button></span></div>
    <div style="max-height:52vh;overflow:auto"><table class="t">${its.map(it => `<tr><td style="width:26px"><input type="checkbox" class="facChk" data-k="${it.k}" ${marcar(it) ? 'checked' : ''}></td>
      <td><span class="num" style="color:var(--amber)">${esc(it.cod)}</span> <span class="muted" style="font-size:12px">${esc(it.desc || infoArticulo(it.cod).desc || '')}</span></td>
      <td class="der muted" style="font-size:12px">pendiente ${fmtCant(ocPend(it))}</td>
      <td class="der"><input class="in" type="number" min="0" step="any" id="facC_${it.k}" value="${ocPend(it)}" style="width:70px;text-align:right" oninput="const c=document.querySelector('.facChk[data-k=&quot;${it.k}&quot;]');if(c)c.checked=Number(this.value)>0"></td></tr>`).join('')}</table></div>
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn verde" onclick="guardarFacturaOC('${id}')">🧾 Registrar</button></div>`, true);
  setTimeout(() => document.getElementById('facN').focus(), 50);
}
async function guardarFacturaOC(id) {
  const n = document.getElementById('facN').value.trim(), f = document.getElementById('facF').value || hoyISO();
  if (!n) { aviso('Poné el N° de factura', 'err'); return; }
  const o = copiaOC(ocDe(id)); let ren = 0, u = 0; const exceso = [];
  document.querySelectorAll('.facChk').forEach(c => {
    if (!c.checked) return;
    const it = itemDe(o, c.dataset.k); const q = Number(document.getElementById('facC_' + it.k).value) || 0; if (!(q > 0)) return;
    if (q > ocPend(it)) exceso.push(it.cod);
    // se descuenta del stock hasta la próxima actualización, salvo lo que ya se sacó en Armar pedido para esta OC
    const ya = Math.max(0, sacadoParaOC(o, it.cod) - (it.fac || []).filter(x => x.sv === S.metas.stock).reduce((a, x) => a + (Number(x.c) || 0) - (Number(x.d) || 0), 0));
    const d = Math.max(0, q - ya);
    it.fac = (it.fac || []).concat([{ n, c: q, f, sv: S.metas.stock, d }]); ren++; u += q;
    if (it.seg && it.seg.e === 'llego') it.seg.e = '';
  });
  if (!ren) { aviso('Tildá al menos un renglón', 'err'); return; }
  if (exceso.length && !confirm(`Se factura más de lo pendiente en: ${exceso.join(', ')}. ¿Seguir?`)) return;
  if (await ocGuardar(o, `factura ${n}: ${ren} renglones, ${fmtCant(u)} u.`)) {
    S.ocAvisos = (S.ocAvisos || []).filter(a => !(a.ocId === id && ocPend(itemDe(o, a.k) || {}) === 0)); guardar('ocAvisos');
    oc.selIt.clear(); cerrarModal(); pintar(); aviso(`Factura ${n} registrada en ${ren} renglones`, 'ok');
  }
}

// ---------- a Armar pedido ----------
function ocAPedido(id) {
  const o = ocDe(id);
  const its = (o.items || []).filter(it => ocPend(it) > 0 && (!oc.selIt.size || oc.selIt.has(it.k)));
  if (!its.length) { aviso(oc.selIt.size ? 'Lo tildado no tiene pendientes' : 'No queda nada pendiente', 'err'); return; }
  cargarEnPedido(its.map(it => ({ cod: it.cod, cant: ocPend(it), obs: `OC ${numOC(o)}` + (it.ped ? ' · ' + it.ped : '') })), o.clienteNombre, `la OC ${numOC(o)}`);
}

// ---------- pendientes (todas las OCs) ----------
function filasPendOC(filtro) {
  const out = [];
  S.ocs.forEach(o => { if (ocFuera(o)) return; (o.items || []).forEach(it => { if (ocPend(it) > 0) out.push({ o, it }); }); });
  return out.filter(x => (!filtro || filtro(x))).sort((a, b) => (b.o.mp ? 1 : 0) - (a.o.mp ? 1 : 0) || (ocDemorado(b.o, b.it) ? 1 : 0) - (ocDemorado(a.o, a.it) ? 1 : 0) || String(a.o.fecha).localeCompare(String(b.o.fecha)));
}
function vistaPendOC() {
  const cls = clientesOC();
  const l = filasPendOC(x => (!oc.pCli || x.o.clienteNombre === oc.pCli) && (!oc.pDem || ocDemorado(x.o, x.it)) && (!oc.pMp || x.o.mp));
  return `<div class="panel" style="margin-bottom:12px"><div class="fila" style="gap:10px;flex-wrap:wrap;justify-content:space-between">
      <span class="fila" style="gap:10px;flex-wrap:wrap">
      <select class="in" style="max-width:220px" onchange="oc.pCli=this.value;pintar()"><option value="">Todos los clientes</option>${cls.map(c => `<option ${c === oc.pCli ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <label class="fila" style="gap:4px;font-size:13px"><input type="checkbox" ${oc.pDem ? 'checked' : ''} onchange="oc.pDem=this.checked;pintar()"> Solo demorados</label>
      <label class="fila" style="gap:4px;font-size:13px"><input type="checkbox" ${oc.pMp ? 'checked' : ''} onchange="oc.pMp=this.checked;pintar()"> Solo máquina parada</label></span>
      <span class="fila" style="gap:8px;font-size:13px"><span class="muted">Un pedido es “demorado” después de</span><input class="in" type="number" min="1" style="width:60px;padding:4px 8px" value="${diasDemora()}" onchange="guardarDemoraOC(this.value)"><span class="muted">días (o si pasó la llegada estimada)</span>
      <button class="btn" onclick="consultarPendIveco()">🔎 Consultar en Iveco (${Math.min(l.length, 200)})</button></span></div></div>
    ${l.length ? `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th>OC</th><th>Cliente</th><th>Código</th><th class="der">Pend.</th><th>N° pedido</th><th>Seguimiento</th><th>Observación</th><th class="der">Stock hoy</th><th>Iveco</th></tr>
      ${l.slice(0, 600).map(({ o, it }) => { const st = stockNum(it.cod); const s = ocSeg(it); return `<tr class="click" onclick="ir('ordenes',{abrir:'${o.id}'})">
        <td class="num"><b>${esc(numOC(o))}</b>${o.mp ? ' <span class="tag t-red">🚨 MP</span>' : ''}<div class="muted" style="font-size:11px">${fechaAR(o.fecha)}</div></td><td>${esc(o.clienteNombre)}</td>
        <td><span class="num" style="color:var(--amber)">${esc(it.cod)}</span><div class="muted" style="font-size:12px">${esc(it.desc || infoArticulo(it.cod).desc || '')}</div></td>
        <td class="der num"><b>${fmtCant(ocPend(it))}</b></td><td>${esc(it.ped || '—')}</td>
        <td>${SEG_OC[s]}${it.seg && it.seg.eta ? `<div class="muted" style="font-size:11px">llega ${fechaAR(it.seg.eta)}</div>` : ''}${ocDemorado(o, it) ? ' <span class="tag t-red">Demorado</span>' : ''}</td>
        <td style="font-size:12px">${esc(it.obs || '')}</td>
        <td class="der">${st === null ? '—' : `<span class="${st >= ocPend(it) ? 'ok-txt' : ''}">${fmtCant(st)}</span>`}</td><td style="font-size:12px">${ivecoCeldaOC(it)}</td></tr>`; }).join('')}</table></div></div>
      ${l.length > 600 ? `<div class="muted" style="margin-top:6px">Se muestran 600 de ${l.length}. Filtrá por cliente.</div>` : ''}` : '<div class="vacio">No hay pendientes con ese filtro.</div>'}`;
}
async function guardarDemoraOC(v) {
  const n = Math.max(1, Math.round(Number(v) || 7));
  if (await docGuardar('ajustes', { id: 'ocDemora', valor: String(n) }, { tipo: 'Ajustes', detalle: `Órdenes de compra: demorado después de ${n} días` })) { S.ajustes.ocDemora = n; guardar('ajustes'); pintar(); }
}
function consultarPendIveco() {
  const l = filasPendOC(x => (!oc.pCli || x.o.clienteNombre === oc.pCli) && (!oc.pDem || ocDemorado(x.o, x.it)) && (!oc.pMp || x.o.mp)).slice(0, 200);
  ocIvecoSeguir(l.map(x => x.it), () => { if (vista === 'ordenes' && oc.tab === 'pend') pintarSeguro(); });
}

// ---------- buscar por código ----------
function vistaCodOC() {
  return `<div class="panel" style="margin-bottom:12px"><div class="fila" style="gap:8px;flex-wrap:wrap">
    <input class="in" id="ocCodQ" style="max-width:260px" placeholder="Código o N° de factura" value="${esc(oc.cod)}" oninput="oc.cod=this.value;oc.mas=null;repintarCodOC()">
    <button class="btn" onclick="formMasivaOC()" title="Pegá código + N° de OC desde el Excel del DMS">📋 Búsqueda masiva</button>
    <button class="btn" onclick="verGuardados()" title="Entregas tildadas y cruces guardados, numerados y con fecha">📁 Guardados (<span id="infCuenta">${(S.ocinf || []).length}</span>)</button>
    <span class="muted" style="font-size:13px">Busca en todas las órdenes (también en las completas). Tildá lo que vas a entregar: queda guardado aunque busques otro código.</span></div></div><div id="ocCodRes">${resCodOC()}</div>`;
}
function repintarCodOC() { const el = document.getElementById('ocCodRes'); if (el) el.innerHTML = resCodOC(); const c = document.getElementById('infCuenta'); if (c) c.textContent = (S.ocinf || []).length; }
function itemsDeCodigo(c) {
  const out = [];
  S.ocs.forEach(o => (o.items || []).forEach(it => { if (it.cod === c || (c.length >= 5 && it.cod.includes(c))) out.push({ o, it }); }));
  return out.sort((a, b) => String(b.o.fecha).localeCompare(String(a.o.fecha)));
}
// buscar por N° de factura: lo facturado con ese número, con su fecha y la OC a la que corresponde
function normFac(x) { const d = String(x || '').replace(/\D/g, ''); return d.replace(/^0+/, ''); }
function facturaEnOCs(q) {
  const n = normFac(q); if (n.length < 3) return '';
  const out = [];
  S.ocs.forEach(o => (o.items || []).forEach(it => (it.fac || []).forEach(f => { const fn = normFac(f.n); if (fn && (fn === n || fn.endsWith(n) && n.length >= 5)) out.push({ o, it, f }); })));
  if (!out.length) return '';
  const nums = [...new Set(out.map(x => x.f.n))], ocs = [...new Set(out.map(x => x.o.id))];
  return `<div class="panel" style="margin-bottom:12px;border-color:var(--green)"><div style="margin-bottom:6px"><b>🧾 Factura ${esc(nums.join(', '))}</b> · ${out.length} renglones · ${fmtCant(out.reduce((a, x) => a + (Number(x.f.c) || 0), 0))} u. · ${ocs.length} OC</div>
    <div class="tabla-scroll"><table class="t"><tr><th>Factura</th><th>Fecha</th><th>OC</th><th>Cliente</th><th>Código</th><th class="der">Cant. facturada</th><th class="der">Pedido en OC</th><th>Estado OC</th></tr>
    ${out.sort((a, b) => String(numOC(a.o)).localeCompare(String(numOC(b.o)))).map(({ o, it, f }) => `<tr class="click" onclick="ir('ordenes',{abrir:'${o.id}'})"><td class="num"><b>${esc(f.n)}</b></td><td>${f.f ? fechaAR(f.f) : '—'}</td>
      <td class="num"><b>${esc(numOC(o))}</b><div class="muted" style="font-size:11px">${fechaAR(o.fecha)}</div></td><td>${esc(o.clienteNombre)}</td>
      <td class="num">${esc(it.cod)}<div class="muted" style="font-size:11px">${esc(it.desc || infoArticulo(it.cod).desc || '')}</div></td><td class="der"><b>${fmtCant(f.c)}</b></td><td class="der">${fmtCant(it.cant)}</td>
      <td><span class="tag ${EST_OC[ocEstado(o)][1]}">${EST_OC[ocEstado(o)][0]}</span></td></tr>`).join('')}</table></div></div>`;
}
function resCodOC() {
  if (oc.mas) return resMasivaOC();
  const c = limpiarCodigo(oc.cod); if (c.length < 3) return octBarra() + '<div class="vacio">Escribí un código o un N° de factura.</div>';
  const fac = facturaEnOCs(oc.cod);
  const l = itemsDeCodigo(c);
  if (!l.length) return octBarra() + fac + (fac ? '' : `<div class="vacio">${esc(c)} no está en ninguna orden de compra (ni como código ni como factura).</div>`);
  const disp = octDisp(c), tild = octLista().filter(x => x.it.cod === c).reduce((a, x) => a + x.cant, 0);
  const pend = l.reduce((a, x) => a + (ocFuera(x.o) ? 0 : ocPend(x.it)), 0);
  return octBarra() + fac + `<div class="fila" style="justify-content:space-between;margin-bottom:8px"><span>${l.length} renglones en ${new Set(l.map(x => x.o.id)).size} órdenes · <b>pendiente ${fmtCant(pend)} u.</b> · ${octStockTxt(c)}${tild ? ` (tildado ${fmtCant(tild)})` : ''}</span>
    <button class="btn pri" onclick="abrirInformeOC({cod:'${esc(c)}'})">📄 Informe de este código</button></div>
    <div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th style="width:30px" title="Tildar para entregar"></th><th class="der">Entregar</th><th>OC</th><th>Cliente</th><th>Código</th><th class="der">Pedido</th><th>Facturado</th><th class="der">Pend.</th><th>N° pedido</th><th>Seguimiento</th><th>Estado OC</th></tr>
    ${l.map(({ o, it }) => { const key = o.id + '|' + it.k, ok = !ocFuera(o) && ocPend(it) > 0, on = key in octSel; return `<tr class="click" onclick="ir('ordenes',{abrir:'${o.id}'})" style="${on ? 'background:rgba(245,176,65,.10)' : ''}">
      <td onclick="event.stopPropagation()">${ok ? `<input type="checkbox" ${on ? 'checked' : ''} onchange="octTildar('${o.id}','${it.k}',this.checked)" style="width:18px;height:18px">` : ''}</td>
      <td class="der" onclick="event.stopPropagation()">${on ? `<input class="in" type="number" min="0" step="any" value="${octSel[key]}" style="width:64px;text-align:right;padding:3px 6px" onchange="octCant('${o.id}','${it.k}',this.value)">` : ''}</td><td class="num"><b>${esc(numOC(o))}</b>${o.mp ? ' <span class="tag t-red">🚨 MP</span>' : ''}<div class="muted" style="font-size:11px">${fechaAR(o.fecha)}</div></td><td>${esc(o.clienteNombre)}</td>
      <td class="num">${esc(it.cod)}${ok ? infRepTxt(o.id, it.k) : ''}</td><td class="der">${fmtCant(it.cant)}</td><td style="font-size:12px">${(it.fac || []).map(f => `${esc(f.n)} × ${fmtCant(f.c)}`).join('<br>') || '—'}</td>
      <td class="der"><b>${ocPend(it) ? fmtCant(ocPend(it)) : '—'}</b></td><td>${esc(it.ped || '—')}</td><td>${ocPend(it) ? SEG_OC[ocSeg(it)] : 'Entregado'}</td><td><span class="tag ${EST_OC[ocEstado(o)][1]}">${EST_OC[ocEstado(o)][0]}</span></td></tr>`; }).join('')}</table></div></div>`;
}

// ================== Iveco: stock y estado de pedidos ==================
async function ocPedPedir(items, forzar) {
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'ivecoPed', items, forzar: !!forzar }) }, 30000);
  const d = await r.json();
  if (!d.ok) throw new Error(d.error || 'error del servidor');
  ocIvecoActivo = !!d.activo; (d.items || []).forEach(x => { ocPed[x.ro + '|' + x.cod] = x; });
  return d;
}
// Consulta stock Iveco de todos y estado del pedido de los que tienen RO; repregunta cada 5 s hasta 4 minutos
let _ocIvecoCorriendo = false;
async function ocIvecoSeguir(its, alPintar, opciones) {
  opciones = opciones || {};
  if (_ocIvecoCorriendo) { if (!opciones.silencioso) aviso('Ya hay una consulta a Iveco en curso', ''); return; }
  _ocIvecoCorriendo = true;
  const cods = [...new Set(its.map(it => it.cod))];
  const peds = [], vistos = {};
  its.forEach(it => { if (esRO(it.ped)) { const id = normRO(it.ped) + '|' + it.cod; if (!vistos[id]) { vistos[id] = 1; peds.push({ ro: normRO(it.ped), cod: it.cod }); } } });
  if (!opciones.soloPed) cods.forEach(c => { if (!ivc.res[c] || ivc.res[c].estado !== 'ok') ivc.res[c] = Object.assign({}, ivc.res[c] || {}, { cod: c, estado: 'pendiente' }); });
  peds.forEach(p => { const k = p.ro + '|' + p.cod; if (!ocPed[k] || ocPed[k].estado !== 'ok') ocPed[k] = Object.assign({}, ocPed[k] || {}, p, { estado: 'pendiente' }); });
  alPintar();
  try {
    const fin = Date.now() + (opciones.ms || 240000);
    let forzar = !!opciones.forzar;
    while (Date.now() < fin) {
      let falta = 0;
      try {
        if (!opciones.soloPed) for (let i = 0; i < cods.length; i += IVECO_MAX) { const d = await ivecoPedir(cods.slice(i, i + IVECO_MAX), forzar); falta += d.items.filter(x => x.estado === 'pendiente').length; ocIvecoActivo = !!d.activo; }
        if (peds.length) { const d = await ocPedPedir(peds, forzar); falta += d.items.filter(x => x.estado === 'pendiente').length; }
      } catch (e) { aviso('Iveco: ' + e.message, 'err'); break; }
      forzar = false;
      alPintar(falta);
      if (!falta) break;
      if (ocIvecoActivo === false) { if (!opciones.silencioso) aviso('La PC del Consultor CSPS está apagada o sin sesión: quedó pedido y se responde cuando esté.', 'err'); break; }
      await esperar(5000);
    }
  } finally { _ocIvecoCorriendo = false; alPintar(0); }
}
// Al abrir una OC se consulta solo lo pendiente (estado del pedido RO y stock); si hay respuesta de menos de 2 horas, el servidor la devuelve sin ir a Iveco
function ocAutoIveco(id) {
  const o = ocDe(id); if (!o || o.anulada || _ocIvecoCorriendo) return;
  const its = (o.items || []).filter(it => ocPend(it) > 0).slice(0, 200);
  if (its.length) ocIvecoSeguir(its, () => { if (vista === 'ordenes' && oc.tab === 'oc' && oc.abierta === id) pintarSeguro(); }, { silencioso: true });
}
function ocConsultarIveco(id) {
  const o = ocDe(id);
  const its = (o.items || []).filter(it => ocPend(it) > 0 && (!oc.selIt.size || oc.selIt.has(it.k)));
  if (!its.length) { aviso('No hay renglones pendientes para consultar', 'err'); return; }
  ocIvecoSeguir(its, () => { if (vista === 'ordenes' && oc.tab === 'oc') pintarSeguro(); }, { forzar: true });
}

// ================== Informes ==================
// alcance: {ids:[...]} órdenes · {cod:'...'} un código en todas las órdenes
let _inf = null;
function renglonesInforme(alc, soloPend) {
  const out = [];
  if (alc.cod) itemsDeCodigo(alc.cod).forEach(x => out.push(x));
  else S.ocs.filter(o => alc.ids.includes(o.id)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.oc).localeCompare(String(b.oc)))
    .forEach(o => (o.items || []).forEach(it => out.push({ o, it })));
  return soloPend ? out.filter(x => !ocFuera(x.o) && ocPend(x.it) > 0) : out;
}
function abrirInformeOC(alc) {
  _inf = { alc, soloPend: !!alc.soloPend, iveco: true, obs: true };
  const l = renglonesInforme(alc, false);
  const nOC = new Set(l.map(x => x.o.id)).size, cls = [...new Set(l.map(x => x.o.clienteNombre))];
  _inf.titulo = alc.cod ? `Código ${alc.cod}` : (alc.titulo || (cls.length === 1 ? cls[0] : 'Varios clientes'));
  // N° de las órdenes, para el título y el nombre del archivo
  const nums = [...new Set(l.map(x => String(numOC(x.o))))];
  _inf.ocsTxt = alc.cod ? '' : nums.length === 1 ? nums[0] : nums.length <= 4 ? nums.join('-') : `${nums.length} OC`;
  abrirModal(`<h3 style="margin-top:0">📄 Informe${_inf.ocsTxt && !/ OC$/.test(_inf.ocsTxt) ? ' · OC ' + esc(_inf.ocsTxt) : ''} · ${esc(_inf.titulo)}</h3>
    <p class="muted" style="margin-top:0">${nOC} ${nOC === 1 ? 'orden' : 'órdenes'} · ${l.length} renglones · ${l.filter(x => ocPend(x.it) > 0 && !ocFuera(x.o)).length} con pendiente</p>
    <label class="fila" style="gap:6px"><input type="checkbox" ${_inf.soloPend ? 'checked' : ''} onchange="_inf.soloPend=this.checked"> Solo lo que se debe (sin lo ya facturado ni las columnas de pedido y facturado)</label>
    <label class="fila" style="gap:6px;margin-top:4px"><input type="checkbox" checked onchange="_inf.obs=this.checked"> Incluir las observaciones de cada renglón</label>
    <div id="infEstado" class="muted" style="margin-top:12px;font-size:13px"></div>
    <div class="fila" style="justify-content:flex-end;margin-top:12px;gap:8px"><button class="btn" onclick="cerrarModal()">Cerrar</button>
      <button class="btn" id="infXls" onclick="excelInformeOC()">⬇ Excel</button><button class="btn pri" id="infPdf" onclick="pdfInformeOC()">⬇ PDF</button>
      <button class="btn azul" id="infIveco" onclick="prepararInformeOC()">🔎 Consultar Iveco</button></div>`);
  prepararInformeOC();
}
function prepararInformeOC() {
  if (!_inf || !_inf.iveco) { estadoInf('Sin consulta a Iveco.'); return; }
  const its = renglonesInforme(_inf.alc, true).map(x => x.it);
  if (!its.length) { estadoInf('No hay pendientes: no hace falta consultar Iveco.'); return; }
  const nRO = its.filter(it => esRO(it.ped)).length;
  estadoInf(`⏳ Consultando Iveco: stock de ${new Set(its.map(it => it.cod)).size} códigos${nRO ? ` y estado de ${nRO} renglones pedidos (RO)` : ''}… Podés descargar cuando termine (o antes, con lo que haya).`);
  ocIvecoSeguir(its, falta => {
    if (falta === undefined) return;
    estadoInf(falta ? `⏳ Consultando Iveco… faltan ${falta} respuestas. Lo responde el Consultor CSPS de la PC.` : '✓ Iveco respondió todo. Ya podés descargar el informe.');
  });
}
function estadoInf(t) { const el = document.getElementById('infEstado'); if (el) el.textContent = t; }
function filaInforme(o, it) {
  const p = ocFuera(o) ? 0 : ocPend(it), s = ocSeg(it);
  const x = ivc.res[it.cod], pd = esRO(it.ped) ? ocPed[normRO(it.ped) + '|' + it.cod] : null;
  let estado;
  if (o.anulada) estado = 'OC anulada';
  else if (o.historica && ocPend(it) > 0) estado = 'OC histórica';
  else if (!p) estado = ocCancelado(it) ? 'Cancelado' : 'Entregado';
  else {
    const partes = [SEG_OC[s] === '—' ? 'Pendiente' : SEG_OC[s]];
    if (it.seg && it.seg.eta) partes.push('llegada estimada ' + fechaAR(it.seg.eta));
    if (ocDemorado(o, it)) partes.push('DEMORADO');
    estado = partes.join(' · ');
  }
  return {
    cli: o.clienteNombre, oc: numOC(o), fecha: o.fecha, mp: !!o.mp, estOC: EST_OC[ocEstado(o)][0], cod: it.cod, desc: it.desc || infoArticulo(it.cod).desc || '',
    cant: Number(it.cant) || 0, fact: ocFact(it), facs: (it.fac || []).map(f => `${f.n} × ${fmtCant(f.c)}${f.f ? ' (' + fechaAR(f.f) + ')' : ''}`).join('\n'), pend: p, ped: it.ped || '',
    estado, ivecoPed: p && pd ? textoPedIveco(pd, false) : '', ivecoStock: p && x && x.estado === 'ok' ? (x.stock > 0 ? fmtCant(x.stock) : 'Sin stock') : '',
    stockHoy: p ? stockNum(it.cod) : null, obs: it.obs || '', eta: (it.seg && it.seg.eta) || ''
  };
}
function datosInforme() {
  const l = renglonesInforme(_inf.alc, _inf.soloPend);
  return l.map(x => filaInforme(x.o, x.it));
}
function nombreArchivoInf(ext) { return ('Estado OC ' + (_inf.ocsTxt ? _inf.ocsTxt + ' ' : '') + _inf.titulo + ' ' + hoyISO()).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext; }
function pdfInformeOC() {
  const filas = datosInforme(); if (!filas.length) { aviso('No hay renglones para el informe', 'err'); return; }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const W = doc.internal.pageSize.getWidth(); const fecha = new Date().toLocaleDateString('es-AR');
  const ocs = [...new Set(filas.map(f => f.oc + '|' + f.cli))];
  const pend = filas.reduce((a, f) => a + f.pend, 0);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90); doc.text('ESTADO DE ÓRDENES DE COMPRA · ' + (S.ajustes.empresa || 'Navicam'), 40, 40); doc.text(fecha, W - 40, 40, { align: 'right' });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(10); doc.text((_inf.ocsTxt && !/ OC$/.test(_inf.ocsTxt) ? 'OC ' + _inf.ocsTxt + ' · ' : '') + _inf.titulo, 40, 68);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(70);
  doc.text(`${ocs.length} ${ocs.length === 1 ? 'orden' : 'órdenes'} · ${filas.length} renglones · ${filas.filter(f => f.pend > 0).length} con pendiente (${fmtCant(pend)} u.)${_inf.soloPend ? ' · solo lo pendiente' : ''}`, 40, 86);
  doc.setDrawColor(20); doc.setLineWidth(1.2); doc.line(40, 94, W - 40, 94);
  const sp = _inf.soloPend;   // solo lo que se debe: sin pedido, facturado ni facturas
  const head = [(sp ? ['Código', 'Descripción', 'Pendiente'] : ['Código', 'Descripción', 'Pedido', 'Facturado', 'Factura(s)', 'Pend.']).concat(['N° pedido', 'Estado', 'Iveco']).concat(_inf.obs ? ['Observación'] : [])];
  const body = []; let ant = '';
  filas.forEach(f => {
    const k = f.oc + '|' + f.cli;
    if (k !== ant) { ant = k; body.push([{ content: `OC ${f.oc}${f.mp ? '  ·  MÁQUINA PARADA' : ''}   ·   ${f.cli}   ·   ${fechaAR(f.fecha)}   ·   ${f.estOC}`, colSpan: head[0].length, styles: { fillColor: [215, 222, 235], font: 'helvetica', fontStyle: 'bold', fontSize: 9.5 } }]); }
    body.push((sp ? [f.cod, f.desc, fmtCant(f.pend)] : [f.cod, f.desc, fmtCant(f.cant), f.fact ? fmtCant(f.fact) : '—', f.facs || '—', f.pend ? fmtCant(f.pend) : '—']).concat([f.ped || '—', f.estado,
      [f.ivecoPed, f.ivecoStock ? 'Stock Iveco: ' + f.ivecoStock : ''].filter(Boolean).join('\n') || (f.pend ? '—' : '')]).concat(_inf.obs ? [f.obs] : []));
  });
  doc.autoTable(Object.assign({}, ESTILO_TABLA, {
    startY: 102, head, body, styles: Object.assign({}, ESTILO_TABLA.styles, { fontSize: 8, cellPadding: 3.5 }), alternateRowStyles: {},
    columnStyles: sp ? { 0: { font: 'courier', fontStyle: 'bold', cellWidth: 70 }, 1: { cellWidth: _inf.obs ? 170 : 230 }, 2: { halign: 'center', cellWidth: 52, fontStyle: 'bold' }, 3: { cellWidth: 60 }, 4: { cellWidth: 100 }, 5: { cellWidth: _inf.obs ? 140 : 180, fontSize: 7.5 } }
      : { 0: { font: 'courier', fontStyle: 'bold', cellWidth: 66 }, 1: { cellWidth: _inf.obs ? 110 : 150 }, 2: { halign: 'center', cellWidth: 38 }, 3: { halign: 'center', cellWidth: 52 }, 4: { cellWidth: 92, fontSize: 7.5 },
      5: { halign: 'center', cellWidth: 34, fontStyle: 'bold' }, 6: { cellWidth: 52 }, 7: { cellWidth: 82 }, 8: { cellWidth: _inf.obs ? 120 : 160, fontSize: 7.5 } },
    didParseCell: d => { if (d.section === 'body' && d.column.index === (sp ? 4 : 7) && /DEMORADO/.test(String(d.cell.raw))) { d.cell.styles.textColor = [170, 20, 20]; d.cell.styles.fontStyle = 'bold'; } }
  }));
  pieDePagina(doc, 'Estado de órdenes de compra · ' + _inf.titulo + ' · ' + fecha);
  doc.save(nombreArchivoInf('pdf'));
}
function excelInformeOC() {
  const filas = datosInforme(); if (!filas.length) { aviso('No hay renglones para el informe', 'err'); return; }
  const sp = _inf.soloPend;   // solo lo que se debe: sin cantidad pedida, facturado ni facturas
  const C = [['Cliente', 18, f => f.cli], ['OC', 10, f => valorCelda(f.oc)], ['Fecha OC', 11, f => f.fecha ? fechaAR(f.fecha) : ''], ['Máquina parada', 8, f => f.mp ? 'Sí' : ''],
    ['Estado OC', 10, f => f.estOC], ['Código', 13, f => valorCelda(f.cod)], ['Descripción', 34, f => f.desc]]
    .concat(sp ? [['Cantidad pendiente', 10, f => f.pend]] : [['Pedido', 8, f => f.cant], ['Facturado', 9, f => f.fact], ['Facturas', 34, f => f.facs.replace(/\n/g, ' · ')], ['Pendiente', 9, f => f.pend]])
    .concat([['N° pedido', 12, f => f.ped], ['Estado', 26, f => f.estado], ['Llegada estimada', 11, f => f.eta ? fechaAR(f.eta) : ''], ['Estado en Iveco', 40, f => f.ivecoPed.replace(/^Iveco: /, '')],
      ['Stock Iveco', 10, f => f.ivecoStock], ['Stock nuestro', 9, f => f.stockHoy === null ? '' : f.stockHoy]])
    .concat(_inf.obs ? [['Observación', 30, f => f.obs]] : []);
  const aoa = [C.map(c => c[0])].concat(filas.map(f => C.map(c => c[2](f))));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = C.map(c => ({ wch: c[1] }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: C.length - 1 } }) };
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sp ? 'Pendiente' : 'Estado OC');
  XLSX.writeFile(wb, nombreArchivoInf('xlsx'));
}

// ================== desde un presupuesto ==================
function presupuestoAOC(id) {
  const p = S.presupuestos.find(x => x.id === id); if (!p) return;
  const usarVend = p.estado === 'cerrado' && p.items.some(l => (l.vendido || 0) > 0);
  const abiertas = S.ocs.filter(o => !ocFuera(o) && ocEstado(o) !== 'completa' && (o.clienteId ? o.clienteId === p.clienteId : normalizar(o.clienteNombre) === normalizar(p.clienteNombre)));
  abrirModal(`<h3 style="margin-top:0">Presupuesto ${numPresu(p)} → Orden de compra</h3>
    <p class="muted" style="margin-top:0">${esc(p.clienteNombre)} · tildá lo que el cliente compró${usarVend ? ' (vienen tildados los vendidos)' : ''}.</p>
    <div style="max-height:42vh;overflow:auto"><table class="t">${p.items.map((l, i) => { const q = usarVend ? (l.vendido || 0) : l.cant; return `<tr><td style="width:26px"><input type="checkbox" class="poChk" data-i="${i}" ${q > 0 ? 'checked' : ''}></td>
      <td><span class="num" style="color:var(--amber)">${esc(l.cod)}</span> <span class="muted" style="font-size:12px">${esc(l.desc)}</span></td>
      <td class="der"><input class="in" type="number" min="0" step="any" id="poC_${i}" value="${q || l.cant}" style="width:70px;text-align:right"></td></tr>`; }).join('')}</table></div>
    <div class="fila" style="gap:6px;margin-top:6px"><button class="btn chico" onclick="document.querySelectorAll('.poChk').forEach(c=>c.checked=true)">Todo</button><button class="btn chico" onclick="document.querySelectorAll('.poChk').forEach(c=>c.checked=false)">Nada</button></div>
    <div class="campo" style="margin-top:12px"><span class="lbl">¿A qué orden?</span>
      <select class="in" id="poDest" onchange="document.getElementById('poNueva').style.display=this.value?'none':''"><option value="">Nueva orden de compra</option>${abiertas.map(o => `<option value="${o.id}">Agregar a la OC ${esc(numOC(o))} (${fechaAR(o.fecha)}, ${(o.items || []).length} renglones)</option>`).join('')}</select></div>
    <div id="poNueva" class="fila" style="gap:12px;margin-top:8px;flex-wrap:wrap"><div class="campo"><span class="lbl">N° de OC del cliente</span><input class="in" id="poNum" style="width:160px"></div>
      <label class="fila" style="gap:6px;margin-top:16px"><input type="checkbox" id="poMp"> <b>🚨 Máquina parada</b></label></div>
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn pri" onclick="confirmarPresuAOC('${id}')">Pasar a la orden</button></div>`, true);
}
async function confirmarPresuAOC(id) {
  const p = S.presupuestos.find(x => x.id === id);
  const its = [];
  document.querySelectorAll('.poChk').forEach(c => {
    if (!c.checked) return; const l = p.items[Number(c.dataset.i)]; const q = Number(document.getElementById('poC_' + c.dataset.i).value) || 0; if (!(q > 0)) return;
    its.push({ k: uid(), cod: l.cod, desc: l.desc || '', cant: q, precio: l.unit || null, presu: numPresu(p), ped: '', obs: '', fac: [], seg: {} });
  });
  if (!its.length) { aviso('Tildá al menos un artículo', 'err'); return; }
  const dest = document.getElementById('poDest').value;
  let o;
  if (dest) { o = copiaOC(ocDe(dest)); o.items = (o.items || []).concat(its); }
  else {
    const num = document.getElementById('poNum').value.trim();
    if (!num && !confirm('¿Crear la OC sin número? (se lo podés poner después)')) return;
    o = { id: 'oc' + uid(), oc: num, clienteId: p.clienteId || '', clienteNombre: String(p.clienteNombre || '').toUpperCase(), fecha: hoyISO(), mp: document.getElementById('poMp').checked, obs: '', anulada: false, items: its, historial: [], creado: Date.now() };
  }
  if (await ocGuardar(o, `${its.length} renglones del presupuesto ${numPresu(p)}`)) { cerrarModal(); ir('ordenes', { abrir: o.id }); aviso(`${its.length} artículos pasados a la OC ${numOC(o)}`, 'ok'); }
}

// ================== aviso: llegó stock para órdenes pendientes ==================
// Se llama justo antes de reemplazar el stock (al importar el Excel o al bajar uno nuevo): compara lo que había con lo que llegó.
function ocAntesDeStock(filasNuevas) {
  try {
    if (!S.stock.length || !S.ocs.length) return;
    const espera = new Map();   // código → [{o, it, pend}]
    S.ocs.forEach(o => { if (ocFuera(o)) return; (o.items || []).forEach(it => { const p = ocPend(it); if (p > 0 && ocSeg(it) !== 'nosecons') { if (!espera.has(it.cod)) espera.set(it.cod, []); espera.get(it.cod).push({ o, it, pend: p }); } }); });
    if (!espera.size) return;
    const num = v => { const n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; };
    const nuevo = new Map(); filasNuevas.forEach(r => { if (espera.has(r[0])) nuevo.set(r[0], num(r[2])); });
    const avisos = (S.ocAvisos || []).slice(); let n = 0;
    espera.forEach((l, cod) => {
      const antes = stockIdx.has(cod) ? num(stockIdx.get(cod)[2]) : 0, ahora = nuevo.get(cod) || 0;
      const totPend = l.reduce((a, x) => a + x.pend, 0);
      if (!(ahora > antes && ahora > 0 && antes < totPend)) return;
      l.forEach(x => {
        const a = { ocId: x.o.id, oc: numOC(x.o), cli: x.o.clienteNombre, mp: !!x.o.mp, k: x.it.k, cod, pend: x.pend, antes, ahora, otras: l.length - 1, totPend, fecha: hoyISO() };
        const i = avisos.findIndex(y => y.ocId === a.ocId && y.k === a.k); if (i === -1) avisos.push(a); else avisos[i] = a; n++;
      });
    });
    if (n) { S.ocAvisos = avisos; guardar('ocAvisos'); setTimeout(() => { aviso(`📦 Llegó stock para órdenes de compra pendientes (${n} renglones). Mirá el aviso en Órdenes de compra.`, 'ok'); }, 800); }
  } catch (e) { console.warn('Aviso de órdenes de compra', e); }
}
function avisosVigentesOC() {
  const l = (S.ocAvisos || []).filter(a => { const o = ocDe(a.ocId); const it = o && itemDe(o, a.k); return o && !ocFuera(o) && it && ocPend(it) > 0; });
  if (l.length !== (S.ocAvisos || []).length) { S.ocAvisos = l; guardar('ocAvisos'); }
  return l;
}
function bannerOcAvisos() {
  const l = avisosVigentesOC(); if (!l.length) return '';
  const por = {}; l.forEach(a => { (por[a.ocId] = por[a.ocId] || []).push(a); });
  const ids = Object.keys(por).sort((x, y) => (por[y][0].mp ? 1 : 0) - (por[x][0].mp ? 1 : 0));
  return `<div class="panel" style="margin-bottom:14px;border-color:var(--green)"><div class="fila" style="justify-content:space-between"><b>📦 Llegaron artículos para ${ids.length} ${ids.length === 1 ? 'orden' : 'órdenes'} de compra</b>
      <button class="btn chico" onclick="vistoOcAvisos()">✓ Visto todo</button></div>
    ${ids.map(id => { const a0 = por[id][0], o = ocDe(id); const comp = por[id].filter(a => a.ahora >= a.pend).length;
      return `<div class="fila" style="justify-content:space-between;padding:6px 0;border-top:1px solid var(--line);gap:8px;flex-wrap:wrap"><div style="font-size:13px">
        <b>OC ${esc(a0.oc)}</b>${a0.mp ? ' <span class="tag t-red">🚨 MP</span>' : ''} de ${esc(a0.cli)}: ${por[id].length} ${por[id].length === 1 ? 'renglón' : 'renglones'} (${comp} se completa${comp === 1 ? '' : 'n'})
        <div class="muted" style="font-size:12px">${por[id].map(a => `${esc(a.cod)}: hay ${fmtCant(a.ahora)}, faltan ${fmtCant(a.pend)}${a.otras ? ` · también lo espera${a.otras === 1 ? '' : 'n'} ${a.otras} OC más${a.ahora < a.totPend ? ' (no alcanza para todas)' : ''}` : ''}`).join(' · ')}</div></div>
        <span class="fila" style="gap:6px"><button class="btn chico pri" onclick="ir('ordenes',{abrir:'${id}'})">Ver OC</button><button class="btn chico" onclick="vistoOcAvisos('${id}')">✓ Visto</button></span></div>`; }).join('')}</div>`;
}
function vistoOcAvisos(id) { S.ocAvisos = id ? (S.ocAvisos || []).filter(a => a.ocId !== id) : []; guardar('ocAvisos'); pintar(); }
