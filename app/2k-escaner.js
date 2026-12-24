// ============ Lector de código de barras con la cámara del teléfono ============
// Android/Chrome: BarcodeDetector (viene con el navegador). iPhone y otros: librería ZXing (lib/zxing.min.js, se carga solo si hace falta).
// En las etiquetas de Iveco/FPT el primer código de barras es el código de la pieza; el segundo (000…) es del paquete y se ignora.
const esTactil = () => window.matchMedia('(pointer: coarse)').matches;
let _esc = null;
function cargarZxing() {
  if (window.ZXing) return Promise.resolve();
  return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/zxing.min.js'; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector')); document.head.appendChild(s); });
}
// de lo leído, el código del artículo: primero uno que esté en la lista o el stock
function codigoDeBarras(valores) {
  const cands = [];
  const paquete = [];   // los que empiezan con 000 (n.º del paquete): solo valen si justo son un artículo
  valores.forEach(v => { const c = limpiarCodigo(String(v || '')); if (!c) return; if (/^000/.test(c)) { paquete.push(c, c.replace(/^0+/, '')); return; } cands.push(c); });
  const ok = cands.concat(paquete).find(c => existeArticulo(c));
  if (ok) return { cod: ok, existe: true };
  const probable = cands.find(c => /^[0-9]{6,10}$/.test(c) && !/^000/.test(c)) || cands.find(c => /^[A-Z0-9]{5,}$/i.test(c) && !/^000/.test(c));
  return probable ? { cod: probable, existe: false } : null;
}
async function abrirEscaner(alLeer) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { aviso('Este navegador no deja usar la cámara', 'err'); return; }
  cerrarEscaner();
  const caja = document.createElement('div'); caja.id = 'escaner'; caja.className = 'escaner';
  caja.innerHTML = `<video id="escVideo" playsinline muted autoplay></video><div class="esc-marco"></div>
    <div class="esc-pie"><div id="escTxt">Apuntá a la etiqueta: el código de barras de arriba</div><button class="btn" onclick="cerrarEscaner()">Cerrar</button></div>`;
  document.body.appendChild(caja);
  const video = document.getElementById('escVideo');
  _esc = { alLeer, stream: null, timer: null, zx: null, listo: false };
  const txt = t => { const e = document.getElementById('escTxt'); if (e) e.textContent = t; };
  const leido = vals => {
    if (!_esc || _esc.listo) return;
    const r = codigoDeBarras(vals);
    if (!r) { txt(`Leí ${vals[0]}: no es un código de artículo. Probá con el otro código de barras.`); return; }
    _esc.listo = true; try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
    const f = _esc.alLeer; cerrarEscaner(); f(r.cod);
    if (!r.existe) aviso(`${r.cod} no está en la lista ni en el stock`, 'err');
  };
  try {
    if ('BarcodeDetector' in window) {
      _esc.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
      video.srcObject = _esc.stream; await video.play();
      const det = new BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'itf', 'qr_code', 'data_matrix'] });
      const vuelta = async () => {
        if (!_esc || _esc.listo) return;
        try { const r = await det.detect(video); if (r.length) leido(r.map(x => x.rawValue)); } catch (e) {}
        if (_esc && !_esc.listo) _esc.timer = setTimeout(vuelta, 180);
      };
      vuelta();
    } else {
      txt('Preparando el lector…'); await cargarZxing(); if (!_esc) return;
      _esc.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } } });
      video.srcObject = _esc.stream; await video.play();
      txt('Apuntá a la etiqueta: el código de barras de arriba');
      // se lee por franjas (arriba, medio, abajo): así salen los dos códigos de la etiqueta y se elige el del artículo
      const H = new Map(); H.set(ZXing.DecodeHintType.TRY_HARDER, true);
      const reader = new ZXing.MultiFormatReader(); reader.setHints(H);
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const franjas = [[0.3, 0.6], [0, 0.5], [0.5, 1], [0.15, 0.45], [0.55, 0.85], [0, 1]];
      const vuelta = () => {
        if (!_esc || _esc.listo) return;
        const vw = video.videoWidth, vh = video.videoHeight;
        if (vw && vh) {
          const esc = Math.min(1, 960 / vw), W = Math.round(vw * esc), vals = [];
          for (const [a, b] of franjas) {
            const y = Math.round(vh * a), h = Math.round(vh * (b - a));
            cv.width = W; cv.height = Math.round(h * esc); cx.drawImage(video, 0, y, vw, h, 0, 0, cv.width, cv.height);
            try { const r = reader.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(cv)))); if (r && !vals.includes(r.getText())) vals.push(r.getText()); } catch (e) {}
            reader.reset();
            if (vals.some(v => !/^000/.test(limpiarCodigo(v)))) break;
          }
          if (vals.length) leido(vals.sort((x, y) => (/^000/.test(x) ? 1 : 0) - (/^000/.test(y) ? 1 : 0)));
        }
        if (_esc && !_esc.listo) _esc.timer = setTimeout(vuelta, 150);
      };
      vuelta();
    }
  } catch (e) {
    txt(/Permission|NotAllowed/i.test(e.name + e.message) ? 'No hay permiso para usar la cámara: habilitalo en el candadito de la barra de direcciones.' : 'No se pudo abrir la cámara: ' + e.message);
  }
}
function cerrarEscaner() {
  if (_esc) { clearTimeout(_esc.timer); try { _esc.stream && _esc.stream.getTracks().forEach(t => t.stop()); } catch (e) {} _esc = null; }
  const v = document.getElementById('escVideo'); if (v && v.srcObject) { try { v.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {} }
  const c = document.getElementById('escaner'); if (c) c.remove();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('escaner')) cerrarEscaner(); });
