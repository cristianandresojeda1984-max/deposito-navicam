// ============ Pedidos diarios a Iveco ============
// Reemplaza la hoja "Pedidos diarios" del Drive: se arma entre todos el pedido del día (un renglón por cliente),
// al cerrar se le pone el RO, se baja el TXT para el portal CSPS y la hoja para imprimir separada por cliente.
// Máquina parada: pedido chico aparte, con su propio RO, modelo y chasis (sin TXT ni hoja automática).
const TIPOS_PD = { '5': 'Normal', '1': 'Máquina parada', '0': 'VOR', '2': 'Urgente', '4': 'Planned' };
const PD_SIN_TXT = ['1', '0'];     // máquina parada y VOR se cargan a mano en el portal
const pd = { tab: 'armar', blancos: 10, rows: null, q: '', qc: '', vend: '', sug: null, fLle: false };

function pdAbiertos() { return S.pediv.filter(l => !l.ro).sort((a, b) => (a.creado || 0) - (b.creado || 0)); }
function pdNum(ro) { const m = String(ro || '').toUpperCase().match(/^RO(\d+)$/); return m ? Number(m[1]) : 0; }
function proximoRO() { return 'RO' + (S.pediv.reduce((a, l) => Math.max(a, pdNum(l.ro)), 0) + 1); }
function pdVendedor() { return pd.vend || usuarioActual() || ''; }
function pdDesc(cod) { return infoArticulo(cod).desc || ''; }
function pdFecha(iso) { return iso ? fechaAR(iso) : ''; }
// teléfono más reciente usado con cada cliente (sale del historial)
let _pdTel = null, _pdTelVer = null;
function telDeCliente(nombre) {
  if (_pdTelVer !== S.pediv) { _pdTel = new Map(); _pdTelVer = S.pediv; S.pediv.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(l => { if (l.tel && l.cliente) _pdTel.set(normalizar(l.cliente), l.tel); }); }
  return _pdTel.get(normalizar(nombre)) || '';
}

// ================== vista ==================
VISTAS.pediv = function (op) {
  const ab = pdAbiertos();
  const t = (k, txt) => `<button class="btn ${pd.tab === k ? 'pri' : ''}" onclick="pd.tab='${k}';if(!pdSucias().length)pd.rows=null;pintar()">${txt}</button>`;
  main(`<div class="cab"><div><h1>Pedidos a Iveco</h1><p>El pedido diario se arma entre todos; al cerrarlo lleva el RO, se baja el TXT para el portal y la hoja para imprimir.</p></div>
    <div class="acciones"><button class="btn rojo" onclick="formMaquinaParada()" title="Pedido aparte con el número siguiente, sin pasar por el pedido en armado">🚨 Pedir máquina parada</button>${t('armar', `Pedido en armado (${ab.length})`)}${t('cerrados', 'Pedidos cerrados')}</div></div>
    ${'Notification' in window && Notification.permission === 'default' ? `<div class="panel" style="margin-bottom:12px;padding:8px 12px"><div class="fila" style="justify-content:space-between;gap:8px;flex-wrap:wrap"><span style="font-size:13px">🔔 ¿Querés que Windows te avise cuando llegue lo que pediste${usuarioActual() ? ` (${esc(usuarioActual())})` : ''}, aunque estés en otra ventana?</span><button class="btn chico" onclick="activarNotifPd()">Activar avisos</button></div></div>` : ''}
    ${bannerMPSinPedir()}${bannerPdAvisos()}
    <div id="pdCuerpo">${pd.tab === 'armar' ? vistaArmarPd() : vistaCerradosPd()}</div>`);
  if (pd.tab !== 'armar') { const i = document.getElementById('pdQc'); if (i && !(op && op.repintar)) i.focus(); }
};

