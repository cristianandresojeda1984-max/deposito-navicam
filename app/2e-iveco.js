// ============ Stock Iveco (CSPS) ============
// La app pide códigos al servidor; el Consultor CSPS de la PC de Cristian (con la sesión de Iveco)
// los consulta y sube la respuesta. Cada respuesta vale 2 horas. Hasta 20 códigos por consulta.
const IVECO_MAX = 20;
const ivc = { res: {}, activo: null, masivo: null, siguiendo: new Set() };

async function ivecoPedir(cods, forzar) {
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ accion: 'iveco', cods, forzar: !!forzar, quien: usuarioActual() || '' }) }, 25000);
  const d = await r.json();
  if (!d.ok) throw new Error(d.error || 'error del servidor');
  ivc.activo = !!d.activo; (d.items || []).forEach(x => { ivc.res[x.cod] = x; });
  return d;
}
// pide y sigue preguntando cada 3 s hasta que estén todas las respuestas (máx. 3 minutos)
async function ivecoSeguir(cods, alPintar, forzar) {
  const clave = cods.join(','); if (ivc.siguiendo.has(clave)) return; ivc.siguiendo.add(clave);
  try {
    const fin = Date.now() + 180000;
    while (Date.now() < fin) {
      let d;
      try { d = await ivecoPedir(cods, forzar); forzar = false; } catch (e) { aviso('Stock Iveco: ' + e.message, 'err'); break; }
      alPintar();
      if (!d.items.some(x => x.estado === 'pendiente') || !d.activo) break;
      await esperar(5000);
    }
  } finally { ivc.siguiendo.delete(clave); alPintar(); }
}
function horaCorta(ts) { if (!ts) return ''; const d = new Date(ts); return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) + (d.toDateString() === new Date().toDateString() ? '' : ' del ' + d.toLocaleDateString('es-AR')); }
function ivecoUsd(v) { return v === null || v === undefined || v === '' ? '—' : `USD ${fmt(v)} <span class="lp-chico">(${plata(v * S.dolar)})</span>`; }
function ivecoEstadoHtml(x, cod) {
  if (!x) return '<span class="muted">Sin consultar</span>';
  if (x.estado === 'pendiente') return ivc.activo === false
    ? '<span class="rojo-txt">La PC del consultor está apagada o sin sesión de CSPS.</span> <span class="lp-chico">Quedó pedida: se responde cuando esté.</span>'
    : '<span class="muted">⏳ Consultando en Iveco…</span>';
  if (x.estado === 'error') return `<span class="rojo-txt">${esc(x.obs || 'No se pudo consultar')}</span>`;
  return `<b class="${x.stock > 0 ? 'ok-txt' : 'rojo-txt'}">${x.stock > 0 ? fmt(x.stock, 0) + ' unid.' : 'Sin stock'}</b>`;
}
// ---- en la ficha de la lista de precios
function ivecoCaja(cod) {
  const x = ivc.res[cod];
  const r = (k, v) => `<div class="lp-r"><span class="lp-k">${k}</span><span class="lp-s">:</span><span class="lp-v">${v}</span></div>`;
  return `${r('Stock Iveco', ivecoEstadoHtml(x, cod) + (x && x.estado !== 'pendiente' ? ` <button class="btn chico" style="margin-left:6px" onclick="ivecoFicha('${esc(cod)}')">↻ Volver a consultar</button>` : ''))}
    ${x && x.estado === 'ok' ? r('Lista Iveco', ivecoUsd(x.lista)) + r('Neto Iveco', ivecoUsd(x.neto)) + `<div class="lp-chico">Consultado ${horaCorta(x.respondido)}${x.obs ? ' · ' + esc(x.obs) : ''}</div>` : ''}`;
}
function ivecoPintarFicha() { const el = document.getElementById('lpIveco'); if (el && lp.ficha) el.innerHTML = ivecoCaja(lp.ficha); }
// al abrir la ficha consulta sola (si hay una respuesta de menos de 2 horas, la muestra sin ir a Iveco)
function ivecoAuto(cod) {
  const x = ivc.res[cod];
  if (x && x.estado !== 'pendiente' && x.respondido && Date.now() - x.respondido < 2 * 3600 * 1000) return;
  if (!x) ivc.res[cod] = { cod, estado: 'pendiente' };
  ivecoSeguir([cod], ivecoPintarFicha);
}
function ivecoFicha(cod) {
  const x = ivc.res[cod];
  const forzar = !!(x && x.estado !== 'pendiente');   // “Volver a consultar”: pide una respuesta nueva aunque haya una guardada
  ivc.res[cod] = Object.assign({}, x || {}, { estado: 'pendiente', cod });
  ivecoPintarFicha(); ivecoSeguir([cod], ivecoPintarFicha, forzar);
}
// ---- consulta masiva (hasta 20)
// abre la consulta masiva ya cargada con estos códigos y la lanza
function ivecoMasivoCon(cods) {
  cods = [...new Set((cods || []).map(c => limpiarCodigo(c)).filter(c => c.length >= 2))];
  if (!cods.length) return;
  if (cods.length > IVECO_MAX) aviso(`Se consultan los primeros ${IVECO_MAX} de ${cods.length} códigos`, 'err');
  ivc.masivo = { txt: cods.slice(0, IVECO_MAX).join('\n'), cods: null }; pintarIvecoMasivo(); consultarIvecoMasivo();
}
function abrirIvecoMasivo() { ivc.masivo = { txt: '', cods: null }; pintarIvecoMasivo(); setTimeout(() => { const t = document.getElementById('ivTxt'); if (t) t.focus(); }, 30); }
function cerrarIvecoMasivo() { ivc.masivo = null; const e = document.getElementById('ivMas'); if (e) e.remove(); }
function codigosDeTexto(t) {
  const out = [];
  String(t || '').split(/[\r\n;,\t]+/).forEach(l => { const p = l.trim().split(/\s+/)[0]; const c = limpiarCodigo(p || ''); if (c.length >= 2 && !/^(COD|CÓD|CODIGO|CÓDIGO)/.test(c) && !out.includes(c)) out.push(c); });
  return out;
}
function consultarIvecoMasivo() {
  const t = document.getElementById('ivTxt'); ivc.masivo.txt = t ? t.value : '';
  const cods = codigosDeTexto(ivc.masivo.txt);
  if (!cods.length) { aviso('Pegá al menos un código', 'err'); return; }
  if (cods.length > IVECO_MAX) aviso(`Se consultan los primeros ${IVECO_MAX} (pegaste ${cods.length})`, 'err');
  ivc.masivo.cods = cods.slice(0, IVECO_MAX);
  ivc.masivo.cods.forEach(c => { ivc.res[c] = Object.assign({}, ivc.res[c] || {}, { estado: 'pendiente', cod: c }); });
  pintarIvecoMasivo(); ivecoSeguir(ivc.masivo.cods, pintarIvecoMasivo);
}
function pintarIvecoMasivo() {
  if (!ivc.masivo) return;
  let el = document.getElementById('ivMas');
  if (!el) { el = document.createElement('div'); el.id = 'ivMas'; el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:60;display:flex;align-items:flex-start;justify-content:center;padding:4vh 10px;overflow:auto'; el.onmousedown = e => { if (e.target === el) cerrarIvecoMasivo(); }; document.body.appendChild(el); }
  const m = ivc.masivo; let cuerpo;
  if (!m.cods) cuerpo = `<div class="muted" style="font-size:13px;margin:6px 0">Pegá hasta <b>${IVECO_MAX} códigos</b>, uno por renglón (o copiados de una columna de Excel).</div>
    <textarea class="in" id="ivTxt" rows="10" style="font-family:monospace">${esc(m.txt)}</textarea>
    <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn" onclick="cerrarIvecoMasivo()">Cancelar</button><button class="btn pri" onclick="consultarIvecoMasivo()">🔎 Consultar en Iveco</button></div>`;
  else {
    const pend = m.cods.filter(c => (ivc.res[c] || {}).estado === 'pendiente').length;
    cuerpo = `<div class="muted" style="font-size:13px;margin:6px 0">${pend ? (ivc.activo === false ? '<span class="rojo-txt">La PC del consultor está apagada o sin sesión de CSPS: quedan pedidas.</span>' : `⏳ Faltan ${pend} de ${m.cods.length}…`) : `✔ ${m.cods.length} consultados`}</div>
      <div class="tabla-scroll" style="max-height:60vh;overflow:auto"><table class="t"><tr><th>Código</th><th>Descripción</th><th>Stock Iveco</th><th class="der">Nuestro stock</th></tr>
      ${m.cods.map(c => { const x = ivc.res[c] || {}; const a = infoArticulo(c);
        return `<tr><td class="num">${esc(c)}</td><td>${esc(x.desc || a.desc || '')}</td><td>${ivecoEstadoHtml(x, c)}</td>
          <td class="der num">${fmt(stockPartes(a).total || 0, 0)}</td></tr>`; }).join('')}</table></div>
      <div class="fila" style="justify-content:flex-end;gap:6px;margin-top:8px"><button class="btn" onclick="ivc.masivo.cods=null;pintarIvecoMasivo()">‹ Otra consulta</button><button class="btn pri" onclick="cerrarIvecoMasivo()">Cerrar</button></div>`;
  }
  el.innerHTML = `<div class="panel" style="width:min(980px,100%)"><div class="fila" style="justify-content:space-between"><b style="font-size:16px">🔎 Stock Iveco</b><button class="btn chico" onclick="cerrarIvecoMasivo()">✕</button></div>${cuerpo}</div>`;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && ivc.masivo) cerrarIvecoMasivo(); });

