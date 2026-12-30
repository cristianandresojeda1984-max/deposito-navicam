// Servidor compartido de la app Depósito Navicam (Google Apps Script).
// Todos los datos viven en la planilla "Navicam App Datos" del Drive de la cuenta dueña del script.
// La planilla se puede editar a mano: los teléfonos toman los cambios en la próxima sincronización.
// Implementado como "Aplicación web" (Ejecutar como: yo · Acceso: cualquiera).

const NOMBRE_PLANILLA = 'Navicam App Datos';
const CARPETA_DATOS = 'Navicam App Datos';
const MAX_REGISTRO = 2000;
const MAX_REPETIDOS_GUARDADOS = 150;
const TAM_PARTE = 3000;

const HOJAS = {
  dolar: 'Dólar', stock: 'Stock', precios: 'Precios', sobre: 'Sobre Stock',
  cajones: 'Cajones', registro: 'Registro', ultimo: '_ultimo_excel_stock',
  repos: 'Reposicionados', nexpro: 'NEXPRO',
  clientes: 'Clientes', presupuestos: 'Presupuestos', agenda: 'Agenda', notas: 'Anotaciones',
  reemplazos: 'Reemplazos', motivos: 'Motivos', ajustes: 'Ajustes', articulos: 'Artículos propios', pedidos: 'Pedidos', sugerencias: 'Sugerencias', nombres: 'Nombres editados', equivnx: 'Equivalencias NEXPRO',
  portales: 'Listas de clientes', pedidoscli: 'Pedidos de clientes', sugcli: 'Sugerencias de clientes', notascli: 'Notas de clientes', papelera: 'Papelera', iveco: 'Consultas Iveco',
  ocs: 'Órdenes de compra', ivecoped: 'Pedidos Iveco',
  pediv: 'Pedidos diarios', clibase: 'Base clientes', vperd: 'Ventas perdidas', ivecosust: 'Sustituciones Iveco', ivecocompra: 'Ultimas compras Iveco', reservas: 'Reservas', ocinf: 'Informes OC'
};
// Tablas de "documentos" (una fila por registro, primera columna = ID). Se pueden editar a mano.
// [campo, encabezado, tipo]  tipo: '' texto · 'n' número · 'j' JSON · 'b' sí/no
const TABLAS = {
  clientes: [['id', 'ID'], ['nombre', 'Cliente'], ['categoria', 'Categoría'], ['d5', 'D5'], ['d6', 'D6'], ['d7', 'D7'], ['d8', 'D8'], ['d9', 'D9'],
    ['cuit', 'CUIT'], ['localidad', 'Localidad'], ['contacto', 'Contacto'], ['cumple', 'Cumpleaños'], ['whatsapp', 'WhatsApp'], ['pago', 'Forma de pago'], ['notas', 'Notas']],
  presupuestos: [['id', 'ID'], ['num', 'N°', 'n'], ['fecha', 'Fecha'], ['clienteNombre', 'Cliente'], ['estadoTxt', 'Estado'], ['totalSinIva', 'Total + IVA', 'n'],
    ['vendidoSinIva', 'Vendido + IVA', 'n'], ['hasta', 'Válido hasta'], ['validezDias', 'Días de validez', 'n'], ['dolar', 'Dólar', 'n'], ['motivos', 'Motivos no venta'],
    ['notas', 'Observaciones'], ['clienteId', 'ID cliente'], ['categoria', 'Categoría'], ['estado', 'Estado interno'], ['cierre', 'Cierre', 'j'],
    ['escala', 'Escala', 'j'], ['items', 'Ítems', 'j'], ['historial', 'Historial', 'j'], ['creado', 'Creado', 'n'], ['opciones', 'Opciones', 'j'], ['vendedor', 'Presupuestador']],
  agenda: [['id', 'ID'], ['fecha', 'Fecha'], ['texto', 'Qué es'], ['clienteNombre', 'Cliente'], ['anual', 'Todos los años', 'b'], ['clienteId', 'ID cliente']],
  notas: [['id', 'Código'], ['texto', 'Anotación'], ['fecha', 'Fecha'], ['ts', 'TS', 'n']],
  reemplazos: [['id', 'Código pedido'], ['nuevo', 'Código nuevo']],
  motivos: [['id', 'Motivo'], ['orden', 'Orden', 'n']],
  ajustes: [['id', 'Clave'], ['valor', 'Valor']],
  // Artículos que no son de Iveco: los cargan ellos y no los toca ninguna importación
  articulos: [['id', 'Código'], ['desc', 'Descripción'], ['tipo', 'Tipo (PI/PN)'], ['ubic', 'Ubicación'], ['stock', 'Stock', 'n'], ['precio', 'Precio $ sin IVA', 'n'], ['fecha', 'Actualizado']],
  // Pedidos para armar en el pañol (lo que se sacó de cada renglón va en Ítems)
  pedidos: [['id', 'ID'], ['num', 'N°', 'n'], ['fecha', 'Fecha'], ['cliente', 'Cliente'], ['estado', 'Estado'], ['resumen', 'Resumen'], ['items', 'Ítems', 'j'], ['creado', 'Creado', 'n']],
  // Sugerencias y correcciones que deja cualquiera que use la app
  // Descripciones editadas en la app: tienen prioridad sobre la del sistema y no se pisan al cargar el Excel
  // Equivalencias NEXPRO editables en la app (se cargaron una vez desde la hoja NEXPRO de la lista de precios)
  // Listas de precios para clientes: cada cliente entra con su link (token) y ve solo lo suyo
  portales: [['id', 'ID cliente'], ['nombre', 'Cliente'], ['token', 'Clave del link'], ['activo', 'Activo', 'b'], ['verStock', 'Ve cantidades', 'b'], ['sinD', '% sin código de descuento', 'n'], ['creado', 'Creado', 'n'], ['verIveco', 'Consulta stock Iveco', 'b'], ['verSto', 'Ve stock Santo Tomé', 'b']],
  pedidoscli: [['id', 'ID'], ['num', 'N°', 'n'], ['fecha', 'Fecha'], ['clienteId', 'ID cliente'], ['clienteNombre', 'Cliente'], ['estado', 'Estado'], ['obs', 'Observaciones / OC'], ['items', 'Ítems', 'j'],
    ['totalLista', 'Total lista sin IVA', 'n'], ['totalCliente', 'Total cliente sin IVA', 'n'], ['respuesta', 'Respuesta'], ['creado', 'Creado', 'n'], ['leido', 'Leído', 'b'], ['leidoPor', 'Abierto por'], ['leidoEn', 'Abierto el'], ['cargadoPor', 'Cargado por']],
  sugcli: [['id', 'ID'], ['fecha', 'Fecha'], ['clienteId', 'ID cliente'], ['clienteNombre', 'Cliente'], ['cod', 'Código'], ['sugerido', 'Sugiere'], ['comentario', 'Comentario'], ['estado', 'Estado'], ['creado', 'Creado', 'n']],
  notascli: [['id', 'ID'], ['clienteId', 'ID cliente'], ['cod', 'Código'], ['texto', 'Nota'], ['fecha', 'Fecha']],
  iveco: [['id', 'Código'], ['estado', 'Estado'], ['stock', 'Stock Iveco', 'n'], ['desc', 'Descripción'], ['lista', 'Lista Iveco', 'n'], ['neto', 'Neto Iveco', 'n'], ['obs', 'Observación'], ['pedido', 'Pedido', 'n'], ['respondido', 'Respondido', 'n'], ['por', 'Pedido por']],
  // Órdenes de compra de clientes: renglones con N° de pedido, seguimiento y facturas (en Renglones, JSON)
  ocs: [['id', 'ID'], ['oc', 'N° OC'], ['clienteNombre', 'Cliente'], ['fecha', 'Fecha'], ['mp', 'Máquina parada', 'b'], ['estado', 'Estado'], ['pendientes', 'Unid. pendientes', 'n'],
    ['obs', 'Observaciones'], ['clienteId', 'ID cliente'], ['anulada', 'Anulada', 'b'], ['items', 'Renglones', 'j'], ['historial', 'Historial', 'j'], ['creado', 'Creado', 'n'], ['historica', 'Histórica (vieja, sin deuda)', 'b']],
  // Estado de un código dentro de un pedido a Iveco (RO…), consultado en CSPS por el Consultor de la PC de Cristian
  // Pedidos diarios a Iveco: un renglón por fila. RO vacío = el pedido que se está armando
  pediv: [['id', 'ID'], ['ro', 'Nro PEDIDO'], ['tipo', 'Tipo'], ['cant', 'CANTIDAD', 'n'], ['cod', 'CODIGO'], ['desc', 'Descripción'], ['cliente', 'CLIENTE'], ['tel', 'TELEFONO'],
    ['vend', 'VENDEDOR'], ['fecha', 'FECHA'], ['cerrado', 'Cerrado'], ['modelo', 'Modelo'], ['chasis', 'Chasis'], ['obs', 'Obs.'], ['creado', 'Creado', 'n'], ['llego', 'Llegó'], ['entr', 'Entregado'], ['entrSv', 'Versión stock al entregar', 'n'], ['nroCli', 'Nro cliente'], ['destino', 'Taller / Mostrador'], ['impreso', 'Impreso / pedido', 'n'], ['impresoPor', 'Impreso por']],
  // Ventas perdidas: lo que pidió un cliente y no teníamos (o no se vendió por precio). Valor en USD de lista
  vperd: [['id', 'ID'], ['fecha', 'Fecha'], ['cliente', 'Cliente'], ['clienteId', 'ID cliente'], ['cod', 'Código'], ['desc', 'Descripción'], ['pedida', 'Pedida', 'n'], ['stock', 'Stock que había', 'n'],
    ['perdida', 'Cantidad perdida', 'n'], ['usd', 'Lista USD c/u', 'n'], ['valorUsd', 'Valor perdido USD', 'n'], ['motivo', 'Motivo'], ['origen', 'Origen'], ['presuId', 'ID presupuesto'], ['por', 'Cargó'], ['obs', 'Observación'], ['creado', 'Creado', 'n']],
  reservas: [['id', 'ID'], ['cod', 'Código'], ['desc', 'Descripción'], ['cliente', 'Cliente'], ['tel', 'Teléfono'], ['cant', 'Cantidad', 'n'], ['precio', 'Precio pactado c/u ($ + IVA)', 'n'], ['dias', 'Días', 'n'],
    ['desde', 'Desde'], ['vence', 'Vence'], ['vend', 'Vendedor'], ['estado', 'Estado'], ['cerrado', 'Cerrada el'], ['obs', 'Observación'], ['creado', 'Creado', 'n'], ['lista', 'P.Vta. lista c/u', 'n'], ['dto', 'Descuento %', 'n']],
  ocinf: [['id', 'ID'], ['tipo', 'Tipo'], ['num', 'Número', 'n'], ['fecha', 'Fecha'], ['nombre', 'Nombre'], ['por', 'Por'], ['resumen', 'Resumen'], ['datos', 'Datos', 'j'], ['creado', 'Creado', 'n'], ['editado', 'Editado', 'n']],
  // Sustituciones de Iveco (Consulta General de Referencia): se consulta una sola vez por código
  // Última compra a Iveco de cada código (Líneas de Pedidos de CSPS): vale un día
  ivecocompra: [['id', 'Código'], ['estado', 'Estado'], ['fecha', 'Fecha factura'], ['pedido_n', 'Pedido'], ['cant', 'Cantidad', 'n'], ['neto', 'Neto USD', 'n'], ['bruto', 'Bruto USD', 'n'], ['dto', 'Dto CSPS %', 'n'], ['obs', 'Obs.'], ['pedido', 'Pedido el', 'n'], ['respondido', 'Respondido', 'n']],
  ivecosust: [['id', 'Código'], ['estado', 'Estado'], ['sucesores', 'Sucesor (código nuevo)'], ['antecesores', 'Antecesor (código viejo)'], ['deNota', 'Reemplazo según nota'], ['nota', 'Nota de Iveco'], ['obs', 'Obs.'], ['pedido', 'Pedido', 'n'], ['respondido', 'Respondido', 'n']],
  ivecoped: [['id', 'Pedido|Código'], ['ro', 'Pedido'], ['cod', 'Código'], ['estado', 'Estado consulta'], ['situacion', 'Situación en Iveco'], ['pedida', 'Pedida', 'n'],
    ['despachada', 'Despachada', 'n'], ['detalle', 'Remitos / facturas'], ['estIveco', 'Estado CSPS'], ['obs', 'Observación'], ['pedido', 'Pedido', 'n'], ['respondido', 'Respondido', 'n']],
  papelera: [['id', 'ID'], ['tabla', 'Tabla'], ['docId', 'ID original'], ['fecha', 'Borrado el'], ['por', 'Borrado por'], ['resumen', 'Qué era'], ['doc', 'Contenido', 'j'], ['creado', 'Creado', 'n']],
  equivnx: [['id', 'Código Iveco'], ['nexpro', 'Códigos NEXPRO'], ['fecha', 'Fecha']],
  nombres: [['id', 'Código'], ['desc', 'Descripción editada'], ['original', 'Descripción del sistema (al editar)'], ['fecha', 'Fecha']],
  sugerencias: [['id', 'ID'], ['fecha', 'Fecha'], ['nombre', 'Quién'], ['seccion', 'Sección'], ['texto', 'Sugerencia'], ['estado', 'Estado'], ['respuesta', 'Respuesta'], ['creado', 'Creado', 'n'], ['imagenes', 'Capturas (IDs en Drive)', 'j']]
};

