// ============ Sugerencias: cualquiera que use la app deja correcciones o ideas (quedan en la planilla) ============
const SECCIONES_SUG = [['inicio', 'Inicio'], ['deposito', 'Depósito'], ['pedido', 'Armar pedido'], ['sobre', 'Sobre stock'], ['articulos', 'Artículos propios'],
  ['lista', 'Lista de precios'], ['cotizador', 'Cotizador'], ['presupuestos', 'Presupuestos'], ['metricas', 'Métricas'], ['clientes', 'Clientes'],
  ['agenda', 'Agenda'], ['notas', 'Anotaciones'], ['historial', 'Historial'], ['datos', 'Datos y ajustes'], ['otra', 'Otra / general']];
const ESTADOS_SUG = { nueva: ['Nueva', 't-amber'], vista: ['Vista', 't-blue'], hecha: ['Hecha', 't-green'], descartada: ['Descartada', 't-gris'] };
let sugFiltro = 'abiertas';
function nombreSug() { try { return localStorage.getItem('navicam_sug_nombre') || ''; } catch (e) { return ''; } }

VISTAS.sugerencias = function () {
  const sec = SECCIONES_SUG.some(s => s[0] === vistaPrevia) ? vistaPrevia : 'otra';
  const l = S.sugerencias.slice().sort((a, b) => (b.creado || 0) - (a.creado || 0))
    .filter(s => sugFiltro === 'todas' || (sugFiltro === 'abiertas' ? ['nueva', 'vista', ''].includes(s.estado || '') : s.estado === sugFiltro));
  const cuenta = e => S.sugerencias.filter(s => (s.estado || 'nueva') === e).length;
  main(`<div class="cab"><div><h1>Sugerencias</h1><div class="sub">¿Algo anda mal o se te ocurre una mejora? Dejalo acá: queda guardado en la planilla y se revisa.</div></div></div>
  <div class="panel">
    <div class="grid g3">
      <div class="campo"><span class="lbl">Tu nombre</span><input class="in" id="sgNom" value="${esc(nombreSug())}" placeholder="Ej: Juan"></div>
      <div class="campo"><span class="lbl">¿En qué parte de la app?</span><select class="in" id="sgSec">${SECCIONES_SUG.map(s => `<option value="${s[0]}" ${s[0] === sec ? 'selected' : ''}>${s[1]}</option>`).join('')}</select></div>
    </div>
    <div class="campo" style="margin-top:8px"><span class="lbl">Qué pasa o qué te gustaría</span><textarea class="in" id="sgTxt" rows="4" onpaste="pegarCapturaSug(event)" placeholder="Contalo con tus palabras. Si es un error: qué hiciste, qué esperabas y qué pasó (con el código del artículo o el N.º de presupuesto, si aplica)."></textarea></div>
    <div class="fila" style="justify-content:space-between;margin-top:8px;gap:8px;flex-wrap:wrap">
      <div class="fila" style="gap:8px"><label class="btn">📷 Adjuntar captura<input type="file" accept="image/*" multiple style="display:none" onchange="elegirCapturasSug(this.files);this.value=''"></label>
        <span class="muted" style="font-size:12px">o pegala con Ctrl+V en el texto, o arrastrala acá · hasta ${MAX_CAPT} imágenes</span></div>
      <button class="btn pri" onclick="enviarSug()">✉ Enviar sugerencia</button></div>
    <div id="sgCapt" class="sg-capt"></div>
  </div>
  <div class="fila" style="margin:14px 0 8px;gap:6px">
    ${[['abiertas', `Pendientes (${cuenta('nueva') + cuenta('vista')})`], ['hecha', `Hechas (${cuenta('hecha')})`], ['descartada', `Descartadas (${cuenta('descartada')})`], ['todas', 'Todas']].map(f => `<button class="btn chico ${sugFiltro === f[0] ? 'pri' : ''}" onclick="sugFiltro='${f[0]}';pintar()">${f[1]}</button>`).join('')}
  </div>
  ${l.length ? l.map(s => {
    const e = ESTADOS_SUG[s.estado] || ESTADOS_SUG.nueva; const secN = (SECCIONES_SUG.find(x => x[0] === s.seccion) || [0, s.seccion || ''])[1];
    return `<div class="panel" style="margin-bottom:8px">
      <div class="fila" style="justify-content:space-between;align-items:flex-start;gap:8px">
        <div class="muted" style="font-size:12px">${esc(s.fecha || '')} · <b style="color:var(--txt)">${esc(s.nombre || 'Sin nombre')}</b> · ${esc(secN)}</div>
        <select class="in" style="width:auto;padding:3px 6px;font-size:12px" onchange="estadoSug('${s.id}',this.value)">${Object.keys(ESTADOS_SUG).map(k => `<option value="${k}" ${k === (s.estado || 'nueva') ? 'selected' : ''}>${ESTADOS_SUG[k][0]}</option>`).join('')}</select>
      </div>
      <div style="white-space:pre-wrap;margin-top:6px">${esc(s.texto || '')}</div>
      ${(s.imagenes || []).length ? `<div class="sg-capt">${s.imagenes.map(id => `<img data-cap="${esc(id)}" alt="captura" onclick="verCapturaSug('${esc(id)}')" title="Ver grande">`).join('')}</div>` : ''}
      ${s.respuesta ? `<div style="margin-top:8px;padding:8px 10px;border-left:3px solid var(--green);background:var(--panel2);font-size:13px;white-space:pre-wrap"><b>Respuesta:</b> ${esc(s.respuesta)}</div>` : ''}
      <div class="fila" style="justify-content:flex-end;margin-top:6px;gap:6px"><span class="tag ${e[1]}">${e[0]}</span><button class="btn chico" onclick="responderSug('${s.id}')">✎ Respuesta</button><button class="btn chico rojo" onclick="borrarSug('${s.id}')">✕</button></div>
    </div>`;
  }).join('') : '<div class="vacio">No hay sugerencias acá.</div>'}`);
  pintarAdjuntosSug(); cargarMiniaturasSug();
};
// ---- capturas: se achican en el equipo (máx. 1600 px) y se suben a una carpeta privada de Drive
const MAX_CAPT = 3;
let adjSug = [];   // [{ mime, b64, url }]
const _capCache = {};
function achicarImagen(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onerror = () => rej(new Error('No se pudo leer la imagen'));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => rej(new Error('El archivo no es una imagen'));
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', 0.82);
        res({ mime: 'image/jpeg', b64: url.split(',')[1], url });
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
async function elegirCapturasSug(files) {
  for (const f of Array.from(files || [])) {
    if (!/^image\//.test(f.type)) continue;
    if (adjSug.length >= MAX_CAPT) { aviso(`Hasta ${MAX_CAPT} capturas por sugerencia`, 'err'); break; }
    try { adjSug.push(await achicarImagen(f)); } catch (e) { aviso(e.message, 'err'); }
  }
  pintarAdjuntosSug();
}
function pegarCapturaSug(ev) {
  const fs = Array.from((ev.clipboardData || {}).items || []).filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile());
  if (!fs.length) return;
  ev.preventDefault(); elegirCapturasSug(fs);
}
function pintarAdjuntosSug() {
  const el = document.getElementById('sgCapt'); if (!el) return;
  el.innerHTML = adjSug.map((a, i) => `<span class="sg-mini"><img src="${a.url}" alt="captura"><button title="Sacar" onclick="adjSug.splice(${i},1);pintarAdjuntosSug()">✕</button></span>`).join('');
}
async function subirCapturaSug(a) {
  const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'subirImagen', mime: a.mime, b64: a.b64 }) }, 90000);
  const d = await r.json(); if (!d.ok) throw new Error(d.error || 'No se pudo subir la captura');
  return d.id;
}
async function traerCaptura(id) {
  if (_capCache[id]) return _capCache[id];
  const d = await apiGet({ accion: 'imagen', id }, 30000);
  if (!d.ok) throw new Error(d.error || 'No se pudo traer la captura');
  return (_capCache[id] = 'data:' + d.mime + ';base64,' + d.b64);
}
function cargarMiniaturasSug() {
  document.querySelectorAll('img[data-cap]').forEach(async im => { try { im.src = await traerCaptura(im.dataset.cap); } catch (e) { im.alt = '(no se pudo cargar)'; } });
}
async function verCapturaSug(id) {
  try { const u = await traerCaptura(id); abrirModal(`<img src="${u}" style="max-width:100%;display:block;margin:auto"><div class="fila" style="justify-content:flex-end;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`); }
  catch (e) { aviso(e.message, 'err'); }
}
async function enviarSug() {
  const nombre = document.getElementById('sgNom').value.trim(), seccion = document.getElementById('sgSec').value, texto = document.getElementById('sgTxt').value.trim();
  if (!nombre) { aviso('Poné tu nombre, así se sabe de quién es', 'err'); document.getElementById('sgNom').focus(); return; }
  if (texto.length < 5) { aviso('Escribí la sugerencia', 'err'); document.getElementById('sgTxt').focus(); return; }
  try { localStorage.setItem('navicam_sug_nombre', nombre); } catch (e) {}
  const imagenes = [];
  if (adjSug.length) {
    const t = avisoFijo(`Subiendo ${adjSug.length} captura${adjSug.length > 1 ? 's' : ''}…`);
    try { for (const a of adjSug) imagenes.push(await subirCapturaSug(a)); }
    catch (e) { aviso('❌ ' + e.message + '. No se envió la sugerencia.', 'err'); return; }
    finally { t.remove(); }
  }
  const d = new Date();
  const doc = { id: 'sg' + uid(), imagenes, fecha: d.toLocaleDateString('es-AR') + ' ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }), nombre, seccion, texto, estado: 'nueva', respuesta: '', creado: Date.now() };
  if (!await docGuardar('sugerencias', doc, { tipo: 'Sugerencia', detalle: `${nombre}: ${texto.slice(0, 60)}` })) return;
  S.sugerencias.push(doc); guardar('sugerencias'); adjSug = []; sugFiltro = 'abiertas'; pintar();
  aviso('¡Gracias! La sugerencia quedó guardada', 'ok');
}
async function guardarSug(s, detalle) {
  if (!await docGuardar('sugerencias', s, { tipo: 'Sugerencia', detalle })) return false;
  guardar('sugerencias'); pintar(); return true;
}
function estadoSug(id, v) { const s = S.sugerencias.find(x => x.id === id); if (!s) return; s.estado = v; guardarSug(s, `${s.nombre}: marcada ${ESTADOS_SUG[v][0]}`); }
function responderSug(id) {
  const s = S.sugerencias.find(x => x.id === id); if (!s) return;
  const r = prompt('Respuesta (queda visible para todos):', s.respuesta || ''); if (r === null) return;
  s.respuesta = r.trim(); if (s.respuesta && (s.estado || 'nueva') === 'nueva') s.estado = 'vista';
  guardarSug(s, `${s.nombre}: respuesta`);
}
async function borrarSug(id) {
  const s = S.sugerencias.find(x => x.id === id); if (!s || !confirm('¿Borrar esta sugerencia?')) return;
  if (!await docBorrar('sugerencias', id, { tipo: 'Sugerencia', detalle: `Borrada (${s.nombre})` })) return;
  S.sugerencias = S.sugerencias.filter(x => x.id !== id); guardar('sugerencias'); pintar();
}
