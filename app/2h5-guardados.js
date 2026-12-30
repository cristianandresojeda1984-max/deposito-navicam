// ============ Informes guardados de OC: entregas tildadas y cruces de la búsqueda masiva ============
// Se guardan en el servidor (los ven todos), numerados por tipo y con fecha. Se abren después para seguir.
const TIPO_INF = { entrega: 'Entrega', cruce: 'Cruce' };
let infAbierto = { entrega: null, cruce: null };   // id del guardado que se está mirando (para guardar encima)
function infDe(id) { return (S.ocinf || []).find(x => x.id === id); }
function infTitulo(x) { return `${TIPO_INF[x.tipo]} N° ${x.num} · ${fechaAR(x.fecha)}${x.nombre ? ' · ' + x.nombre : ''}`; }
function infAbiertoTxt(tipo) { const x = infAbierto[tipo] && infDe(infAbierto[tipo]); return x ? `<span class="tag t-gris" title="Guardado">📁 ${esc(infTitulo(x))}</span> ` : ''; }
// ¿Este renglón (OC + código) ya está en otra entrega guardada? (sin contar la que está abierta)
function infRepetido(ocId, k) {
  return (S.ocinf || []).filter(x => x.tipo === 'entrega' && x.id !== infAbierto.entrega && (x.datos || []).some(r => r.ocId === ocId && r.k === k));
}
// saca el renglón de todas las entregas guardadas (para que quede libre)
async function infLiberar(ocId, k) {
  const l = (S.ocinf || []).filter(x => x.tipo === 'entrega' && (x.datos || []).some(r => r.ocId === ocId && r.k === k));
  for (const x of l) {
    const d = Object.assign({}, x, { datos: x.datos.filter(r => !(r.ocId === ocId && r.k === k)), editado: Date.now() });
    if (await remoto({ tipo: 'guardarDocs', tabla: 'ocinf', fusionar: true, docs: [d], reg: { tipo: 'Órdenes de compra', detalle: `Quitado de ${TIPO_INF[x.tipo]} N° ${x.num}: renglón de OC ${(ocDe(ocId) || {}).oc || ''}` } }, '')) {
      S.ocinf = S.ocinf.map(z => z.id === d.id ? d : z);
    }
  }
  if (l.length) guardar('ocinf');
}
function infRepTxt(ocId, k) { const l = infRepetido(ocId, k); return l.length ? `<div style="font-size:11px;color:var(--red);font-weight:600" title="${esc(l.map(infTitulo).join('\n'))}">⚠ ya está en ${l.map(x => 'Entrega N° ' + x.num).join(', ')}</div>` : ''; }
async function guardarInforme(tipo) {
  const ab = infAbierto[tipo] && infDe(infAbierto[tipo]);
  let datos, resumen;
  if (tipo === 'entrega') {
    const l = octLista(); if (!l.length) { aviso('No hay nada tildado', 'err'); return; }
    datos = l.map(x => ({ ocId: x.o.id, k: x.it.k, cant: x.cant, oc: String(numOC(x.o)), cod: x.it.cod }));
    const rep = l.map(x => ({ x, en: infRepetido(x.o.id, x.it.k) })).filter(z => z.en.length);
    if (rep.length && !confirm(`⚠ ${rep.length} renglón${rep.length === 1 ? '' : 'es'} ya ${rep.length === 1 ? 'está' : 'están'} en otra entrega guardada:\n\n${rep.slice(0, 15).map(z => `OC ${numOC(z.x.o)} · ${z.x.it.cod} → ${z.en.map(e => 'Entrega N° ' + e.num + ' (' + fechaAR(e.fecha) + ')').join(', ')}`).join('\n')}${rep.length > 15 ? '\n…' : ''}\n\n¿Guardar igual?`)) return;
    resumen = `${l.length} renglones de ${new Set(l.map(x => x.o.id)).size} OC · ${fmtCant(l.reduce((a, x) => a + x.cant, 0))} u. · ${[...new Set(l.map(x => x.o.clienteNombre))].join(', ')}`;
  } else {
    if (!oc.mas) return;
    datos = oc.mas.filas.map(r => ({ cod: r.cod, cant: r.cant, oc: r.oc }));
    const n = k => oc.mas.filas.filter(r => r.est === k).length;
    resumen = `${datos.length} renglones · coinciden ${n('ok')} · distintas ${n('dif')} · sin código ${n('nocod')} · OC no cargadas ${n('nooc')}`;
  }
  let encima = false;
  if (ab) encima = confirm(`Está abierto ${infTitulo(ab)}.\n\nAceptar: guardar los cambios ahí.\nCancelar: guardarlo como uno nuevo.`);
  const nombre = encima ? ab.nombre || '' : (prompt('Nombre o nota (opcional):', '') || '').trim();
  const num = encima ? ab.num : Math.max(0, ...(S.ocinf || []).filter(x => x.tipo === tipo).map(x => Number(x.num) || 0)) + 1;
  const d = { id: encima ? ab.id : 'inf' + uid(), tipo, num, fecha: encima ? ab.fecha : hoyISO(), nombre, por: usuarioActual() || '', resumen, datos, creado: encima ? ab.creado : Date.now(), editado: Date.now() };
  if (!await remoto({ tipo: 'guardarDocs', tabla: 'ocinf', fusionar: true, docs: [d], reg: { tipo: 'Órdenes de compra', detalle: `${encima ? 'Actualizado' : 'Guardado'}: ${TIPO_INF[tipo]} N° ${num} · ${resumen}` } }, 'Guardando…')) return;
  S.ocinf = (S.ocinf || []).filter(x => x.id !== d.id).concat([d]); guardar('ocinf'); infAbierto[tipo] = d.id;
  repintarCodOC(); aviso(`💾 ${infTitulo(d)} guardado`, 'ok');
}
function verGuardados(tipo) {
  const t = tipo || 'todos';
  const l = (S.ocinf || []).filter(x => t === 'todos' || x.tipo === t).sort((a, b) => (b.creado || 0) - (a.creado || 0));
  const b = (k, txt) => `<button class="btn chico ${t === k ? 'pri' : ''}" onclick="verGuardados('${k}')">${txt}</button>`;
  abrirModal(`<h3 style="margin-top:0">📁 Informes guardados</h3>
    <div class="fila" style="gap:6px;margin-bottom:8px">${b('todos', 'Todos')}${b('entrega', 'Entregas')}${b('cruce', 'Cruces')}</div>
    <div style="max-height:60vh;overflow:auto">${l.length ? `<table class="t"><tr><th>Informe</th><th>Detalle</th><th>Por</th><th></th></tr>
    ${l.map(x => `<tr><td style="white-space:nowrap"><b>${TIPO_INF[x.tipo]} N° ${x.num}</b><div class="muted" style="font-size:11px">${fechaAR(x.fecha)}${x.editado && x.editado !== x.creado ? ' · editado ' + new Date(x.editado).toLocaleDateString('es-AR') : ''}</div></td>
      <td style="font-size:12px">${x.nombre ? `<b>${esc(x.nombre)}</b><br>` : ''}${esc(x.resumen || '')}</td><td style="font-size:12px">${esc(x.por || '')}</td>
      <td style="white-space:nowrap"><button class="btn chico pri" onclick="abrirInforme('${x.id}')">Abrir</button> <button class="btn chico" title="Borrar" onclick="borrarInforme('${x.id}')">✕</button></td></tr>`).join('')}</table>` : '<div class="vacio">Todavía no hay informes guardados.</div>'}</div>
    <div class="fila" style="justify-content:flex-end;margin-top:10px"><button class="btn" onclick="cerrarModal()">Cerrar</button></div>`, true);
}
function abrirInforme(id) {
  const x = infDe(id); if (!x) return;
  if (x.tipo === 'entrega') {
    if (octLista().length && !confirm('Ya hay renglones tildados. ¿Reemplazarlos por los de este informe?')) return;
    octSel = {}; let faltan = 0;
    (x.datos || []).forEach(r => { const o = ocDe(r.ocId), it = o && itemDe(o, r.k); if (o && it && ocPend(it) > 0) octSel[r.ocId + '|' + r.k] = r.cant; else faltan++; });
    octGrabar(); infAbierto.entrega = id; cerrarModal(); oc.mas = null; repintarCodOC();
    aviso(`${infTitulo(x)} abierto${faltan ? ` · ${faltan} renglones ya no están pendientes (facturados o cambiados)` : ''}`, faltan ? '' : 'ok');
  } else {
    infAbierto.cruce = id; cerrarModal(); buscarMasivaOC((x.datos || []).map(r => ({ cod: r.cod, cant: r.cant === '' ? null : r.cant, oc: r.oc })));
    aviso(`${infTitulo(x)} abierto: se volvió a cruzar con los datos de hoy`, 'ok');
  }
}
async function borrarInforme(id) {
  const x = infDe(id); if (!x || !confirm(`¿Borrar ${infTitulo(x)}?`)) return;
  if (!await remoto({ tipo: 'borrarDoc', tabla: 'ocinf', docId: id, reg: { tipo: 'Órdenes de compra', detalle: `Informe borrado: ${infTitulo(x)}` } }, 'Borrando…')) return;
  S.ocinf = S.ocinf.filter(z => z.id !== id); guardar('ocinf'); if (infAbierto[x.tipo] === id) infAbierto[x.tipo] = null; verGuardados(); repintarCodOC();
}