const ENC = {
  stock: ['Codigo', 'Descripcion', 'Ubicacion', 'Stock', 'Precio sistema USD', 'Stock Santo Tomé'],
  precios: ['Codigo', 'Precio USD', 'Descuento', 'Descripcion'],
  sobre: ['Cajon', 'Codigo', 'Cantidad', 'Ubicacion'],
  cajones: ['Cajon'],
  registro: ['Fecha', 'Tipo', 'Detalle', 'Dispositivo', 'ID', 'Resultado', 'TS', 'Nota'],
  ultimo: ['Codigo', 'Ubicacion'],
  repos: ['Codigo', 'Mes del cambio'],
  nexpro: ['Codigo Iveco', 'Codigo NEXPRO', 'Descripcion', 'Precio USD', 'D', 'Aplicacion'],
  clibase: ['Nro Cliente', 'Cliente', 'CUIT', 'Localidad', 'Codigo Postal', 'Provincia']
};
const ENC_TABLAS = {};
Object.keys(TABLAS).forEach(t => { ENC[t] = TABLAS[t].map(c => c[1]); });
// Columnas que se guardan como texto (para no perder ceros ni convertir códigos en números)
const COLS_TEXTO = { stock: [1, 3], precios: [1, 3], sobre: [1, 2, 4], cajones: [1], ultimo: [1, 2], repos: [1, 2], nexpro: [1, 2, 3, 5, 6], clibase: [1, 2, 3, 4, 5, 6] };
Object.keys(TABLAS).forEach(t => { COLS_TEXTO[t] = []; TABLAS[t].forEach((c, i) => { if (c[2] !== 'n') COLS_TEXTO[t].push(i + 1); }); });
// Tablas grandes que se bajan por partes
const GRANDES = ['stock', 'precios', 'repos', 'nexpro', 'clibase'];

// ---------- utilidades ----------
function props() { return PropertiesService.getScriptProperties(); }

function ahoraTexto() {
  return Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm');
}

function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function txt(v) {
  const s = String(v === undefined || v === null ? '' : v);
  return /^[=+]/.test(s) ? "'" + s : s;   // evita que Sheets lo tome como fórmula
}

function cod(v) {
  let s = String(v === undefined || v === null ? '' : v).trim().toUpperCase();
  if (/^\d+\.0+$/.test(s)) s = s.split('.')[0];
  return s;
}

function hashTexto(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
  return String(h);
}

// Almacenamiento grande en propiedades (solo para parches de ubicación y datos viejos)
function leerGrande(clave, porDefecto) {
  const p = props();
  const n = Number(p.getProperty(clave + '_n') || 0);
  if (!n) return porDefecto;
  let s = '';
  for (let i = 0; i < n; i++) s += p.getProperty(clave + '_' + i) || '';
  try { return JSON.parse(s); } catch (e) { return porDefecto; }
}

function guardarGrande(clave, valor) {
  const p = props();
  const s = JSON.stringify(valor);
  const partes = [];
  for (let i = 0; i < s.length; i += TAM_PARTE) partes.push(s.slice(i, i + TAM_PARTE));
  if (partes.length === 0) partes.push('');
  const anterior = Number(p.getProperty(clave + '_n') || 0);
  const obj = {};
  partes.forEach((x, i) => { obj[clave + '_' + i] = x; });
  obj[clave + '_n'] = String(partes.length);
  p.setProperties(obj);
  for (let i = partes.length; i < anterior; i++) p.deleteProperty(clave + '_' + i);
}

// ---------- planilla ----------
let _ss = null;
// La planilla de datos es SIEMPRE esta. Nunca se crea otra sola: si Google no responde, se reintenta y si no, da error
// (antes, un corte de Google hacía que se creara una planilla vacía y la app quedaba sin datos).
const PLANILLA_ID_FIJA = '11y0MPVc8g7r---kzNicDt8kyacip8ehUtvnxS1-sE58';
function planilla() {
  if (_ss) return _ss;
  const p = props();
  const id = PLANILLA_ID_FIJA || p.getProperty('planilla_id');
  let error = null;
  for (let i = 0; i < 3 && !_ss; i++) {
    try { _ss = SpreadsheetApp.openById(id); }
    catch (e) { error = e; Utilities.sleep(1500 * (i + 1)); }
  }
  if (!_ss) throw new Error('Google no respondió al abrir la planilla de datos. Probá de nuevo en un momento. (' + error + ')');
  if (p.getProperty('planilla_id') !== id) p.setProperty('planilla_id', id);
  rescateUnaVez(p);
  return _ss;
}
// Después de volver a la planilla buena: subir todas las versiones para que cada dispositivo baje todo de nuevo
function rescateUnaVez(p) {
  if (p.getProperty('rescate_2026_10_16') === 'si') return;
  p.setProperty('rescate_2026_10_16', 'si');
  ['stock', 'precios', 'repos'].forEach(t => subirVersion(t, {}));
  Object.keys(TABLAS).forEach(t => subirVersion('t_' + t, {}));
}

const _hojas = {};
function hoja(clave) {
  if (_hojas[clave]) return _hojas[clave];
  const ss = planilla();
  let h = ss.getSheetByName(HOJAS[clave]);
  if (h) {
    // hojas creadas con una versión anterior: agregar las columnas nuevas
    const enc = ENC[clave];
    if (enc && h.getMaxColumns() < enc.length) {
      const desde = h.getMaxColumns();
      h.insertColumnsAfter(desde, enc.length - desde);
      h.getRange(1, desde + 1, 1, enc.length - desde).setValues([enc.slice(desde)]).setFontWeight('bold');
    } else if (enc && h.getLastRow() >= 1) {
      // columnas nuevas al final con el encabezado vacío: ponerle el nombre
      const fila = h.getRange(1, 1, 1, enc.length).getValues()[0];
      enc.forEach((e, i) => { if (fila[i] === '' && i >= fila.findIndex(x => x === '')) h.getRange(1, i + 1).setValue(e).setFontWeight('bold'); });
    }
    _hojas[clave] = h;
    return h;
  }
  h = ss.insertSheet(HOJAS[clave]);
  if (clave === 'dolar') {
    h.getRange(1, 1, 2, 2).setValues([['Dólar', 1250], ['Actualizado', '']]);
    h.getRange(1, 1, 2, 1).setFontWeight('bold');
  } else {
    const enc = ENC[clave];
    h.getRange(1, 1, 1, enc.length).setValues([enc]).setFontWeight('bold');
    h.setFrozenRows(1);
    if (h.getMaxColumns() > enc.length) h.deleteColumns(enc.length + 1, h.getMaxColumns() - enc.length);
    (COLS_TEXTO[clave] || []).forEach(c => h.getRange(1, c, h.getMaxRows(), 1).setNumberFormat('@'));
  }
  if (clave === 'ultimo') h.hideSheet();
  _hojas[clave] = h;
  return h;
}

function leerTabla(clave) {
  const h = hoja(clave);
  const ultima = h.getLastRow();
  if (ultima < 2) return [];
  return h.getRange(2, 1, ultima - 1, ENC[clave].length).getValues()
    .filter(r => r.some(c => c !== '' && c !== null));
}

function escribirTabla(clave, filas) {
  const h = hoja(clave);
  const n = ENC[clave].length;
  const ultima = h.getLastRow();
  if (ultima >= 2) h.getRange(2, 1, ultima - 1, n).clearContent();
  if (!filas.length) return;
  const necesarias = filas.length + 1;
  if (h.getMaxRows() < necesarias) h.insertRowsAfter(h.getMaxRows(), necesarias - h.getMaxRows());
  (COLS_TEXTO[clave] || []).forEach(c => h.getRange(2, c, filas.length, 1).setNumberFormat('@'));
  h.getRange(2, 1, filas.length, n).setValues(filas);
}

// ---------- dólar ----------
function leerDolar() {
  const v = hoja('dolar').getRange(1, 2, 2, 1).getValues();
  const fecha = v[1][0] instanceof Date
    ? Utilities.formatDate(v[1][0], 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm') : String(v[1][0] || '');
  return { dolar: Number(v[0][0]) || 1250, fecha: fecha };
}

function guardarDolar(v) {
  const valor = parseFloat(v);
  if (!(valor > 0) || valor > 100000000) return { ok: false, error: 'valor inválido' };
  const fecha = ahoraTexto();
  hoja('dolar').getRange(1, 2, 2, 1).setValues([[valor], [fecha]]);
  return { ok: true, dolar: valor, fecha: fecha };
}

// ---------- metas (versiones de stock / precios para que los teléfonos sepan cuándo bajar) ----------
function leerMeta(tipo) { return JSON.parse(props().getProperty('meta_' + tipo) || 'null'); }

function subirVersion(tipo, datos) {
  const ant = leerMeta(tipo) || {};
  const meta = Object.assign({}, ant, datos || {}, { version: (ant.version || 0) + 1, fecha: ahoraTexto() });
  props().setProperty('meta_' + tipo, JSON.stringify(meta));
  return meta;
}

// Disparador instalable: una edición manual en la planilla avisa a los teléfonos
function alEditar(e) {
  try {
    const nombre = e.range.getSheet().getName();
    if (nombre === HOJAS.stock) {
      subirVersion('stock', { archivo: 'edición manual en Drive' });
      guardarGrande('ubic', {});
    } else if (nombre === HOJAS.precios) {
      subirVersion('precios', { archivo: 'edición manual en Drive' });
    } else {
      Object.keys(HOJAS).forEach(k => {
        if (HOJAS[k] !== nombre) return;
        if (TABLAS[k]) subirVersion('t_' + k, { archivo: 'edición manual en Drive' });
        else if (k === 'repos' || k === 'nexpro') subirVersion(k, { archivo: 'edición manual en Drive' });
      });
    }
  } catch (err) {}
}

// ---------- sobre stock ----------
function leerSobre() {
  const items = leerTabla('sobre').map(r => ({
    CAJON: String(r[0]).trim().toUpperCase(), CODIGO: cod(r[1]),
    CANTIDAD: parseInt(r[2]) || 0, UBICACION: String(r[3] || '').trim() || '-'
  })).filter(x => x.CAJON && x.CODIGO);
  const cajones = [];
  leerTabla('cajones').forEach(r => { const c = String(r[0]).trim().toUpperCase(); if (c && cajones.indexOf(c) === -1) cajones.push(c); });
  items.forEach(x => { if (cajones.indexOf(x.CAJON) === -1) cajones.push(x.CAJON); });
  const sobre = { cajones: cajones, items: items };
  sobre.version = hashTexto(JSON.stringify(sobre));
  return sobre;
}

function guardarSobre(sobre) {
  const orden = {};
  sobre.cajones.forEach((c, i) => { orden[c] = i; });
  const items = sobre.items.slice().sort((a, b) => (orden[a.CAJON] - orden[b.CAJON]));
  escribirTabla('sobre', items.map(x => [txt(x.CAJON), txt(x.CODIGO), x.CANTIDAD, txt(x.UBICACION)]));
  escribirTabla('cajones', sobre.cajones.map(c => [txt(c)]));
  sobre.version = hashTexto(JSON.stringify({ cajones: sobre.cajones, items: items }));
}

// ---------- registro ----------
function leerRegistro(max) {
  return leerTabla('registro').slice(0, max || 500).map(r => {
    let resultado = null;
    try { resultado = r[5] ? JSON.parse(r[5]) : null; } catch (e) {}
    return { fecha: String(r[0]), tipo: String(r[1]), detalle: String(r[2]), dispositivo: String(r[3]), id: String(r[4]), resultado: resultado, ts: Number(r[6]) || 0, nota: String(r[7] || '') };
  });
}

function buscarEnRegistro(id) {
  const h = hoja('registro');
  const ultima = h.getLastRow();
  if (ultima < 2) return null;
  const ids = h.getRange(2, 5, ultima - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === id) {
      const r = h.getRange(i + 2, 1, 1, ENC.registro.length).getValues()[0];
      let resultado = null;
      try { resultado = r[5] ? JSON.parse(r[5]) : null; } catch (e) {}
      return { fecha: String(r[0]), tipo: String(r[1]), detalle: String(r[2]), dispositivo: String(r[3]), id: id, resultado: resultado, ts: Number(r[6]) || 0, nota: String(r[7] || '') };
    }
  }
  return null;
}

