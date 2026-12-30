// ============ Lista de precios: ventana aparte (index.html?lista=1), tipo terminal de consulta ============
// Buscar por código, descripción o ubicación → Enter abre la ficha y limpia el campo. Cantidad + Enter → al carrito.
// El carrito se pasa al cotizador o a Armar pedido de la ventana principal.
const MODO_LISTA = (() => { try { return new URLSearchParams(location.search).has('lista') || /lista\.html$/.test(location.pathname); } catch (e) { return false; } })();
const RAIZ_APP = location.pathname.replace(/lista\.html$/, '');   // la ventana principal (index) aunque estemos en lista.html
if (MODO_LISTA) document.documentElement.classList.add('modo-lista');
const IVA_LISTA = 1.21;
const lp = { q: '', sel: 0, res: [], ficha: null, editReem: false, editNombre: false, editUbic: false, editSobre: false, verOriginal: false, editNx: false };

function abrirListaPrecios() {
  let u = RAIZ_APP + '?lista=1';
  try { const api = new URLSearchParams(location.search).get('api'); if (api) u += '&api=' + encodeURIComponent(api); } catch (e) {}
  const w = window.open(u, 'navicam_lista', 'width=1150,height=760');
  if (w) w.focus(); else location.href = u;
}

// ---- carrito (queda guardado en este equipo hasta vaciarlo o pasarlo)
let _carritoMem = [];
function leerCarrito() { try { const v = JSON.parse(localStorage.getItem('navicam_carrito') || 'null'); if (Array.isArray(v)) return v; } catch (e) {} return _carritoMem; }
function grabarCarrito(c) { _carritoMem = c; try { localStorage.setItem('navicam_carrito', JSON.stringify(c)); } catch (e) {} }

// ---- búsqueda: código exacto primero, después stock (código, descripción, ubicación) y la lista de precios
function buscarLista(qTxt, max = 30) {
  const q = normalizar(qTxt); if (q.length < 2) return [];
  const out = []; const vistos = new Set(); const add = c => { if (c && !vistos.has(c)) { vistos.add(c); out.push(c); } };
  const exacto = limpiarCodigo(qTxt); if (existeArticulo(exacto)) add(exacto);
  // código viejo que ya no está en la lista pero tiene un reemplazo guardado: se muestra igual, con su reemplazo al lado
  else if (exacto.length >= 4 && (S.reemplazos[exacto] || reemplazadoPor(exacto).length)) add(exacto);
  if (S.reemplazos[exacto]) reemplazosFinales(exacto).forEach(f => add(f.cod));
  const palabras = q.split(/\s+/);
  for (const r of S.stock) {
    if (out.length >= max) break;
    const t = normalizar(r[0]) + ' ' + normalizar(r[1]) + ' ' + normalizar((S.nombres[r[0]] || {}).desc || '') + ' ' + normalizar(S.ubicCambios[r[0]] || r[3]) + ' ' + normalizar((S.notas[r[0]] || {}).texto || '');
    if (palabras.every(p => t.includes(p))) add(r[0]);
  }
  // anotaciones de artículos que no están en el stock
  for (const c of Object.keys(S.notas || {})) {
    if (out.length >= max) break;
    const t = normalizar(c) + ' ' + normalizar((S.notas[c] || {}).texto || '');
    if (palabras.every(p => t.includes(p))) add(c);
  }
  if (out.length < max) buscarArticulos(qTxt, max).forEach(add);
  return out.slice(0, max);
}
function precioLista(a) { return a.usd ? a.usd * S.dolar : (a.propio && a.precioArs ? a.precioArs : 0); }
function stockPartes(a) {
  const total = numStock(a.stock); const sobre = a.sobre || 0;
  return { total, sobre, estante: total === null ? null : Math.max(0, total - sobre) };
}