// ---------- pedido en armado (cuadrícula tipo Excel) ----------
const PD_COLS = [['cant', 'Cant', 60], ['cod', 'Código', 120], ['cliente', 'Cliente', 220], ['tel', 'Teléfono / OC', 130], ['vend', 'Vendedor', 110]];
function filasPd() {
  if (!pd.rows) pd.rows = pdAbiertos().map(l => ({ id: l.id, cant: l.cant, cod: l.cod, cliente: l.cliente, tel: l.tel, vend: l.vend, fecha: l.fecha, creado: l.creado }));
  // las que se guardaron desde otra PC y no están acá
  const ids = new Set(pd.rows.filter(r => r.id).map(r => r.id));
  pdAbiertos().forEach(l => { if (!ids.has(l.id)) pd.rows.push({ id: l.id, cant: l.cant, cod: l.cod, cliente: l.cliente, tel: l.tel, vend: l.vend, fecha: l.fecha, creado: l.creado }); });
  // lo que cambiaron desde otra PC (si acá no se está editando ese renglón)
  const porId = new Map(pdAbiertos().map(l => [l.id, l]));
  pd.rows.forEach(r => { const l = r.id && !r._sucio && porId.get(r.id); if (l) Object.assign(r, { cant: l.cant, cod: l.cod, cliente: l.cliente, tel: l.tel, vend: l.vend, fecha: l.fecha }); });
  // las que otra PC borró o cerró
  const vivos = new Set(pdAbiertos().map(l => l.id));
  pd.rows = pd.rows.filter(r => !r.id || vivos.has(r.id));
  const llenas = pd.rows.filter(r => r.id || r.cod || r.cliente);
  const vacias = Math.max(pd.blancos, 0);
  while (pd.rows.length < llenas.length + vacias) pd.rows.push({});
  return pd.rows;
}
function vistaArmarPd() {
  const rows = filasPd();
  const ab = pdAbiertos();
  const unid = ab.reduce((a, l) => a + (Number(l.cant) || 0), 0), cods = new Set(ab.map(l => l.cod)).size;
  return `<div class="panel" style="margin-bottom:10px;padding:10px 12px"><div class="fila" style="justify-content:space-between;gap:10px;flex-wrap:wrap">
      <span class="fila" style="gap:8px;flex-wrap:wrap"><span class="muted">Cargando como</span>
        <input class="in" id="pdVend" style="width:150px;padding:5px 8px;font-weight:bold" value="${esc(pdVendedor())}" list="pdVendList" onchange="pd.vend=this.value.trim().toUpperCase();this.value=pd.vend" title="Se pone en los renglones nuevos. Cambialo si carga otra persona desde esta PC.">
        <datalist id="pdVendList">${[...new Set(S.pediv.map(l => l.vend).filter(Boolean).map(v => v.toUpperCase()))].sort().map(v => `<option value="${esc(v)}">`).join('')}</datalist>
        <span class="muted" style="font-size:13px">${ab.length} renglones · ${cods} códigos · ${fmtCant(unid)} unidades</span></span>
      <span class="fila" style="gap:8px">${(n => n ? `<span class="pd-sin-guardar">● ${n} renglón${n === 1 ? '' : 'es'} sin guardar</span><button class="btn chico" onclick="descartarPd()" title="Volver a como estaba guardado">Descartar</button><button class="btn pri" onclick="guardarPd()" title="Guardar (Ctrl+S)">💾 Guardar</button>` : '')(pdSucias().length)}
        <button class="btn verde" ${ab.length ? '' : 'disabled'} onclick="formCerrarPd()">✔ Cerrar pedido</button></span></div></div>
    <div class="panel" style="padding:0"><div class="tabla-scroll" id="pdGrid"><table class="t pd-t"><tr><th style="width:34px">#</th>${PD_COLS.map(c => `<th style="width:${c[2]}px">${c[1]}</th>`).join('')}<th>Descripción</th><th style="width:90px">Fecha</th><th style="width:34px"></th></tr>
      ${rows.map((r, i) => `<tr class="${r.id ? '' : 'pd-nuevo'} ${r._sucio ? 'pd-sucio' : ''}" data-r="${i}"><td class="muted" style="text-align:center">${i + 1}</td>
        ${PD_COLS.map((c, k) => `<td><input class="pd-in ${c[0] === 'cant' ? 'der' : ''} ${c[0] === 'cod' ? 'num' : ''}" data-r="${i}" data-k="${k}" data-c="${c[0]}" value="${esc(r[c[0]] === undefined || r[c[0]] === null ? '' : r[c[0]])}" autocomplete="off" spellcheck="false"></td>`).join('')}
        <td class="muted pd-desc" style="font-size:12px">${esc(r.cod ? pdDesc(r.cod) || '¿código?' : '')}</td><td class="muted" style="font-size:12px">${r.fecha ? pdFecha(r.fecha) : ''}</td>
        <td>${r.id || r._sucio ? `<button class="btn chico" title="${r.id ? 'Borrar renglón' : 'Limpiar renglón (no está guardado)'}" onclick="borrarFilaPd(${i})">✕</button>` : ''}</td></tr>`).join('')}</table></div></div>
    <div class="fila" style="margin-top:8px;gap:8px"><button class="btn" onclick="pd.blancos+=10;pd.rows.push(...Array.from({length:10},()=>({})));repintarGridPd()">＋ 10 renglones</button>
      <span class="muted" style="font-size:12px">Enter baja · Tab cambia de columna · flechas para moverse · pegá desde Excel (cantidad, código, cliente, teléfono) en la columna Cant · <b>nada se guarda hasta que toques 💾 Guardar</b> (o Ctrl+S)</span></div>
    <div id="pdSug" class="pd-sug" style="display:none"></div>`;
}
function repintarGridPd() { if (vista === 'pediv' && pd.tab === 'armar') { const y = (document.getElementById('pdGrid') || {}).scrollTop; pintar(); const g = document.getElementById('pdGrid'); if (g && y) g.scrollTop = y; } }
function celdaPd(r, k) { return document.querySelector(`.pd-in[data-r="${r}"][data-k="${k}"]`); }
function irPd(r, k) {
  if (r < 0) r = 0; k = Math.max(0, Math.min(PD_COLS.length - 1, k));
  if (r >= pd.rows.length) { pd.rows.push(...Array.from({ length: 10 }, () => ({}))); pd.blancos += 10; repintarGridPd(); }
  const el = celdaPd(r, k); if (el) { el.focus(); el.select(); }
}
document.addEventListener('keydown', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('pd-in')) return;
  const r = +el.dataset.r, k = +el.dataset.k;
  if (pd.sug && el.dataset.c === 'cliente' && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key) && pd.sug.l.length) {
    e.preventDefault();
    if (e.key === 'Enter') { elegirSugPd(pd.sug.i); irPd(r, k + 1); return; }
    pd.sug.i = (pd.sug.i + (e.key === 'ArrowDown' ? 1 : -1) + pd.sug.l.length) % pd.sug.l.length; pintarSugPd(); return;
  }
  const ini = el.selectionStart === 0 && el.selectionEnd === 0, fin = el.selectionStart === el.value.length && el.selectionEnd === el.value.length, todo = el.selectionStart === 0 && el.selectionEnd === el.value.length;
  if (e.key === 'Enter') { e.preventDefault(); irPd(e.shiftKey ? r - 1 : r + 1, k); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); irPd(r + 1, k); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); irPd(r - 1, k); }
  else if (e.key === 'ArrowRight' && (fin || todo) && k < PD_COLS.length - 1) { e.preventDefault(); irPd(r, k + 1); }
  else if (e.key === 'ArrowLeft' && (ini || todo) && k > 0) { e.preventDefault(); irPd(r, k - 1); }
  else if (e.key === 'Escape') cerrarSugPd();
});
document.addEventListener('input', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('pd-in')) return;
  const r = pd.rows[+el.dataset.r]; r[el.dataset.c] = el.value; if (!r._sucio) { r._sucio = true; const tr = el.closest('tr'); if (tr) tr.classList.add('pd-sucio'); pintarBarraPd(); }
  if (el.dataset.c === 'cod') { const td = el.closest('tr').querySelector('.pd-desc'); const c = limpiarCodigo(el.value); if (td) td.textContent = c ? pdDesc(c) || '¿código?' : ''; }
  if (el.dataset.c === 'cliente') sugerirClientePd(el); else cerrarSugPd();
});
document.addEventListener('focusin', e => { const el = e.target; if (el.classList && el.classList.contains('pd-in')) { ponerManijaPd(el); if (el.dataset.c !== 'cliente') cerrarSugPd(); } });
// ---- arrastrar para copiar hacia abajo (como el cuadradito de Excel): el valor de la celda se copia a las de abajo
let _pdArr = null;
function ponerManijaPd(el) {
  let m = document.getElementById('pdManija');
  if (!m) { m = document.createElement('div'); m.id = 'pdManija'; m.className = 'pd-manija'; m.title = 'Arrastrá hacia abajo para copiar este valor'; m.addEventListener('mousedown', empezarArrPd); document.body.appendChild(m); }
  const r = el.getBoundingClientRect(); m._el = el;
  m.style.cssText = `display:block;left:${r.right - 5}px;top:${r.bottom - 5}px`;
}
function quitarManijaPd() { const m = document.getElementById('pdManija'); if (m) m.style.display = 'none'; }
document.addEventListener('scroll', () => { const m = document.getElementById('pdManija'); if (m && m._el && document.activeElement === m._el) ponerManijaPd(m._el); else quitarManijaPd(); }, true);
document.addEventListener('focusout', e => { if (e.target.classList && e.target.classList.contains('pd-in')) setTimeout(() => { if (!_pdArr && !(document.activeElement && document.activeElement.classList.contains('pd-in'))) quitarManijaPd(); }, 150); });
function empezarArrPd(e) {
  e.preventDefault(); const el = document.getElementById('pdManija')._el; if (!el) return;
  const r0 = +el.dataset.r, k = +el.dataset.k;
  pd.rows[r0][el.dataset.c] = el.value;
  _pdArr = { r0, k, c: el.dataset.c, v: el.value, hasta: r0 };
  document.addEventListener('mousemove', moverArrPd); document.addEventListener('mouseup', soltarArrPd);
}
function moverArrPd(e) {
  const t = document.elementFromPoint(e.clientX, e.clientY); const tr = t && t.closest && t.closest('.pd-t tr[data-r]');
  if (!tr) { const g = document.getElementById('pdGrid'); if (g) { const b = g.getBoundingClientRect(); if (e.clientY > b.bottom - 10) g.scrollTop += 20; } return; }
  _pdArr.hasta = Math.max(_pdArr.r0, +tr.dataset.r);
  document.querySelectorAll('.pd-in.pd-relleno').forEach(x => x.classList.remove('pd-relleno'));
  for (let i = _pdArr.r0 + 1; i <= _pdArr.hasta; i++) { const c = celdaPd(i, _pdArr.k); if (c) c.classList.add('pd-relleno'); }
}
function soltarArrPd() {
  document.removeEventListener('mousemove', moverArrPd); document.removeEventListener('mouseup', soltarArrPd);
  const a = _pdArr; _pdArr = null; document.querySelectorAll('.pd-in.pd-relleno').forEach(x => x.classList.remove('pd-relleno'));
  if (!a || a.hasta <= a.r0) return;
  const idx = [];
  for (let i = a.r0 + 1; i <= a.hasta; i++) { const r = pd.rows[i]; if (!r) continue; r[a.c] = a.v; r._sucio = true; idx.push(i);
    if (a.c === 'cliente' && !r.tel) { const t = telDeCliente(a.v); if (t) r.tel = t; } }
  repintarGridPd();
  aviso(`Copiado en ${idx.length} renglones · falta tocar 💾 Guardar`, 'ok');
}
// Ctrl+S guarda el pedido en armado
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S') && vista === 'pediv' && pd.tab === 'armar') { e.preventDefault(); guardarPd(); } });
window.addEventListener('beforeunload', e => { if (pdSucias().length) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('paste', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('pd-in')) return;
  const txt = (e.clipboardData || window.clipboardData).getData('text');
  if (!/[\t\n]/.test(txt.replace(/\r?\n$/, ''))) return;
  e.preventDefault();
  const filas = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => l.split('\t'));
  if (filas.length && /[a-z]/i.test(filas[0][0] || '') && !/\d/.test(filas[0][0] || '')) filas.shift();   // títulos
  const r0 = +el.dataset.r, k0 = +el.dataset.k;
  while (pd.rows.length < r0 + filas.length + 5) pd.rows.push({});
  filas.forEach((f, i) => { const r = pd.rows[r0 + i]; f.forEach((v, j) => { const c = PD_COLS[k0 + j]; if (c) r[c[0]] = String(v).trim(); }); r._sucio = true; });
  repintarGridPd();
  aviso(`${filas.length} renglones pegados · revisalos y tocá 💾 Guardar`, 'ok');
});
// ---- guardar: los cambios quedan solo en esta pantalla hasta tocar 💾 Guardar (todo de una vez)
function pdSucias() { return (pd.rows || []).map((r, i) => r._sucio ? i : -1).filter(i => i >= 0); }
function pintarBarraPd() { if (vista === 'pediv' && pd.tab === 'armar' && !document.querySelector('.pd-sin-guardar')) { const a = document.activeElement; const r = a && a.dataset && a.dataset.r, k = a && a.dataset && a.dataset.k; const pos = a ? [a.selectionStart, a.selectionEnd] : null; repintarGridPd(); if (r !== undefined && k !== undefined) { const el = celdaPd(+r, +k); if (el) { el.focus(); try { el.setSelectionRange(pos[0], pos[1]); } catch (e) {} } } } }
function descartarPd() {
  if (!confirm('¿Descartar los cambios sin guardar? Vuelve a como estaba guardado.')) return;
  pd.rows = null; pd.blancos = 10; repintarGridPd(); aviso('Cambios descartados', 'ok');
}
async function guardarPd() {
  const idx = pdSucias(); if (!idx.length) { aviso('No hay cambios para guardar', 'ok'); return true; }
  const docs = [], filas = [], borrar = [], errores = [], raras = [];
  for (const i of idx) {
    const r = pd.rows[i]; const cod = limpiarCodigo(r.cod || '');
    if (!cod) { if (r.id) borrar.push(r); else { r._sucio = false; } continue; }   // renglón vaciado
    const txt = String(r.cant === undefined || r.cant === null ? '' : r.cant).trim();
    let cant = txt === '' ? 1 : Number(txt.replace(',', '.'));
    if (!(cant > 0) || Math.round(cant) !== cant) { errores.push(`Renglón ${i + 1}: la cantidad "${txt}" no es un número entero`); continue; }
    // cantidades que parecen un código pegado en la columna equivocada
    if (cant > 500 || (txt.length >= 6 && limpiarCodigo(txt) === cod)) raras.push(`Renglón ${i + 1}: ${fmtCant(cant)} × ${cod}`);
    docs.push({ id: r.id || 'pd' + uid(), ro: '', tipo: '', cant, cod, desc: pdDesc(cod), cliente: String(r.cliente || '').trim().toUpperCase(), tel: String(r.tel || '').trim(),
      vend: String(r.vend || pdVendedor()).trim().toUpperCase(), fecha: r.fecha || hoyISO(), cerrado: '', modelo: '', chasis: '', obs: '', creado: r.creado || Date.now() + docs.length });
    filas.push(r);
  }
  if (errores.length) { aviso(errores.slice(0, 3).join(' · '), 'err'); return false; }
  if (raras.length && !confirm(`Revisá estas cantidades, parecen muy grandes:\n\n${raras.slice(0, 8).join('\n')}\n\n¿Guardar igual?`)) return false;
  if (borrar.length && !confirm(`${borrar.length} renglón${borrar.length === 1 ? '' : 'es'} quedó sin código y se va${borrar.length === 1 ? '' : 'n'} a borrar:\n\n${borrar.map(r => (S.pediv.find(x => x.id === r.id) || {}).cod || r.id).join(', ')}\n\n¿Seguir?`)) return false;
  if (docs.length) {
    const res = await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `Guardados ${docs.length} renglones (${pdVendedor()}): ${docs.slice(0, 6).map(d => d.cant + ' × ' + d.cod).join(', ')}${docs.length > 6 ? '…' : ''}` } }, `Guardando ${docs.length} renglón${docs.length === 1 ? '' : 'es'}…`, 90000);
    if (!res) { aviso('No se pudo guardar: los cambios siguen en pantalla, probá de nuevo', 'err'); return false; }
    docs.forEach((d, k) => { Object.assign(filas[k], { id: d.id, cod: d.cod, cant: d.cant, cliente: d.cliente, tel: d.tel, vend: d.vend, fecha: d.fecha, creado: d.creado, _sucio: false });
      const j = S.pediv.findIndex(x => x.id === d.id); if (j === -1) S.pediv.push(d); else S.pediv[j] = d; });
  }
  for (const r of borrar) {
    if (!await remoto({ tipo: 'borrarDoc', tabla: 'pediv', docId: r.id, reg: { tipo: 'Pedido diario', detalle: `Renglón borrado (quedó sin código): ${r.id}` } }, 'Borrando…')) continue;
    S.pediv = S.pediv.filter(x => x.id !== r.id); pd.rows = pd.rows.filter(x => x !== r);
  }
  guardar('pediv'); pintarAvisoPd(); repintarGridPd();
  aviso(`Pedido guardado${docs.length ? ` · ${docs.length} renglón${docs.length === 1 ? '' : 'es'}` : ''}${borrar.length ? ` · ${borrar.length} borrado${borrar.length === 1 ? '' : 's'}` : ''}`, 'ok');
  return true;
}
// sugerencias de clientes (base de clientes + clientes de la app + los que ya pidieron)
let _pdNombres = null, _pdNombresVer = null;
function nombresClientesPd() {
  const ver = [S.cliBase, S.clientes, S.pediv];
  if (_pdNombresVer && _pdNombresVer.every((x, i) => x === ver[i])) return _pdNombres;
  const m = new Map();
  S.pediv.forEach(l => { if (l.cliente) m.set(normalizar(l.cliente), l.cliente); });
  S.clientes.forEach(c => { if (c.nombre && !m.has(normalizar(c.nombre))) m.set(normalizar(c.nombre), c.nombre); });
  (S.cliBase || []).forEach(c => { if (c[1] && !m.has(normalizar(c[1]))) m.set(normalizar(c[1]), c[1]); });
  _pdNombres = [...m.entries()]; _pdNombresVer = ver; return _pdNombres;
}
function sugerirClientePd(el) {
  const q = normalizar(el.value); if (q.length < 2) { cerrarSugPd(); return; }
  const l = []; for (const [n, nombre] of nombresClientesPd()) { if (n.includes(q)) { l.push(nombre); if (l.length > 40) break; } }
  l.sort((a, b) => (normalizar(a).startsWith(q) ? 0 : 1) - (normalizar(b).startsWith(q) ? 0 : 1) || a.length - b.length);
  pd.sug = { el, l: l.slice(0, 8), i: 0 }; if (!pd.sug.l.length) { cerrarSugPd(); return; }
  pintarSugPd();
}
function pintarSugPd() {
  const box = document.getElementById('pdSug'); if (!box || !pd.sug) return;
  const r = pd.sug.el.getBoundingClientRect();
  box.style.cssText = `display:block;position:fixed;left:${r.left}px;top:${r.bottom + 2}px;min-width:${Math.max(r.width, 260)}px;z-index:50`;
  box.innerHTML = pd.sug.l.map((n, i) => `<div class="${i === pd.sug.i ? 'on' : ''}" onmousedown="event.preventDefault();elegirSugPd(${i})">${esc(n)}${telDeCliente(n) ? ` <span class="muted">· ${esc(telDeCliente(n))}</span>` : ''}</div>`).join('');
}
function elegirSugPd(i) {
  if (!pd.sug) return; const n = pd.sug.l[i], el = pd.sug.el; const r = pd.rows[+el.dataset.r];
  r.cliente = n; el.value = n; r._sucio = true;
  if (!r.tel) { const t = telDeCliente(n); if (t) { r.tel = t; const c = celdaPd(+el.dataset.r, 3); if (c) c.value = t; } }
  const tr = el.closest('tr'); if (tr) tr.classList.add('pd-sucio'); cerrarSugPd(); pintarBarraPd();
}
function cerrarSugPd() { pd.sug = null; const b = document.getElementById('pdSug'); if (b) b.style.display = 'none'; }
async function borrarFilaPd(i) {
  const r = pd.rows[i]; if (!r) return;
  if (!r.id) { pd.rows.splice(i, 1); repintarGridPd(); return; }   // no estaba guardado: solo se limpia
  if (!confirm(`¿Borrar el renglón ${i + 1} (${r.cant} × ${r.cod}, ${r.cliente || 'sin cliente'})?`)) return;
  if (!await remoto({ tipo: 'borrarDoc', tabla: 'pediv', docId: r.id, reg: { tipo: 'Pedido diario', detalle: `Renglón borrado: ${r.cant} × ${r.cod} · ${r.cliente || ''}` } }, 'Borrando…')) return;
  S.pediv = S.pediv.filter(x => x.id !== r.id); guardar('pediv'); pintarAvisoPd(); pd.rows.splice(i, 1); repintarGridPd();
}