function agregarRegistro(entrada) {
  const h = hoja('registro');
  let res = entrada.resultado ? JSON.stringify(entrada.resultado) : '';
  if (res.length > 45000) {
    const r2 = Object.assign({}, entrada.resultado);
    delete r2.listaRepetidos; delete r2.conflictosUbicacion;
    res = JSON.stringify(r2);
  }
  h.insertRowBefore(2);
  h.getRange(2, 1, 1, ENC.registro.length).setValues([[entrada.fecha, entrada.tipo, txt(entrada.detalle), entrada.dispositivo, entrada.id, res, entrada.ts, txt(entrada.nota || '')]]);
  const ultima = h.getLastRow();
  if (ultima > MAX_REGISTRO + 1) h.deleteRows(MAX_REGISTRO + 2, ultima - MAX_REGISTRO - 1);
}

// ---------- stock / precios ----------
function leerUbicaciones() { return leerGrande('ubic', {}); }

function datosStock() {
  return leerTabla('stock').map(r => [cod(r[0]), String(r[1] || '').trim(), String(r[3] === '' ? '-' : r[3]), String(r[2] || '').trim() || '-', Number(r[4]) > 0 ? Number(r[4]) : '']);
}

function datosPrecios() {
  const p = {};
  leerTabla('precios').forEach(r => { const c = cod(r[0]); if (c) p[c] = [Number(r[1]) || 0, String(r[3] || '').trim(), String(r[2] || '').trim() || '-']; });
  return p;
}