// Tema: 'oscuro' (colores de la app) o 'claro' (fondo claro, letras oscuras). Se recuerda en este equipo.
let lpEstilo = (() => { try { return localStorage.getItem('navicam_lista_tema') || 'oscuro'; } catch (e) { return 'oscuro'; } })();
function cambiarEstiloLista(v) {
  lpEstilo = v; try { localStorage.setItem('navicam_lista_tema', v); } catch (e) {}
  document.documentElement.classList.toggle('lp-claro', v === 'claro');
  lpCabecera(); const q = document.getElementById('lpQ'); if (q) q.focus();
}
VISTAS.lista = function (o) {
  if (o && o.repintar && document.getElementById('lpQ')) { lpCabecera(); lpResultados(); lpCarrito(); if (!document.getElementById('lpFicha').contains(document.activeElement)) lpFicha(); return; }
  document.title = 'Lista de precios · Navicam';
  document.documentElement.classList.toggle('lp-claro', lpEstilo === 'claro');
  main(`<div class="lp-cab" id="lpCab"></div>
    <div class="lp-cuerpo">
      <div class="lp-izq">
        <div class="fila" style="gap:6px;flex-wrap:nowrap"><input class="in" id="lpQ" autocomplete="off" ${esTactil() && !lp.abc ? 'inputmode="tel"' : ''} placeholder="Código, descripción o ubicación…" oninput="lp.q=this.value;lp.sel=0;lpResultados()" onkeydown="teclaLista(event)" style="flex:1;min-width:0">
          ${esTactil() ? `<button class="btn btn-cam" id="lpAbc" title="Cambiar entre teclado de números y de letras" onclick="lpTeclado()">${lp.abc ? '123' : 'ABC'}</button><button class="btn btn-cam" title="Leer el código de barras con la cámara" onclick="abrirEscaner(c=>{verFichaLista(c);})">📷</button>` : ''}</div>
        <div id="lpRes" class="lp-res"></div>
        <div id="lpFicha"></div>
        <div class="lp-pie">Enter: ver ficha &nbsp;·&nbsp; ↑↓: elegir &nbsp;·&nbsp; +N Enter: agregar N al carrito &nbsp;·&nbsp; Esc: limpiar</div>
      </div>
      <div class="lp-der" id="lpCarrito"></div>
    </div>
    ${esTactil() ? '<button class="lp-casita" title="Volver a buscar" onclick="lpInicio()">🏠</button>' : ''}`);
  lpCabecera(); lpResultados(); lpFicha(); lpCarrito();
  document.getElementById('lpQ').focus();
};
function lpCabecera() {
  const el = document.getElementById('lpCab'); if (!el) return;
  el.innerHTML = `<div class="lp-titulo"><b>Lista de precios</b></div>
    <div class="fila" style="gap:10px;flex-wrap:nowrap">
      <span class="lp-sw"><button class="${lpEstilo === 'oscuro' ? 'on' : ''}" onclick="cambiarEstiloLista('oscuro')" title="Fondo oscuro">Oscuro</button><button class="${lpEstilo === 'claro' ? 'on' : ''}" onclick="cambiarEstiloLista('claro')" title="Fondo claro, letras oscuras">Claro</button></span>
      <button class="btn chico" onclick="abrirIvecoMasivo()" title="Consultar stock en Iveco (hasta 20 códigos)">🔎 ${esTactil() && innerWidth < 700 ? 'Iveco masivo' : 'Consulta masiva Iveco'}</button>
      ${typeof pedidoInstalar !== 'undefined' && pedidoInstalar && !appInstalada() ? '<button class="btn chico pri" onclick="instalarLista()" title="Instalar la lista con su propio ícono">⬇ Instalar</button>' : ''}
      <span class="muted">Dólar <b class="lp-dol">$ ${fmt(S.dolar, S.dolar % 1 ? 2 : 0)}</b></span><button class="btnAct" onclick="actualizarTodo(this)" title="Actualizar">↻</button></div>`;
}
async function instalarLista() { if (!pedidoInstalar) return; pedidoInstalar.prompt(); await pedidoInstalar.userChoice; pedidoInstalar = null; lpCabecera(); }
// 🏠 en el teléfono: vuelve arriba, limpia la ficha y deja el buscador listo para otra consulta
function lpInicio() { cerrarEscaner(); lp.ficha = null; lpFicha(); window.scrollTo({ top: 0, behavior: 'smooth' }); const m = document.getElementById('main'); if (m) m.scrollTop = 0; limpiarBusqLista(); }
function escribiendoCant() { return /^\s*\+/.test(lp.q); }
function lpResultados() {
  const el = document.getElementById('lpRes'); if (!el) return;
  const fi = document.getElementById('lpFicha');
  lp.res = escribiendoCant() ? [] : buscarLista(lp.q);
  const ver = !escribiendoCant() && normalizar(lp.q).length >= 2;
  el.style.display = ver ? 'block' : 'none'; if (fi) fi.style.display = ver ? 'none' : '';
  if (!ver) { el.innerHTML = ''; return; }
  if (!lp.res.length) { el.innerHTML = '<div class="lp-res-tit">0 resultados</div><div class="lp-vacio">Sin resultados.</div>'; return; }
  if (lp.sel >= lp.res.length) lp.sel = lp.res.length - 1;
  el.innerHTML = `<div class="lp-res-tit">${lp.res.length}${lp.res.length >= 30 ? '+' : ''} resultados</div>
    <div class="lp-fila lp-fila-cab"><span>Código</span><span>D</span><span>Descripción · ubicación</span><span class="der">Stock</span><span class="der">P.Vta.</span></div>` + lp.res.map((c, i) => {
    const a = infoArticulo(c); const st = stockPartes(a); const pr = precioLista(a);
    return `<div class="lp-fila${i === lp.sel ? ' act' : ''}" onmousedown="event.preventDefault();elegirLista(${i})">
      <span class="lp-c">${i === lp.sel ? '>' : '&nbsp;'}${esc(c)}</span><span>${esc(a.D || '')}</span><span class="lp-desc">${esc(a.desc || '')}${a.ubic && a.ubic !== '-' ? ` <span class="lp-ub">${esc(a.ubic)}</span>` : ''}</span><span class="der">${fmt(st.total || 0, 0)}</span><span class="der">${pr ? fmt(pr) : '—'}</span></div>`;
  }).join('');
  const act = el.querySelector('.act'); if (act) act.scrollIntoView({ block: 'nearest' });
}
// en el teléfono el buscador abre con teclado de números; ABC pasa a letras (vuelve a números en la búsqueda siguiente)
function lpTeclado() {
  lp.abc = !lp.abc; const i = document.getElementById('lpQ'), b = document.getElementById('lpAbc');
  if (i) { if (lp.abc) i.removeAttribute('inputmode'); else i.setAttribute('inputmode', 'tel'); i.blur(); setTimeout(() => i.focus(), 60); }
  if (b) b.textContent = lp.abc ? '123' : 'ABC';
}
function teclaLista(ev) {
  if (ev.key === 'ArrowDown') { ev.preventDefault(); if (lp.sel < lp.res.length - 1) { lp.sel++; lpResultados(); } }
  else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (lp.sel > 0) { lp.sel--; lpResultados(); } }
  else if (ev.key === 'Enter') {
    ev.preventDefault();
    const m = lp.q.match(/^\s*\+\s*(\d*)\s*$/);
    if (m) {   // +N: agregar N del artículo en pantalla
      if (!lp.ficha) { aviso('Primero buscá un artículo', 'err'); limpiarBusqLista(); return; }
      alCarritoLista(lp.ficha, Math.max(1, parseInt(m[1]) || 1)); limpiarBusqLista(); return;
    }
    if (normalizar(lp.q).length < 2) return;
    if (!lp.res.length) { aviso(`No encontré “${lp.q.trim()}”`, 'err'); limpiarBusqLista(); return; }
    elegirLista(lp.sel);
  } else if (ev.key === 'Escape') limpiarBusqLista();
}
function limpiarBusqLista() { lp.q = ''; lp.sel = 0; const i = document.getElementById('lpQ'); if (lp.abc) { lp.abc = false; if (i) i.setAttribute('inputmode', 'tel'); const b = document.getElementById('lpAbc'); if (b) b.textContent = 'ABC'; } if (i) { i.value = ''; i.focus(); } lpResultados(); }
function elegirLista(i) { const c = lp.res[i]; if (!c) return; verFichaLista(c); }
function verFichaLista(cod) {
  lp.ficha = cod; Object.assign(lp, { editReem: false, editNombre: false, editUbic: false, editSobre: false, verOriginal: false, editNx: false }); limpiarBusqLista(); lpFicha(); ivecoAuto(cod); sustAuto(cod);   // la última compra es opcional (botón): así el Consultor contesta antes el stock
}
// descuento manual sobre el precio de lista (queda puesto al pasar a otro artículo)
function lpDtoHtml(pr) {
  const d = Number(lp.dto) || 0; if (!(d > 0) || d >= 100) return '';
  const r = (k, v, cls) => `<div class="lp-r"><span class="lp-k">${k}</span><span class="lp-s">:</span><span class="lp-v ${cls || ''}">${v}</span></div>`;
  const neto = pr * (1 - d / 100);
  return r('Con ' + fmt(d, d % 1 ? 1 : 0) + '%', plata(neto), 'lp-gr ok-txt') + r('c/IVA', plata(neto * IVA_LISTA), 'lp-gr ok-txt');
}
// texto para mandarle al cliente: si tenemos, precio y descuento; si no, "No tenemos, demora 3 días hábiles" (Iveco tiene) o "No tenemos disponible"
function lpTextoCliente(cod, conDesc) {
  const a = infoArticulo(cod), pr = precioLista(a), st = numStock(a.stock), d = Number(lp.dto) || 0;
  const $ = x => plata(x).replace('$ ', '$');
  const precio = pr ? ` - *${$(pr)} + IVA*` + (d > 0 && d < 100 ? ` - Dto ${fmt(d, d % 1 ? 1 : 0)}% - *${$(pr * (1 - d / 100))} + IVA*` : '') : '';
  const nom = conDesc && a.desc ? `${cod} ${String(a.desc).trim()}` : cod;   // con descripción: código + nombre del artículo
  if (st !== null && st > 0) return { txt: `${nom} - Tenemos${precio}`, hay: true };
  const iv = (typeof ivc !== 'undefined' && ivc.res[cod]) || null, enIveco = iv && iv.estado === 'ok' && Number(iv.stock) > 0;
  return enIveco ? { txt: `${nom} - No tenemos, demora 3 días hábiles${precio}`, hay: false, iveco: true } : { txt: `${nom} - No tenemos disponible`, hay: false, iveco: false };
}
async function lpCopiarTexto(cod, conDesc) {
  const r = lpTextoCliente(cod, conDesc);
  try { await navigator.clipboard.writeText(r.txt); aviso('Copiado: ' + r.txt, 'ok'); } catch (e) { prompt('Copiá el texto:', r.txt); }
  if (!r.hay && confirm(`No tenemos ${cod}. ¿Pasarlo a ventas perdidas?`)) formVentaPerdida(cod, Number((document.getElementById('lpCant') || {}).value) || 1, null, r.iveco ? 'Faltante Navicam' : 'Faltante Iveco');
}
function lpDtoCalc(pr) { const e = document.getElementById('lpDtoRes'); if (e) e.innerHTML = lpDtoHtml(pr); }
function lpFicha() {
  const el = document.getElementById('lpFicha'); if (!el) return;
  const cod = lp.ficha;
  if (!cod) { el.innerHTML = `<div class="lp-caja lp-vacio">Escribí un código, una descripción o una ubicación y apretá Enter.</div>`; return; }
  const a = infoArticulo(cod); const st = stockPartes(a); const pr = precioLista(a);
  const nota = S.notas[cod] || { texto: '', fecha: '' };
  const reems = reemplazosDe(cod); const deQuien = reemplazadoPor(cod); const nxs = nexproDe(cod); const nxDe = ivecoDeNexpro(cod);
  const enCarr = leerCarrito().find(x => x.cod === cod);
  const linkCod = c => `<a href="#" class="lp-link" onclick="verFichaLista('${esc(c)}');return false">${esc(c)}</a>`;
  const r = (k, v, cls) => `<div class="lp-r"><span class="lp-k">${k}</span><span class="lp-s">:</span><span class="lp-v ${cls || ''}">${v}</span></div>`;
  const cajones = (a.sobreDet || []).filter(x => x.cant > 0).map(x => esc(x.cajon.replace(/^CAJON SOBRE STOCK\s*/i, 'Cajón ')) + ': ' + x.cant).join(' · ');
  const etq = etiquetasArticulo(a);
  el.innerHTML = `
    <div class="lp-caja lp-enc" style="position:relative">
      ${(n => n === null ? '' : `<div class="lp-sto ${n > 0 && !(numStock(a.stock) > 0) ? 'lp-sto-ok' : ''}" title="Stock en el depósito de Santo Tomé (del último Excel con las dos sucursales)">${n > 0 && !(numStock(a.stock) > 0) ? `✔ Santo Tomé tiene <b>${fmt(n, 0)}</b> · se puede pedir allá` : `<span class="lp-k">Stock Santo Tomé</span> <b>${fmt(n, 0)}</b>`}</div>`)(stockSantoTome(cod))}
      <div class="lp-r"><span class="lp-k">Artículo</span><span class="lp-s">:</span><span class="lp-v lp-cod">${esc(cod)}</span></div>
      ${lp.editNombre ? `<div class="lp-descg fila" style="gap:6px;flex-wrap:wrap"><input class="in" id="lpNomIn" style="flex:1;min-width:200px" value="${esc(a.desc)}" onkeydown="if(event.key==='Enter')guardarNombreLista('${esc(cod)}');if(event.key==='Escape'){lp.editNombre=false;lpFicha()}">
          <button class="btn pri chico" onclick="guardarNombreLista('${esc(cod)}')">Guardar</button><button class="btn chico" onclick="lp.editNombre=false;lpFicha()">Cancelar</button>
          ${a.descEditada ? `<button class="btn chico" onclick="volverNombreSistema('${esc(cod)}')">Volver a la del sistema</button>` : ''}</div>`
        : `<div class="lp-descg">${esc(a.desc || '(sin descripción)')} <button class="lp-lapiz" title="Editar la descripción" onclick="lp.editNombre=true;lpFicha();const i=document.getElementById('lpNomIn');i.focus();i.select()">✎</button>
          ${a.descEditada ? `<a href="#" class="lp-chico" style="margin-left:4px" onclick="lp.verOriginal=!lp.verOriginal;lpFicha();return false">${lp.verOriginal ? '▾' : '▸'} Descripción del sistema</a>` : ''}</div>
          ${a.descEditada && lp.verOriginal ? `<div class="lp-descg lp-chico" style="font-size:13px">Sistema: <b>${esc(a.descSistema || '(sin descripción)')}</b>${S.nombres[cod].fecha ? ' · editada ' + esc(S.nombres[cod].fecha) : ''}</div>` : ''}`}
      ${etq ? `<div class="lp-etq">${etq}</div>` : ''}
      ${rvBadgeFicha(cod)}
    </div>
    <div class="lp-dos">
      <div class="lp-caja">
        ${r('P.Vta.', pr ? plata(pr) : 'Consultar', 'lp-gr')}
        ${r('P.Vta.c/IVA', pr ? plata(pr * IVA_LISTA) : '—', 'lp-gr')}
        ${a.usd ? r('USD', fmt(a.usd)) : ''}
        ${r('Cód. desc.', a.D ? esc(a.D) : '—', 'lp-gr')}
        ${pr ? r('Descuento', `<span class="fila" style="gap:4px"><input class="in" id="lpDto" type="number" min="0" max="100" step="0.5" style="width:72px;padding:3px 6px;text-align:right" value="${lp.dto || ''}" placeholder="0" oninput="lp.dto=Number(this.value)||0;lpDtoCalc(${pr})" onfocus="this.select()"> % <button class="btn chico" style="margin-left:6px" title="Copia el texto para mandarle al cliente (precio, descuento y si tenemos)" onclick="lpCopiarTexto('${esc(cod)}')">📋 Copiar</button><button class="btn chico" title="Igual, pero con el nombre del artículo al lado del código" onclick="lpCopiarTexto('${esc(cod)}',true)">📋 Copiar con descripción</button></span>`) : ''}
        <div id="lpDtoRes">${pr ? lpDtoHtml(pr) : ''}</div>
        ${r('Últ. compra', `<span id="lpCompra">${compraHtml(cod)}</span>`)}
      </div>
      <div class="lp-caja">
        ${lp.editUbic ? r('Ubicación', `<span class="fila" style="gap:4px"><input class="in" id="lpUbIn" style="width:110px;padding:4px 6px" value="${esc(a.ubic && a.ubic !== '-' ? a.ubic : '')}" onkeydown="if(event.key==='Enter')guardarUbicLista('${esc(cod)}');if(event.key==='Escape'){lp.editUbic=false;lpFicha()}"><button class="btn pri chico" onclick="guardarUbicLista('${esc(cod)}')">✓</button><button class="btn chico" onclick="lp.editUbic=false;lpFicha()">✕</button></span>`)
          : r('Ubicación', esc(a.ubic && a.ubic !== '-' ? a.ubic : '—') + (true ? ` <button class="lp-lapiz" title="Cambiar la ubicación" onclick="lp.editUbic=true;lpFicha();const i=document.getElementById('lpUbIn');i.focus();i.select()">✎</button>` : ''), 'lp-gr')}
        ${r('Existencia', fmt(st.total || 0, 0), 'lp-gr')}
        ${r('Estantería', fmt(st.estante || 0, 0))}
        ${r('Sobre stock', fmt(st.sobre || 0, 0) + (cajones ? ` <span class="lp-chico">(${cajones})</span>` : '') + ` <button class="lp-lapiz" title="Editar el sobre stock" onclick="lp.editSobre=!lp.editSobre;lpFicha()">✎</button>`)}
        ${a.stockDesc ? `<div class="lp-chico" style="margin-top:4px">ya restados ${fmt(a.stockDesc, 0)} de pedidos armados</div>` : ''}
      </div>
    </div>
    <div class="lp-caja fila lp-ivfila" style="justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:nowrap"><div id="lpIveco" style="flex:1;min-width:0">${ivecoCaja(cod)}</div>
      <div class="fila" style="flex-direction:column;gap:6px;align-self:center"><button class="btn" title="Reservarle este repuesto a un cliente (7 días por defecto, con precio pactado)" onclick="formReserva('${esc(cod)}')">🔖 Reservar</button>
      <button class="btn" title="Registrar que un cliente lo pidió y no se vendió" onclick="formVentaPerdida('${esc(cod)}',Number((document.getElementById('lpCant') || {}).value) || 1)">📉 Agregar a venta perdida</button></div></div>
    ${lp.editSobre ? `<div class="lp-caja"><div class="fila" style="justify-content:space-between"><b>Sobre stock de ${esc(cod)}</b><button class="btn chico" onclick="lp.editSobre=false;lpFicha()">Cerrar</button></div>
      ${(a.sobreDet || []).map(x => `<div class="fila" style="gap:8px;margin-top:6px"><span style="white-space:nowrap">${esc(x.cajon.replace(/^CAJON SOBRE STOCK\s*/i, 'Cajón '))}</span>
        <span class="lp-cant"><button type="button" onclick="pasoCant('lpSob_${esc(x.id)}',-1)">−</button><input class="in" type="number" min="0" id="lpSob_${esc(x.id)}" value="${x.cant}"><button type="button" onclick="pasoCant('lpSob_${esc(x.id)}',1)">+</button></span>
        <button class="btn chico pri" onclick="guardarSobreLista('${esc(x.id)}')">Guardar</button><button class="btn chico rojo" onclick="sacarSobreLista('${esc(x.id)}')">Sacar del cajón</button>
        <span class="fila" style="gap:4px;margin-left:8px;padding-left:10px;border-left:1px solid var(--line)"><span class="lp-cant"><button type="button" onclick="pasoRes('lpRes_${esc(x.id)}',-1)">−</button><input class="in" type="number" min="1" id="lpRes_${esc(x.id)}" placeholder="0" onkeydown="if(event.key==='Enter')restarSobreLista('${esc(x.id)}')"><button type="button" onclick="pasoRes('lpRes_${esc(x.id)}',1)">+</button></span><button class="btn chico" onclick="restarSobreLista('${esc(x.id)}')">− Restar</button><button class="btn chico" onclick="restarSobreLista('${esc(x.id)}',true)">＋ Sumar</button></span></div>`).join('') || '<div class="lp-chico" style="margin-top:6px">No está en ningún cajón. Se carga desde Sobre stock.</div>'}
      </div>` : ''}
    <div class="lp-caja" id="lpReem">
      <div class="lp-r" style="align-items:flex-start"><span class="lp-k">Reemplazo</span><span class="lp-s">:</span><span class="lp-v" style="flex:1">
        ${reems.length ? reems.map(c => { const fin = reemplazosFinales(c); const st = stockPartes(infoArticulo(c)).total;
          return `<div style="margin-bottom:3px">${linkCod(c)} <span class="lp-chico">${esc(infoArticulo(c).desc || '')} · exist. ${fmt(st || 0, 0)}</span>
            ${fin.length ? `<span class="lp-chico"> → ahora ${fin.map(f => linkCod(f.cod)).join(', ')}</span>` : ''}
            ${lp.editReem ? `<button class="btn chico rojo" title="Sacar este reemplazo" onclick="borrarReemLista('${esc(cod)}','${esc(c)}')">Sacar</button>` : ''}</div>`; }).join('') : '<span>—</span>'}
        ${lp.editReem ? `<div class="fila" style="gap:6px;margin-top:4px"><input class="in" id="lpReemIn" style="max-width:200px" placeholder="Código nuevo" onkeydown="if(event.key==='Enter')guardarReemLista('${esc(cod)}');if(event.key==='Escape'){lp.editReem=false;lpFicha()}">
            <button class="btn pri chico" onclick="guardarReemLista('${esc(cod)}')">＋ Agregar</button><button class="btn chico" onclick="lp.editReem=false;lpFicha()">Listo</button></div>`
          : `<button class="btn chico" style="margin-top:4px" onclick="lp.editReem=true;lpFicha();document.getElementById('lpReemIn').focus()">${reems.length ? '✎ Editar reemplazos' : '＋ Cargar'}</button>`}
      </span></div>
      ${deQuien.length ? r('Reemplaza a', deQuien.map(linkCod).join(', ')) : ''}
      ${sustLineaHtml(cod)}
    </div>
    ${nxDe.length && !nxs.length && !lp.editNx ? `<div class="lp-caja">${r('NEXPRO de', nxDe.map(c => `${linkCod(c)} <span class="lp-chico">${esc(infoArticulo(c).desc || '')}</span>`).join('<br>'))}</div>` : `<div class="lp-caja">
      <div class="lp-r" style="align-items:flex-start"><span class="lp-k">NEXPRO</span><span class="lp-s">:</span><span class="lp-v" style="flex:1">
        ${nxs.length ? nxs.map(c => { const x = infoNexproLista(c); const ai = infoArticulo(c); const usd = (x && Number(x[2])) || ai.usd;
          return `<div style="margin-bottom:3px">${linkCod(c)} <span class="lp-chico">${esc((x && x[1]) || ai.desc || '')}${usd ? ' · ' + plata(usd * S.dolar) : ''} · exist. ${fmt(stockPartes(ai).total || 0, 0)}</span>
            ${lp.editNx ? `<button class="btn chico rojo" onclick="sacarNxLista('${esc(cod)}','${esc(c)}')">Sacar</button>` : ''}</div>`; }).join('') : '<span>—</span>'}
        ${lp.editNx ? `<div class="fila" style="gap:6px;margin-top:4px"><input class="in" id="lpNxIn" style="max-width:200px" placeholder="Código NEXPRO" onkeydown="if(event.key==='Enter')guardarNxLista('${esc(cod)}');if(event.key==='Escape'){lp.editNx=false;lpFicha()}">
            <button class="btn pri chico" onclick="guardarNxLista('${esc(cod)}')">＋ Agregar</button><button class="btn chico" onclick="lp.editNx=false;lpFicha()">Listo</button></div>`
          : `<button class="btn chico" style="margin-top:4px" onclick="lp.editNx=true;lpFicha();document.getElementById('lpNxIn').focus()">${nxs.length ? '✎ Editar equivalentes' : '＋ Cargar'}</button>`}
      </span></div>
      ${nxDe.length ? r('NEXPRO de', nxDe.map(linkCod).join(', ')) : ''}
    </div>`}
    <div class="lp-caja">
      <div class="lp-r" style="align-items:flex-start"><span class="lp-k">Anotación</span><span class="lp-s">:</span><span class="lp-v" style="flex:1">
        <textarea class="in" id="lpNota" rows="2" placeholder="Escribí una nota y tocá Guardar (o Ctrl+Enter)" oninput="notaListaCambio()" onkeydown="if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();guardarNotaLista('${esc(cod)}')}">${esc(nota.texto)}</textarea>
        <span class="fila" style="margin-top:6px;gap:8px"><button class="btn chico" id="lpNotaBtn" disabled onclick="guardarNotaLista('${esc(cod)}')">💾 Guardar nota</button><span class="lp-chico" id="lpNotaEst">${nota.fecha ? 'Guardada ' + esc(nota.fecha) : ''}</span></span></span></div>
    </div>
    <div class="lp-caja fila" style="gap:8px">
      <span class="lp-k">Cantidad</span><span class="lp-cant"><button type="button" onclick="pasoCant('lpCant',-1)" title="Menos">−</button><input class="in" id="lpCant" type="number" min="1" value="1" onkeydown="if(event.key==='Enter'){event.preventDefault();alCarritoLista('${esc(cod)}');document.getElementById('lpQ').focus()}"><button type="button" onclick="pasoCant('lpCant',1)" title="Más">+</button></span>
      <button class="btn pri" onclick="alCarritoLista('${esc(cod)}');document.getElementById('lpQ').focus()">＋ Carrito</button>
      <span class="lp-chico">o en el buscador: <b>+${enCarr ? '' : ''}3</b> y Enter${enCarr ? ` · ya hay <b>${fmt(enCarr.cant, 0)}</b> en el carrito` : ''}</span>
    </div>`;
}
function notaListaCambio() {
  const b = document.getElementById('lpNotaBtn'); const e = document.getElementById('lpNotaEst');
  if (b) { b.disabled = false; b.classList.add('pri'); } if (e) { e.textContent = 'Sin guardar'; e.style.color = 'var(--amber)'; }
}
async function guardarNotaLista(cod) {
  const t = document.getElementById('lpNota'); if (!t) return;
  const b = document.getElementById('lpNotaBtn'); if (b) b.disabled = true;
  await guardarNota(cod, t.value);
  lpFicha(); document.getElementById('lpQ').focus();
}
async function guardarReemLista(viejo) {
  const n = limpiarCodigo((document.getElementById('lpReemIn') || {}).value || '');
  if (n.length < 2) { aviso('Poné el código nuevo', 'err'); return; }
  if (n === viejo) { aviso('Los dos códigos son iguales', 'err'); return; }
  if (!existeArticulo(n) && !confirm(`${n} no está en la lista ni en el stock. ¿Guardarlo igual?`)) return;
  if (!await sumarReemplazo(viejo, n)) return;
  lpFicha(); aviso(`Reemplazo guardado: ${viejo} → ${n}`, 'ok');
}
async function borrarReemLista(v, n) {
  if (!confirm(`¿Seguro que querés sacar el reemplazo ${v} → ${n}?\n\nDeja de ofrecerse en el cotizador para todos.`)) return;
  if (await sacarReemplazo(v, n)) lpFicha();
}
function alCarritoLista(cod, cant) {
  const n = cant || Math.max(1, parseInt((document.getElementById('lpCant') || {}).value) || 1);
  const c = leerCarrito(); const ya = c.find(x => x.cod === cod);
  if (ya) ya.cant += n; else c.push({ cod, cant: n });
  grabarCarrito(c); lpCarrito(); lpFicha();
  aviso(`${cod} × ${n} al carrito`, 'ok');
}
function lpCarrito() {
  const el = document.getElementById('lpCarrito'); if (!el) return;
  const c = leerCarrito();
  let sub = 0;
  const filas = c.map((x, i) => {
    const a = infoArticulo(x.cod); const pr = precioLista(a); sub += pr * x.cant;
    return `<div class="lp-item">
      <div style="min-width:0;flex:1"><a href="#" class="num" style="color:var(--amber)" onclick="verFichaLista('${esc(x.cod)}');return false">${esc(x.cod)}</a> ${a.D ? `<span class="muted" style="font-size:12px">D ${esc(a.D)}</span>` : ''}
        <div class="muted" style="font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(a.desc || '')}</div>
        <div style="font-size:12px">${pr ? plata(pr) + ' c/u' : '<span class="muted">sin precio</span>'}</div></div>
      <span class="lp-cant"><button type="button" onclick="cantCarrito(${i},${x.cant - 1})" title="Menos">−</button><input class="in" type="number" min="1" value="${x.cant}" onchange="cantCarrito(${i},this.value)"><button type="button" onclick="cantCarrito(${i},${x.cant + 1})" title="Más">+</button></span>
      <div class="der num" style="width:96px;font-size:13px">${pr ? plata(pr * x.cant) : '—'}</div>
      <button class="btn chico" title="Sacar del carrito" onclick="sacarCarrito(${i})">✕</button></div>`;
  }).join('');
  el.innerHTML = `<div class="panel" style="position:sticky;top:10px">
    <div class="fila" style="justify-content:space-between"><b style="font-size:16px">🛒 Carrito</b><span class="muted">${c.length} artículo${c.length === 1 ? '' : 's'}</span></div>
    <div style="max-height:52vh;overflow:auto;margin:8px 0">${filas || '<div class="muted" style="padding:12px 0">Vacío. En la ficha, poné la cantidad y Enter.</div>'}</div>
    ${c.length ? `<div style="border-top:1px solid var(--line);padding-top:8px">
      <div class="fila" style="justify-content:space-between"><span class="muted">Total lista sin IVA</span><b class="num">${plata(sub)}</b></div>
      <div class="fila" style="justify-content:space-between"><span class="muted">Total lista con IVA</span><b class="num">${plata(sub * IVA_LISTA)}</b></div>
      <div class="muted" style="font-size:11px;margin-top:2px">Precios de lista, sin descuentos: el descuento del cliente se aplica en el cotizador.</div></div>
    <div class="grid" style="gap:6px;margin-top:10px">
      <button class="btn pri" onclick="pasarCarrito('presupuesto')">＄ Pasar a presupuesto</button>
      <button class="btn azul" onclick="pasarCarrito('pedido')">☑ Pasar a armar pedido</button>
      <button class="btn rojo" onclick="vaciarCarrito()">Vaciar carrito</button></div>` : ''}</div>`;
}
function pasoRes(id, d) { const el = document.getElementById(id); if (!el) return; el.value = Math.max(1, (parseInt(el.value) || 0) + d); }
function pasoCant(id, d) { const el = document.getElementById(id); if (!el) return; el.value = Math.max(1, (parseInt(el.value) || 1) + d); }
function cantCarrito(i, v) { const c = leerCarrito(); if (!c[i]) return; c[i].cant = Math.max(1, parseInt(v) || 1); grabarCarrito(c); lpCarrito(); if (lp.ficha && !document.getElementById('lpFicha').contains(document.activeElement)) lpFicha(); }
function sacarCarrito(i) { const c = leerCarrito(); c.splice(i, 1); grabarCarrito(c); lpCarrito(); if (lp.ficha) lpFicha(); }
function vaciarCarrito() { if (!confirm('¿Vaciar el carrito?')) return; grabarCarrito([]); lpCarrito(); if (lp.ficha) lpFicha(); }

