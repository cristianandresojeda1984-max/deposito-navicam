// ============ Datos y ajustes ============
VISTAS.datos = function () {
  const a = S.ajustes;
  main(`<div class="cab"><div><h1>Datos y ajustes</h1><p>Importar los Excel de siempre, exportar, respaldos y datos de la empresa para el presupuesto.</p></div></div>
  <div class="grid g2">
    <div class="panel"><h3>Importar</h3>
      ${filaImport('Stock del depósito (Excel “Inventario a una fecha” del sistema)', 'stock', 'impStock')}
      ${filaImport('Lista de precios Iveco', 'precios', 'impPrecios')}
      ${filaImport('Sobre stock (cajones)', 'sobre', 'impSobre')}
      ${filaImport('Reposicionados (Lista de PNs reposicionados)', 'repos', 'impRepos')}
      ${filaImport('Clientes (mismo formato que “Exportar clientes”)', 'clientesXls', 'impClientes')}
      ${filaImport('Gestiones (hojas “Pedidos diarios” y “Base de datos clientes”)', 'gestiones', 'impGestiones')}
      <div class="muted" style="font-size:12px;margin-top:8px">Todo se guarda en la planilla de Google y lo ven todos los dispositivos. Las columnas se buscan por el nombre del encabezado. En el sobre stock, si un artículo ya estaba en el mismo cajón, gana el Excel y te avisa. La lista de precios también trae las equivalencias NEXPRO (hoja NEXPRO).</div></div>
    <div class="panel"><h3>Exportar</h3>
      <div class="fila"><button class="btn" onclick="exportarStock()">Stock</button><button class="btn" onclick="exportarSobre()">Sobre stock + registro</button>
      <button class="btn" onclick="exportarHistorial()">Historial y anotaciones</button><button class="btn" onclick="exportarClientes()">Clientes</button><button class="btn" onclick="exportarMetricas()">Presupuestos</button></div>
      <div class="sep"></div><h3>Planilla de Google</h3>
      <div class="muted" style="font-size:12px;margin-bottom:8px">Todos los datos están en la planilla “Navicam App Datos” del Drive del trabajo. Se puede abrir y editar a mano: los dispositivos toman los cambios solos.</div>
      <div class="fila">${planillaUrl ? `<a class="btn azul" href="${esc(planillaUrl)}" target="_blank">Abrir la planilla</a>` : ''}<button class="btn" onclick="sincronizar(true).then(()=>aviso('Datos actualizados','ok'))">↻ Volver a bajar todo</button>
      <button class="btn" onclick="borrarCopiaLocal()">Borrar la copia de este dispositivo</button></div></div>
    <div class="panel"><h3>Instalar la app</h3>${bloqueInstalar()}</div>
    <div class="panel"><h3>Datos que salen en el presupuesto del cliente</h3>
      <div class="campo"><span class="lbl">Nombre de la empresa</span><input class="in" id="aEmp" value="${esc(a.empresa)}"></div>
      <div class="campo" style="margin-top:8px"><span class="lbl">Dirección, teléfono, e-mail</span><input class="in" id="aDat" value="${esc(a.datosEmpresa)}"></div>
      <div class="campo" style="margin-top:8px"><span class="lbl">Pie del presupuesto (condiciones, forma de pago)</span><textarea class="in" id="aPie" rows="3">${esc(a.pie)}</textarea></div>
      <div class="campo" style="margin-top:8px;max-width:200px"><span class="lbl">Validez por defecto (días)</span><input class="in" id="aVal" type="number" min="1" value="${a.validez}"></div>
      <button class="btn pri" style="margin-top:10px" onclick="guardarAjustes()">Guardar</button></div>
    <div class="panel"><h3>Motivos de no venta</h3>
      ${S.motivos.map((m, i) => `<div class="fila" style="padding:3px 0"><input class="in" value="${esc(m)}" style="max-width:260px" onchange="renombrarMotivo(${i},this.value)"><button class="btn chico rojo" onclick="borrarMotivo(${i})">✕</button></div>`).join('')}
      <div class="fila" style="margin-top:8px"><input class="in" id="motNuevo" placeholder="Nuevo motivo" style="max-width:260px" onkeydown="if(event.key==='Enter')agregarMotivoAjustes()"><button class="btn" onclick="agregarMotivoAjustes()">Agregar</button></div></div>
    <div class="panel"><div class="fila" style="justify-content:space-between"><h3 style="margin:0">Reemplazos de códigos</h3><button class="btn chico ${editReempAj ? 'pri' : ''}" onclick="editReempAj=!editReempAj;pintar()">${editReempAj ? 'Listo' : '✎ Editar'}</button></div>
      <div class="muted" style="font-size:12px;margin-bottom:8px">Cuando alguien cotiza el código de la izquierda, el cotizador ofrece los de la derecha (puede haber varios; si uno de ellos también fue reemplazado, se sigue la cadena hasta el último). Se agregan solos al poner un reemplazo en un presupuesto.</div>
      <div style="max-height:260px;overflow:auto">${Object.keys(S.reemplazos).sort((x, y) => (x === ultimoReemp ? -1 : y === ultimoReemp ? 1 : x.localeCompare(y))).map(v => `<div style="display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;padding:6px 8px;margin-bottom:4px;border-radius:8px;${v === ultimoReemp ? 'background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.4)' : 'border:1px solid var(--line)'}">
        <div><span class="num">${esc(v)}</span> →${v === ultimoReemp ? ' <span class="tag t-green">último cargado</span>' : ''}
          ${reemplazosDe(v).map(n => { const fin = reemplazosFinales(n); return `<div class="fila" style="gap:6px;margin-top:2px"><span class="num" style="color:var(--amber)">${esc(n)}</span><span class="muted" style="font-size:12px">${esc(infoArticulo(n).desc || '')}${fin.length ? ' → ahora ' + esc(fin.map(f => f.cod).join(', ')) : ''}</span>
            ${editReempAj ? `<button class="btn chico rojo" data-v="${esc(v)}" data-n="${esc(n)}" title="Sacar este reemplazo" onclick="borrarReemplazo(this.dataset.v,this.dataset.n)">Sacar</button>` : ''}</div>`; }).join('')}</div>
        <span></span></div>`).join('') || '<span class="muted">Todavía no hay reemplazos.</span>'}</div>
      <div class="fila" style="margin-top:8px"><input class="in" id="rViejo" placeholder="Código que piden" style="max-width:160px" onkeydown="if(event.key==='Enter')document.getElementById('rNuevo').focus()"> → <input class="in" id="rNuevo" placeholder="Código nuevo" style="max-width:160px" onkeydown="if(event.key==='Enter')agregarReemplazoAjustes()"><button class="btn" onclick="agregarReemplazoAjustes()">Agregar</button></div></div>
    <div class="panel"><h3>Equivalencias NEXPRO</h3><div class="muted">${Object.keys(S.equivNx).length ? `${fmt(Object.keys(S.equivNx).length, 0)} códigos Iveco con equivalente NEXPRO. Se editan en la ficha de la Lista de precios (“Equivalente NEXPRO”) y quedan en la hoja “Equivalencias NEXPRO” de la planilla. Cargar una lista de precios nueva no las cambia.` : `${fmt(Object.keys(S.nexpro).length, 0)} códigos Iveco con equivalente NEXPRO, tomados de la hoja NEXPRO de la lista de precios.`}</div></div>
  </div>
  <div class="panel" style="margin-top:14px"><div class="fila" style="justify-content:space-between"><h3 style="margin:0">Registro de cambios</h3><button class="btn" onclick="ir('historial')">Ver el historial completo</button></div></div>`);
};
// Qué hay cargado hoy en la planilla (y de qué archivo vino, si se sabe)
function resumenDatos(clave) {
  const ult = S.archivos[clave] ? ' · último: ' + S.archivos[clave] : '';
  if (clave === 'stock') return fmt(S.stock.length, 0) + ' artículos' + ult;
  if (clave === 'precios') return fmt(Object.keys(S.precios).length, 0) + ' códigos' + ult;
  if (clave === 'sobre') {
    const r = S.registro.find(x => x.tipo === 'IMPORTACION');
    return `${fmt(S.sobre.length, 0)} artículos en ${S.cajones.length} cajones` + (r ? ' · última importación: ' + (r.resultado && r.resultado.archivo ? r.resultado.archivo + ' · ' : '') + r.fecha : '');
  }
  if (clave === 'gestiones') return fmt(S.pediv.filter(l => l.ro).length, 0) + ' renglones de pedidos · ' + fmt((S.cliBase || []).length, 0) + ' clientes en la base';
  if (clave === 'repos') return fmt(Object.keys(S.reposicionado).length, 0) + ' códigos' + ult;
  if (clave === 'clientesXls') return S.clientes.length + ' clientes cargados' + ult;
  return ult ? ult.slice(3) : 'Sin datos todavía';
}
function filaImport(txt, clave, fn) {
  return `<div class="fila" data-soltar title="Podés arrastrar el Excel y soltarlo acá" style="justify-content:space-between;padding:7px 0;border-bottom:1px solid #1c2740"><div><div>${txt}</div><div class="muted" style="font-size:12px">${esc(resumenDatos(clave))}</div></div>
    <span class="fila" style="gap:8px"><span class="muted soltar-ayuda" style="font-size:12px">o arrastralo acá</span><label class="btn">Elegir Excel<input type="file" accept=".xlsx,.xls,.xlsm" style="display:none" onchange="${fn}(event)"></label></span></div>`;
}
async function guardarAjustes() {
  const a = { empresa: document.getElementById('aEmp').value.trim(), datosEmpresa: document.getElementById('aDat').value.trim(),
    pie: document.getElementById('aPie').value, validez: Math.max(1, parseInt(document.getElementById('aVal').value) || 7) };
  const r = await remoto({ tipo: 'guardarDocs', tabla: 'ajustes', docs: Object.keys(a).map(k => ({ id: k, valor: String(a[k]) })), reg: { tipo: 'Ajustes', detalle: 'Datos de la empresa y del presupuesto' } }, 'Guardando…');
  if (!r) return;
  Object.assign(S.ajustes, a); guardar('ajustes'); aviso('Ajustes guardados', 'ok');
}
function docsMotivos(l) { return l.map((m, i) => ({ id: m, orden: i + 1 })); }
async function guardarMotivos(nuevos, detalle) {
  const r = await remoto({ tipo: 'guardarDocs', tabla: 'motivos', reemplazarTodo: true, docs: docsMotivos(nuevos), reg: { tipo: 'Motivo', detalle } }, 'Guardando…');
  if (!r) { pintar(); return false; }
  S.motivos = nuevos; guardar('motivos'); pintar(); return true;
}
function renombrarMotivo(i, v) { v = v.trim(); if (!v || v === S.motivos[i]) return; const l = S.motivos.slice(); const ant = l[i]; l[i] = v; guardarMotivos(l, `${ant} → ${v}`); }
function borrarMotivo(i) { if (!confirm('¿Quitar “' + S.motivos[i] + '” de la lista? Los presupuestos que ya lo usan lo conservan.')) return; const l = S.motivos.slice(); const m = l.splice(i, 1)[0]; guardarMotivos(l, 'Quitado: ' + m); }
function agregarMotivoAjustes() { const v = document.getElementById('motNuevo').value.trim(); if (!v || S.motivos.some(m => normalizar(m) === normalizar(v))) return; guardarMotivos(S.motivos.concat([v]), 'Nuevo: ' + v); }
let editReempAj = false;
async function borrarReemplazo(v, n) {
  if (!confirm(`¿Seguro que querés sacar el reemplazo ${v} → ${n}?\n\nDeja de ofrecerse en el cotizador para todos.`)) return;
  if (await sacarReemplazo(v, n)) pintar();
}
let ultimoReemp = null;
async function agregarReemplazoAjustes() {
  const v = limpiarCodigo(document.getElementById('rViejo').value), n = limpiarCodigo(document.getElementById('rNuevo').value);
  if (v.length < 2 || n.length < 2) { aviso('Poné los dos códigos: el que piden y el nuevo', 'err'); return; }
  if (v === n) { aviso('Los dos códigos son iguales', 'err'); return; }
  if (reemplazosDe(v).includes(n)) { ultimoReemp = v; pintar(); aviso(`Ese reemplazo ya estaba cargado: ${v} → ${n} (lo marqué en verde)`, 'ok'); return; }
  if (reemplazosDe(v).length && !confirm(`${v} ya tiene reemplazo: ${reemplazosDe(v).join(', ')}. ¿Agregar ${n} como otro reemplazo más?`)) return;
  if (!await sumarReemplazo(v, n)) return;
  ultimoReemp = v; pintar();
  aviso(`Reemplazo guardado: ${v} → ${n}`, 'ok');
}