// ---------- cerrar ----------
async function formCerrarPd() {
  if (pdSucias().length) {
    if (!confirm('Hay cambios sin guardar. ¿Guardarlos antes de cerrar el pedido?\n\n(Cancelar: no cierra el pedido)')) return;
    if (!await guardarPd()) return;
  }
  const ab = pdAbiertos();
  if (!ab.length) { aviso('No hay renglones para cerrar', 'err'); return; }
  const sinCli = ab.filter(l => !l.cliente).length, sinDesc = ab.filter(l => !pdDesc(l.cod)).length;
  abrirModal(`<h3 style="margin-top:0">Cerrar pedido</h3>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div class="campo"><span class="lbl">N° de pedido (sugerido el siguiente)</span><input class="in" id="pdRO" value="${proximoRO()}" style="font-weight:bold"></div>
      <div class="campo"><span class="lbl">Tipo de pedido</span><select class="in" id="pdTipo">${Object.keys(TIPOS_PD).map(k => `<option value="${k}" ${k === '5' ? 'selected' : ''}>${k} - ${TIPOS_PD[k]}</option>`).join('')}</select></div></div>
    <p style="margin:12px 0 4px">${ab.length} renglones · ${new Set(ab.map(l => l.cod)).size} códigos distintos (los repetidos van sumados en el TXT) · ${fmtCant(ab.reduce((a, l) => a + (Number(l.cant) || 0), 0))} unidades</p>
    ${sinCli ? `<div class="aviso-linea">⚠ ${sinCli} renglones sin cliente.</div>` : ''}${sinDesc ? `<div class="aviso-linea">⚠ ${sinDesc} códigos no están en la lista de precios: revisá que estén bien escritos.</div>` : ''}
    <p class="muted" style="font-size:13px">Normal, Urgente y Planned: se baja el TXT para el portal y se abre la hoja para imprimir. Máquina parada y VOR: solo se cierra (la hoja la podés imprimir desde Pedidos cerrados).</p>
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn verde" onclick="cerrarPd()">✔ Cerrar pedido</button></div>`);
}
async function cerrarPd() {
  const ro = String(document.getElementById('pdRO').value || '').trim().toUpperCase().replace(/\s+/g, ''), tipo = document.getElementById('pdTipo').value;
  if (!ro) { aviso('Poné el N° de pedido', 'err'); return; }
  if (S.pediv.some(l => l.ro === ro) && !confirm(`El ${ro} ya se usó en otro pedido. ¿Usarlo igual?`)) return;
  const ab = pdAbiertos(); const hoy = hoyISO();
  const docs = ab.map(l => Object.assign({}, l, { ro, tipo, cerrado: hoy }));
  const r = await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `Cerrado ${ro} (${TIPOS_PD[tipo]}): ${docs.length} renglones` } }, 'Cerrando el pedido…', 60000);
  if (!r) return;
  docs.forEach(d => { const k = S.pediv.findIndex(x => x.id === d.id); if (k !== -1) S.pediv[k] = d; });
  guardar('pediv'); pd.rows = null; pd.blancos = 10; cerrarModal();
  if (!PD_SIN_TXT.includes(tipo)) { bajarTxtPd(ro); imprimirPd(ro); }
  aviso(`Pedido ${ro} cerrado${PD_SIN_TXT.includes(tipo) ? '' : ': se bajó ' + ro + '.txt'}`, 'ok');
  pd.tab = 'cerrados'; pintar();
}
function lineasRO(ro) { return S.pediv.filter(l => l.ro === ro); }
async function reabrirPd(ro) {
  const l = lineasRO(ro);
  if (!l.length || l[0].cerrado !== hoyISO()) { aviso('Solo se puede reabrir un pedido cerrado hoy', 'err'); return; }
  if (!confirm(`¿Reabrir el ${ro}? Sus ${l.length} renglones vuelven al pedido en armado (si ya lo subiste al portal, no lo reabras).`)) return;
  const docs = l.map(x => Object.assign({}, x, { ro: '', tipo: '', cerrado: '' }));
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `Reabierto ${ro}: ${docs.length} renglones` } }, 'Reabriendo…', 60000)) return;
  docs.forEach(d => { const k = S.pediv.findIndex(x => x.id === d.id); if (k !== -1) S.pediv[k] = d; });
  guardar('pediv'); pd.rows = null; pd.tab = 'armar'; pintar(); aviso(`${ro} reabierto`, 'ok');
}