// ---------- tablas de documentos ----------
function filaADoc(t, r) {
  const d = {};
  TABLAS[t].forEach((c, i) => {
    const v = r[i];
    if (c[2] === 'n') d[c[0]] = v === '' || v === null ? null : Number(v);
    else if (c[2] === 'j') { try { d[c[0]] = v ? JSON.parse(v) : null; } catch (e) { d[c[0]] = null; } }
    else if (c[2] === 'b') d[c[0]] = v === true || /^(si|sí|true|1|x)$/i.test(String(v).trim());
    else d[c[0]] = v instanceof Date ? Utilities.formatDate(v, 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd') : String(v === null || v === undefined ? '' : v).trim();
  });
  d.id = String(d.id || '').trim();
  return d;
}
function docAFila(t, d) {
  return TABLAS[t].map(c => {
    const v = d[c[0]];
    if (c[2] === 'n') return v === null || v === undefined || v === '' ? '' : Number(v);
    if (c[2] === 'j') return v === null || v === undefined ? '' : JSON.stringify(v);
    if (c[2] === 'b') return v ? 'Sí' : 'No';
    return txt(v === null || v === undefined ? '' : v);
  });
}
function leerDocs(t) { return leerTabla(t).map(r => filaADoc(t, r)).filter(d => d.id); }
function buscarFilaDoc(t, id) {
  const h = hoja(t), ultima = h.getLastRow();
  if (ultima < 2) return -1;
  const ids = h.getRange(2, 1, ultima - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === id) return i + 2;
  return -1;
}
function guardarDocServidor(t, doc) {
  if (!TABLAS[t]) throw new Error('tabla desconocida: ' + t);
  doc.id = String(doc.id || '').trim();
  if (!doc.id) throw new Error('documento sin ID');
  const h = hoja(t);
  if ((t === 'presupuestos' || t === 'pedidos' || t === 'pedidoscli') && !doc.num) {
    // número correlativo, asignado acá para que no se repita entre dispositivos
    const clave = t === 'presupuestos' ? 'ultimo_presupuesto' : t === 'pedidos' ? 'ultimo_pedido' : 'ultimo_pedidocli';
    const ultima = h.getLastRow();
    const nums = ultima >= 2 ? h.getRange(2, 2, ultima - 1, 1).getValues().map(r => Number(r[0]) || 0) : [];
    doc.num = Math.max(0, Number(props().getProperty(clave) || 0), ...nums) + 1;
    props().setProperty(clave, String(doc.num));
  }
  const fila = docAFila(t, doc);
  let n = buscarFilaDoc(t, doc.id);
  if (n === -1) {
    n = Math.max(2, h.getLastRow() + 1);
    if (h.getMaxRows() < n) h.insertRowsAfter(h.getMaxRows(), n - h.getMaxRows());
    (COLS_TEXTO[t] || []).forEach(c => h.getRange(n, c).setNumberFormat('@'));
  }
  h.getRange(n, 1, 1, fila.length).setValues([fila]);
  return doc;
}
// Antes de borrar un documento se guarda una copia en la Papelera (se conservan los últimos 400)
function aPapelera(t, id, op) {
  try {
    const n = buscarFilaDoc(t, String(id || '').trim()); if (n === -1) return;
    const doc = filaADoc(t, hoja(t).getRange(n, 1, 1, TABLAS[t].length).getValues()[0]);
    const resumen = (HOJAS[t] || t) + ': ' + String((op.reg && op.reg.detalle) || doc.clienteNombre || doc.nombre || doc.titulo || doc.texto || doc.cod || doc.id).slice(0, 200);
    guardarDocServidor('papelera', { id: 'pp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), tabla: t, docId: doc.id, fecha: ahoraTexto(),
      por: String(op.dispositivo || '').slice(0, 40), resumen: resumen, doc: doc, creado: Date.now() });
    const h = hoja('papelera'), sobran = h.getLastRow() - 1 - 400;
    if (sobran > 0) h.deleteRows(2, sobran);
    subirVersion('t_papelera', {});
  } catch (e) {}
}
function borrarDocServidor(t, id) {
  const n = buscarFilaDoc(t, String(id || '').trim());
  if (n === -1) return false;
  hoja(t).deleteRow(n);
  return true;
}
function metasTodas() {
  const m = { stock: leerMeta('stock'), precios: leerMeta('precios'), repos: leerMeta('repos'), nexpro: leerMeta('nexpro'), clibase: leerMeta('clibase') };
  Object.keys(TABLAS).forEach(t => { m['t_' + t] = leerMeta('t_' + t); });
  return m;
}
// Unidades reservadas por código: reservas vigentes (no vendidas ni liberadas, aunque estén vencidas)
// + lo que llegó de un pedido a Iveco para un cliente y todavía no se le entregó.
function reservadoPorCodigo() {
  const o = {};
  leerDocs('reservas').forEach(x => { if (x.estado === 'vendida' || x.estado === 'liberada' || x.estado === 'armada') return; const c = cod(x.cod); if (c) o[c] = (o[c] || 0) + (Number(x.cant) || 0); });
  leerDocs('pediv').forEach(x => { if (!x.llego || x.entr || !x.cod || /^\s*stock\b/i.test(x.cliente || '') || !String(x.cliente || '').trim()) return; const c = cod(x.cod); o[c] = (o[c] || 0) + (Number(x.cant) || 0); });
  return o;
}
function filaGrande(tipo, r) {
  if (tipo === 'stock') return [cod(r[0]), String(r[1] || '').trim(), String(r[3] === '' ? '-' : r[3]), String(r[2] || '').trim() || '-', Number(r[4]) > 0 ? Number(r[4]) : '', r[5] === '' || r[5] === null || r[5] === undefined ? '' : Number(r[5]) || 0];
  if (tipo === 'precios') return [cod(r[0]), Number(r[1]) || 0, String(r[3] || '').trim(), String(r[2] || '').trim() || '-'];
  if (tipo === 'repos') return [cod(r[0]), String(r[1] || '').trim()];
  if (tipo === 'clibase') return r.slice(0, 6).map(x => String(x === null || x === undefined ? '' : x).trim());
  const pd = nexproPrecioYD(r[3], r[4]);
  return [cod(r[0]), cod(r[1]), String(r[2] || '').trim(), pd[0], pd[1], String(r[5] || '').trim()];
}
// En algunas listas de Iveco la hoja NEXPRO trae el precio y el código de descuento con los títulos cruzados
function nexproPrecioYD(usd, D) {
  const u = Number(usd), dn = parseFloat(String(D).replace(',', '.'));
  if (/^[5-9]$/.test(String(usd).trim()) && u >= 5 && u <= 9 && dn > 0 && !/^[5-9]$/.test(String(D).trim())) return [dn, String(u)];
  return [u || 0, String(D || '').trim() || '-'];
}

// ---------- lecturas (GET) ----------
function doGet(e) {
  // Con clave del equipo activada, las lecturas van por POST (accion 'get') con la clave; por GET no se entrega nada
  if (protegida()) return salida({ ok: false, error: 'clave', protegida: true });
  return manejarGet((e && e.parameter) || {});
}
function manejarGet(p) {
  const e = { parameter: p };
  const accion = p.accion || 'dolar';
  if (accion === 'sobre' || accion === 'estado') {
    const d = leerDolar();
    return salida({ dolar: d.dolar, fecha: d.fecha, sobre: leerSobre(), ubicaciones: leerUbicaciones(),
                    metas: metasTodas(), planillaUrl: planilla().getUrl(), servidor: 2 });
  }
  if (accion === 'pagina') {
    // Descarga en partes chicas: filas [desde, desde+cuantos) de Stock o Precios
    const tipo = GRANDES.indexOf(e.parameter.tipo) !== -1 ? e.parameter.tipo : 'stock';
    const desde = Math.max(0, parseInt(e.parameter.desde) || 0);
    const cuantos = Math.min(5000, Math.max(1, parseInt(e.parameter.cuantos) || 1000));
    const h = hoja(tipo);
    const total = Math.max(0, h.getLastRow() - 1);
    let filas = [];
    if (desde < total) {
      const n = Math.min(cuantos, total - desde);
      filas = h.getRange(2 + desde, 1, n, ENC[tipo].length).getValues()
        .filter(r => r.some(c => c !== '' && c !== null))
        .map(r => filaGrande(tipo, r));
    }
    return salida({ meta: leerMeta(tipo), total: total, desde: desde, filas: filas });
  }
  if (accion === 'datos') {
    const tipo = e.parameter.tipo === 'precios' ? 'precios' : 'stock';
    const datos = tipo === 'stock' ? datosStock() : datosPrecios();
    return salida({ meta: leerMeta(tipo), datos: datos });
  }
  if (accion === 'registro') return salida({ registro: leerRegistro(500) });
  if (accion === 'imagen') return salida(leerImagen(e.parameter.id));
  if (accion === 'tabla') {
    const t = e.parameter.t;
    if (!TABLAS[t]) return salida({ ok: false, error: 'tabla desconocida' });
    return salida({ meta: leerMeta('t_' + t), docs: leerDocs(t) });
  }
  if (accion === 'op') {
    const ent = buscarEnRegistro(e.parameter.id);
    return salida({ aplicada: !!ent, entrada: ent, sobre: ent ? leerSobre() : null });
  }
  return salida(leerDolar());
}

// ---------- escrituras (POST) ----------
function doPost(e) {
  // Lecturas y portal de clientes: sin el candado de escritura
  let pre = null;
  try { pre = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return salida({ ok: false, error: 'pedido inválido' }); }
  if (pre.accion === 'portal') { try { return salida(portal(pre)); } catch (err) { return salida({ ok: false, error: String(err) }); } }
  if (pre.accion === 'ivecoPuente') { try { return salida(ivecoPuente(pre)); } catch (err) { return salida({ ok: false, error: String(err) }); } }
  if (pre.accion === 'iveco') {
    if (!autorizado(pre)) return salida({ ok: false, error: 'clave', protegida: true });
    try { return salida(ivecoConsulta(pre.cods, 'Navicam' + (pre.quien ? ' · ' + String(pre.quien).slice(0, 30) : ''), true, !!pre.forzar)); } catch (err) { return salida({ ok: false, error: String(err) }); }
  }
  if (pre.accion === 'ivecoCompra') {
    if (!autorizado(pre)) return salida({ ok: false, error: 'clave', protegida: true });
    try { return salida(ivecoCompraConsulta(pre.cods, !!pre.forzar)); } catch (err) { return salida({ ok: false, error: String(err) }); }
  }
  if (pre.accion === 'ivecoSust') {
    if (!autorizado(pre)) return salida({ ok: false, error: 'clave', protegida: true });
    try { return salida(ivecoSustConsulta(pre.cods, !!pre.forzar)); } catch (err) { return salida({ ok: false, error: String(err) }); }
  }
  if (pre.accion === 'ivecoPed') {
    if (!autorizado(pre)) return salida({ ok: false, error: 'clave', protegida: true });
    try { return salida(ivecoPedConsulta(pre.items, !!pre.forzar)); } catch (err) { return salida({ ok: false, error: String(err) }); }
  }
  if (pre.accion === 'estadoClave') return salida({ ok: true, protegida: protegida(), valida: !!usuarioDeClave(pre.k) });
  if (pre.accion === 'get') {
    if (!autorizado(pre)) return salida({ ok: false, error: 'clave', protegida: true });
    return manejarGet(pre.p || {});
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const datos = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!autorizado(datos)) return salida({ ok: false, error: 'clave', protegida: true });
    if (datos.accion === 'claves') return salida(gestionarClaves(datos));
    if (datos.accion === 'sobre') return salida(aplicarOperacion(datos.op || {}));
    if (datos.accion === 'subirImagen') return salida(subirImagen(datos));
    if (datos.accion === 'subirListaIveco') return salida(subirListaIveco(datos));
    if (datos.accion) return salida({ ok: false, error: 'acción desconocida: ' + datos.accion });
    return salida(guardarDolar(datos.dolar));
  } catch (err) {
    return salida({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function normCajon(s) { return String(s || '').trim().toUpperCase(); }

function aplicarOperacion(op) {
  if (!op.id) return { ok: false, error: 'operación sin id' };
  const previa = buscarEnRegistro(op.id);
  if (previa) return { ok: true, repetida: true, resultado: previa.resultado || null, entrada: previa, sobre: leerSobre() };

  let sobre = null;
  const cargarSobre = () => { if (!sobre) sobre = leerSobre(); return sobre; };
  let cambioSobre = false;
  let tipo, detalle, resultado = null;

  const buscar = (cajon, codigo) => cargarSobre().items.find(x => x.CAJON === cajon && x.CODIGO === codigo);
  const asegurarCajon = (nombre) => {
    if (cargarSobre().cajones.indexOf(nombre) === -1) { sobre.cajones.push(nombre); return true; }
    return false;
  };

  if (op.tipo === 'nuevoCajon') {
    const nombre = normCajon(op.nombre);
    if (!nombre) return { ok: false, error: 'Falta el nombre del cajón' };
    if (cargarSobre().cajones.indexOf(nombre) !== -1) return { ok: false, error: 'Ya existe el cajón ' + nombre };
    sobre.cajones.push(nombre); cambioSobre = true;
    tipo = 'NUEVO_CAJON'; detalle = 'Cajón creado: ' + nombre;

  } else if (op.tipo === 'agregarItem') {
    const cajon = normCajon(op.cajon), codigo = cod(op.codigo);
    const cantidad = parseInt(op.cantidad) || 0, ubicacion = String(op.ubicacion || '').trim().toUpperCase() || '-';
    if (!cajon || !codigo) return { ok: false, error: 'Faltan el cajón o el código' };
    const ya = buscar(cajon, codigo);
    if (ya) return { ok: false, error: 'El código ' + codigo + ' ya está en ' + cajon + ' (cantidad ' + ya.CANTIDAD + '). Cambiá la cantidad desde la lista.' };
    asegurarCajon(cajon);
    sobre.items.push({ CODIGO: codigo, CANTIDAD: cantidad, UBICACION: ubicacion, CAJON: cajon }); cambioSobre = true;
    tipo = 'ALTA_ARTICULO'; detalle = codigo + ' agregado a ' + cajon + ': ' + cantidad + ' unid., ubicación ' + ubicacion;

  } else if (op.tipo === 'editarItem') {
    const cajon = normCajon(op.cajon), codigo = cod(op.codigo);
    const it = buscar(cajon, codigo);
    if (!it) return { ok: false, error: 'No existe ' + codigo + ' en ' + cajon };
    const nueva = parseInt(op.cantidad) || 0, ubic = String(op.ubicacion || '').trim().toUpperCase() || '-';
    const cambios = [];
    if (nueva !== it.CANTIDAD) cambios.push('cantidad ' + it.CANTIDAD + ' → ' + nueva);
    if (ubic !== it.UBICACION) cambios.push('ubicación ' + it.UBICACION + ' → ' + ubic);
    if (!cambios.length && !op.nota) return { ok: true, sinCambios: true, sobre: sobre };
    it.CANTIDAD = nueva; it.UBICACION = ubic; cambioSobre = cambios.length > 0;
    tipo = 'CAMBIO_SOBRE_STOCK'; detalle = codigo + ' en ' + cajon + ': ' + (cambios.join(', ') || 'sin cambios (solo nota)');

  } else if (op.tipo === 'guardarDoc') {
    const doc = guardarDocServidor(op.tabla, op.doc || {});
    subirVersion('t_' + op.tabla, {});
    resultado = { tabla: op.tabla, id: doc.id, num: doc.num || null };
    tipo = String((op.reg && op.reg.tipo) || ('GUARDAR_' + String(op.tabla).toUpperCase()));
    detalle = String((op.reg && op.reg.detalle) || doc.id);

  } else if (op.tipo === 'guardarDocs') {
    const docs = Array.isArray(op.docs) ? op.docs : [];
    if (!TABLAS[op.tabla]) return { ok: false, error: 'tabla desconocida' };
    if (op.reemplazarTodo) escribirTabla(op.tabla, docs.filter(d => d && d.id).map(d => docAFila(op.tabla, d)));
    else if (op.fusionar) {
      // muchos de una: se lee la tabla una vez, se agregan o actualizan (sin borrar los campos que no vienen) y se escribe de una
      const m = {}, orden = [];
      leerDocs(op.tabla).forEach(d => { m[d.id] = d; orden.push(d.id); });
      docs.forEach(d => { if (!d || !d.id) return; const id = String(d.id).trim(); if (!m[id]) orden.push(id); m[id] = Object.assign({}, m[id] || {}, d, { id }); });
      escribirTabla(op.tabla, orden.map(id => docAFila(op.tabla, m[id])));
    }
    else docs.forEach(d => guardarDocServidor(op.tabla, d));
    subirVersion('t_' + op.tabla, {});
    resultado = { tabla: op.tabla, cantidad: docs.length };
    tipo = String((op.reg && op.reg.tipo) || ('IMPORTAR_' + String(op.tabla).toUpperCase()));
    detalle = String((op.reg && op.reg.detalle) || (docs.length + ' registros'));

  } else if (op.tipo === 'borrarDoc') {
    if (!TABLAS[op.tabla]) return { ok: false, error: 'tabla desconocida' };
    if (op.tabla !== 'papelera') aPapelera(op.tabla, op.docId, op);
    borrarDocServidor(op.tabla, op.docId);
    subirVersion('t_' + op.tabla, {});
    resultado = { tabla: op.tabla, id: op.docId };
    tipo = String((op.reg && op.reg.tipo) || ('BORRAR_' + String(op.tabla).toUpperCase()));
    detalle = String((op.reg && op.reg.detalle) || op.docId);

  } else if (op.tipo === 'restaurar') {
    const e = leerDocs('papelera').find(x => x.id === String(op.id_papelera || ''));
    if (!e || !e.doc || !TABLAS[e.tabla]) return { ok: false, error: 'Ya no está en la papelera' };
    if (buscarFilaDoc(e.tabla, String(e.doc.id || '')) !== -1) return { ok: false, error: 'Ya existe otro con el mismo ID: no lo piso' };
    guardarDocServidor(e.tabla, e.doc);
    borrarDocServidor('papelera', e.id);
    subirVersion('t_' + e.tabla, {}); subirVersion('t_papelera', {});
    resultado = { tabla: e.tabla, id: e.doc.id };
    tipo = 'Papelera'; detalle = 'Restaurado: ' + e.resumen;

  } else if (op.tipo === 'cambiarCant') {
    const cajon = normCajon(op.cajon), codigo = cod(op.codigo);
    const it = buscar(cajon, codigo);
    if (!it) return { ok: false, error: 'No existe ' + codigo + ' en ' + cajon };
    const nueva = parseInt(op.cantidad) || 0, anterior = it.CANTIDAD;
    if (nueva === anterior) return { ok: true, sinCambios: true, sobre: sobre };
    it.CANTIDAD = nueva; cambioSobre = true;
    tipo = 'CANTIDAD'; detalle = codigo + ' en ' + cajon + ': cantidad ' + anterior + ' → ' + nueva;

  } else if (op.tipo === 'eliminarItem') {
    const cajon = normCajon(op.cajon), codigo = cod(op.codigo);
    const idx = cargarSobre().items.findIndex(x => x.CAJON === cajon && x.CODIGO === codigo);
    if (idx === -1) return { ok: false, error: 'No existe ' + codigo + ' en ' + cajon };
    const it = sobre.items.splice(idx, 1)[0]; cambioSobre = true;
    tipo = 'BAJA_ARTICULO'; detalle = codigo + ' eliminado de ' + cajon + ' (tenía ' + it.CANTIDAD + ' unid., ubicación ' + it.UBICACION + ')';

  } else if (op.tipo === 'eliminarCajon') {
    const nombre = normCajon(op.nombre);
    if (cargarSobre().cajones.indexOf(nombre) === -1) return { ok: false, error: 'No existe el cajón ' + nombre };
    const adentro = sobre.items.filter(x => x.CAJON === nombre);
    if (adentro.length && !op.conArticulos) return { ok: false, error: 'El cajón ' + nombre + ' tiene ' + adentro.length + ' artículos. Eliminá los artículos primero.' };
    // con conArticulos: se borra el cajón entero con todo lo que tiene (queda el detalle en el registro)
    if (adentro.length) sobre.items = sobre.items.filter(x => x.CAJON !== nombre);
    sobre.cajones = sobre.cajones.filter(c => c !== nombre); cambioSobre = true;
    tipo = 'BAJA_CAJON';
    detalle = 'Cajón eliminado: ' + nombre + (adentro.length ? ' con ' + adentro.length + ' artículos: ' + adentro.map(x => x.CODIGO + ' x' + x.CANTIDAD).join(', ') : '');

  } else if (op.tipo === 'cambiarUbicacion') {
    const codigo = cod(op.codigo), nueva = String(op.nueva || '').trim().toUpperCase();
    if (!codigo || !nueva) return { ok: false, error: 'Faltan el código o la ubicación' };
    const h = hoja('stock');
    const ultima = h.getLastRow();
    const codigos = ultima >= 2 ? h.getRange(2, 1, ultima - 1, 1).getValues() : [];
    let fila = -1;
    for (let i = 0; i < codigos.length; i++) { if (cod(codigos[i][0]) === codigo) { fila = i + 2; break; } }
    const ubic = leerUbicaciones();
    // Sin existencia (no está en la pestaña Stock): la ubicación queda guardada igual y se usa en la lista y al armar pedidos
    const anterior = fila === -1 ? String(ubic[codigo] || 'SIN ASIGNAR') : String(h.getRange(fila, 3).getValue() || 'SIN ASIGNAR');
    if (anterior === nueva) return { ok: true, sinCambios: true };
    if (fila !== -1) h.getRange(fila, 3).setValue(txt(nueva));
    ubic[codigo] = nueva;
    guardarGrande('ubic', ubic);
    tipo = 'UBICACION'; detalle = codigo + ': ubicación ' + anterior + ' → ' + nueva;
    resultado = { ubicaciones: ubic };

  } else if (op.tipo === 'subirDatos' && op.tipoDatos === 'clibase') {
    let datos;
    try { datos = JSON.parse(String(op.contenido || '')); } catch (e) { return { ok: false, error: 'Datos inválidos' }; }
    if (!Array.isArray(datos) || !datos.length) return { ok: false, error: 'El archivo no tiene datos' };
    escribirTabla('clibase', datos.map(r => [0, 1, 2, 3, 4, 5].map(i => txt(r[i] === null || r[i] === undefined ? '' : r[i]))));
    const meta = subirVersion('clibase', { cantidad: datos.length, archivo: op.archivo || '' });
    resultado = { meta: meta };
    tipo = 'IMPORTACION_BASE_CLIENTES';
    detalle = 'Excel ' + (op.archivo || '') + ': ' + datos.length + ' clientes';

  } else if (op.tipo === 'subirDatos' && (op.tipoDatos === 'repos' || op.tipoDatos === 'nexpro')) {
    let datos;
    try { datos = JSON.parse(String(op.contenido || '')); } catch (e) { return { ok: false, error: 'Datos inválidos' }; }
    if (!Array.isArray(datos) || !datos.length) return { ok: false, error: 'El archivo no tiene datos' };
    if (op.tipoDatos === 'repos') escribirTabla('repos', datos.map(r => [txt(cod(r[0])), txt(r[1])]));
    else escribirTabla('nexpro', datos.map(r => [txt(cod(r[0])), txt(cod(r[1])), txt(r[2]), Number(r[3]) || 0, txt(r[4]), txt(r[5])]));
    const meta = subirVersion(op.tipoDatos, { cantidad: datos.length, archivo: op.archivo || '' });
    resultado = { meta: meta };
    tipo = op.tipoDatos === 'repos' ? 'IMPORTACION_REPOSICIONADOS' : 'IMPORTACION_NEXPRO';
    detalle = 'Excel ' + (op.archivo || '') + ': ' + datos.length + ' filas';

  } else if (op.tipo === 'subirDatos') {
    const tipoDatos = op.tipoDatos === 'precios' ? 'precios' : 'stock';
    let datos;
    try { datos = JSON.parse(String(op.contenido || '')); } catch (e) { return { ok: false, error: 'Datos inválidos' }; }
    const cantidad = Array.isArray(datos) ? datos.length : Object.keys(datos).length;
    if (!cantidad) return { ok: false, error: 'El archivo no tiene artículos' };
    let conflictos = [], conservadas = {};
    if (tipoDatos === 'stock') {
      // Manda el Excel. Se avisa de las ubicaciones que se cambiaron (en la app o a mano)
      // desde la última importación y que el Excel nuevo trae distintas.
      const actual = {}, ultimo = {};
      leerTabla('stock').forEach(r => { actual[cod(r[0])] = String(r[2] || '').trim(); });
      leerTabla('ultimo').forEach(r => { ultimo[cod(r[0])] = String(r[1] || '').trim(); });
      const manual = leerUbicaciones();   // cambiadas en la app desde la última importación
      const delExcel = {}; datos.forEach(r => { delExcel[cod(r[0])] = String(r[3] || '').trim(); });
      datos.forEach(r => {
        const c = cod(r[0]), nueva = String(r[3] || '').trim();
        // Manda la ubicación del sistema; si el sistema no trae, queda la que se puso en la app
        if (!nueva || nueva === '-') {
          const m = manual[c] || (actual[c] !== undefined && ultimo[c] !== undefined && actual[c] !== ultimo[c] ? actual[c] : '');
          if (m && m !== '-' && m !== 'SIN ASIGNAR') { r[3] = m; conservadas[c] = m; }
          return;
        }
        if (actual[c] !== undefined && ultimo[c] !== undefined && actual[c] !== ultimo[c] && nueva !== actual[c]) {
          conflictos.push({ codigo: c, app: actual[c], excel: nueva });
        }
      });
      escribirTabla('stock', datos.map(r => {
        const st = parseFloat(r[2]);
        const usd = parseFloat(r[4]);   // precio del sistema de gestión pasado a USD (solo lo que no tiene precio de lista Iveco)
        const sto = parseFloat(r[5]);   // stock del depósito de Santo Tomé (si el Excel trae las dos sucursales)
        return [txt(cod(r[0])), txt(r[1]), txt(r[3]), isNaN(st) ? txt(r[2]) : st, isNaN(usd) || usd <= 0 ? '' : usd, isNaN(sto) ? '' : sto];
      }));
      hoja('stock').getRange(1, 1, 1, ENC.stock.length).setValues([ENC.stock]);   // encabezado con la columna del precio del sistema
      escribirTabla('ultimo', datos.map(r => [txt(cod(r[0])), txt(delExcel[cod(r[0])])]));
      // Se conservan también las ubicaciones puestas en la app a códigos que siguen sin existencia (no vienen en el Excel)
      const guardadas = Object.assign({}, conservadas);
      Object.keys(manual).forEach(c => { if (delExcel[c] === undefined && manual[c] && manual[c] !== '-') guardadas[c] = manual[c]; });
      guardarGrande('ubic', guardadas);
    } else {
      escribirTabla('precios', Object.keys(datos).map(c => {
        const v = datos[c];
        return [txt(c), Number(v[0]) || 0, txt(v[2]), txt(v[1])];
      }));
    }
    const meta = subirVersion(tipoDatos, { cantidad: cantidad, archivo: op.archivo || '' });
    resultado = { meta: meta, conflictosUbicacion: conflictos.slice(0, MAX_REPETIDOS_GUARDADOS), totalConflictos: conflictos.length, conservadas: conservadas };
    tipo = tipoDatos === 'stock' ? 'IMPORTACION_STOCK' : 'IMPORTACION_PRECIOS';
    detalle = 'Excel ' + (op.archivo || '') + ': ' + cantidad + ' artículos' + (conflictos.length ? ', ' + conflictos.length + ' ubicaciones cambiadas desde la última importación fueron reemplazadas por las del Excel' : '');

  } else if (op.tipo === 'importar') {
    const items = Array.isArray(op.items) ? op.items : [];
    cargarSobre();
    let agregados = 0, actualizados = 0;
    const repetidos = [], cajonesNuevos = [];
    items.forEach(x => {
      const cajon = normCajon(x.CAJON), codigo = cod(x.CODIGO);
      if (!cajon || !codigo) return;
      if (asegurarCajon(cajon)) cajonesNuevos.push(cajon);
      const cantidad = parseInt(x.CANTIDAD) || 0, ubicacion = String(x.UBICACION || '').trim() || '-';
      const ya = buscar(cajon, codigo);
      if (ya) {
        const cambio = ya.CANTIDAD !== cantidad || ya.UBICACION !== ubicacion;
        repetidos.push({ codigo: codigo, cajon: cajon, cantAnterior: ya.CANTIDAD, cantNueva: cantidad, ubiAnterior: ya.UBICACION, ubiNueva: ubicacion, cambio: cambio });
        if (cambio) { ya.CANTIDAD = cantidad; ya.UBICACION = ubicacion; actualizados++; }
      } else {
        sobre.items.push({ CODIGO: codigo, CANTIDAD: cantidad, UBICACION: ubicacion, CAJON: cajon });
        agregados++;
      }
    });
    cambioSobre = true;
    const conCambio = repetidos.filter(x => x.cambio);
    resultado = {
      archivo: op.archivo || '', leidos: items.length, agregados: agregados, actualizados: actualizados,
      repetidos: repetidos.length, cajonesNuevos: cajonesNuevos,
      listaRepetidos: conCambio.slice(0, MAX_REPETIDOS_GUARDADOS)
    };
    tipo = 'IMPORTACION';
    detalle = 'Excel ' + (op.archivo || '') + ': ' + agregados + ' nuevos, ' + repetidos.length + ' repetidos (' + actualizados + ' con cambios)' + (cajonesNuevos.length ? ', cajones nuevos: ' + cajonesNuevos.join(', ') : '');

  } else {
    return { ok: false, error: 'operación desconocida: ' + op.tipo };
  }

  if (cambioSobre) guardarSobre(sobre);
  const entrada = { id: op.id, ts: Date.now(), fecha: ahoraTexto(), tipo: tipo, detalle: detalle, dispositivo: String(op.dispositivo || '').slice(0, 40), nota: String(op.nota || '').slice(0, 500) };
  if (resultado) entrada.resultado = resultado;
  agregarRegistro(entrada);
  return { ok: true, resultado: resultado, entrada: entrada, sobre: sobre || leerSobre() };
}

// ---------- configuración (ejecutar desde el editor) ----------

// 1) Crea la planilla y el aviso de ediciones manuales. Pide permisos la primera vez.
function autorizar() {
  const ss = planilla();
  const ya = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'alEditar');
  if (!ya) ScriptApp.newTrigger('alEditar').forSpreadsheet(ss).onEdit().create();
  Logger.log('Planilla lista: ' + ss.getUrl());
}

// 2) Pasa a la planilla los datos que estaban guardados en la versión anterior (una sola vez).
function migrar() {
  const p = props();
  if (p.getProperty('migrado') === 'si') { Logger.log('Ya estaba migrado.'); return; }
  planilla();
  const dolar = Number(p.getProperty('dolar') || 0);
  if (dolar > 0) hoja('dolar').getRange(1, 2, 2, 1).setValues([[dolar], [p.getProperty('fecha') || '']]);
  const sobreViejo = leerGrande('sobre', null);
  if (sobreViejo && sobreViejo.items) guardarSobre({ cajones: sobreViejo.cajones || [], items: sobreViejo.items });
  const regViejo = leerGrande('registro', []);
  if (regViejo.length) {
    escribirTabla('registro', regViejo.slice(0, MAX_REGISTRO).map(r => [
      r.fecha, r.tipo, txt(r.detalle), r.dispositivo || '', r.id, r.resultado ? JSON.stringify(r.resultado).slice(0, 45000) : '', r.ts || 0
    ]));
  }
  ['stock', 'precios'].forEach(tipo => {
    const id = p.getProperty('archivo_' + tipo);
    if (!id) return;
    const datos = JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString('UTF-8'));
    if (tipo === 'stock') {
      escribirTabla('stock', datos.map(r => { const st = parseFloat(r[2]); return [txt(cod(r[0])), txt(r[1]), txt(r[3]), isNaN(st) ? txt(r[2]) : st, '']; }));
      escribirTabla('ultimo', datos.map(r => [txt(cod(r[0])), txt(r[3])]));
      // aplicar las ubicaciones cambiadas desde la app
      const ubic = leerGrande('ubic', {});
      const h = hoja('stock'), filas = leerTabla('stock');
      filas.forEach((r, i) => { const c = cod(r[0]); if (ubic[c]) h.getRange(i + 2, 3).setValue(txt(ubic[c])); });
    } else {
      escribirTabla('precios', Object.keys(datos).map(c => [txt(c), Number(datos[c][0]) || 0, txt(datos[c][2]), txt(datos[c][1])]));
    }
    subirVersion(tipo, {});
  });
  p.setProperty('migrado', 'si');
  Logger.log('Migración terminada: ' + planilla().getUrl());
}


// ============ Lista de precios de Iveco original (el Excel tal cual se subió) para que la bajen los clientes ============
function carpetaListaIveco() {
  const p = PropertiesService.getScriptProperties(); const id = p.getProperty('carpeta_lista_iveco');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = DriveApp.createFolder('Navicam App - Lista Iveco original'); p.setProperty('carpeta_lista_iveco', f.getId()); return f;
}
function subirListaIveco(d) {
  const b64 = String(d.b64 || ''), nombre = String(d.nombre || 'Lista de precios Iveco.xlsx').replace(/[\\/:*?"<>|]+/g, ' ');
  if (!b64 || b64.length > 40000000) return { ok: false, error: 'Archivo vacío o demasiado grande' };
  const carpeta = carpetaListaIveco();
  const viejos = carpeta.getFiles(); while (viejos.hasNext()) viejos.next().setTrashed(true);   // queda solo la última
  const f = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', nombre));
  const info = { id: f.getId(), nombre, fecha: Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'dd/MM/yyyy HH:mm'), bytes: f.getSize() };
  PropertiesService.getScriptProperties().setProperty('lista_iveco', JSON.stringify(info));
  return { ok: true, info };
}
function infoListaIveco() { try { const i = JSON.parse(PropertiesService.getScriptProperties().getProperty('lista_iveco') || 'null'); return i ? { nombre: i.nombre, fecha: i.fecha, bytes: i.bytes } : null; } catch (e) { return null; } }
function bajarListaIveco() {
  const i = JSON.parse(PropertiesService.getScriptProperties().getProperty('lista_iveco') || 'null'); if (!i) return { ok: false, error: 'Todavía no hay lista cargada' };
  const b = DriveApp.getFileById(i.id).getBlob();
  return { ok: true, nombre: i.nombre, fecha: i.fecha, b64: Utilities.base64Encode(b.getBytes()) };
}
// ============ Capturas de las sugerencias: se guardan en una carpeta privada de Drive (no se comparten) ============
function carpetaCapturas() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('carpeta_capturas');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = DriveApp.createFolder('Navicam App - Capturas de sugerencias');
  p.setProperty('carpeta_capturas', f.getId());
  return f;
}
function subirImagen(d) {
  const mime = String(d.mime || '');
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return { ok: false, error: 'Solo imágenes JPG o PNG' };
  const b64 = String(d.b64 || '');
  if (!b64 || b64.length > 6000000) return { ok: false, error: 'La imagen es demasiado grande' };
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const nombre = 'sugerencia_' + Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd_HH-mm-ss') + '_' + Math.random().toString(36).slice(2, 6) + '.' + ext;
  const f = carpetaCapturas().createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, nombre));
  return { ok: true, id: f.getId() };
}
function leerImagen(id) {
  try {
    const f = DriveApp.getFileById(String(id || ''));
    const carpeta = carpetaCapturas().getId();
    const padres = f.getParents(); let dentro = false;
    while (padres.hasNext()) if (padres.next().getId() === carpeta) dentro = true;
    if (!dentro) return { ok: false, error: 'No es una captura de sugerencias' };   // solo se entregan archivos de esa carpeta
    const b = f.getBlob();
    return { ok: true, mime: b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
  } catch (e) { return { ok: false, error: 'No se encontró la captura' }; }
}


// ============ Clave del equipo ============
// Mientras no haya ninguna clave cargada la app queda abierta (como antes). Con al menos una, todo pide clave
// salvo los links de clientes (accion 'portal'), que solo ven lo suyo.
function clavesGuardadas() { try { return JSON.parse(props().getProperty('claves_equipo') || '[]'); } catch (e) { return []; } }
function protegida() { return clavesGuardadas().length > 0; }
function hashClave(c) {
  let sal = props().getProperty('sal_claves');
  if (!sal) { sal = Utilities.getUuid(); props().setProperty('sal_claves', sal); }
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + String(c), Utilities.Charset.UTF_8));
}
function usuarioDeClave(k) {
  if (!k) return null;
  const h = hashClave(k); const c = clavesGuardadas().find(x => x.h === h);
  return c ? c.n : null;
}
function autorizado(datos) { return !protegida() || !!usuarioDeClave(datos && datos.k); }
function gestionarClaves(d) {
  const l = clavesGuardadas();
  if (d.sub === 'listar') return { ok: true, protegida: l.length > 0, nombres: l.map(x => x.n), yo: usuarioDeClave(d.k) };
  if (d.sub === 'agregar') {
    const nombre = String(d.nombre || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const clave = String(d.clave || '');
    if (nombre.length < 2) return { ok: false, error: 'Poné el nombre' };
    if (clave.length < 6) return { ok: false, error: 'La clave tiene que tener al menos 6 caracteres' };
    const h = hashClave(clave);
    if (l.some(x => x.h === h && x.n !== nombre)) return { ok: false, error: 'Esa clave ya la usa otra persona: elegí otra' };
    const nueva = l.filter(x => x.n !== nombre).concat([{ n: nombre, h: h, f: ahoraTexto() }]);
    props().setProperty('claves_equipo', JSON.stringify(nueva));
    return { ok: true, nombres: nueva.map(x => x.n) };
  }
  if (d.sub === 'quitar') {
    const nueva = l.filter(x => x.n !== String(d.nombre || ''));
    if (!nueva.length && !d.abrir) return { ok: false, error: 'Es la última clave: si la sacás, la app queda abierta para cualquiera' };
    props().setProperty('claves_equipo', JSON.stringify(nueva));
    return { ok: true, nombres: nueva.map(x => x.n) };
  }
  return { ok: false, error: 'acción de claves desconocida' };
}

// ============ Portal de clientes (lista de precios con link propio) ============
function portal(d) {
  const t = String(d.t || '').trim();
  if (t.length < 16) return { ok: false, error: 'Link inválido' };
  const po = leerDocs('portales').find(x => x.token === t);
  if (!po || !po.activo) return { ok: false, error: 'Este link no está activo. Pedile uno nuevo a Navicam.' };
  const cli = leerDocs('clientes').find(c => c.id === po.id) || { nombre: po.nombre };
  const escala = {};
  ['5', '6', '7', '8', '9'].forEach(k => { const v = parseFloat(String(cli['d' + k] === null || cli['d' + k] === undefined ? '' : cli['d' + k]).replace(',', '.')); if (!isNaN(v)) escala[k] = v; });   // "25/27" → 25
  const sinD = po.sinD === null || po.sinD === undefined || po.sinD === '' ? 10 : Number(po.sinD);
  const ctx = { po: po, cli: cli, escala: escala, sinD: sinD, nombre: cli.nombre || po.nombre };
  const sub = d.sub;
  if (sub === 'listaIveco') return bajarListaIveco();
  if (sub === 'info') {
    // la versión del stock cambia si se le activa o desactiva ver cantidades o Santo Tomé: así vuelve a bajarlo
    const ms = leerMeta('stock'), mr = leerMeta('t_reservas'), mp = leerMeta('t_pediv');
    const metaSt = ms ? Object.assign({}, ms, { version: String(ms.version) + (po.verStock ? 'c' : '') + (po.verSto ? 's' : '') + '-r' + ((mr && mr.version) || 0) + '-p' + ((mp && mp.version) || 0) }) : ms;   // cambia también con las reservas
    return { ok: true, cliente: ctx.nombre, verStock: !!po.verStock, verIveco: !!po.verIveco, verSto: !!po.verSto, listaIveco: infoListaIveco(), escala: escala, sinD: sinD, dolar: leerDolar().dolar,
      metas: { precios: leerMeta('precios'), stock: metaSt, nexpro: (m => m ? Object.assign({}, m, { version: String(m.version) + 'p' }) : m)(leerMeta('nexpro')) } };   // 'p': precios NEXPRO corregidos
  }
  if (sub === 'pagina') {
    // precios y NEXPRO tal cual (son precios de lista); stock sin ubicaciones y, si no ve cantidades, solo hay / no hay
    const tipo = ['precios', 'nexpro', 'stock'].indexOf(d.tipo) !== -1 ? d.tipo : 'precios';
    const desde = Math.max(0, parseInt(d.desde) || 0), cuantos = Math.min(5000, Math.max(1, parseInt(d.cuantos) || 1000));
    const h = hoja(tipo); const total = Math.max(0, h.getLastRow() - 1);
    let filas = [];
    if (desde < total) {
      const n = Math.min(cuantos, total - desde);
      filas = h.getRange(2 + desde, 1, n, ENC[tipo].length).getValues().filter(r => r.some(c => c !== '' && c !== null)).map(r => filaGrande(tipo, r));
      const res = tipo === 'stock' ? reservadoPorCodigo() : {};
      if (tipo === 'stock') filas = filas.map(r => { const st = Math.max(0, (parseFloat(r[2]) || 0) - (res[r[0]] || 0)); /* lo reservado el cliente lo ve como sin stock */ const sto = parseFloat(r[5]) || 0; return [r[0], r[1], po.verStock ? st : null, r[4], st > 0 ? 1 : 0].concat(po.verSto ? [po.verStock ? sto : (sto > 0 ? 1 : 0)] : []); });   // Santo Tomé solo a los habilitados
    }
    return { ok: true, meta: leerMeta(tipo), total: total, desde: desde, filas: filas };
  }
  if (sub === 'extras') {
    const m = {}; const mapa = (tabla, campo) => { const o = {}; leerDocs(tabla).forEach(x => { if (x[campo]) o[x.id] = x[campo]; }); return o; };
    return { ok: true, reemplazos: mapa('reemplazos', 'nuevo'), equivnx: mapa('equivnx', 'nexpro'), nombres: mapa('nombres', 'desc'),
      notas: mapa('notas', 'texto'), propios: leerDocs('articulos').map(a => [a.id, a.desc || '', Number(a.precio) || 0]),
      misNotas: (function () { const o = {}; leerDocs('notascli').filter(x => x.clienteId === po.id).forEach(x => { if (x.texto) o[x.cod] = x.texto; }); return o; })(),
      misPedidos: leerDocs('pedidoscli').filter(x => x.clienteId === po.id).sort((a, b) => (b.creado || 0) - (a.creado || 0)).slice(0, 50)
        .map(x => ({ num: x.num, fecha: x.fecha, estado: x.estado, obs: x.obs, items: x.items, totalLista: x.totalLista, totalCliente: x.totalCliente, respuesta: x.respuesta, cargadoPor: x.cargadoPor || '' })) };
  }
  if (sub === 'sust') return ivecoSustConsulta(d.cods, !!d.forzar);   // reemplazos según Iveco: lo que se encuentra queda grabado para todos
  if (sub === 'iveco') {
    if (!po.verIveco) return { ok: false, error: 'Consulta de stock Iveco no habilitada' };
    return ivecoConsulta(d.cods, ctx.nombre, false);
  }
  if (sub === 'dispo') {
    const st = {}; leerTabla('stock').forEach(r => { st[cod(r[0])] = parseFloat(r[3]) || 0; });
    return { ok: true, items: (d.items || []).slice(0, 200).map(x => { const c = cod(x.cod); const q = Number(x.cant) || 1; return { cod: c, ok: (st[c] || 0) >= q, stock: po.verStock ? (st[c] || 0) : null }; }) };
  }
  // escrituras
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    if (sub === 'pedido') {
      const items = (d.items || []).filter(x => x && x.cod && Number(x.cant) > 0).slice(0, 300);
      if (!items.length) return { ok: false, error: 'El carrito está vacío' };
      const dolar = leerDolar().dolar; const datos = datosPrecioCliente(items.map(x => cod(x.cod)));
      let tl = 0, tc = 0;
      const out = items.map(x => {
        const c = cod(x.cod), q = Number(x.cant); const a = precioClienteServidor(c, datos, ctx, dolar);
        tl += a.lista * q; tc += a.cliente * q;
        return { cod: c, desc: a.desc, cant: q, D: a.D, pct: a.pct, lista: Math.round(a.lista * 100) / 100, cliente: Math.round(a.cliente * 100) / 100 };
      });
      const doc = { id: 'pc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: ahoraTexto(), clienteId: po.id, clienteNombre: ctx.nombre,
        estado: 'nuevo', obs: String(d.obs || '').slice(0, 500), items: out, totalLista: Math.round(tl * 100) / 100, totalCliente: Math.round(tc * 100) / 100, respuesta: '', creado: Date.now(), cargadoPor: String(d.cargadoPor || '').slice(0, 40).trim() };
      guardarDocServidor('pedidoscli', doc); subirVersion('t_pedidoscli', {});
      return { ok: true, num: doc.num, total: doc.totalCliente };
    }
    if (sub === 'nota') {
      const c = cod(d.cod); if (!c) return { ok: false, error: 'Falta el código' };
      const id = po.id + '|' + c; const texto = String(d.texto || '').slice(0, 1000).trim();
      if (!texto) borrarDocServidor('notascli', id); else guardarDocServidor('notascli', { id: id, clienteId: po.id, cod: c, texto: texto, fecha: ahoraTexto() });
      subirVersion('t_notascli', {});
      return { ok: true };
    }
    if (sub === 'sugerir') {
      const c = cod(d.cod), sg = cod(d.sugerido); if (!c || !sg) return { ok: false, error: 'Falta el código' };
      guardarDocServidor('sugcli', { id: 'sc' + Date.now().toString(36), fecha: ahoraTexto(), clienteId: po.id, clienteNombre: ctx.nombre, cod: c, sugerido: sg,
        comentario: String(d.comentario || '').slice(0, 300), estado: 'nueva', creado: Date.now() });
      subirVersion('t_sugcli', {});
      return { ok: true };
    }
  } finally { lock.releaseLock(); }
  return { ok: false, error: 'acción desconocida' };
}
// Busca en las hojas solo los códigos pedidos (para calcular el precio del lado del servidor)
function datosPrecioCliente(codigos) {
  const set = {}; codigos.forEach(c => { set[c] = true; });
  const precios = {}, nexpro = {}, stock = {}, propios = {}, nombres = {};
  leerTabla('precios').forEach(r => { const c = cod(r[0]); if (set[c]) precios[c] = r; });
  leerTabla('nexpro').forEach(r => { const c = cod(r[1]); if (set[c] && !nexpro[c]) { const pd = nexproPrecioYD(r[3], r[4]); nexpro[c] = [r[0], r[1], r[2], pd[0], pd[1], r[5]]; } });
  leerTabla('stock').forEach(r => { const c = cod(r[0]); if (set[c]) stock[c] = r; });
  leerDocs('articulos').forEach(a => { if (set[a.id]) propios[a.id] = a; });
  leerDocs('nombres').forEach(a => { if (set[a.id] && a.desc) nombres[a.id] = a.desc; });
  return { precios: precios, nexpro: nexpro, stock: stock, propios: propios, nombres: nombres };
}
// Mismo criterio que la app: lista Iveco / NEXPRO; alternativos (terminan en A) y lo que no está en la lista, precio del sistema
function precioClienteServidor(c, dt, ctx, dolar) {
  const alt = /\dA$/.test(c);
  const p = dt.precios[c], nx = dt.nexpro[c], st = dt.stock[c], pr = dt.propios[c];
  const usdLista = alt ? 0 : (p && Number(p[1])) || (nx && Number(nx[3])) || 0;
  const usdSist = !usdLista && st && Number(st[4]) > 0 ? Number(st[4]) : 0;
  let D = '';
  if (usdLista && p) D = String(p[2] || '').trim(); else if (usdLista && nx) D = String(nx[4] || '').trim();
  if (D === '-') D = '';
  const desc = dt.nombres[c] || (st && String(st[1] || '').trim()) || (p && String(p[3] || '').trim()) || (nx && String(nx[2] || '').trim()) || (pr && pr.desc) || '';
  let lista = (usdLista || usdSist) * dolar;
  if (!lista && pr && Number(pr.precio)) lista = Number(pr.precio);
  const pct = D ? (ctx.escala[D] !== undefined ? ctx.escala[D] : 0) : ctx.sinD;
  return { desc: desc, D: D, pct: pct, lista: lista, cliente: lista * (1 - pct / 100) };
}


