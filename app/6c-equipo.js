// ============ Clave del equipo (acceso a la app) ============
let _pidiendoClave = false;
function pedirClave(msg) {
  if (_pidiendoClave) return;
  if (MODO_LISTA && window.opener) { aviso('Falta la clave del equipo: cargala en la ventana principal y tocá ↻', 'err'); return; }
  _pidiendoClave = true;
  abrirModal(`<h3 style="margin-top:0">🔒 Clave del equipo</h3>
    <p class="muted" style="margin-top:0">${esc(msg || 'La app pide la clave del equipo. Se carga una sola vez en este equipo y queda recordada.')}</p>
    <input class="in" id="claveIn" type="password" autocomplete="current-password" placeholder="Clave" onkeydown="if(event.key==='Enter')probarClave()">
    <div class="fila" style="justify-content:flex-end;margin-top:10px;gap:6px"><button class="btn" onclick="_pidiendoClave=false;cerrarModal()">Ahora no</button><button class="btn pri" onclick="probarClave()">Entrar</button></div>`);
  setTimeout(() => { const i = document.getElementById('claveIn'); if (i) i.focus(); }, 50);
}
async function probarClave() {
  const k = (document.getElementById('claveIn') || {}).value || '';
  if (!k) return;
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'estadoClave', k }) }, 20000);
    const d = await r.json();
    if (d.protegida && !d.valida) { aviso('Clave incorrecta', 'err'); return; }
  } catch (e) { aviso('No hay conexión para comprobar la clave', 'err'); return; }
  try { localStorage.setItem('navicam_clave', k); } catch (e) { _claveMem = k; }
  _pidiendoClave = false; cerrarModal(); aviso('Clave guardada en este equipo', 'ok');
  sincronizar();
}
function olvidarClave() {
  if (!confirm('¿Borrar la clave guardada en este equipo? Te la va a pedir de nuevo.')) return;
  try { localStorage.removeItem('navicam_clave'); } catch (e) {} _claveMem = '';
  aviso('Clave borrada de este equipo'); pintar();
}

// Panel en Datos y ajustes: quién tiene clave (las claves nunca se muestran: el servidor guarda solo una huella)
let _claves = null;
async function cargarClaves() {
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'claves', sub: 'listar' }) }, 20000);
    const d = await r.json(); if (d.error === 'clave') { pedirClave(); return; }
    _claves = d; const el = document.getElementById('panelClaves'); if (el) el.innerHTML = htmlClaves();
  } catch (e) { const el = document.getElementById('panelClaves'); if (el) el.innerHTML = '<div class="muted">No se pudo consultar (sin conexión).</div>'; }
}
function panelClaves() { setTimeout(cargarClaves, 50); return `<div class="panel"><h3>🔒 Acceso de la app (clave del equipo)</h3><div id="panelClaves"><div class="muted">Consultando…</div></div></div>`; }
function htmlClaves() {
  const d = _claves || {};
  const abierta = !d.protegida;
  return `${abierta ? `<div style="padding:10px;border:1px solid var(--red);border-radius:8px;margin-bottom:10px"><b style="color:var(--red)">La app está abierta:</b> cualquiera con la dirección puede ver todos los datos. Creá la primera clave (la tuya) para cerrarla. Después cada equipo de ustedes la carga una sola vez.</div>`
      : `<div class="muted" style="margin-bottom:8px">La app pide clave. Los clientes entran solo con su link y ven solo lo suyo.${d.yo ? ` Este equipo entra como <b style="color:var(--txt)">${esc(d.yo)}</b>.` : ''}</div>`}
    ${(d.nombres || []).map(n => `<div class="fila" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>👤 ${esc(n)}</span><button class="btn chico rojo" data-n="${esc(n)}" onclick="quitarClave(this.dataset.n)">Quitar acceso</button></div>`).join('')}
    <div class="grid g3" style="margin-top:10px">
      <div class="campo"><span class="lbl">Nombre</span><input class="in" id="clNom" placeholder="Ej: ANIBAL" value="${abierta ? esc(usuarioActual() || '') : ''}"></div>
      <div class="campo"><span class="lbl">Clave (mínimo 6)</span><input class="in" id="clK1" type="password" autocomplete="new-password"></div>
      <div class="campo"><span class="lbl">Repetir clave</span><input class="in" id="clK2" type="password" autocomplete="new-password"></div>
    </div>
    <div class="fila" style="justify-content:space-between;margin-top:8px"><button class="btn chico" onclick="olvidarClave()">Borrar la clave de este equipo</button>
      <button class="btn pri" onclick="agregarClave(${abierta})">${abierta ? '🔒 Crear mi clave y cerrar la app' : '＋ Dar acceso'}</button></div>
    <div class="muted" style="font-size:12px;margin-top:6px">Cada persona puede tener su clave; para sacarle el acceso a alguien, “Quitar acceso”. Si cambiás una clave, ponela con el mismo nombre.</div>`;
}
async function agregarClave(primera) {
  const nombre = document.getElementById('clNom').value.trim(), k1 = document.getElementById('clK1').value, k2 = document.getElementById('clK2').value;
  if (!nombre) { aviso('Poné el nombre', 'err'); return; }
  if (k1.length < 6) { aviso('La clave tiene que tener al menos 6 caracteres', 'err'); return; }
  if (k1 !== k2) { aviso('Las dos claves no coinciden', 'err'); return; }
  if (primera && !confirm('Desde ahora la app va a pedir clave en todos los equipos (cada uno la carga una vez). ¿Cerrar la app con esta clave?')) return;
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'claves', sub: 'agregar', nombre, clave: k1 }) }, 20000);
    const d = await r.json(); if (!d.ok) { aviso(d.error === 'clave' ? 'Falta la clave del equipo' : d.error, 'err'); return; }
    if (primera || !claveEquipo()) { try { localStorage.setItem('navicam_clave', k1); } catch (e) { _claveMem = k1; } }
    aviso(primera ? 'Listo: la app quedó cerrada con tu clave' : `Acceso dado a ${nombre.toUpperCase()}`, 'ok');
    cargarClaves();
  } catch (e) { aviso('Sin conexión', 'err'); }
}
async function quitarClave(n) {
  const ultima = (_claves.nombres || []).length === 1;
  if (!confirm(ultima ? `Es la última clave: si la sacás, la app queda ABIERTA para cualquiera. ¿Sacar a ${n}?` : `¿Sacarle el acceso a ${n}? Sus equipos van a dejar de ver los datos.`)) return;
  try {
    const r = await fetchConLimite(URL_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'claves', sub: 'quitar', nombre: n, abrir: ultima }) }, 20000);
    const d = await r.json(); if (!d.ok) { aviso(d.error, 'err'); return; }
    aviso(`Acceso quitado a ${n}`, 'ok'); cargarClaves();
  } catch (e) { aviso('Sin conexión', 'err'); }
}