// ---------- TXT para el portal (mismo formato que el Generador de pedido CSPS) ----------
function registroCsps(largo, campos) { let s = ''; for (const [n, v] of campos) s += String(v).slice(0, n).padEnd(n, ' '); return s.padEnd(largo, ' ').slice(0, largo); }
function txtPd(ro) {
  const l = lineasRO(ro); const tipo = (l[0] && l[0].tipo) || '5';
  const cli = (S.ajustes.cspsCliente || '000E162197'), ship = (S.ajustes.cspsShipto || cli);
  const suma = new Map(); l.forEach(x => suma.set(x.cod, (suma.get(x.cod) || 0) + (Number(x.cant) || 0)));   // el portal no acepta el mismo código dos veces
  const L = [registroCsps(425, [[2, 'E0'], [35, ro], [4, tipo], [10, cli], [10, ship]]), registroCsps(40, [[2, 'E1']])];
  suma.forEach((c, cod) => { if (c > 0) L.push(registroCsps(320, [[2, 'E6'], [18, cod], [13, String(c)], [1, ''], [1, ''], [1, ''], [10, ''], [10, ship]])); });
  L.push(registroCsps(24, [[2, 'E9'], [10, cli], [4, tipo], [4, String(L.length + 1)]]));
  return L.join('\r\n') + '\r\n';
}
function bajarTxtPd(ro) {
  setTimeout(() => marcarImpresoPd(ro), 300);
  const t = txtPd(ro); const b = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); b[i] = c < 256 ? c : 0x3F; }
  const url = URL.createObjectURL(new Blob([b], { type: 'text/plain' }));
  const a = document.createElement('a'); a.href = url; a.download = ro.replace(/[\\/:*?"<>|]/g, '_') + '.txt'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

// ---------- hoja para imprimir (se corta y se abrocha al pedido de Iveco) ----------
function imprimirPd(ro) {
  setTimeout(() => marcarImpresoPd(ro), 300);
  const l = lineasRO(ro).slice().sort((a, b) => String(a.cliente).localeCompare(String(b.cliente)) || String(a.cod).localeCompare(String(b.cod)));
  if (!l.length) return;
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(); const tipo = l[0].tipo || '5'; const mp = tipo === '1';
  doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(`Pedido ${ro}`, 40, 46);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(80);
  doc.text(`${tipo} - ${TIPOS_PD[tipo] || ''}  ·  cerrado el ${pdFecha(l[0].cerrado)}  ·  ${l.length} renglones  ·  ${fmtCant(l.reduce((a, x) => a + (Number(x.cant) || 0), 0))} unidades`, 40, 62);
  doc.text(S.ajustes.empresa || 'Navicam', W - 40, 46, { align: 'right' }); doc.setTextColor(0);
  let y = 72;
  if (mp && (l[0].modelo || l[0].chasis)) { doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(`MÁQUINA PARADA · Modelo: ${l[0].modelo || '-'} · Chasis/patente: ${l[0].chasis || '-'}${l[0].destino ? ' · ' + l[0].destino : ''}${l[0].nroCli ? ' · Cliente N° ' + l[0].nroCli : ''}`, 40, 82); y = 90; }
  doc.autoTable(Object.assign({}, ESTILO_TABLA, {
    startY: y, head: [['Cliente', 'Teléfono / OC', 'Cant', 'Código', 'Descripción', 'Vendedor', 'Fecha']],
    body: l.map(x => [x.cliente || '—', x.tel || '', fmtCant(x.cant), x.cod, x.desc || pdDesc(x.cod), x.vend || '', pdFecha(x.fecha)]),
    styles: Object.assign({}, ESTILO_TABLA.styles, { fontSize: 8.5, cellPadding: 3.5 }),
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 120 }, 1: { cellWidth: 72 }, 2: { halign: 'center', cellWidth: 32 }, 3: { font: 'courier', fontStyle: 'bold', cellWidth: 68 }, 5: { cellWidth: 58 }, 6: { cellWidth: 52 } }
  }));
  pieDePagina(doc, `Pedido ${ro} · ${TIPOS_PD[tipo] || ''}`);
  doc.autoPrint();
  const w = window.open(doc.output('bloburl'), '_blank');
  if (!w) doc.save(`Pedido ${ro}.pdf`);
}

// ---------- máquina parada ----------
function formMaquinaParada() {
  abrirModal(`<h3 style="margin-top:0">🚨 Pedido de máquina parada</h3>
    <p class="muted" style="margin:-4px 0 10px;font-size:13px">Va aparte, con el número siguiente: no toca el pedido en armado (ese toma el número que siga cuando se cierre).</p>
    <div class="grid" style="grid-template-columns:1fr 1fr 1fr;gap:10px">
      <div class="campo"><span class="lbl">N° de pedido</span><input class="in" id="mpRO" value="${proximoRO()}" style="font-weight:bold"></div>
      <div class="campo" style="grid-column:span 2"><span class="lbl">Cliente *</span><input class="in" id="mpCli" list="mpCliList" oninput="mpCompletarTel()" autocomplete="off"><datalist id="mpCliList"></datalist></div>
      <div class="campo"><span class="lbl">Modelo *</span><input class="in" id="mpModelo"></div>
      <div class="campo"><span class="lbl">N° de chasis o patente *</span><input class="in" id="mpChasis" style="text-transform:uppercase"></div>
      <div class="campo"><span class="lbl">Teléfono (opcional)</span><input class="in" id="mpTel"></div>
      <div class="campo"><span class="lbl">Taller / Mostrador *</span><div class="fila" style="gap:6px" id="mpDest">
        <button type="button" class="btn" data-v="Taller" onclick="mpDestino(this)">🔧 Taller</button><button type="button" class="btn" data-v="Mostrador" onclick="mpDestino(this)">🏪 Mostrador</button></div></div>
      <div class="campo"><span class="lbl">Vendedor</span><input class="in" id="mpVend" value="${esc(pdVendedor())}"></div>
      <div class="campo"><span class="lbl">Tipo</span><select class="in" id="mpTipo"><option value="1" selected>1 - Máquina parada</option><option value="0">0 - VOR</option></select></div></div>
    <div class="campo" style="margin-top:10px"><span class="lbl">Artículos: cantidad y código (uno por renglón)</span>
      <textarea class="in" id="mpRen" rows="4" style="font-family:monospace" placeholder="1&#9;5802458967"></textarea></div>
    <div class="fila" style="justify-content:flex-end;margin-top:12px"><button class="btn" onclick="cerrarModal()">Cancelar</button><button class="btn rojo" onclick="guardarMaquinaParada()">Guardar pedido</button></div>`);
  setTimeout(() => document.getElementById('mpCli').focus(), 50);
}
function mpDestino(b) { document.querySelectorAll('#mpDest .btn').forEach(x => x.classList.toggle('pri', x === b)); document.getElementById('mpDest').dataset.v = b.dataset.v; }
function mpCompletarTel() {
  const v = document.getElementById('mpCli').value; const dl = document.getElementById('mpCliList'); const q = normalizar(v);
  if (q.length >= 2) { const l = []; for (const [n, nom] of nombresClientesPd()) { if (n.includes(q)) { l.push(nom); if (l.length >= 15) break; } } dl.innerHTML = l.map(n => `<option value="${esc(n)}">`).join(''); }
  const t = telDeCliente(v); const tel = document.getElementById('mpTel'); if (t && !tel.value) tel.value = t;
}
async function guardarMaquinaParada() {
  const g = id => document.getElementById(id).value.trim();
  const ro = g('mpRO').toUpperCase().replace(/\s+/g, ''), modelo = g('mpModelo'), chasis = g('mpChasis').toUpperCase(), cli = g('mpCli').toUpperCase();
  const destino = document.getElementById('mpDest').dataset.v || '';
  const faltan = [!ro && 'N° de pedido', !cli && 'cliente', !modelo && 'modelo', !chasis && 'chasis o patente', !destino && 'Taller / Mostrador'].filter(Boolean);
  if (faltan.length) { aviso('Falta completar: ' + faltan.join(', '), 'err'); return; }
  const ren = renglones(g('mpRen')).map(x => x.trim()).filter(Boolean).map(x => { const p = x.split(/[\t;\s]+/); return p.length > 1 ? { cant: Math.round(Number(p[0])) || 1, cod: limpiarCodigo(p[1]) } : { cant: 1, cod: limpiarCodigo(p[0]) }; }).filter(x => x.cod);
  if (!ren.length) { aviso('Cargá al menos un artículo', 'err'); return; }
  const raras = ren.filter(x => x.cant > 500 || String(x.cant) === x.cod);
  if (raras.length && !confirm(`Revisá estas cantidades, parecen muy grandes:\n\n${raras.map(x => x.cant + ' × ' + x.cod).join('\n')}\n\n¿Guardar igual?`)) return;
  if (S.pediv.some(l => l.ro === ro) && !confirm(`El ${ro} ya se usó. ¿Usarlo igual?`)) return;
  const tipo = g('mpTipo'), hoy = hoyISO();
  const docs = ren.map((x, k) => ({ id: 'pd' + uid(), ro, tipo, cant: x.cant, cod: x.cod, desc: pdDesc(x.cod), cliente: cli, tel: g('mpTel'), vend: (g('mpVend') || pdVendedor()).toUpperCase(), fecha: hoy, cerrado: hoy, modelo, chasis, obs: '', creado: Date.now() + k, destino }));
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `${TIPOS_PD[tipo]} ${ro}: ${cli} · ${destino} · ${modelo} ${chasis} · ${docs.length} artículos` } }, 'Guardando…', 60000)) return;
  S.pediv.push(...docs); guardar('pediv'); cerrarModal(); pd.tab = 'cerrados'; pintar(); aviso(`${TIPOS_PD[tipo]} guardada como ${ro}`, 'ok');
}
// texto de máquina parada para listas y hoja: modelo · chasis/patente · taller o mostrador · N° cliente
function mpInfo(l) { return [l.modelo, l.chasis, l.destino, l.nroCli ? 'Cliente N° ' + l.nroCli : ''].filter(Boolean).join(' · '); }