// ─────────────────────────────────────────────
// STOCK IVECO: la app pide códigos; el Consultor CSPS (en la PC de Cristian, con la sesión de Iveco)
// los consulta y sube la respuesta. Cada respuesta vale 2 horas.
// ─────────────────────────────────────────────
const IVECO_VALIDEZ = 2 * 3600 * 1000, IVECO_MAX = 20, IVECO_LATIDO_OK = 4 * 60 * 1000;   // la búsqueda de última compra puede tardar: no dar por apagado al Consultor antes
function ivecoLatido() { return Number(props().getProperty('IVECO_LATIDO') || 0); }
function ivecoConsulta(cods, por, completo, forzar) {
  const lista = [...new Set((Array.isArray(cods) ? cods : [cods]).map(c => cod(c)).filter(c => c && c.length >= 2))].slice(0, IVECO_MAX);
  // Se lee sin candado (la mayoría de las veces es solo leer); el candado se toma solo si hay que anotar pedidos
  // nuevos, y por poco tiempo, para no trabar al resto de la app.
  const todos = {}; leerDocs('iveco').forEach(x => { todos[x.id] = x; });
  const ahora = Date.now();
  const nuevos = lista.filter(c => {
    const x = todos[c];
    const vigente = !forzar && x && x.estado !== 'pendiente' && (ahora - (x.respondido || 0)) < IVECO_VALIDEZ;
    const esperando = x && x.estado === 'pendiente' && (ahora - (x.pedido || 0)) < 15 * 60 * 1000;
    return !vigente && !esperando;
  });
  if (nuevos.length) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(6000)) {
      try {
        nuevos.forEach(c => {
          const x = todos[c];
          const d = { id: c, estado: 'pendiente', stock: x ? x.stock : null, desc: x ? x.desc : '', lista: x ? x.lista : null, neto: x ? x.neto : null, obs: '', pedido: ahora, respondido: x ? x.respondido : null, por: String(por || '').slice(0, 60) };
          guardarDocServidor('iveco', d); todos[c] = d;
        });
      } finally { lock.releaseLock(); }
    } else nuevos.forEach(c => { todos[c] = Object.assign({}, todos[c] || { id: c }, { estado: 'pendiente' }); });   // se anota en la próxima vuelta
  }
  const filas = lista.map(c => todos[c] || { id: c, estado: 'pendiente' });
  const lat = ivecoLatido();
  return { ok: true, activo: (Date.now() - lat) < IVECO_LATIDO_OK, latido: lat,
    items: filas.map(x => {
      const o = { cod: x.id, estado: x.estado, stock: x.stock === '' ? null : x.stock, obs: x.obs || '', respondido: x.respondido || null };
      if (completo) { o.desc = x.desc || ''; o.lista = x.lista === '' ? null : x.lista; o.neto = x.neto === '' ? null : x.neto; }
      return o;
    }) };
}
// ── Mantener abierta la sesión de CSPS del Consultor ──
// Un disparador de tiempo (cada 15 min) pide el stock de un código si no hubo consultas en ese rato:
// el Consultor la atiende como cualquier otra y así CSPS no cierra la sesión por inactividad.
const IVECO_COD_LATIDO = '504367239';
function latidoIveco() {
  const ult = leerDocs('iveco').reduce((a, x) => Math.max(a, Number(x.respondido) || 0, Number(x.pedido) || 0), 0);
  if (Date.now() - ult < 14 * 60 * 1000) return;   // hubo consultas hace poco: no hace falta
  ivecoConsulta([IVECO_COD_LATIDO], 'Mantener sesión CSPS', false, true);
}
// Ejecutar UNA vez desde el editor para dejar programado el latido
function instalarLatidoIveco() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'latidoIveco').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('latidoIveco').timeBased().everyMinutes(15).create();
  return 'Latido de CSPS programado cada 15 minutos';
}
function ivecoPuente(d) {
  // El programa se identifica con su clave; la primera vez queda registrada (se puede borrar en Propiedades del script)
  const P = props(), guardado = P.getProperty('IVECO_TOKEN'), tk = String(d.token || '');
  if (tk.length < 24) return { ok: false, error: 'clave del puente inválida' };
  if (!guardado) P.setProperty('IVECO_TOKEN', tk);
  else if (guardado !== tk) return { ok: false, error: 'clave del puente incorrecta' };
  if (d.sesion !== false) { if (Date.now() - ivecoLatido() > 20000) P.setProperty('IVECO_LATIDO', String(Date.now())); }
  else if (ivecoLatido()) P.deleteProperty('IVECO_LATIDO');
  if (d.sub === 'respuestas') {
    const lock = LockService.getScriptLock(); lock.waitLock(15000);
    try {
      (d.items || []).slice(0, 50).forEach(it => {
        const c = cod(it.cod); if (!c) return;
        const n = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? '' : Number(v);
        guardarDocServidor('iveco', { id: c, estado: it.ok ? 'ok' : 'error', stock: n(it.stock), desc: String(it.desc || '').slice(0, 120), lista: n(it.lista), neto: n(it.neto),
          obs: String(it.obs || '').slice(0, 160), pedido: '', respondido: Date.now(), por: '' });
      });
    } finally { lock.releaseLock(); }
    return { ok: true };
  }
  if (d.sub === 'respuestasPed') return ivecoPedRespuestas(d);
  if (d.sub === 'respuestasSust') return ivecoSustRespuestas(d);
  if (d.sub === 'respuestasCompra') return ivecoCompraRespuestas(d);
  // pendientes: los más viejos primero
  const pend = leerDocs('iveco').filter(x => x.estado === 'pendiente').sort((a, b) => (a.pedido || 0) - (b.pedido || 0)).slice(0, IVECO_MAX).map(x => x.id);
  return { ok: true, pendientes: pend, pedidos: ivecoPedPendientes(), sust: ivecoSustPendientes(), compras: ivecoCompraPendientes() };
}