// Pasar el carrito a la ventana principal (la que abrió esta). Si no está abierta, se abre la app y lo toma al arrancar.
let _envioCarrito = null;
function pasarCarrito(destino) {
  const items = leerCarrito(); if (!items.length) return;
  const msg = { destino, items, ts: Date.now() }; _envioCarrito = msg.ts;
  try { localStorage.setItem('navicam_carrito_envio', JSON.stringify(msg)); } catch (e) {}
  const op = window.opener;
  let ok = false;
  // a presupuesto: siempre en una pestaña nueva, así la ventana principal no pierde lo que se estaba haciendo
  if (destino !== 'presupuesto') { try { if (op && !op.closed && typeof op.recibirCarrito === 'function') { op.focus(); op.setTimeout(() => op.recibirCarrito(msg), 50); ok = true; } } catch (e) {} }
  if (!ok) {
    let u = RAIZ_APP + '?carrito=1';
    try { const api = new URLSearchParams(location.search).get('api'); if (api) u += '&api=' + encodeURIComponent(api); } catch (e) {}
    window.open(u, '_blank');
  }
  aviso(destino === 'presupuesto' ? 'Abriendo el presupuesto en una pestaña nueva…' : 'Pasando el carrito a la ventana principal…');
}
function carritoRecibidoOk(ts) {
  if (!ts || ts !== _envioCarrito) return;
  _envioCarrito = null; grabarCarrito([]); lpCarrito(); if (lp.ficha) lpFicha();
  aviso('Carrito pasado ✓', 'ok');
}
window.addEventListener('storage', e => {
  if (MODO_LISTA && e.key === 'navicam_carrito_ok') { try { carritoRecibidoOk(JSON.parse(e.newValue).ts); } catch (x) {} }
  if (MODO_LISTA && e.key === 'navicam_carrito') { lpCarrito(); }
});