// ---------- pedidos cerrados ----------
function pedidosCerrados() {
  const m = new Map();
  S.pediv.forEach(l => { if (!l.ro) return; if (!m.has(l.ro)) m.set(l.ro, []); m.get(l.ro).push(l); });
  return [...m.entries()].map(([ro, l]) => ({ ro, l, tipo: l[0].tipo || '', cerrado: l.reduce((a, x) => x.cerrado > a ? x.cerrado : a, '') || l.reduce((a, x) => x.fecha > a ? x.fecha : a, '') }))
    .sort((a, b) => pdNum(b.ro) - pdNum(a.ro) || String(b.cerrado).localeCompare(String(a.cerrado)));
}
// un solo buscador: RO, código, descripción, cliente, vendedor o teléfono
function lineaCoincidePd(l, n, c, dig) {
  return normalizar(l.ro).includes(n) || (c.length >= 4 && String(l.cod).includes(c)) || normalizar(l.cliente).includes(n) || normalizar(l.vend) === n
    || (dig.length >= 4 && String(l.tel || '').replace(/\D/g, '').includes(dig)) || normalizar(l.tel).includes(n) || (n.length >= 3 && normalizar(l.desc || '').includes(n));
}
function vistaCerradosPd() {
  const n = normalizar(pd.qc), c = limpiarCodigo(pd.qc), dig = String(pd.qc).replace(/\D/g, '');
  const todos = pedidosCerrados();
  const l = todos.filter(p => (n.length < 2 || p.l.some(x => lineaCoincidePd(x, n, c, dig))) && (!pd.fLle || p.l.some(x => x.llego && !x.entr)));
  const lim = 300;
  // buscando por cliente, código, vendedor, teléfono, etc.: se ven directamente las líneas que coinciden (no los pedidos)
  const esRObusq = /^(ro)?\s*\d{3,5}$/i.test(String(pd.qc).trim()) && todos.some(p => normalizar(p.ro).includes(n.replace(/^ro/, '')));
  const porLineas = n.length >= 2 && !esRObusq;
  const lineas = porLineas ? S.pediv.filter(x => x.ro && lineaCoincidePd(x, n, c, dig) && (!pd.fLle || (x.llego && !x.entr))).sort((a, b) => pdNum(b.ro) - pdNum(a.ro) || String(a.cliente).localeCompare(String(b.cliente))) : [];
  if (porLineas) setTimeout(() => ivecoLineasPd(lineas), 50);
  return `<div class="panel" style="margin-bottom:10px;padding:10px 12px"><div class="fila" style="gap:8px;flex-wrap:wrap">
      <input class="in" id="pdQc" style="max-width:360px" placeholder="Buscar RO, código, cliente, vendedor o teléfono" value="${esc(pd.qc)}" oninput="pd.qc=this.value;clearTimeout(window._pdqc);window._pdqc=setTimeout(()=>{const c=document.getElementById('pdCuerpo');c.innerHTML=vistaCerradosPd();const i=document.getElementById('pdQc');i.focus();i.setSelectionRange(i.value.length,i.value.length)},250)" autocomplete="off">
      <button class="chip ${pd.fLle ? 'on' : ''}" onclick="pd.fLle=!pd.fLle;document.getElementById('pdCuerpo').innerHTML=vistaCerradosPd()">📦 Llegó y no se entregó</button>
      <span class="muted" style="font-size:13px">${porLineas ? `<b>${lineas.length} líneas</b> en ${new Set(lineas.map(x => x.ro)).size} pedidos${lineas.length > lim ? ` · se muestran ${lim}` : ''}` : `${n.length >= 2 || pd.fLle ? l.length + ' de ' : ''}${todos.length} pedidos${l.length > lim ? ` · se muestran ${lim}` : ''}`}</span></div></div>
    ${porLineas ? tablaLineasPd(lineas.slice(0, lim)) : l.length ? `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t"><tr><th>Pedido</th><th>Tipo</th><th>Cerrado</th><th class="der">Renglones</th><th>Llegó</th><th>Clientes</th><th></th></tr>
    ${l.slice(0, lim).map(p => { const cls = [...new Set(p.l.map(x => x.cliente).filter(Boolean))];
      const hits = n.length >= 2 && !normalizar(p.ro).includes(n) ? p.l.filter(x => lineaCoincidePd(x, n, c, dig)) : [];
      return `<tr><td class="num"><b>${esc(p.ro)}</b></td>
      <td>${p.tipo === '1' ? '<span class="tag t-red">🚨 Máquina parada</span>' : esc(TIPOS_PD[p.tipo] || p.tipo || '—')}${p.l[0].modelo || p.l[0].chasis ? `<div class="muted" style="font-size:11px">${esc(mpInfo(p.l[0]))}</div>` : ''}</td>
      <td>${pdFecha(p.cerrado)}</td><td class="der">${p.l.length}</td><td style="white-space:nowrap">${(r => !r.tot ? '<span class="muted">—</span>' : r.completo ? `<span class="tag t-green">✅ completo</span>${r.ent < r.tot ? `<div class="muted" style="font-size:11px">${r.ent} de ${r.tot} entregados</div>` : ''}` : `<b>${r.lle}</b> de ${r.tot}${r.dem ? ` <span class="tag t-red">${r.dem} demorados</span>` : ''}`)(pdResumenRO(p.l))}</td>
      <td style="font-size:12px">${esc(cls.slice(0, 4).join(', '))}${cls.length > 4 ? ` y ${cls.length - 4} más` : ''}${hits.length ? `<div style="margin-top:3px">${hits.slice(0, 4).map(x => `<span class="tag t-amber">${fmtCant(x.cant)} × ${esc(x.cod || 'pedido entero')} · ${esc(x.cliente || '—')}</span>`).join(' ')}${hits.length > 4 ? ` <span class="muted">y ${hits.length - 4} más</span>` : ''}</div>` : ''}</td>
      <td style="white-space:nowrap"><button class="btn chico" onclick="verPedidoPd('${esc(p.ro)}',false,${hits.length ? 'pd.qc' : "''"})">Ver</button> <button class="btn chico" onclick="imprimirPd('${esc(p.ro)}')">🖨 Imprimir</button> <button class="btn chico" onclick="bajarTxtPd('${esc(p.ro)}')">TXT</button>
        ${p.cerrado === hoyISO() ? ` <button class="btn chico" onclick="reabrirPd('${esc(p.ro)}')">Reabrir</button>` : ''}</td></tr>`; }).join('')}</table></div></div>` : `<div class="vacio">${todos.length ? 'No hay pedidos con eso.' : 'No hay pedidos cerrados.'}</div>`}`;
}