// ── Última compra a Iveco (precio neto, descuento, cantidad y fecha) ──
const IVECO_COMPRA_VALIDA = 24 * 3600 * 1000;
function ivecoCompraConsulta(cods, forzar) {
  const lista = [...new Set((Array.isArray(cods) ? cods : [cods]).map(c => cod(c)).filter(c => c && c.length >= 4))].slice(0, 20);
  const todos = {}; leerDocs('ivecocompra').forEach(x => { todos[x.id] = x; });
  const ahora = Date.now();
  const nuevos = lista.filter(c => {
    const x = todos[c]; if (!x) return true;
    if (x.estado === 'pendiente') return (ahora - (x.pedido || 0)) > 30 * 60 * 1000;
    if (x.estado === 'error') return (ahora - (x.respondido || 0)) > 3600 * 1000;
    return forzar || (ahora - (x.respondido || 0)) > IVECO_COMPRA_VALIDA;
  });
  if (nuevos.length) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(6000)) {
      try { nuevos.forEach(c => { const d = Object.assign({}, todos[c] || { id: c }, { id: c, estado: 'pendiente', pedido: ahora }); guardarDocServidor('ivecocompra', d); todos[c] = Object.assign({}, todos[c] || {}, d, { _viejo: todos[c] && todos[c].estado === 'ok' }); }); }
      finally { lock.releaseLock(); }
    }
  }
  const lat = ivecoLatido();
  return { ok: true, activo: (Date.now() - lat) < IVECO_LATIDO_OK,
    items: lista.map(c => { const x = todos[c] || { estado: 'pendiente' }; return { cod: c, estado: x.estado, fecha: x.fecha || '', pedido: x.pedido_n || '', cant: x.cant === '' ? null : x.cant, neto: x.neto === '' ? null : x.neto, bruto: x.bruto === '' ? null : x.bruto, dto: x.dto === '' ? null : x.dto, obs: x.obs || '', respondido: x.respondido || null }; }) };
}
function ivecoCompraPendientes() {
  return leerDocs('ivecocompra').filter(x => x.estado === 'pendiente').sort((a, b) => (a.pedido || 0) - (b.pedido || 0)).slice(0, 1).map(x => x.id);   // de a una: es la consulta más larga
}
function ivecoCompraRespuestas(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const l = leerDocs('ivecocompra'), ix = {}; l.forEach((x, i) => { ix[x.id] = i; });
    const ahora = Date.now(), n = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? '' : Number(v);
    (d.items || []).slice(0, 10).forEach(it => {
      const c = cod(it.cod); if (!c) return;
      const doc = { id: c, estado: it.ok ? 'ok' : 'error', fecha: String(it.fecha || ''), pedido_n: String(it.pedido || ''), cant: n(it.cant), neto: n(it.neto), bruto: n(it.bruto), dto: n(it.dto), obs: String(it.obs || '').slice(0, 200), pedido: '', respondido: ahora };
      if (ix[c] === undefined) { ix[c] = l.length; l.push(doc); } else l[ix[c]] = doc;
    });
    escribirTabla('ivecocompra', l.map(x => docAFila('ivecocompra', x)));
  } finally { lock.releaseLock(); }
  return { ok: true };
}