// ============ Reemplazos según Iveco (Consulta General de Referencia → Sustituciones y Notas Texto) ============
// Se consulta una sola vez por código: el Consultor CSPS lo lee y el servidor graba solo los reemplazos.
const ivs = { res: {}, siguiendo: new Set() };
async function sustPedir(cods, forzar) {
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ accion: 'ivecoSust', cods, forzar: !!forzar }) }, 25000);
  const d = await r.json(); if (!d.ok) throw new Error(d.error || 'error del servidor');
  (d.items || []).forEach(x => { ivs.res[x.cod] = x; }); return d;
}
// ¿lo que trajo Iveco ya está en los reemplazos de la app? (si no, hay que sincronizar)
function sustFaltaEnApp(x) {
  const l = c => String(c || '').split(/\s*,\s*/).filter(Boolean);
  return l(x.sucesores).some(n => !reemplazosDe(x.cod).includes(n)) || l(x.antecesores).some(v => !reemplazosDe(v).includes(x.cod));
}
async function sustSeguir(cods, alPintar, forzar) {
  cods = cods.filter(c => c && c.length >= 4 && !ivs.siguiendo.has(c)); if (!cods.length) return;
  cods.forEach(c => ivs.siguiendo.add(c));
  try {
    const fin = Date.now() + 240000; let sincro = false;
    while (Date.now() < fin) {
      let d; try { d = await sustPedir(cods, forzar); forzar = false; } catch (e) { break; }
      if (!sincro && d.items.some(x => x.estado === 'ok' && sustFaltaEnApp(x))) { sincro = true; try { await sincronizar(); } catch (e) {} }
      alPintar();
      if (!d.items.some(x => x.estado === 'pendiente') || !d.activo) break;
      await esperar(6000);
    }
  } finally { cods.forEach(c => ivs.siguiendo.delete(c)); alPintar(); }
}
function sustAuto(cod, alPintar) {
  if (!/^[A-Z0-9]{4,}$/i.test(cod || '') || esFraccionable(cod)) return;
  const x = ivs.res[cod]; if (x && x.estado !== 'pendiente') return;
  sustSeguir([cod], alPintar || sustPintarFicha);
}
// "Volver a buscar": pide de nuevo a Iveco (lo ya grabado queda; si hay algo nuevo se agrega)
function sustFicha(cod) { ivs.res[cod] = Object.assign({}, ivs.res[cod] || {}, { cod, estado: 'pendiente' }); lpFicha(); sustSeguir([cod], sustPintarFicha, true); }
function sustPintarFicha() { if (vista === 'lista' && lp.ficha && !lp.editReem && !(document.activeElement && document.getElementById('lpFicha') && document.getElementById('lpFicha').contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON')) lpFicha(); }
function sustLineaHtml(cod) {
  const x = ivs.res[cod];
  if (!x) return '';
  if (x.estado === 'pendiente') return `<div class="lp-chico" style="margin-top:4px">⏳ Buscando reemplazos en Iveco…</div>`;
  if (x.estado === 'error') return `<div class="lp-chico" style="margin-top:4px">Iveco: ${esc(x.obs || 'no se pudo consultar')} <button class="btn chico" style="margin-left:6px" onclick="sustFicha('${esc(cod)}')">↻ Volver a buscar</button></div>`;
  // la nota se muestra tal cual; los códigos que tenga se pueden tocar para abrir su ficha
  const nota = x.nota ? esc(x.nota).replace(/\b([0-9]{7,10})\b/g, (m, c) => c === cod ? c : `<a href="#" class="lp-link" onclick="verFichaLista('${c}');return false">${c}</a>`) : '';
  return `<div class="lp-chico" style="margin-top:4px">${x.sucesores ? '✓ Reemplazos según Iveco' : 'Iveco: no tiene código nuevo'}${x.respondido ? ' · ' + horaCorta(x.respondido) : ''} <button class="btn chico" style="margin-left:6px" onclick="sustFicha('${esc(cod)}')">↻ Volver a buscar en Iveco</button></div>
    ${nota ? `<div style="margin-top:6px;padding:6px 10px;border-left:3px solid var(--amber);background:var(--panel2);font-size:13px"><b>Nota de Iveco:</b> ${nota}</div>` : ''}`;
}

// ============ Stock de Santo Tomé (del Excel con las dos sucursales) ============
let _hayST = null, _haySTv = null;
function stockSantoTome(cod) {
  if (_haySTv !== S.stock) { _haySTv = S.stock; _hayST = S.stock.some(r => r[5] !== undefined && r[5] !== '' && r[5] !== null); }
  if (!_hayST) return null;
  const r = stockIdx.get(cod); const n = r ? parseFloat(r[5]) : 0;
  return isNaN(n) ? 0 : n;
}

// ============ Última compra a Iveco (Líneas de Pedidos de CSPS, por el Consultor) ============
const ivcCompra = { res: {}, siguiendo: new Set() };
async function compraPedir(cods, forzar) {
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ accion: 'ivecoCompra', cods, forzar: !!forzar }) }, 25000);
  const d = await r.json(); if (!d.ok) throw new Error(d.error || 'error del servidor');
  (d.items || []).forEach(x => { ivcCompra.res[x.cod] = x; }); return d;
}
async function compraSeguir(cod, forzar) {
  if (ivcCompra.siguiendo.has(cod)) return; ivcCompra.siguiendo.add(cod);
  try {
    const fin = Date.now() + 300000;
    while (Date.now() < fin) {
      let d; try { d = await compraPedir([cod], forzar); forzar = false; } catch (e) { break; }
      compraPintar(cod);
      const x = d.items[0]; if (!x || x.estado !== 'pendiente' || !d.activo) break;
      await esperar(6000);
    }
  } finally { ivcCompra.siguiendo.delete(cod); compraPintar(cod); }
}
function compraAuto(cod) { if (!/^[A-Z0-9]{4,}$/i.test(cod || '') || esFraccionable(cod) || S.propios[cod] || !S.precios[cod]) return;   /* solo piezas de la lista de Iveco */ const x = ivcCompra.res[cod]; if (x && x.estado !== 'pendiente') return; compraSeguir(cod); }
function compraBuscar(cod) { ivcCompra.res[cod] = { estado: 'pendiente' }; compraPintar(cod); compraSeguir(cod, false); }
function compraOtraVez(cod) { ivcCompra.res[cod] = Object.assign({}, ivcCompra.res[cod] || {}, { estado: 'pendiente' }); compraPintar(cod); compraSeguir(cod, true); }
function compraPintar(cod) { const e = document.getElementById('lpCompra'); if (e && lp.ficha === cod) e.innerHTML = compraHtml(cod); }
function compraHtml(cod) {
  const x = ivcCompra.res[cod];
  if (!S.precios[cod] && !(x && x.neto)) return '<span class="lp-chico">— No figura en la lista de Iveco</span>';
  const otra = `<button class="btn chico" style="margin-left:6px" title="Volver a buscar en CSPS" onclick="compraOtraVez('${esc(cod)}')">↻</button>`;
  if (!x) return `<button class="btn chico" title="Busca en CSPS el precio de nuestra última compra (tarda un poco)" onclick="compraBuscar('${esc(cod)}')">🔎 Buscar última compra</button>`;
  if (x.estado === 'pendiente' && !x.neto) return '<span class="lp-chico">⏳ Buscando en CSPS…</span>';
  if (x.estado === 'error') return `<span class="lp-chico">${esc(x.obs || 'No se pudo consultar')}</span>${otra}`;
  if (x.neto === null || x.neto === undefined || x.neto === '') return `<span class="lp-chico">${esc(x.obs || 'Sin compras facturadas')}</span>${otra}`;
  const lista = Number(infoArticulo(cod).usd) || 0, neto = Number(x.neto);
  const dto = lista > 0 ? (1 - neto / lista) * 100 : (Number(x.dto) || null);
  return `<b>USD ${fmt(neto)}</b>${dto !== null && dto !== undefined ? ` · <b>${fmt(dto, 1)}%</b> dto` : ''}${x.cant ? ` · ${fmtCant(x.cant)} u.` : ''}${x.fecha ? ` · ${esc(x.fecha)}` : ''}${x.pedido ? ` <span class="lp-chico">(${esc(x.pedido)})</span>` : ''}${x.estado === 'pendiente' ? ' <span class="lp-chico">⏳</span>' : ''}${otra}`;
}
