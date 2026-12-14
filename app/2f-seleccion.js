// ============ Selección tipo Excel en tablas ============
// Clic en una celda, arrastrar o Shift+clic = rango · Ctrl+clic = sumar · clic en el título = columna ·
// clic en el número de fila = fila · Ctrl+A = todo · Ctrl+C = copiar (se pega en Excel con filas y columnas).
// La tabla necesita: id, <tr data-fila> en las filas de datos, celdas con data-c="n" y (opcional) data-v con el valor a copiar
// y data-t="txt" en las que no se suman (códigos).
const SEL = {};   // id de tabla -> { rangos: [[r1,c1,r2,c2]], ancla: [r,c], arrastrando, alCambiar }

function selPrep(id, alCambiar) {
  const t = document.getElementById(id); if (!t) return;
  const s = SEL[id] || (SEL[id] = { rangos: [], ancla: null });
  s.alCambiar = alCambiar;
  if (!t.dataset.sel) {
    t.dataset.sel = '1';
    t.addEventListener('mousedown', e => selMouse(id, e));
    t.addEventListener('mouseover', e => { if (s.arrastrando) selArrastre(id, e); });
  }
  selPintar(id);
}
function selCelda(e) { const td = e.target.closest('td[data-c],th[data-c]'); if (!td) return null; const tr = td.closest('tr'); return { td, r: tr.dataset.fila === undefined ? -1 : +tr.dataset.fila, c: +td.dataset.c, th: td.tagName === 'TH' }; }
function selFilas(id) { const t = document.getElementById(id); return t ? t.querySelectorAll('tr[data-fila]').length : 0; }
function selCols(id) { const t = document.getElementById(id); return t ? t.querySelectorAll('th[data-c]').length : 0; }
function selMouse(id, e) {
  if (e.button !== 0) return;
  if (e.target.closest('a,button,input,select,.sel-orden')) return;   // links, botones y la flechita de ordenar siguen andando
  const x = selCelda(e); if (!x) return;
  const s = SEL[id], nf = selFilas(id), nc = selCols(id);
  let rango;
  if (x.th) rango = [0, x.c, nf - 1, x.c];                        // título = columna entera
  else if (x.c === -1) rango = [x.r, 0, x.r, nc - 1];             // número de fila = fila entera
  else rango = [x.r, x.c, x.r, x.c];
  if (e.shiftKey && s.ancla && !x.th && x.c !== -1) rango = [s.ancla[0], s.ancla[1], x.r, x.c];
  else s.ancla = x.th ? [0, x.c] : [x.r, Math.max(0, x.c)];
  if (e.ctrlKey || e.metaKey) s.rangos.push(rango);
  else if (e.shiftKey && s.rangos.length) s.rangos[s.rangos.length - 1] = rango;
  else s.rangos = [rango];
  s.arrastrando = !x.th && x.c !== -1; s.modoFila = x.c === -1;
  if (x.c === -1 && !x.th) { s.arrastrando = true; }
  e.preventDefault(); selPintar(id);
}
function selArrastre(id, e) {
  const x = selCelda(e); if (!x || x.th) return;
  const s = SEL[id], r = s.rangos[s.rangos.length - 1]; if (!r) return;
  if (s.modoFila) { r[2] = x.r; } else { r[2] = x.r; r[3] = Math.max(0, x.c); }
  selPintar(id);
}
document.addEventListener('mouseup', () => { Object.values(SEL).forEach(s => { s.arrastrando = false; }); });
function selTiene(s, r, c) { return s.rangos.some(([r1, c1, r2, c2]) => r >= Math.min(r1, r2) && r <= Math.max(r1, r2) && c >= Math.min(c1, c2) && c <= Math.max(c1, c2)); }
function selPintar(id) {
  const t = document.getElementById(id), s = SEL[id]; if (!t || !s) return;
  t.querySelectorAll('tr[data-fila]').forEach(tr => {
    const r = +tr.dataset.fila;
    tr.querySelectorAll('td[data-c]').forEach(td => { const c = +td.dataset.c; if (c >= 0) td.classList.toggle('sel', selTiene(s, r, c)); });
  });
  if (s.alCambiar) s.alCambiar(selInfo(id));
}
function selLimpiar(id) { if (SEL[id]) { SEL[id].rangos = []; selPintar(id); } }
function selValor(td) { return td.dataset.v !== undefined ? td.dataset.v : td.innerText.replace(/\s+/g, ' ').trim(); }
// devuelve { celdas, filas: [nro de fila], matriz: [[texto]] , suma, numeros }
function selInfo(id) {
  const t = document.getElementById(id), s = SEL[id];
  const out = { celdas: 0, filas: [], matriz: [], suma: 0, numeros: 0 };
  if (!t || !s || !s.rangos.length) return out;
  const cols = new Set();
  const trs = [...t.querySelectorAll('tr[data-fila]')];
  trs.forEach(tr => { const r = +tr.dataset.fila; tr.querySelectorAll('td[data-c]').forEach(td => { const c = +td.dataset.c; if (c >= 0 && selTiene(s, r, c)) cols.add(c); }); });
  const lc = [...cols].sort((a, b) => a - b);
  trs.forEach(tr => {
    const r = +tr.dataset.fila; const fila = []; let alguna = false;
    lc.forEach(c => {
      const td = tr.querySelector(`td[data-c="${c}"]`);
      if (td && selTiene(s, r, c)) {
        alguna = true; out.celdas++; const v = selValor(td); fila.push(v);
        const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.'));
        if (td.dataset.t !== 'txt' && v !== '' && /^-?[\d.,]+$/.test(String(v).trim()) && isFinite(n)) { out.suma += n; out.numeros++; }
      } else fila.push('');
    });
    if (alguna) { out.filas.push(r); out.matriz.push(fila); }
  });
  return out;
}
function selCopiar(id) {
  const i = selInfo(id); if (!i.celdas) return false;
  const txt = i.matriz.map(f => f.join('\t')).join('\r\n');
  (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(
    () => aviso(`Copiado: ${i.celdas} celda${i.celdas === 1 ? '' : 's'}`, 'ok'),
    () => { const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); aviso('Copiado', 'ok'); });
  return true;
}
// Ctrl+A / Ctrl+C / Esc sobre la tabla que tenga selección (si no estás escribiendo en un cuadro)
document.addEventListener('keydown', e => {
  const enCuadro = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  if (enCuadro) return;
  const ids = Object.keys(SEL).filter(k => document.getElementById(k)); if (!ids.length) return;
  const id = ids[ids.length - 1], s = SEL[id];
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); s.rangos = [[0, 0, selFilas(id) - 1, selCols(id) - 1]]; selPintar(id); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && s.rangos.length && !String(window.getSelection())) { e.preventDefault(); selCopiar(id); }
  else if (e.key === 'Escape' && s.rangos.length) selLimpiar(id);
});