// ── Sustituciones (reemplazos) según Iveco ──
// La app pide códigos; el Consultor abre "Consulta General de Referencia" en CSPS y lee la tabla Sustituciones.
// Lo que responde queda para siempre (un error se reintenta al día siguiente) y se graba en la tabla de Reemplazos:
// sucesor = código nuevo que reemplaza al consultado; antecesor = código viejo al que reemplazó.
const IVECO_SUST_MAX = 30;
function ivecoSustConsulta(cods, forzar) {
  const lista = [...new Set((Array.isArray(cods) ? cods : [cods]).map(c => cod(c)).filter(c => c && c.length >= 4))].slice(0, IVECO_SUST_MAX);
  const todos = {}; leerDocs('ivecosust').forEach(x => { todos[x.id] = x; });
  const ahora = Date.now();
  const nuevos = lista.filter(c => {
    const x = todos[c]; if (!x) return true;
    if (x.estado === 'pendiente') return (ahora - (x.pedido || 0)) > 30 * 60 * 1000;
    if (x.estado === 'error') return (ahora - (x.respondido || 0)) > 24 * 3600 * 1000;
    return !!forzar;
  });
  if (nuevos.length) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(6000)) {
      try { nuevos.forEach(c => { const d = Object.assign({}, todos[c] || { id: c, sucesores: '', antecesores: '', deNota: '', nota: '', obs: '' }, { id: c, estado: 'pendiente', pedido: ahora }); guardarDocServidor('ivecosust', d); todos[c] = d; }); }
      finally { lock.releaseLock(); }
    }
  }
  const lat = ivecoLatido();
  return { ok: true, activo: (Date.now() - lat) < IVECO_LATIDO_OK,
    items: lista.map(c => { const x = todos[c] || { estado: 'pendiente' }; return { cod: c, estado: x.estado, sucesores: x.sucesores || '', antecesores: x.antecesores || '', deNota: x.deNota || '', nota: x.nota || '', obs: x.obs || '', respondido: x.respondido || null }; }) };
}
function ivecoSustPendientes() {
  return leerDocs('ivecosust').filter(x => x.estado === 'pendiente').sort((a, b) => (a.pedido || 0) - (b.pedido || 0)).slice(0, 6).map(x => x.id);
}
function ivecoSustRespuestas(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  const nuevos = [];
  try {
    const sust = leerDocs('ivecosust'), iS = {}; sust.forEach((x, i) => { iS[x.id] = i; });
    const reem = leerDocs('reemplazos'), iR = {}; reem.forEach((x, i) => { iR[x.id] = i; });
    const sumar = (viejo, nuevo) => {
      if (!viejo || !nuevo || viejo === nuevo) return;
      const k = iR[viejo], ant = k === undefined ? [] : String(reem[k].nuevo || '').split(/\s*[,;]\s*/).map(cod).filter(Boolean);
      if (ant.indexOf(nuevo) !== -1) return;
      const doc = { id: viejo, nuevo: ant.concat([nuevo]).join(', ') };
      if (k === undefined) { iR[viejo] = reem.length; reem.push(doc); } else reem[k] = doc;
      nuevos.push(viejo + ' → ' + nuevo);
    };
    const ahora = Date.now();
    (d.items || []).slice(0, 20).forEach(it => {
      const c = cod(it.cod); if (!c) return;
      const suc = (it.sucesores || []).map(cod).filter(x => x && x !== c), ant = (it.antecesores || []).map(cod).filter(x => x && x !== c);
      const dn = (it.deNota || []).map(cod).filter(x => x && x !== c && suc.indexOf(x) === -1 && ant.indexOf(x) === -1);
      const doc = { id: c, estado: it.ok ? 'ok' : 'error', sucesores: suc.join(', '), antecesores: ant.join(', '), deNota: dn.join(', '), nota: String(it.nota || '').slice(0, 300), obs: String(it.obs || '').slice(0, 160), pedido: '', respondido: ahora };
      if (iS[c] === undefined) { iS[c] = sust.length; sust.push(doc); } else sust[iS[c]] = doc;
      if (it.ok) { suc.forEach(n => sumar(c, n)); ant.forEach(v => sumar(v, c)); }   // lo de la nota no se graba: se muestra la nota
    });
    escribirTabla('ivecosust', sust.map(x => docAFila('ivecosust', x)));
    if (nuevos.length) {
      escribirTabla('reemplazos', reem.map(x => docAFila('reemplazos', x)));
      subirVersion('t_reemplazos', {});
      agregarRegistro({ fecha: ahoraTexto(), tipo: 'Reemplazos de Iveco', detalle: nuevos.slice(0, 20).join(' · ') + (nuevos.length > 20 ? ' …' : ''), dispositivo: 'Consultor CSPS', id: 'sust' + ahora, resultado: null, ts: ahora });
    }
  } finally { lock.releaseLock(); }
  return { ok: true, reemplazos: nuevos.length };
}