// tabla de líneas sueltas (resultado de buscar en Pedidos cerrados)
function tablaLineasPd(l) {
  if (!l.length) return '<div class="vacio">No hay líneas con eso.</div>';
  return `<div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t">
    <tr><th>Pedido</th><th>Fecha</th><th class="der">Cant</th><th>Código</th><th>Cliente</th><th>Teléfono / OC</th><th>Vendedor</th><th>Estado</th><th title="El cliente lo retiró">Entregado</th></tr>
    ${l.map(x => `<tr><td class="num"><a href="#" onclick="verPedidoPd('${esc(x.ro)}',false,'');return false"><b>${esc(x.ro)}</b></a>${x.tipo === '1' ? ' <span class="tag t-red">MP</span>' : ''}</td><td>${pdFecha(x.cerrado || x.fecha)}</td><td class="der"><b>${fmtCant(x.cant)}</b></td>
      <td>${x.cod ? `<span class="num" style="color:var(--amber)">${esc(x.cod)}</span><div class="muted" style="font-size:11px">${esc(x.desc || pdDesc(x.cod))}</div>` : '<span class="muted" style="font-size:12px">Pedido entero</span>'}</td>
      <td><b>${esc(x.cliente || '—')}</b>${x.modelo ? `<div class="muted" style="font-size:11px">${esc(mpInfo(x))}</div>` : ''}</td>
      <td>${esc(x.tel || '')}</td><td>${esc(x.vend || '')}</td><td style="font-size:12px;min-width:160px">${estadoPdHtml(x, true)}</td><td style="text-align:center">${x.cod ? `<input type="checkbox" ${x.entr ? 'checked' : ''} onchange="entregarPd('${x.id}',this.checked)">` : ''}</td></tr>`).join('')}</table></div></div>`;
}
// estado en Iveco de las líneas buscadas (máx. 150; si hay respuesta de menos de 2 horas no va a Iveco)
let _pdLinBusq = '';
function ivecoLineasPd(lineas) {
  if (_pdLinBusq === pd.qc) return; _pdLinBusq = pd.qc;
  const its = lineas.slice(0, 150).filter(x => esRO(x.ro) && x.cod && !x.llego && !x.entr).map(x => ({ cod: x.cod, ped: x.ro }));
  if (!its.length) return;
  ocIvecoSeguir(its, () => { if (vista === 'pediv' && pd.tab === 'cerrados') { const el = document.getElementById('pdCuerpo'), a = document.activeElement && document.activeElement.id === 'pdQc'; if (el) { el.innerHTML = vistaCerradosPd(); if (a) { const i = document.getElementById('pdQc'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } } }, { soloPed: true, silencioso: true });
}

// ---------- buscar (historial) ----------
function buscarPd(q) {
  const n = normalizar(q), c = limpiarCodigo(q), dig = String(q).replace(/\D/g, '');
  if (pd.fLle && n.length < 2) return S.pediv.filter(l => l.ro && l.llego && !l.entr).sort((a, b) => String(a.llego).localeCompare(String(b.llego)) || String(a.cliente).localeCompare(String(b.cliente)));
  if (n.length < 2) return [];
  return S.pediv.filter(l => l.ro && (!pd.fLle || (l.llego && !l.entr)) && (normalizar(l.ro) === n || (c.length >= 4 && String(l.cod).includes(c)) || normalizar(l.cliente).includes(n) || normalizar(l.vend) === n
    || (dig.length >= 4 && String(l.tel || '').replace(/\D/g, '').includes(dig)) || normalizar(l.tel).includes(n)))
    .sort((a, b) => String(b.fecha || b.cerrado).localeCompare(String(a.fecha || a.cerrado)) || pdNum(b.ro) - pdNum(a.ro));
}
function vistaHistPd() {
  return `<div class="panel" style="margin-bottom:10px;padding:10px 12px"><div class="fila" style="gap:8px;flex-wrap:wrap">
    <input class="in" id="pdQ" style="max-width:300px" placeholder="Código, teléfono, cliente, vendedor o RO" value="${esc(pd.q)}" oninput="pd.q=this.value;clearTimeout(window._pdq);window._pdq=setTimeout(repintarHistPd,250)">
    <button class="chip ${pd.fLle ? 'on' : ''}" onclick="pd.fLle=!pd.fLle;repintarHistPd();this.classList.toggle('on',pd.fLle)">📦 Llegó y no se entregó</button>
    <button class="btn" onclick="ivecoHistPd(true)">🔎 Volver a consultar en Iveco</button></div></div><div id="pdRes">${resHistPd()}</div>`;
}
function repintarHistPd() { const el = document.getElementById('pdRes'); if (el) { el.innerHTML = resHistPd(); ivecoHistPd(); } }
function resHistPd() {
  if (normalizar(pd.q).length < 2 && !pd.fLle) return '<div class="vacio">Escribí un código, un teléfono, un cliente, un vendedor o un N° de pedido (RO).</div>';
  const l = buscarPd(pd.q);
  if (!l.length) return `<div class="vacio">${pd.fLle ? 'No hay nada que haya llegado sin entregar' + (normalizar(pd.q).length >= 2 ? ' con eso' : '') + '.' : 'No hay pedidos con eso.'}</div>`;
  return `<div class="muted" style="margin-bottom:6px">${l.length} renglones${l.length > 300 ? ' (se muestran 300)' : ''}</div><div class="panel" style="padding:0"><div class="tabla-scroll"><table class="t">
    <tr><th>Pedido</th><th>Fecha</th><th class="der">Cant</th><th>Código</th><th>Cliente</th><th>Teléfono / OC</th><th>Vendedor</th><th>Estado</th><th title="El cliente lo retiró">Entregado</th></tr>
    ${l.slice(0, 300).map(x => { return `<tr><td class="num"><b>${esc(x.ro)}</b>${x.tipo === '1' ? ' <span class="tag t-red">MP</span>' : ''}</td><td>${pdFecha(x.fecha)}</td><td class="der">${fmtCant(x.cant)}</td>
      <td>${x.cod ? `<span class="num" style="color:var(--amber)">${esc(x.cod)}</span><div class="muted" style="font-size:11px">${esc(x.desc || pdDesc(x.cod))}</div>` : '<span class="muted" style="font-size:12px">Pedido entero</span>'}</td><td>${esc(x.cliente || '—')}${x.modelo ? `<div class="muted" style="font-size:11px">${esc(mpInfo(x))}</div>` : ''}</td>
      <td>${esc(x.tel || '')}</td><td>${esc(x.vend || '')}</td><td style="font-size:12px;min-width:160px">${estadoPdHtml(x, true)}</td><td style="text-align:center">${x.cod ? `<input type="checkbox" ${x.entr ? 'checked' : ''} onchange="entregarPd('${x.id}',this.checked)">` : ''}</td></tr>`; }).join('')}</table></div></div>`;
}
// estado en Iveco de lo que se está viendo (máx. 150 renglones; si hay respuesta de menos de 2 horas, no va a Iveco)
function ivecoHistPd(forzar) {
  const its = buscarPd(pd.q).slice(0, 150).filter(x => esRO(x.ro) && x.cod && !x.llego && !x.entr).map(x => ({ cod: x.cod, ped: x.ro }));
  if (!its.length) return;
  ocIvecoSeguir(its, () => { if (vista === 'pediv' && pd.tab === 'hist') { const el = document.getElementById('pdRes'); if (el) el.innerHTML = resHistPd(); } }, { soloPed: true, forzar: !!forzar, silencioso: !forzar });
}

// ================== seguimiento: pendiente → despachado → llegó → entregado ==================
// "Llegó" lo marca la app sola cuando sube el stock del código después de cerrado el pedido (queda guardado en la planilla).
// "Entregado" es opcional: se tilda cuando el cliente lo retira, para cerrar el ciclo.
function pdDesde(d) { return new Date(Date.now() - d * 86400000).toISOString().slice(0, 10); }
function pdDiasDemora() { return Number(S.ajustes.pdDemora) || 10; }
function pdImportado(l) { return !l.creado && /^g/.test(String(l.id)); }
// renglones con seguimiento automático: todo lo cargado en la app (sin límite de antigüedad, porque hay pedidos que llegan muy tarde)
// y, del historial importado de Gestiones, solo el último pedido. Lo anterior se puede consultar en Iveco desde "Buscar", pero no se sigue solo.
let _pdUltImp = null, _pdUltImpVer = null;
function pdUltimoImportado() {
  if (_pdUltImpVer !== S.pediv) { _pdUltImpVer = S.pediv; _pdUltImp = S.pediv.reduce((a, l) => pdImportado(l) && l.ro ? Math.max(a, pdNum(l.ro)) : a, 0); }
  return _pdUltImp;
}
function pdSeguido(l) {
  if (!l.ro || !l.cod) return false; if (l.llego || l.entr) return true;
  return !pdImportado(l) || (pdNum(l.ro) > 0 && pdNum(l.ro) >= pdUltimoImportado());
}
function pdDemorado(l) { return pdSeguido(l) && !l.llego && !l.entr && diasEntre(l.cerrado || l.fecha, hoyISO()) > pdDiasDemora(); }
function estadoPdHtml(l, conIveco) {
  if (l.entr) return `<span class="tag t-gris">✔ Entregado ${fechaCorta(l.entr)}</span>`;
  if (l.llego) return `<span class="tag t-green">📦 Llegó ${fechaCorta(l.llego)}</span>`;
  const iv = esRO(l.ro) && l.cod ? ocPed[normRO(l.ro) + '|' + l.cod] : null;
  const dem = pdDemorado(l) ? ' <span class="tag t-red">Demorado</span>' : '';
  if (conIveco && iv) return textoPedIveco(iv, true) + dem;
  return (pdSeguido(l) ? '<span class="muted">Pendiente</span>' : '<span class="muted">—</span>') + dem;
}
function pdEsMio(l) {
  const u = normalizar(usuarioActual()), v = normalizar(l.vend); if (!u || !v) return false;
  return u === v || u.split(' ')[0] === v || v.split(' ')[0] === u;
}
function pdVisto(k) { return !!(S.pdVistos || {})[k]; }
function pdLlegadosSinVer() { const d = pdDesde(30); return S.pediv.filter(l => l.llego && !l.entr && l.llego >= d && !pdVisto(l.id)); }
function pdResumenRO(l) {
  const s = l.filter(pdSeguido); const lle = s.filter(x => x.llego || x.entr).length;
  return { tot: s.length, lle, ent: s.filter(x => x.entr).length, dem: s.filter(pdDemorado).length, completo: s.length > 0 && lle === s.length, ult: s.reduce((a, x) => (x.llego || x.entr) > a ? (x.llego || x.entr) : a, '') };
}
function pdCompletosSinVer() {
  const d = pdDesde(30); const m = new Map();
  S.pediv.forEach(l => { if (l.ro && (l.llego || l.entr)) { if (!m.has(l.ro)) m.set(l.ro, 1); } });
  return [...m.keys()].map(ro => ({ ro, r: pdResumenRO(lineasRO(ro)) })).filter(x => x.r.completo && x.r.ult >= d && !pdVisto('ro:' + x.ro)).sort((a, b) => pdNum(b.ro) - pdNum(a.ro));
}

// al cambiar el stock (Excel nuevo o bajado de la planilla): ¿llegó algo de lo pedido?
function pdAntesDeStock(filasNuevas) {
  try {
    if (!S.stock.length || !S.pediv.length) return;
    const esperan = new Map();
    S.pediv.forEach(l => { if (pdSeguido(l) && !l.llego && !l.entr) { if (!esperan.has(l.cod)) esperan.set(l.cod, []); esperan.get(l.cod).push(l); } });
    if (!esperan.size) return;
    const num = v => { const n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); return isNaN(n) ? 0 : n; };
    const nuevo = new Map(); filasNuevas.forEach(r => { if (esperan.has(r[0])) nuevo.set(r[0], num(r[2])); });
    const hoy = hoyISO(), docs = [];
    esperan.forEach((l, cod) => {
      const antes = stockIdx.has(cod) ? num(stockIdx.get(cod)[2]) : 0, ahora = nuevo.get(cod) || 0;
      if (!(ahora > antes && ahora > 0)) return;
      // lo que subió alcanza para los pedidos más viejos primero (por lo menos el primero)
      let resto = ahora - antes;
      l.sort((a, b) => String(a.cerrado || a.fecha).localeCompare(String(b.cerrado || b.fecha)) || (a.creado || 0) - (b.creado || 0))
        .forEach((x, k) => { const c = Number(x.cant) || 1; if (k === 0 || c <= resto) { docs.push(Object.assign({}, x, { llego: hoy })); resto -= c; } });
    });
    if (!docs.length) return;
    docs.forEach(d => { const k = S.pediv.findIndex(x => x.id === d.id); if (k !== -1) S.pediv[k] = d; }); guardar('pediv');
    setTimeout(async () => {
      await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `Llegaron ${docs.length} renglones pedidos (subió el stock): ${docs.slice(0, 8).map(d => d.cod).join(', ')}${docs.length > 8 ? '…' : ''}` } });
      const comp = [...new Set(docs.map(d => d.ro))].filter(ro => pdResumenRO(lineasRO(ro)).completo);
      aviso(`📦 Llegaron ${docs.length} artículos pedidos a Iveco para clientes${comp.length ? ` · ✅ completo: ${comp.join(', ')}` : ''}`, 'ok');
      pdNotificar(); pintarAvisoPd(); if (vista === 'pediv' || vista === 'inicio') pintar();
    }, 1500);
  } catch (e) { console.warn('Aviso de pedidos diarios', e); }
}

