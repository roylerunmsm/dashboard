/* ===================================================================
   Sesión, roles y navegación
   =================================================================== */
const VISTAS = {
  dashboard: () => { if (!DB) cargarDashboard(true); },
  ventas: vistaVentas, vehiculos: vistaVehiculos, clientes: vistaClientes,
  catalogos: vistaCatalogos, usuarios: vistaUsuarios, papelera: vistaPapelera, auditoria: vistaAuditoria
};
let dashSucio = false;
function refrescarDashboard() { dashSucio = true; }

function mostrar(p) { $('vLogin').hidden = p !== 'login'; $('vPend').hidden = p !== 'pend'; $('vApp').hidden = p !== 'app'; }
function aplicarRol() {
  document.querySelectorAll('[data-rol]').forEach(el => {
    const r = el.dataset.rol; el.hidden = r === 'admin' ? !puede.admin() : r === 'editor' ? !puede.editar() : false;
  });
}
function irA(v) {
  const b = document.querySelector(`#nav [data-v="${v}"]`);
  if (!VISTAS[v] || !b || b.hidden) v = 'dashboard';
  document.querySelectorAll('#nav button').forEach(x => x.removeAttribute('aria-current'));
  document.querySelector(`#nav [data-v="${v}"]`).setAttribute('aria-current', 'page');
  document.querySelectorAll('.view').forEach(s => s.hidden = s.id !== 's-' + v);
  if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  if (v === 'dashboard' && dashSucio && DB) { dashSucio = false; cargarDashboard(false); }
  else VISTAS[v]();
  window.scrollTo(0, 0);
}
$('nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) irA(b.dataset.v); });

async function entrar(session) {
  if (!session) { ROL.v = null; ROL.perfil = null; mostrar('login'); return; }
  const r = await sb.from('perfiles').select('*').eq('id', session.user.id).maybeSingle();
  const p = r.data;
  if (!p || p.rol === 'pendiente' || !p.activo) { $('pEmail').textContent = session.user.email; mostrar('pend'); return; }
  ROL.v = p.rol; ROL.perfil = p;
  $('uName').textContent = p.nombre || p.email; $('uRol').textContent = p.rol;
  aplicarRol(); mostrar('app');
  await cargarCatalogos();
  irA((location.hash || '#dashboard').slice(1));
}
document.querySelectorAll('[data-salir]').forEach(b => b.addEventListener('click', async () => { await sb.auth.signOut(); DB = null; X = null; mostrar('login'); }));

/* ---------- formulario de inicio de sesión / registro ---------- */
let registro = false;
const lMsg = (t, err) => { $('lMsg').textContent = t; $('lMsg').className = 'lmsg' + (err ? ' err' : ''); };
function modoLogin(reg) {
  registro = reg; $('lNomW').hidden = !reg; $('lBtn').textContent = reg ? 'Crear cuenta' : 'Ingresar';
  $('lMode').textContent = reg ? 'Crea tu cuenta. Un administrador te dará acceso.' : 'Ingresa con tu cuenta';
  $('lToggle').textContent = reg ? 'Ya tengo cuenta' : 'Crear cuenta';
  $('lPass').autocomplete = reg ? 'new-password' : 'current-password'; lMsg('');
}
$('lToggle').onclick = () => modoLogin(!registro);
$('fLogin').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('lEmail').value.trim().toLowerCase(), pass = $('lPass').value, nom = $('lNom').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return lMsg('Escribe un correo válido.', true);
  if (pass.length < 8) return lMsg('La contraseña debe tener al menos 8 caracteres.', true);
  if (registro && nom.length < 2) return lMsg('Escribe tu nombre.', true);
  $('lBtn').disabled = true; lMsg(registro ? 'Creando cuenta…' : 'Ingresando…');
  try {
    if (registro) {
      const r = await sb.auth.signUp({ email, password: pass, options: { data: { nombre: nom }, emailRedirectTo: location.origin + location.pathname } });
      if (r.error) throw r.error;
      if (r.data.session) await entrar(r.data.session);
      else lMsg('Listo. Revisa tu correo y confirma la cuenta; luego vuelve aquí a ingresar.');
    } else {
      const r = await sb.auth.signInWithPassword({ email, password: pass });
      if (r.error) throw r.error;
      $('lPass').value = ''; await entrar(r.data.session);
    }
  } catch (err) {
    const m = err.message || '';
    lMsg(/Invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /not confirmed/i.test(m) ? 'Primero confirma tu correo con el enlace que te enviamos.' : /already registered/i.test(m) ? 'Ese correo ya tiene cuenta. Ingresa o recupera tu contraseña.' : /rate limit/i.test(m) ? 'Demasiados intentos. Espera unos minutos.' : traducirError(err), true);
  } finally { $('lBtn').disabled = false; }
});
$('lReset').onclick = async () => {
  const email = $('lEmail').value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return lMsg('Escribe tu correo arriba y vuelve a pulsar "Olvidé mi contraseña".', true);
  const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  lMsg(r.error ? traducirError(r.error) : 'Si el correo existe, te enviamos un enlace para crear una nueva contraseña.', !!r.error);
};
function pedirNuevaClave() {
  const campos = [{ k: 'p1', l: 'Nueva contraseña', t: 'password', req: true }, { k: 'p2', l: 'Repite la contraseña', t: 'password', req: true }];
  abrirDialogo('Crea una nueva contraseña', `<div class="fg">${campos.map(c => campoHTML(c)).join('')}</div>`, async F => {
    const a = F.querySelector('[name=p1]').value, b = F.querySelector('[name=p2]').value;
    if (a.length < 8) { $('dErr').textContent = 'Mínimo 8 caracteres.'; return false; }
    if (a !== b) { $('dErr').textContent = 'Las contraseñas no coinciden.'; return false; }
    chk(await sb.auth.updateUser({ password: a })); toast('Contraseña actualizada.');
  });
}

/* ---------- botones del dashboard ---------- */
$('bImportar').addEventListener('click', abrirImportar);
$('bExportar').addEventListener('click', exportarExcel);

/* ---------- arranque ---------- */
(async () => {
  sb.auth.onAuthStateChange((ev, s) => {
    if (ev === 'PASSWORD_RECOVERY') setTimeout(pedirNuevaClave, 300);
    if (ev === 'SIGNED_OUT') mostrar('login');
  });
  const { data: { session } } = await sb.auth.getSession();
  await entrar(session);
})();