// ── Estado de pedidos a Iveco (N° de pedido RO… + código) ──
// La app pide [{ro, cod}]; el Consultor busca cada RO en "Líneas de Pedidos" de CSPS y responde el estado
// de todos los códigos de ese pedido. Cada respuesta vale 2 horas.
const IVECO_PED_MAX = 300;
function normRO(v) { return String(v || '').trim().toUpperCase().replace(/\s+/g, ''); }
function ivecoPedConsulta(items, forzar) {
  const pedidos = []; const vistos = {};
  (Array.isArray(items) ? items : []).forEach(x => {
    const ro = normRO(x && x.ro), c = cod(x && x.cod);
    if (!/^(RO\d+|\d{2}[A-Z]{3}\d+)$/.test(ro) || !c || vistos[ro + '|' + c]) return;   // RO4822 o 26MAR8
    vistos[ro + '|' + c] = 1; pedidos.push({ id: ro + '|' + c, ro: ro, cod: c });
  });
  pedidos.splice(IVECO_PED_MAX);
  const todos = {}; leerDocs('ivecoped').forEach(x => { todos[x.id] = x; });
  const ahora = Date.now();
  const nuevos = pedidos.filter(p => {
    const x = todos[p.id];
    const vigente = !forzar && x && x.estado !== 'pendiente' && (ahora - (x.respondido || 0)) < IVECO_VALIDEZ;
    const esperando = x && x.estado === 'pendiente' && (ahora - (x.pedido || 0)) < 15 * 60 * 1000;
    return !vigente && !esperando;
  });
  if (nuevos.length) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(8000)) {
      try {
        const filas = leerDocs('ivecoped'), idx = {};
        filas.forEach((x, i) => { idx[x.id] = i; });
        nuevos.forEach(p => {
          const x = todos[p.id] || {};
          const d = Object.assign({}, x, { id: p.id, ro: p.ro, cod: p.cod, estado: 'pendiente', pedido: ahora });
          if (idx[p.id] === undefined) { idx[p.id] = filas.length; filas.push(d); } else filas[idx[p.id]] = d;
          todos[p.id] = d;
        });
        escribirTabla('ivecoped', filas.map(d => docAFila('ivecoped', d)));
      } finally { lock.releaseLock(); }
    } else nuevos.forEach(p => { todos[p.id] = Object.assign({}, todos[p.id] || p, { estado: 'pendiente' }); });
  }
  const lat = ivecoLatido();
  return { ok: true, activo: (Date.now() - lat) < IVECO_LATIDO_OK, latido: lat,
    items: pedidos.map(p => { const x = todos[p.id] || { estado: 'pendiente' };
      return { ro: p.ro, cod: p.cod, estado: x.estado, situacion: x.situacion || '', pedida: x.pedida === '' ? null : x.pedida, despachada: x.despachada === '' ? null : x.despachada,
        detalle: x.detalle || '', estIveco: x.estIveco || '', obs: x.obs || '', respondido: x.respondido || null }; }) };
}
// Pedidos (RO) con algún código esperando respuesta, los más viejos primero (de a 3 por vuelta)
function ivecoPedPendientes() {
  const ros = [];
  leerDocs('ivecoped').filter(x => x.estado === 'pendiente').sort((a, b) => (a.pedido || 0) - (b.pedido || 0))
    .forEach(x => { if (ros.indexOf(x.ro) === -1) ros.push(x.ro); });
  return ros.slice(0, 3);
}
function ivecoPedRespuestas(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const filas = leerDocs('ivecoped'), idx = {};
    filas.forEach((x, i) => { idx[x.id] = i; });
    const n = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? '' : Number(v);
    const ahora = Date.now();
    const poner = doc => { if (idx[doc.id] === undefined) { idx[doc.id] = filas.length; filas.push(doc); } else filas[idx[doc.id]] = Object.assign({}, filas[idx[doc.id]], doc); };
    (d.pedidos || []).slice(0, 10).forEach(pd => {
      const ro = normRO(pd.ro); if (!ro) return;
      const vistos = {};
      if (pd.error) {
        filas.forEach(x => { if (x.ro === ro && x.estado === 'pendiente') poner({ id: x.id, estado: 'error', obs: String(pd.error).slice(0, 160), respondido: ahora }); });
        return;
      }
      (pd.items || []).slice(0, 400).forEach(it => {
        const cods = [cod(it.cod)].concat((it.alias || []).map(cod)).filter(Boolean);
        cods.forEach(c => {
          vistos[c] = 1;
          poner({ id: ro + '|' + c, ro: ro, cod: c, estado: 'ok', situacion: String(it.situacion || '').slice(0, 40), pedida: n(it.pedida), despachada: n(it.despachada),
            detalle: String(it.detalle || '').slice(0, 300), estIveco: String(it.estIveco || '').slice(0, 60), obs: String(it.obs || '').slice(0, 160), pedido: '', respondido: ahora });
        });
      });
      // lo que se preguntó y no está en ese pedido
      filas.forEach(x => { if (x.ro === ro && x.estado === 'pendiente' && !vistos[x.cod]) poner({ id: x.id, estado: 'ok', situacion: 'No está en el pedido', pedida: '', despachada: '', detalle: '', estIveco: '', obs: 'CSPS no muestra este código en ' + ro, respondido: ahora }); });
    });
    escribirTabla('ivecoped', filas.map(x => docAFila('ivecoped', x)));
  } finally { lock.releaseLock(); }
  return { ok: true };
}
