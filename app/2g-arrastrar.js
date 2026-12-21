// ============ Arrastrar y soltar archivos ============
// Cualquier zona con data-soltar (o el renglón que tiene un botón de "Elegir…") acepta que le suelten
// un archivo encima: hace lo mismo que elegirlo con el botón.
function zonaSoltar(el) {
  if (!el || !el.closest) return null;
  const z = el.closest('[data-soltar]'); if (z && z.querySelector('input[type=file]')) return z;
  let n = el, k = 0;
  while (n && n !== document.body && k++ < 5) { const ins = n.querySelectorAll ? n.querySelectorAll('input[type=file]') : []; if (ins.length === 1) return n; if (ins.length > 1) return null; n = n.parentElement; }
  return null;
}
function aceptaArchivo(input, f) {
  const acc = (input.getAttribute('accept') || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!acc.length) return true;
  const nom = f.name.toLowerCase(), tipo = (f.type || '').toLowerCase();
  return acc.some(a => a.startsWith('.') ? nom.endsWith(a) : a.endsWith('/*') ? tipo.startsWith(a.slice(0, -1)) : tipo === a);
}
let _zonaActiva = null;
function marcarZona(z) { if (_zonaActiva && _zonaActiva !== z) _zonaActiva.classList.remove('soltar-activo'); _zonaActiva = z; if (z) z.classList.add('soltar-activo'); }
document.addEventListener('dragover', e => {
  if (!e.dataTransfer || ![...(e.dataTransfer.types || [])].includes('Files')) return;
  const z = zonaSoltar(e.target); marcarZona(z);
  e.preventDefault(); e.dataTransfer.dropEffect = z ? 'copy' : 'none';
});
document.addEventListener('dragleave', e => { if (!e.relatedTarget) marcarZona(null); });
document.addEventListener('drop', e => {
  if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
  e.preventDefault();
  const z = zonaSoltar(e.target); marcarZona(null);
  if (!z) { aviso('Soltalo encima del renglón donde va el archivo', 'err'); return; }
  const input = z.querySelector('input[type=file]');
  let fs = [...e.dataTransfer.files].filter(f => aceptaArchivo(input, f));
  if (!fs.length) { aviso('Ese tipo de archivo no va acá', 'err'); return; }
  if (!input.multiple) fs = fs.slice(0, 1);
  const dt = new DataTransfer(); fs.forEach(f => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
});