// En la ventana principal: recibe el carrito
function recibirCarrito(msg) {
  if (!msg || !Array.isArray(msg.items) || !msg.items.length) return;
  try { window.focus(); } catch (e) {}
  let hecho = false;
  if (msg.destino === 'presupuesto') {
    if (S.borrador && S.borrador.items.length && !confirm(`El cotizador ya tiene ${S.borrador.items.length} artículos. ¿Agregar los ${msg.items.length} del carrito a esos? (Cancelar = no pasar nada)`)) { aviso('No se pasó el carrito'); return; }
    if (vista === 'pedido' && typeof salirDelPedido === 'function' && !salirDelPedido()) return;
    if (!S.borrador) S.borrador = borradorVacio();
    msg.items.forEach(x => agregarSinPintar(x.cod, Number(x.cant) || 1));
    guardar('borrador');
    if (vista === 'cotizador') pintar(); else ir('cotizador');
    aviso(`${msg.items.length} artículos del carrito pasados al cotizador. Elegí el cliente para los descuentos.`, 'ok');
    hecho = true;
  } else {
    hecho = !!cargarEnPedido(msg.items.map(x => ({ cod: x.cod, cant: Number(x.cant) || 1 })), '', 'el carrito');
  }
  if (hecho) { try { localStorage.removeItem('navicam_carrito_envio'); localStorage.setItem('navicam_carrito_ok', JSON.stringify({ ts: msg.ts, t: Date.now() })); } catch (e) {} }
}
// Si la app se abrió desde la lista de precios para recibir el carrito
function carritoPendienteAlArrancar() {
  if (MODO_LISTA) return;
  let pedidoCarrito = false; try { pedidoCarrito = new URLSearchParams(location.search).has('carrito'); } catch (e) {}
  if (!pedidoCarrito) return;
  let msg = null; try { msg = JSON.parse(localStorage.getItem('navicam_carrito_envio') || 'null'); } catch (e) {}
  try { history.replaceState(null, '', location.pathname + location.search.replace(/[?&]carrito=1/, '').replace(/^&/, '?')); } catch (e) {}
  if (msg && Date.now() - msg.ts < 10 * 60 * 1000) setTimeout(() => recibirCarrito(msg), 300);
}