// --- lectura de Excel
function buscarEncabezado(rows, campos, obligatorio) {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const celdas = Array.from(rows[i] || [], normalizar); const col = {};
    for (const [n, alt] of Object.entries(campos)) { const idx = celdas.findIndex(c => alt.includes(c)); if (idx !== -1) col[n] = idx; }
    if (col[obligatorio] !== undefined && Object.keys(col).length >= 2) return { fila: i, col };
  }
  return null;
}
function leerExcel(ev, fn) {
  const f = ev.target.files[0]; if (!f) return; ev.target.value = '';
  aviso('Leyendo ' + f.name + '…');
  const rd = new FileReader();
  rd.onload = async e => { try { await fn(XLSX.read(new Uint8Array(e.target.result), { type: 'array' }), f.name, e.target.result); } catch (err) { aviso('Error al leer ' + f.name + ': ' + err.message, 'err'); } };
  rd.readAsArrayBuffer(f);
}
const filas = (wb, n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
// Hoja NEXPRO de la lista: PN genuino → equivalentes NEXPRO (código, descripción, precio USD, D, aplicación)
function leerNexpro(wb) {
  for (const h of wb.SheetNames) {
    const r = filas(wb, h);
    for (let i = 0; i < Math.min(r.length, 20); i++) {
      const cel = Array.from(r[i] || [], normalizar);
      const g = cel.indexOf('pn genuino'), n = cel.indexOf('pn nexpro');
      if (g < 0 || n < 0) continue;
      const pr = cel.findIndex(c => c.startsWith('precio de lista') && c.includes('nexpro'));
      const d = cel.lastIndexOf('codigo de descuento asociado');
      const det = cel.indexOf('detalle nexpro'), dsc = cel.indexOf('descripcion nexpro'), ap = cel.indexOf('aplicacion');
      const o = {};
      for (let k = i + 1; k < r.length; k++) {
        const gc = limpiarCodigo(r[k][g]), nc = limpiarCodigo(r[k][n]);
        if (gc.length < 2 || nc.length < 2) continue;
        let usd = pr >= 0 ? parseFloat(r[k][pr]) || 0 : 0, D = d > n ? String(r[k][d]).trim() || '-' : '-';
        [usd, D] = nexproPrecioYD(usd, D);
        (o[gc] = o[gc] || []).push([nc, String((det >= 0 && r[k][det]) || (dsc >= 0 && r[k][dsc]) || '').trim(), usd, D, ap >= 0 ? String(r[k][ap]).trim() : '']);
      }
      return o;
    }
  }
  return null;
}
// Ubicación del sistema nuevo → formato de siempre: "A151 . ." → "A-15-1", "FILT . ." → "FILT", "OFIC. . ." → "OFIC".
// Devuelve [ubicación, true si quedó dudosa].
function convertirUbic(v) {
  let u = String(v === null || v === undefined ? '' : v).replace(/(\s*\.)+\s*$/, '').replace(/\.$/, '').trim().toUpperCase();
  if (!u) return ['', false];
  const partes = u.split(/\s+/).filter(Boolean);
  if (partes.length > 1) { const r = partes.map(convertirUbic); return [r.map(x => x[0]).join(' / '), r.some(x => x[1])]; }
  let m;
  if ((m = u.match(/^([A-Z])(\d{2})(\d)$/))) return [`${m[1]}-${m[2]}-${m[3]}`, false];          // A151 → A-15-1
  if ((m = u.match(/^([A-Z])(\d{3})(\d)$/))) return [`${m[1]}-${m[2]}-${m[3]}`, false];          // H1051 → H-105-1
  if (/^[A-Z]-\d{3}-\d$/.test(u)) return [u, false];
  if (/^[A-Z]-\d{1,2}-\d$/.test(u)) return [u, false];                                           // ya viene bien
  if (/^[A-Z]{2}\d{2,3}$/.test(u) || /^[A-Z]{1,2}-\d{1,2}$/.test(u) || /^[A-Z]{3,}\d?$/.test(u)) return [u, false];  // CB055, X-11, FILT, PISO2
  return [u.replace(/-$/, ''), true];                                                               // cortadas o raras: se revisan a mano
}
const esAlternativo = c => /\dA$/.test(c);   // termina en A: repuesto alternativo, no es código Iveco
// Precio de lista Iveco (o NEXPRO) del código, en USD; 0 si no está
let _nxCod = null, _nxVer = null;
function precioListaIveco(cod) {
  if (esAlternativo(cod)) return 0;
  const p = S.precios[cod]; if (p && Number(p[0])) return Number(p[0]);
  if (_nxVer !== S.nexpro) { arreglarNexpro(); _nxCod = new Map(); Object.values(S.nexpro || {}).forEach(l => (l || []).forEach(x => { if (Number(x[2])) _nxCod.set(limpiarCodigo(x[0]), x); })); _nxVer = S.nexpro; }
  const x = _nxCod.get(cod); return x ? Number(x[2]) : 0;
}
function nexproDeCodigo(cod) { precioListaIveco('0'); return _nxCod ? _nxCod.get(cod) : null; }
// Stock: Excel "Inventario a una fecha" del sistema de gestión. Suma los códigos repetidos, convierte las ubicaciones
// y guarda el precio del sistema en USD (al dólar de hoy) para lo que no tiene precio de lista Iveco.
function impStock(ev) {
  leerExcel(ev, async (wb, nombre) => {
    const campos = { codigo: ['codigo repuesto'], descripcion: ['descripcion repuesto'], stock: ['stock'], ubicacion: ['ubicacion'], precio: ['precio de lista ($)'], deposito: ['deposito'] };
    const por = new Map(); let renglones = 0, ignorados = 0;
    // El Excel puede traer todas las sucursales: se carga solo el depósito de acá (Rosario)
    const deps = new Map();
    wb.SheetNames.forEach(h => { const r = filas(wb, h); const e = buscarEncabezado(r, campos, 'codigo'); if (!e || e.col.deposito === undefined) return;
      for (let i = e.fila + 1; i < r.length; i++) { const d = String(r[i][e.col.deposito] ?? '').trim(); if (d && limpiarCodigo(r[i][e.col.codigo]).length >= 2) deps.set(d, (deps.get(d) || 0) + 1); } });
    let elegido = '', santoTome = '';
    if (deps.size > 1) {
      const lista = [...deps.entries()].sort((a, b) => b[1] - a[1]);
      elegido = (lista.find(([d]) => /rosario/i.test(d)) || lista[0])[0];
      santoTome = (lista.find(([d]) => d !== elegido && /santo\s*tom|sto\.?\s*tom|santa\s*fe/i.test(d)) || [''])[0];
      if (!confirm(`El Excel trae ${deps.size} depósitos:\n\n${lista.map(([d, n]) => (d === elegido ? '✔ ' : d === santoTome ? '➕ ' : '✘ ') + d + ' (' + fmt(n, 0) + ' renglones)').join('\n')}\n\nSe carga “${elegido}”${santoTome ? ` y de “${santoTome}” solo el stock (se ve como “Stock Santo Tomé”)` : ''}; los demás se ignoran. ¿Seguir?`)) return;
    }
    const sto = new Map();   // stock de Santo Tomé por código
    wb.SheetNames.forEach(h => { const r = filas(wb, h); const e = buscarEncabezado(r, campos, 'codigo'); if (!e || e.col.stock === undefined) return; const c = e.col;
      for (let i = e.fila + 1; i < r.length; i++) {
        const cod = limpiarCodigo(r[i][c.codigo]); if (cod.length < 2) continue;   // salta el renglón TOTAL
        const dep = c.deposito !== undefined ? String(r[i][c.deposito] ?? '').trim() : '';
        if (santoTome && dep === santoTome) { sto.set(cod, (sto.get(cod) || 0) + (parseFloat(String(r[i][c.stock]).replace(',', '.')) || 0));
          if (!por.has(cod)) por.set(cod, { cod, desc: c.descripcion !== undefined ? String(r[i][c.descripcion]).trim() : '', stock: 0, ubics: [], dudosas: [], precio: 0, veces: 0, soloST: true });
          continue; }
        if (elegido && c.deposito !== undefined && dep !== elegido) { ignorados++; continue; }
        renglones++;
        const cant = parseFloat(String(r[i][c.stock]).replace(',', '.')) || 0;
        const [ub, dudosa] = c.ubicacion !== undefined ? convertirUbic(r[i][c.ubicacion]) : ['', false];
        const pr = c.precio !== undefined ? parseFloat(r[i][c.precio]) || 0 : 0;
        const desc = c.descripcion !== undefined ? String(r[i][c.descripcion]).trim() : '';
        const a = por.get(cod) || { cod, desc, stock: 0, ubics: [], dudosas: [], precio: 0, veces: 0 }; a.soloST = false;
        a.stock += cant; a.veces++; if (!a.desc) a.desc = desc; if (pr > a.precio) a.precio = pr;
        if (ub && !a.ubics.includes(ub)) { a.ubics.push(ub); if (dudosa) a.dudosas.push([ub, String(r[i][c.ubicacion]).trim()]); }
        por.set(cod, a);
      } });
    if (!por.size) { aviso('No reconocí el Excel: tiene que ser el “Inventario a una fecha” del sistema (columnas “Código repuesto”, “Stock”, “Ubicación”, “Precio de lista ($)”).', 'err'); return; }
    if (!(S.dolar > 0)) { aviso('Falta el valor del dólar en la app', 'err'); return; }
    const dolar = S.dolar; let conPrecioSist = 0, sinPrecio = 0, repetidos = 0; const dudosas = [];
    const out = [...por.values()].map(a => {
      if (a.veces > 1) repetidos++;
      // una ubicación cortada ("O-61") que es el comienzo de otra completa del mismo código ("O-61-3") se descarta
      a.ubics = a.ubics.filter(u => !a.ubics.some(o => o !== u && o.startsWith(u + '-')));
      a.dudosas.filter(d => a.ubics.includes(d[0])).forEach(d => dudosas.push(`${a.cod}: “${d[1]}” → ${a.ubics.join(' / ')}`));
      let usdSist = '';
      if (!precioListaIveco(a.cod)) { if (a.precio > 0) { usdSist = Math.round(a.precio / dolar * 10000) / 10000; conPrecioSist++; } else sinPrecio++; }
      return [a.cod, a.desc, String(Math.round(a.stock * 100) / 100), a.ubics.join(' / ') || '-', usdSist, santoTome ? String(Math.round((sto.get(a.cod) || 0) * 100) / 100) : ''];
    });
    const r = await remoto({ tipo: 'subirDatos', tipoDatos: 'stock', archivo: nombre, contenido: JSON.stringify(out) }, `Subiendo stock (${fmt(out.length, 0)} artículos)…`, 120000);
    if (!r) return;
    const res = r.resultado || {};
    const cons = res.conservadas || {}; out.forEach(x => { if (cons[x[0]]) x[3] = cons[x[0]]; });
    ocAntesDeStock(out); pdAntesDeStock(out); S.stock = out; S.ubicCambios = {}; if (res.meta) { S.metas.stock = res.meta.version; S.archivos.stock = nombre + ' · ' + (res.meta.fecha || ''); }
    guardar('stock', 'ubicCambios', 'metas', 'archivos'); indexarStock();
    abrirModal(`<h3 style="margin-top:0">Stock cargado y compartido</h3>
      <p>${fmt(out.length, 0)} artículos (${fmt(renglones, 0)} renglones) de ${esc(nombre)}.</p>
      ${elegido ? `<p>Depósito <b>${esc(elegido)}</b>${santoTome ? ` y el stock de <b>${esc(santoTome)}</b> (${fmt(sto.size, 0)} códigos, se ve como “Stock Santo Tomé”)` : ''}. Se ignoraron ${fmt(ignorados, 0)} renglones de otras sucursales.</p>` : ''}
      <ul><li>${fmt(repetidos, 0)} códigos venían repetidos: se sumó el stock.</li>
        <li>${fmt(conPrecioSist, 0)} artículos sin precio de lista Iveco toman el <b>precio del sistema</b>, pasado a dólares a $ ${fmt(dolar, 2)}.</li>
        ${sinPrecio ? `<li>${fmt(sinPrecio, 0)} artículos no tienen precio ni en la lista ni en el Excel.</li>` : ''}
        ${Object.keys(cons).length ? `<li>${Object.keys(cons).length} artículos sin ubicación en el sistema conservan la que se cargó en la app.</li>` : ''}</ul>
      ${dudosas.length ? `<p><b>${dudosas.length} ubicaciones</b> no las pude pasar al formato de siempre; quedaron así (revisalas):</p><div class="muted" style="max-height:200px;overflow:auto;font-size:12px">${dudosas.map(esc).join('<br>')}</div>` : ''}
      ${res.totalConflictos ? `<p><b>${res.totalConflictos} ubicaciones</b> cambiadas desde la última importación (en la app o en la planilla) se reemplazaron por las del Excel:</p><div class="muted" style="max-height:200px;overflow:auto;font-size:12px">${(res.conflictosUbicacion || []).map(x => `${esc(x.codigo)}: ${esc(x.app)} → Excel ${esc(x.excel)}`).join('<br>')}</div>` : ''}
      <button class="btn pri" onclick="cerrarModal()">Listo</button>`);
    pintar();
  });
}
function bytesABase64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function subirListaOriginal(buf, nombre) {
  if (!buf) return false;
  try {
    aviso('Subiendo el Excel original para los clientes…');
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'subirListaIveco', nombre, b64: bytesABase64(buf) }) }, 180000);
    const d = await r.json(); return !!d.ok;
  } catch (e) { return false; }
}
function impPrecios(ev) {
  leerExcel(ev, async (wb, nombre, bytes) => {
    const campos = { codigo: ['catalogo'], precio: ['s/iva'], descuento: ['d'], desc: ['denominacion'] };
    const out = {}; const hojas = [];
    wb.SheetNames.forEach(h => { const r = filas(wb, h); const e = buscarEncabezado(r, campos, 'codigo'); if (!e || e.col.precio === undefined) return; hojas.push(h); const c = e.col;
      for (let i = e.fila + 1; i < r.length; i++) { const cod = limpiarCodigo(r[i][c.codigo]); if (cod.length < 2) continue;
        out[cod] = [parseFloat(r[i][c.precio]) || 0, c.desc !== undefined ? String(r[i][c.desc]).trim() : '', c.descuento !== undefined ? (String(r[i][c.descuento]).trim() || '-') : '-']; } });
    if (!hojas.length) { aviso('No encontré la hoja de precios (encabezados “Catálogo” y “s/IVA”).', 'err'); return; }
    const n = Object.keys(out).length;
    const r = await remoto({ tipo: 'subirDatos', tipoDatos: 'precios', archivo: nombre, contenido: JSON.stringify(out) }, `Subiendo lista de precios (${fmt(n, 0)} códigos)…`, 180000);
    if (!r) return;
    S.precios = out; if (r.resultado && r.resultado.meta) { S.metas.precios = r.resultado.meta.version; S.archivos.precios = nombre + ' · ' + (r.resultado.meta.fecha || ''); }
    guardar('precios', 'metas', 'archivos');
    const nx = leerNexpro(wb); let txtNx = '\nNo encontré la hoja NEXPRO: se mantienen las equivalencias anteriores.';
    if (nx) {
      const filasNx = []; Object.keys(nx).forEach(g => nx[g].forEach(x => filasNx.push([g, x[0], x[1], x[2], x[3], x[4]])));
      const r2 = await remoto({ tipo: 'subirDatos', tipoDatos: 'nexpro', archivo: nombre, contenido: JSON.stringify(filasNx) }, 'Subiendo equivalencias NEXPRO…', 60000);
      if (r2) { S.nexpro = nx; if (r2.resultado && r2.resultado.meta) S.metas.nexpro = r2.resultado.meta.version; guardar('nexpro', 'metas'); txtNx = `\nEquivalencias NEXPRO: ${fmt(Object.keys(nx).length, 0)} códigos.`; }
    }
    // el Excel original, tal cual, para que lo bajen los clientes desde su lista
    const okOrig = await subirListaOriginal(bytes, nombre);
    aviso(`Lista de precios cargada y compartida: ${fmt(n, 0)} códigos.` + txtNx + (okOrig ? '\nLos clientes ya pueden bajar el Excel original desde su lista.' : '\n⚠ No se pudo subir el Excel original para los clientes.') + `\nLos presupuestos ya guardados no cambian.`, okOrig ? 'ok' : 'err'); pintar();
  });
}
function impSobre(ev) {
  leerExcel(ev, async (wb, nombre) => {
    const campos = { codigo: ['codigo', 'articulo', 'cod'], cantidad: ['cant.', 'cant', 'cantidad', 'stock'], ubicacion: ['ubicacion', 'posicion'] };
    const items = [], omitidas = [];
    wb.SheetNames.forEach(h => {
      if (normalizar(h) === 'registro') return;
      const r = filas(wb, h); const e = buscarEncabezado(r, campos, 'codigo'); if (!e) { omitidas.push(h); return; }
      const c = e.col; const cajon = h.trim().toUpperCase();
      for (let i = e.fila + 1; i < r.length; i++) {
        const cod = limpiarCodigo(r[i][c.codigo]); if (cod.length < 2) continue;
        items.push({ CODIGO: cod, CANTIDAD: c.cantidad !== undefined ? (parseInt(r[i][c.cantidad]) || 0) : 0, UBICACION: c.ubicacion !== undefined ? (String(r[i][c.ubicacion]).trim() || '-') : '-', CAJON: cajon });
      }
    });
    if (!items.length) { aviso('No encontré un encabezado “Codigo” en ninguna hoja.', 'err'); return; }
    const r = await remoto({ tipo: 'importar', archivo: nombre, items }, 'Subiendo sobre stock…', 60000);
    if (!r) return;
    const res = r.resultado || {}; const cambios = (res.listaRepetidos || []).filter(x => x.cambio);
    S.archivos.sobre = nombre + ' · ' + ahoraTxt(); guardar('archivos');
    abrirModal(`<h3 style="margin-top:0">Sobre stock importado</h3><p>${esc(nombre)}</p><ul><li>${res.agregados} artículos nuevos</li>${(res.cajonesNuevos || []).length ? `<li>${res.cajonesNuevos.length} cajones nuevos</li>` : ''}
      <li>${res.repetidos || 0} repetidos (ya estaban en el mismo cajón): ${(res.repetidos || 0) - (res.actualizados || 0)} sin diferencias, <b>${res.actualizados || 0} con diferencias → se tomó el Excel</b></li></ul>
      ${cambios.length ? `<div style="max-height:240px;overflow:auto;font-size:12px" class="muted">${cambios.map(x => `${esc(x.codigo)} (${esc(x.cajon)}): cant ${x.cantAnterior}→${x.cantNueva}` + (x.ubiAnterior !== x.ubiNueva ? `, ubic ${esc(x.ubiAnterior)}→${esc(x.ubiNueva)}` : '')).join('<br>')}</div>` : ''}
      ${omitidas.length ? `<p class="muted">Hojas omitidas (sin “Codigo”): ${omitidas.map(esc).join(', ')}</p>` : ''}<button class="btn pri" onclick="cerrarModal()">Listo</button>`);
    pintar();
  });
}
function impRepos(ev) {
  leerExcel(ev, async (wb, nombre) => {
    const o = {}; const hojas = [];
    wb.SheetNames.forEach(h => {
      const r = filas(wb, h); const e = buscarEncabezado(r, { codigo: ['catalogo', 'codigo'], mes: ['mes del cambio'], pvp: ['pvp'], pvc: ['pvc'] }, 'codigo');
      if (!e) return; hojas.push(h);
      for (let i = e.fila + 1; i < r.length; i++) { const c = limpiarCodigo(r[i][e.col.codigo]); if (c.length >= 2) o[c] = e.col.mes !== undefined ? String(r[i][e.col.mes]).trim() : ''; }
    });
    if (!hojas.length) { aviso('No encontré el encabezado “Catálogo” en ese archivo.', 'err'); return; }
    const r = await remoto({ tipo: 'subirDatos', tipoDatos: 'repos', archivo: nombre, contenido: JSON.stringify(Object.keys(o).map(c => [c, o[c]])) }, 'Subiendo reposicionados…', 90000);
    if (!r) return;
    S.reposicionado = o; if (r.resultado && r.resultado.meta) { S.metas.repos = r.resultado.meta.version; S.archivos.repos = nombre + ' · ' + (r.resultado.meta.fecha || ''); }
    guardar('reposicionado', 'metas', 'archivos');
    aviso(`Reposicionados cargados y compartidos: ${fmt(Object.keys(o).length, 0)} códigos.`, 'ok'); pintar();
  });
}
function impClientes(ev) {
  leerExcel(ev, async (wb, nombre) => {
    const campos = { nombre: ['cliente', 'razon social', 'nombre'], categoria: ['categoria'], d5: ['d5'], d6: ['d6'], d7: ['d7'], d8: ['d8'], d9: ['d9'], cuit: ['cuit'], localidad: ['localidad'],
      contacto: ['contacto', 'persona de contacto'], cumple: ['cumpleanos'], whatsapp: ['whatsapp', 'telefono'], pago: ['forma de pago'], notas: ['notas', 'observaciones'] };
    const docs = [];
    wb.SheetNames.forEach(h => {
      const r = filas(wb, h); const e = buscarEncabezado(r, campos, 'nombre'); if (!e) return; const c = e.col;
      for (let i = e.fila + 1; i < r.length; i++) {
        const v = k => c[k] !== undefined ? String(r[i][c[k]]).trim() : '';
        const nom = v('nombre').toUpperCase(); if (!nom) continue;
        const ya = S.clientes.find(x => normalizar(x.nombre) === normalizar(nom));
        const dd = k => v(k).replace(/%/g, '').replace(/\s*\/\s*/g, '/').replace(/^-$/, '');
        let cumple = v('cumple'); const m = cumple.match(/^(\d{1,2})\/(\d{1,2})/); if (m) cumple = '--' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
        docs.push({ id: ya ? ya.id : 'c' + uid(), nombre: nom, categoria: categoriaDeTexto(v('categoria')), d5: dd('d5'), d6: dd('d6'), d7: dd('d7'), d8: dd('d8'), d9: dd('d9'),
          cuit: v('cuit'), localidad: v('localidad'), contacto: v('contacto'), cumple, whatsapp: v('whatsapp'), pago: v('pago'), notas: v('notas') });
      }
    });
    if (!docs.length) { aviso('No encontré la columna “Cliente”.', 'err'); return; }
    const nuevos = docs.filter(d => !cliente(d.id)).length;
    if (!confirm(`${docs.length} clientes en el archivo: ${nuevos} nuevos y ${docs.length - nuevos} que ya existen (se actualizan sus datos y descuentos). ¿Seguir?`)) return;
    const r = await remoto({ tipo: 'guardarDocs', tabla: 'clientes', docs, reg: { tipo: 'Importar clientes', detalle: `${nombre}: ${nuevos} nuevos, ${docs.length - nuevos} actualizados` } }, 'Subiendo clientes…', 90000);
    if (!r) return;
    docs.forEach(d => { const c = docACliente(d); const i = S.clientes.findIndex(x => x.id === c.id); if (i >= 0) S.clientes[i] = c; else S.clientes.push(c); });
    S.archivos.clientesXls = nombre + ' · ' + fechaAR(hoyISO()); guardar('clientes', 'archivos');
    aviso(`Clientes cargados: ${nuevos} nuevos, ${docs.length - nuevos} actualizados.`, 'ok'); pintar();
  });
}
// --- exportaciones del depósito
function exportarStock() {
  const f = [['Codigo', 'Descripcion', 'Ubicacion', 'Stock']];
  S.stock.forEach(r => { const n = parseFloat(r[2]); f.push([valorCelda(r[0]), r[1], S.ubicCambios[r[0]] || r[3], isNaN(n) ? r[2] : n]); });
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(f), 'Stock'); XLSX.writeFile(wb, 'Stock_deposito_' + hoyISO() + '.xlsx');
}
function exportarSobre() {
  const wb = XLSX.utils.book_new(); const usados = new Set();
  const nombreHoja = n => { let b = String(n).replace(/[\\\/\?\*\[\]:]/g, '-').slice(0, 31) || 'Hoja', x = b, i = 2; while (usados.has(x.toLowerCase())) { const s = ' (' + i++ + ')'; x = b.slice(0, 31 - s.length) + s; } usados.add(x.toLowerCase()); return x; };
  S.cajones.forEach(c => { const f = [[null, c], ['CANT.', 'CODIGO', 'UBICACIÓN']]; S.sobre.filter(x => x.cajon === c).forEach(x => f.push([x.cant, valorCelda(x.cod), x.ubic])); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(f), nombreHoja(c)); });
  const reg = [['Fecha', 'Tipo', 'Detalle', 'Nota']]; S.registro.filter(r => /sobre|caj/i.test(r.tipo)).forEach(r => reg.push([r.fecha, r.tipo, r.detalle, r.nota || '']));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(reg), nombreHoja('REGISTRO'));
  XLSX.writeFile(wb, 'Sobre_stock_' + hoyISO() + '.xlsx');
}
function exportarHistorial() {
  const wb = XLSX.utils.book_new();
  const h = [['Fecha', 'Tipo', 'Detalle', 'Nota']]; S.registro.forEach(r => h.push([r.fecha, r.tipo, r.detalle, r.nota || '']));
  const n = [['Código', 'Descripción', 'Anotación', 'Fecha']]; Object.keys(S.notas).forEach(c => n.push([valorCelda(c), infoArticulo(c).desc, S.notas[c].texto, S.notas[c].fecha]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(h), 'Historial'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(n), 'Anotaciones');
  XLSX.writeFile(wb, 'Historial_y_anotaciones_' + hoyISO() + '.xlsx');
}
async function borrarCopiaLocal() {
  if (!confirm('Se borra solo la copia guardada en este dispositivo (los datos de la planilla no se tocan) y se vuelve a bajar todo. ¿Seguir?')) return;
  await dbBorrarTodo(); location.reload();
}

// ============ Arranque ============
// Aviso discreto: numerito en el menú y un cartelito una sola vez por presupuesto que vence hoy
function pintarNumerito() {
  const n = S.presupuestos.filter(p => estadoPresu(p) === 'vencehoy').length;
  const b = document.querySelector('.nav[data-v=presupuestos]');
  let s = b.querySelector('.badge-nav');
  if (!n) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge-nav'; b.appendChild(s); }
  s.textContent = n; s.title = n + ' presupuesto' + (n > 1 ? 's vencen' : ' vence') + ' hoy';
}
// Sugerencias nuevas: el botón del menú se pone amarillo y titila (con el número)
function pintarAvisoSug() {
  const b = document.querySelector('.nav[data-v=sugerencias]'); if (!b) return;
  const n = (S.sugerencias || []).filter(x => (x.estado || 'nueva') === 'nueva').length;
  b.classList.toggle('nav-alerta', n > 0);
  let s = b.querySelector('.badge-nav');
  if (!n) { if (s) s.remove(); b.title = ''; return; }
  if (!s) { s = document.createElement('span'); s.className = 'badge-nav'; b.appendChild(s); }
  s.textContent = n; b.title = n + ' sugerencia' + (n > 1 ? 's nuevas' : ' nueva') + ' para revisar';
}
function avisarVencimientos() {
  pintarNumerito();
  const hoy = hoyISO(); let cambio = false;
  S.presupuestos.filter(p => estadoPresu(p) === 'vencehoy' && S.avisados[p.id] !== hoy).forEach(p => {
    aviso(`⏰ Hoy vence el presupuesto ${numPresu(p)} de ${p.clienteNombre}`); S.avisados[p.id] = hoy; cambio = true;
  });
  if (cambio) guardar('avisados');
}
(async function arrancar() {
  try {
    await abrirDB();
    const t = await dbLeerTodo();
    CLAVES.forEach(k => { if (t[k] !== undefined) S[k] = t[k]; });
    S.metas = S.metas || {};
    S.ajustes = { ...AJUSTES_BASE, ...S.ajustes };
    if (!S.motivos.length) S.motivos = MOTIVOS_BASE.slice();
    indexarStock(); indexarSobre(); pintarDolar();
    document.getElementById('carga').remove();
    estadoSync({ ok: null, msg: 'Conectando con Google…' });
    ir(MODO_LISTA ? 'lista' : 'inicio'); pintarUsuario(); carritoPendienteAlArrancar();
    await sincronizar();
    setInterval(() => sincronizar(), 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  } catch (e) {
    const c = document.getElementById('carga'); if (c) c.textContent = 'No se pudo iniciar: ' + e.message; else aviso('Error al iniciar: ' + e.message, 'err');
  }
})();
// Migración única: copia la hoja NEXPRO de la lista de precios a la tabla editable "Equivalencias NEXPRO"
async function migrarEquivNx() {
  if (Object.keys(S.equivNx).length) { aviso('Las equivalencias NEXPRO ya están migradas'); return null; }
  const hoy = fechaAR(hoyISO());
  const docs = Object.keys(S.nexpro).map(g => ({ id: g, nexpro: [...new Set((S.nexpro[g] || []).map(x => limpiarCodigo(x[0])).filter(c => c.length >= 2))].join(', '), fecha: hoy })).filter(d => d.nexpro);
  const r = await remoto({ tipo: 'guardarDocs', tabla: 'equivnx', reemplazarTodo: true, docs, reg: { tipo: 'Equivalencia NEXPRO', detalle: `Migración desde la lista de precios: ${docs.length} códigos Iveco` } }, 'Migrando equivalencias NEXPRO…', 90000);
  if (!r) return null;
  S.equivNx = {}; docs.forEach(d => { S.equivNx[d.id] = d.nexpro; }); guardar('equivNx');
  return docs.length;
}