// ---------- avisos en pantalla ----------
function grupoAvisoPd(a) {
  const por = new Map(); a.forEach(x => { const k = x.cliente || '(sin cliente)'; if (!por.has(k)) por.set(k, []); por.get(k).push(x); });
  return [...por.entries()].map(([cli, l]) => `<div class="fila" style="justify-content:space-between;padding:6px 0;border-top:1px solid var(--line);gap:8px;flex-wrap:wrap"><div style="font-size:13px">
      <b>${esc(cli)}</b>${l[0].tel ? ` · ${esc(l[0].tel)}` : ''}${l.some(x => x.tipo === '1') ? ' <span class="tag t-red">MP</span>' : ''}
      <div class="muted" style="font-size:12px">${l.map(x => `${fmtCant(x.cant)} × ${esc(x.cod)} ${esc((x.desc || pdDesc(x.cod)).slice(0, 30))} (${esc(x.ro)}, pidió ${esc(x.vend || '—')})`).join(' · ')}</div></div>
    <span class="fila" style="gap:6px"><button class="btn chico" title="El cliente ya lo retiró" onclick="entregarPd('${l.map(x => x.id).join(',')}',true)">✔ Entregado</button><button class="btn chico" onclick="vistoPd('${l.map(x => x.id).join(',')}')">✓ Visto</button></span></div>`).join('');
}
function bannerPdAvisos() {
  const l = pdLlegadosSinVer(), comp = pdCompletosSinVer();
  const mios = l.filter(pdEsMio), otros = l.filter(x => !pdEsMio(x));
  let h = '';
  if (mios.length) h += `<div class="panel" style="margin-bottom:14px;border:2px solid var(--green)"><div class="fila" style="justify-content:space-between"><b>📦 Llegó lo que pediste (${mios.length}) · avisale al cliente</b>
      <button class="btn chico" onclick="vistoPd('${mios.map(x => x.id).join(',')}')">✓ Visto todo</button></div>${grupoAvisoPd(mios)}</div>`;
  if (comp.length) h += `<div class="panel" style="margin-bottom:14px;border-color:var(--green)">${comp.map(c => `<div class="fila" style="justify-content:space-between;gap:8px;padding:3px 0"><span>✅ <b>El pedido ${esc(c.ro)} llegó completo</b> <span class="muted" style="font-size:12px">(${c.r.tot} renglones)</span></span>
      <span class="fila" style="gap:6px"><button class="btn chico" onclick="verPedidoPd('${esc(c.ro)}')">Ver</button><button class="btn chico" onclick="vistoPd('ro:${esc(c.ro)}')">✓ Visto</button></span></div>`).join('')}</div>`;
  if (otros.length) h += `<div class="panel" style="margin-bottom:14px;border-color:var(--green)"><div class="fila" style="justify-content:space-between"><b>📦 Llegaron ${otros.length} artículos pedidos a Iveco para clientes</b>
      <button class="btn chico" onclick="vistoPd('${otros.map(x => x.id).join(',')}')">✓ Visto todo</button></div>${grupoAvisoPd(otros)}</div>`;
  return h;
}
function vistoPd(ids) {
  S.pdVistos = S.pdVistos || {}; String(ids).split(',').filter(Boolean).forEach(k => S.pdVistos[k] = 1);
  // no dejar crecer para siempre: se olvidan los de renglones que ya no están en los avisos
  const keys = Object.keys(S.pdVistos); if (keys.length > 3000) { const vivos = new Set(S.pediv.filter(l => l.llego && l.llego >= pdDesde(40)).map(l => l.id)); keys.forEach(k => { if (!k.startsWith('ro:') && !vivos.has(k)) delete S.pdVistos[k]; }); }
  guardar('pdVistos'); pintarAvisoPd(); pintar();
}
// numerito en el menú: lo que llegó de lo que pidió el que usa esta PC
// ===== Máquina parada / VOR sin pedir: titila hasta que alguien lo imprime o baja el TXT (lo carga cualquiera, lo pide uno) =====
function pdMPSinPedir() {
  const m = new Map();
  S.pediv.forEach(l => { if (!l.ro || !['1', '0'].includes(String(l.tipo)) || l.impreso || pdImportado(l) || !l.creado) return; if (!m.has(l.ro)) m.set(l.ro, []); m.get(l.ro).push(l); });
  return [...m.entries()].map(([ro, l]) => ({ ro, l }));
}
function bannerMPSinPedir() {
  const l = pdMPSinPedir(); if (!l.length) return '';
  return `<div class="panel mp-titila" style="margin-bottom:12px;border-color:var(--red)">${l.map(({ ro, l: x }) => `<div class="fila" style="gap:10px;flex-wrap:wrap;padding:4px 0">
    <b style="color:var(--red)">🚨 ${esc(TIPOS_PD[x[0].tipo] || 'Máquina parada')} ${esc(ro)} sin pedir</b><span>${esc(x[0].cliente || '')} · ${x.length} artículo${x.length === 1 ? '' : 's'}${x[0].modelo || x[0].chasis ? ' · ' + esc(mpInfo(x[0])) : ''} · cargado por ${esc(x[0].vend || '—')}</span>
    <span class="fila" style="gap:6px;margin-left:auto"><button class="btn chico" onclick="verPedidoPd('${esc(ro)}',false,'')">Ver</button><button class="btn chico rojo" onclick="imprimirPd('${esc(ro)}')">🖨 Imprimir</button><button class="btn chico" onclick="bajarTxtPd('${esc(ro)}')">TXT</button></span></div>`).join('')}
    <div class="muted" style="font-size:12px">Sigue titilando hasta que alguien lo imprime o baja el TXT para pedirlo por sistema.</div></div>`;
}
async function marcarImpresoPd(ro) {
  const l = S.pediv.filter(x => x.ro === ro && !x.impreso && ['1', '0'].includes(String(x.tipo))); if (!l.length) return;
  const t = Date.now(), por = usuarioActual() || '';
  const docs = l.map(x => Object.assign({}, x, { impreso: t, impresoPor: por }));
  if (await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `${TIPOS_PD[l[0].tipo] || 'Máquina parada'} ${ro} impreso / pedido${por ? ' por ' + por : ''}` } }, '')) {
    docs.forEach(d => { const i = S.pediv.findIndex(x => x.id === d.id); if (i >= 0) S.pediv[i] = d; }); guardar('pediv'); pintarAvisoPd(); if (vista === 'pediv') pintar();
  }
}
function pintarAvisoPd() {
  const b = document.querySelector('.nav[data-v=pediv]'); if (!b) return;
  b.classList.toggle('mp-titila', pdMPSinPedir().length > 0);
  // renglones del pedido en armado (pendientes de enviar): número discreto, gris
  const ab = pdAbiertos().length; let c = b.querySelector('.nav-cuenta');
  if (!ab) { if (c) c.remove(); } else { if (!c) { c = document.createElement('span'); c.className = 'nav-cuenta'; b.insertBefore(c, b.querySelector('.badge-nav')); } c.textContent = ab; c.title = `${ab} renglón${ab > 1 ? 'es' : ''} en el pedido en armado (sin enviar a Iveco)`; }
  const n = pdLlegadosSinVer().filter(pdEsMio).length;
  b.classList.toggle('nav-alerta', n > 0);
  let s = b.querySelector('.badge-nav');
  if (!n) { if (s) s.remove(); b.title = ''; return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge-nav'; b.appendChild(s); }
  s.textContent = n; b.title = `Llegó${n > 1 ? 'ron' : ''} ${n} artículo${n > 1 ? 's' : ''} que pediste`;
}
// cartel de Windows para el vendedor (con la app abierta, aunque esté minimizada)
function pdPuedeNotificar() { return 'Notification' in window && Notification.permission === 'granted'; }
async function activarNotifPd() {
  if (!('Notification' in window)) { aviso('Este navegador no permite avisos de Windows', 'err'); return; }
  const r = await Notification.requestPermission();
  if (r === 'granted') { aviso('Listo: cuando llegue lo que pediste te aparece un aviso de Windows', 'ok'); new Notification('Navicam · Pedidos a Iveco', { body: 'Así se ven los avisos de lo que llega.', icon: 'icon-192.png' }); }
  else aviso('Chrome no dio permiso. Se puede habilitar con el candadito de la barra de direcciones → Notificaciones.', 'err');
  pintar();
}
function pdNotificar() {
  try {
    const nuevos = pdLlegadosSinVer().filter(l => pdEsMio(l) && !(S.pdNotif || {})[l.id] && l.llego >= pdDesde(3));
    if (!nuevos.length) return;
    S.pdNotif = S.pdNotif || {}; nuevos.forEach(l => S.pdNotif[l.id] = 1);
    const ks = Object.keys(S.pdNotif); if (ks.length > 2000) ks.slice(0, ks.length - 1500).forEach(k => delete S.pdNotif[k]);
    guardar('pdNotif');
    if (!pdPuedeNotificar()) return;
    const cls = [...new Set(nuevos.map(l => l.cliente || 'sin cliente'))];
    const n = new Notification(`📦 Llegó lo que pediste (${nuevos.length})`, { body: cls.slice(0, 4).map(c => c + ': ' + nuevos.filter(l => (l.cliente || 'sin cliente') === c).map(l => fmtCant(l.cant) + ' × ' + l.cod).join(', ')).join('\n') + (cls.length > 4 ? `\ny ${cls.length - 4} clientes más` : ''), tag: 'pediv-llego', icon: 'icon-192.png', requireInteraction: true });
    n.onclick = () => { window.focus(); ir('pediv'); n.close(); };
  } catch (e) { console.warn('Notificación', e); }
}

// ---------- entregado (opcional) ----------
async function entregarPd(ids, valor) {
  const s = new Set(String(ids).split(',').filter(Boolean)); const hoy = hoyISO();
  const docs = S.pediv.filter(l => s.has(l.id) && (valor ? !l.entr : l.entr)).map(l => Object.assign({}, l, { entr: valor ? hoy : '', entrSv: valor ? S.metas.stock : '' }));   // entregado: se descuenta del stock hasta la próxima actualización
  if (!docs.length) return;
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `${valor ? 'Entregado' : 'Desmarcado entregado'}: ${docs.map(d => d.cant + ' × ' + d.cod + ' ' + (d.cliente || '')).slice(0, 6).join(' · ')}${docs.length > 6 ? '…' : ''}` } }, 'Guardando…', 60000)) { pintar(); return; }
  docs.forEach(d => { const k = S.pediv.findIndex(x => x.id === d.id); if (k !== -1) S.pediv[k] = d; }); guardar('pediv'); marcarPedidos();
  pintarAvisoPd(); pintar(); if (_pdVer && pdVerAbierto(_pdVer)) verPedidoPd(_pdVer, true);
}