// ---- edición desde la ficha: descripción, ubicación y sobre stock
async function guardarNombreLista(cod) {
  const v = String((document.getElementById('lpNomIn') || {}).value || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const a = infoArticulo(cod);
  if (!v) { aviso('Escribí la descripción', 'err'); return; }
  if (v === a.desc) { lp.editNombre = false; lpFicha(); return; }
  if (v === a.descSistema) { await volverNombreSistema(cod, true); return; }
  const doc = { id: cod, desc: v, original: a.descSistema, fecha: hoyISO().split('-').reverse().join('/') };
  if (!await docGuardar('nombres', doc, { tipo: 'Descripción', detalle: `${cod}: “${a.desc}” → “${v}”` })) return;
  S.nombres[cod] = doc; guardar('nombres'); lp.editNombre = false; lpFicha(); lpResultados(); lpCarrito();
  aviso('Descripción guardada. Al cargar el Excel del sistema no se pisa.', 'ok');
}
async function volverNombreSistema(cod, sinPreguntar) {
  if (!S.nombres[cod]) { lp.editNombre = false; lpFicha(); return; }
  if (!sinPreguntar && !confirm(`¿Volver a la descripción del sistema?\n\n${infoArticulo(cod).descSistema}`)) return;
  if (!await docBorrar('nombres', cod, { tipo: 'Descripción', detalle: `${cod}: vuelve a la del sistema` })) return;
  delete S.nombres[cod]; guardar('nombres'); lp.editNombre = false; lpFicha(); lpCarrito();
}
async function guardarUbicLista(cod) {
  const v = String((document.getElementById('lpUbIn') || {}).value || '').trim().toUpperCase();
  const st = stockIdx.get(cod);   // puede no estar en el stock (sin existencia): igual se guarda la ubicación
  if (!v) { aviso('Escribí la ubicación', 'err'); return; }
  const ant = S.ubicCambios[cod] || (st ? st[3] : '');
  if (v === ant) { lp.editUbic = false; lpFicha(); return; }
  const r = await remoto({ tipo: 'cambiarUbicacion', codigo: cod, anterior: ant, nueva: v, nota: 'desde la lista de precios' }, 'Guardando ubicación…');
  if (!r) return;
  S.ubicCambios[cod] = v; guardar('ubicCambios'); lp.editUbic = false; lpFicha();
  aviso('Ubicación guardada. Si el sistema trae otra al cargar el Excel, manda la del sistema.', 'ok');
}
async function guardarSobreLista(id) {
  const x = S.sobre.find(y => y.id === id); if (!x) return;
  const n = Math.max(0, parseInt((document.getElementById('lpSob_' + id) || {}).value) || 0);
  if (n === x.cant) { aviso('No hay cambios'); return; }
  if (n === 0) return sacarSobreLista(id);
  if (!await remoto({ tipo: 'editarItem', cajon: x.cajon, codigo: x.cod, cantidad: n, ubicacion: x.ubic, nota: 'desde la lista de precios' }, 'Guardando…')) return;
  lpFicha(); aviso(`${x.cajon}: ${x.cod} ahora tiene ${n} u.`, 'ok');
}
// "Saqué 20": resta del cajón sin hacer la cuenta
async function restarSobreLista(id, sumar) {
  const x = S.sobre.find(y => y.id === id); if (!x) return;
  const r = parseInt((document.getElementById('lpRes_' + id) || {}).value) || 0;
  if (!(r > 0)) { aviso(sumar ? 'Poné cuántas agregaste' : 'Poné cuántas sacaste', 'err'); return; }
  if (sumar) {
    if (!await remoto({ tipo: 'editarItem', cajon: x.cajon, codigo: x.cod, cantidad: x.cant + r, ubicacion: x.ubic, nota: `sumadas ${r} u. desde la lista de precios` }, 'Guardando…')) return;
    lpFicha(); aviso(`${x.cajon}: ${x.cod} tenía ${x.cant}, se sumaron ${r} → quedan ${x.cant + r} u.`, 'ok'); return;
  }
  if (r > x.cant) { aviso(`En ${x.cajon} hay ${x.cant}: no se pueden restar ${r}`, 'err'); return; }
  const n = x.cant - r;
  if (n === 0) { if (!confirm(`Restando ${r} el cajón queda en 0: ¿sacar ${x.cod} de ${x.cajon}?`)) return;
    if (!await remoto({ tipo: 'eliminarItem', cajon: x.cajon, codigo: x.cod, nota: `restadas ${r} u. desde la lista de precios` }, 'Guardando…')) return;
    lpFicha(); aviso(`${x.cod}: se restaron ${r} y salió de ${x.cajon}`, 'ok'); return; }
  if (!await remoto({ tipo: 'editarItem', cajon: x.cajon, codigo: x.cod, cantidad: n, ubicacion: x.ubic, nota: `restadas ${r} u. desde la lista de precios` }, 'Guardando…')) return;
  lpFicha(); aviso(`${x.cajon}: ${x.cod} tenía ${x.cant}, se restaron ${r} → quedan ${n} u.`, 'ok');
}
async function sacarSobreLista(id) {
  const x = S.sobre.find(y => y.id === id); if (!x) return;
  if (!confirm(`¿Sacar ${x.cod} de ${x.cajon}? (tiene ${x.cant} u.)`)) return;
  if (!await remoto({ tipo: 'eliminarItem', cajon: x.cajon, codigo: x.cod, nota: 'desde la lista de precios' }, 'Guardando…')) return;
  lpFicha(); aviso(`${x.cod} salió de ${x.cajon}`, 'ok');
}
async function agregarSobreLista(cod) {
  const cajon = (document.getElementById('lpSobCaj') || {}).value; const n = Math.max(1, parseInt((document.getElementById('lpSobNueva') || {}).value) || 1);
  if (!cajon) { aviso('No hay otro cajón para elegir', 'err'); return; }
  const a = infoArticulo(cod);
  if (!await remoto({ tipo: 'agregarItem', cajon, codigo: cod, cantidad: n, ubicacion: a.ubic && a.ubic !== '-' ? a.ubic : '-', nota: 'desde la lista de precios' }, 'Guardando…')) return;
  lpFicha(); aviso(`${cod} agregado a ${cajon}: ${n} u.`, 'ok');
}

async function guardarNxLista(cod) {
  const n = limpiarCodigo((document.getElementById('lpNxIn') || {}).value || '');
  if (n.length < 2) { aviso('Poné el código NEXPRO', 'err'); return; }
  if (n === cod) { aviso('Es el mismo código', 'err'); return; }
  if (!existeArticulo(n) && !infoNexproLista(n) && !confirm(`${n} no está en la lista ni en el stock. ¿Guardarlo igual?`)) return;
  if (!await sumarEquivNx(cod, n)) return;
  lpFicha(); aviso(`Equivalente NEXPRO guardado: ${cod} → ${n}`, 'ok');
}
async function sacarNxLista(cod, n) {
  if (!confirm(`¿Seguro que querés sacar el equivalente NEXPRO ${n} de ${cod}?\n\nDeja de ofrecerse en el cotizador para todos.`)) return;
  if (await sacarEquivNx(cod, n)) lpFicha();
}