// ---------- ver un pedido ----------
let _pdVer = null, _pdVerQ = '';
function filtrarVerPd() {
  const q = normalizar(_pdVerQ), dig = String(_pdVerQ).replace(/\D/g, '');
  document.querySelectorAll('#pdVerT tr[data-t]').forEach(tr => { tr.style.display = !q || tr.dataset.t.includes(q) || (dig.length >= 4 && tr.dataset.d.includes(dig)) ? '' : 'none'; });
}
function verPedidoPd(ro, repintar, q) {
  if (!repintar) _pdVerQ = q || '';
  const l = lineasRO(ro).slice().sort((a, b) => String(a.cliente).localeCompare(String(b.cliente)) || String(a.cod).localeCompare(String(b.cod)));
  if (!l.length) return; _pdVer = ro;
  const r = pdResumenRO(l), tipo = l[0].tipo || '';
  const sinEnt = l.filter(x => (x.llego) && !x.entr).map(x => x.id);
  const html = `<div data-pdver="${esc(ro)}"><div class="fila" style="justify-content:space-between;gap:10px;flex-wrap:wrap"><h3 style="margin:0">Pedido ${esc(ro)} <span class="muted" style="font-size:14px;font-weight:normal">${tipo === '1' ? '🚨 Máquina parada' : esc(TIPOS_PD[tipo] || tipo || '')} · cerrado el ${pdFecha(l[0].cerrado || l[0].fecha)}</span></h3>
      <span class="fila" style="gap:6px"><button class="btn chico" onclick="imprimirPd('${esc(ro)}')">🖨 Imprimir</button><button class="btn chico" onclick="bajarTxtPd('${esc(ro)}')">TXT</button><button class="btn chico" onclick="ivecoVerPd(true)">🔎 Consultar en Iveco</button></span></div>
    ${l[0].modelo || l[0].chasis ? `<div style="margin-top:4px"><b>Modelo:</b> ${esc(l[0].modelo)} · <b>Chasis/patente:</b> ${esc(l[0].chasis)}${l[0].destino ? ` · <b>${esc(l[0].destino)}</b>` : ''}${l[0].nroCli ? ` · <b>Cliente N°</b> ${esc(l[0].nroCli)}` : ''}</div>` : ''}
    <div style="margin:10px 0;font-size:15px">${r.tot ? `${r.completo ? '✅ ' : ''}<b>${r.lle} de ${r.tot}</b> llegaron${r.ent ? ` · ${r.ent} entregados` : ''}${r.dem ? ` · <span class="rojo-txt">${r.dem} demorados</span>` : ''}` : '<span class="muted">Pedido anterior al seguimiento: solo el estado en Iveco.</span>'}</div>
    <input class="in" id="pdVerQ" style="max-width:320px;margin-bottom:8px" placeholder="Buscar código, descripción, cliente, vendedor o teléfono" value="${esc(_pdVerQ)}" oninput="_pdVerQ=this.value;filtrarVerPd()" autocomplete="off">
    <div style="max-height:58vh;overflow:auto"><table class="t" id="pdVerT"><tr><th class="der">Cant</th><th>Código</th><th>Cliente</th><th>Teléfono / OC</th><th>Vendedor</th><th>Estado</th><th title="El cliente lo retiró">Entregado</th></tr>
    ${l.map(x => `<tr data-t="${esc(normalizar([x.cod, x.desc || pdDesc(x.cod), x.cliente, x.vend, x.tel].join(' ')))}" data-d="${esc(String(x.tel || '').replace(/\D/g, ''))}"><td class="der">${fmtCant(x.cant)}</td><td>${x.cod ? `<span class="num" style="color:var(--amber)">${esc(x.cod)}</span><div class="muted" style="font-size:11px">${esc(x.desc || pdDesc(x.cod))}</div>` : '<span class="muted">Pedido entero</span>'}</td>
      <td>${esc(x.cliente || '—')}</td><td>${esc(x.tel || '')}</td><td>${esc(x.vend || '')}</td><td style="font-size:12px;min-width:150px">${estadoPdHtml(x, true)}</td>
      <td style="text-align:center">${x.cod ? `<input type="checkbox" ${x.entr ? 'checked' : ''} onchange="entregarPd('${x.id}',this.checked)">` : ''}</td></tr>`).join('')}</table></div>
    <div class="fila" style="justify-content:space-between;margin-top:12px;gap:8px">${sinEnt.length ? `<button class="btn" onclick="entregarPd('${sinEnt.join(',')}',true)">✔ Marcar entregado todo lo que llegó (${sinEnt.length})</button>` : '<span></span>'}
      <span class="fila" style="gap:8px">${pdReabrible(ro) ? `<button class="btn" onclick="cerrarModal();reabrirPd('${esc(ro)}')">Reabrir</button>` : ''}<button class="btn" onclick="_pdVer=null;cerrarModal()">Cerrar</button></span></div></div>`;
  if (repintar && !pdVerAbierto(ro)) return;
  const foco = repintar && document.activeElement && document.activeElement.id === 'pdVerQ';
  abrirModal(html, true);
  filtrarVerPd(); if (foco || !repintar) { const i = document.getElementById('pdVerQ'); if (i && foco) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if (!repintar) ivecoVerPd(false);
}
function pdVerAbierto(ro) { const e = document.querySelector('#modal.on #modalCaja [data-pdver]'); return !!e && e.dataset.pdver === ro; }
function pdReabrible(ro) { const l = lineasRO(ro); return l.length && (l[0].cerrado || '') === hoyISO(); }
function ivecoVerPd(forzar) {
  const ro = _pdVer; if (!ro) return;
  const its = lineasRO(ro).filter(x => esRO(x.ro) && x.cod && !x.llego && !x.entr).map(x => ({ cod: x.cod, ped: x.ro }));
  if (!its.length) { if (forzar) aviso('No queda nada pendiente de llegar en este pedido', ''); return; }
  ocIvecoSeguir(its, () => { if (pdVerAbierto(ro)) verPedidoPd(ro, true); }, { soloPed: true, forzar: !!forzar, silencioso: !forzar });
}

// ================== importar el Excel "Gestiones" (Pedidos diarios + Base de datos clientes) ==================
function impGestiones(ev) { leerExcel(ev, importarGestiones); }
async function importarGestiones(wb, nombre) {
  const hPed = wb.Sheets['Pedidos diarios'], hCli = wb.Sheets['Base de datos clientes'];
  if (!hPed && !hCli) { aviso('Ese Excel no tiene las hojas "Pedidos diarios" ni "Base de datos clientes"', 'err'); return; }
  let txt = [];
  // --- pedidos
  if (hPed) {
    const filas = XLSX.utils.sheet_to_json(hPed, { header: 1, raw: true, defval: '' });
    const ix = filas.findIndex(r => r.some(c => normalizar(c) === 'codigo')); const enc = (filas[ix] || []).map(normalizar);
    const col = n => enc.findIndex(c => c.startsWith(n));
    const cC = col('codigo'), cCli = col('cliente'), cTel = col('telefono'), cRO = col('nro pedido'), cF = col('fecha'), cV = col('vendedor');
    const cCant = enc.findIndex((c, i) => i !== cC && i !== cCli && i !== cTel && i !== cRO && i !== cF && i !== cV && (c === '' || c.startsWith('cant'))) >= 0 ? enc.findIndex((c, i) => i !== cC && (c === '' || c.startsWith('cant'))) : 0;
    const fechaISO = v => { if (v === '' || v === null || v === undefined) return ''; if (typeof v === 'number') { const d = XLSX.SSF.parse_date_code(v); return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : ''; } const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); return m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };
    const vistos = {}, docs = [], sinRO = [];
    filas.slice(ix + 1).forEach((r, i) => {
      const cod = limpiarCodigo(r[cC]);
      const ro = String(r[cRO] || '').trim().toUpperCase().replace(/\s+/g, '');
      if (!cod && !(ro && String(r[cCli] || '').trim())) return;   // sin código: solo si es un pedido entero (ej. "PIZZOLON 117802" con su RO)
      if (!ro) { sinRO.push(i); return; }
      const k = ro + '_' + cod + '_' + normalizar(r[cCli]).slice(0, 20); vistos[k] = (vistos[k] || 0) + 1;
      const f = fechaISO(r[cF]);
      docs.push({ id: ('g' + k + '_' + vistos[k]).replace(/[^\w]/g, '_'), ro, tipo: /\bM\.?\s?P\b|MAQ.*PARADA/i.test(String(r[cCli])) ? '1' : '5', cant: cod ? Math.round(Number(r[cCant])) || 1 : 0, cod, desc: '', cliente: String(r[cCli] || '').trim().toUpperCase(),
        tel: String(r[cTel] || '').trim(), vend: String(r[cV] || '').trim().toUpperCase(), fecha: f, cerrado: f, modelo: '', chasis: '', obs: cod ? 'Importado de ' + nombre : 'Pedido entero (sin detalle de códigos) · importado de ' + nombre, creado: 0 });
    });
    // fechas vacías: la del renglón anterior del mismo pedido
    const ultF = {}; docs.forEach(d => { if (d.fecha) ultF[d.ro] = d.fecha; else d.fecha = d.cerrado = ultF[d.ro] || ''; });
    const maxRO = docs.reduce((a, d) => pdNum(d.ro) > pdNum(a) ? d.ro : a, '');
    const nUlt = docs.filter(d => d.ro === maxRO).length;
    let abrirUlt = false;
    if (maxRO && !confirm(`El último pedido del Excel es el ${maxRO} (${nUlt} renglones).\n\n¿Ya está cargado en el portal de Iveco?\n\nAceptar = sí, ya se mandó (queda como cerrado).\nCancelar = no, es el que se está armando (pasa al pedido en armado).`)) abrirUlt = true;
    if (abrirUlt) docs.forEach(d => { if (d.ro === maxRO) { d.ro = ''; d.tipo = ''; d.cerrado = ''; d.creado = Date.now(); } });
    if (docs.length) {
      const r = await remoto({ tipo: 'guardarDocs', tabla: 'pediv', fusionar: true, docs, reg: { tipo: 'Pedido diario', detalle: `Importados ${docs.length} renglones de ${nombre}` } }, `Subiendo ${docs.length} renglones de pedidos…`, 180000);
      if (!r) return;
      const m = new Map(S.pediv.map(d => [d.id, d])); docs.forEach(d => m.set(d.id, Object.assign({}, m.get(d.id) || {}, d))); S.pediv = [...m.values()]; guardar('pediv');
      txt.push(`${docs.length} renglones de pedidos${abrirUlt ? ` (${maxRO} quedó en armado)` : ''}${sinRO.length ? ` · ${sinRO.length} sin N° de pedido no se cargaron` : ''}`);
    }
  }
  // --- base de clientes
  if (hCli) {
    const filas = XLSX.utils.sheet_to_json(hCli, { header: 1, raw: false, defval: '' });
    const ix = filas.findIndex(r => r.some(c => normalizar(c) === 'cliente'));
    const datos = filas.slice(ix + 1).filter(r => String(r[1] || '').trim()).map(r => [r[0], r[1], r[2], r[3], r[4], r[5]].map(x => String(x || '').trim()));
    const r = await remoto({ tipo: 'subirDatos', tipoDatos: 'clibase', archivo: nombre, contenido: JSON.stringify(datos) }, `Subiendo ${datos.length} clientes…`, 180000);
    if (!r) return;
    S.cliBase = datos; S.metas.clibase = r.resultado && r.resultado.meta ? r.resultado.meta.version : S.metas.clibase; guardar('cliBase', 'metas');
    txt.push(`${fmt(datos.length, 0)} clientes en la base`);
    // completar CUIT y localidad de los clientes de la app (nombre exacto, solo campos vacíos)
    const base = new Map(); datos.forEach(d => { const k = normalizar(d[1]); if (!base.has(k)) base.set(k, d); else base.set(k, null); });   // null = nombre repetido en la base: no se toca
    const cambios = [];
    S.clientes.forEach(c => { const d = base.get(normalizar(c.nombre)); if (!d) return; const n = Object.assign({}, c); let ok = false;
      if (!c.cuit && d[2]) { n.cuit = d[2]; ok = true; } if (!c.localidad && d[3]) { n.localidad = d[3]; ok = true; } if (ok) cambios.push(n); });
    if (cambios.length && confirm(`${cambios.length} clientes de la app tienen el mismo nombre en la base y les falta CUIT o localidad.\n\n¿Completarlos? (Solo se llenan los campos vacíos.)`)) {
      const r2 = await remoto({ tipo: 'guardarDocs', tabla: 'clientes', fusionar: true, docs: cambios.map(clienteADoc), reg: { tipo: 'Clientes', detalle: `CUIT/localidad completados desde la base de clientes: ${cambios.length}` } }, 'Actualizando clientes…', 90000);
      if (r2) { cambios.forEach(n => { const k = S.clientes.findIndex(x => x.id === n.id); if (k !== -1) S.clientes[k] = n; }); guardar('clientes'); txt.push(`${cambios.length} clientes de la app completados`); }
    }
  }
  pintar(); aviso('Listo: ' + txt.join(' · '), 'ok');
}
