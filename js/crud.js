/* ===================================================================
   Gestión de datos: ventas, inventario, clientes, catálogos, usuarios,
   papelera, auditoría, importación y exportación.
   Toda la seguridad real está en la base (RLS + triggers); aquí solo se
   muestran u ocultan acciones según el rol y se valida antes de enviar.
   =================================================================== */
const sb = supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_KEY);
const ROL = { v: null, perfil: null };
const puede = { editar: () => ['admin', 'editor'].includes(ROL.v), admin: () => ROL.v === 'admin' };
const CAT = {};
const PAG = 50;
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const sol = v => v == null || v === '' ? '–' : 'S/ ' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
const nf = v => v == null || v === '' ? '–' : Number(v).toLocaleString('en-US');
const fecha = v => v ? v.slice(0, 10).split('-').reverse().join('/') : '–';
const fechaHora = v => v ? new Date(v).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }) : '–';

/* ---------- mensajes y errores ---------- */
function traducirError(e) {
  if (!e) return 'Error desconocido.';
  const m = e.message || String(e), c = e.code || '';
  if (c === '23505') return 'Ya existe un registro con ese dato (duplicado). Revisa placa, VIN, documento o nombre.';
  if (c === '23503') return 'No se puede completar: el registro está relacionado con otros datos. Desactívalo en lugar de eliminarlo.';
  if (c === '23514') return 'Algún dato está fuera del rango permitido.';
  if (c === '22P02' || c === '22003' || c === '22007' || c === '22008') return 'Hay un dato con formato inválido (número o fecha).';
  if (c === '42501' || /row-level security|permission denied/i.test(m)) return 'No tienes permiso para esta acción.';
  if (/JWT|session/i.test(m)) return 'Tu sesión expiró. Vuelve a ingresar.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión con el servidor. Revisa tu internet.';
  return m;
}
let toastT;
function toast(t, err) {
  const el = $('toast'); el.textContent = t; el.className = 'toast on' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => el.className = 'toast', err ? 6000 : 3000);
}
function confirmar(titulo, mensaje, textoOk = 'Confirmar', peligro = false) {
  return new Promise(res => {
    const d = $('cfm'); $('cfmT').textContent = titulo; $('cfmM').textContent = mensaje;
    $('cfmOk').textContent = textoOk; $('cfmOk').className = 'btn ' + (peligro ? 'dan' : 'pri');
    d.onclose = () => res(d.returnValue === 'si'); d.returnValue = ''; d.showModal();
  });
}

/* ---------- formularios genéricos ---------- */
/* campo: {k, l, t:'text|number|date|select|textarea|email', req, min, max, step, opts:[[v,l]], full, pat, patMsg, ph, max_len} */
function campoHTML(c, v) {
  const val = v == null ? '' : v, rq = c.req ? ' required' : '', id = 'f_' + c.k;
  const lab = `${esc(c.l)}${c.req ? ' <span class="req">*</span>' : ''}`;
  let inp;
  if (c.t === 'select') {
    inp = `<select id="${id}" name="${c.k}"${rq}>${c.req && !c.vacio ? '' : `<option value="">${esc(c.vacio || '— Ninguno —')}</option>`}${(typeof c.opts === 'function' ? c.opts() : c.opts).map(([o, l]) => `<option value="${esc(o)}"${String(o) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  } else if (c.t === 'textarea') {
    inp = `<textarea id="${id}" name="${c.k}" maxlength="${c.max_len || 500}">${esc(val)}</textarea>`;
  } else {
    const at = [c.min != null ? `min="${c.min}"` : '', c.max != null ? `max="${c.max}"` : '', c.step ? `step="${c.step}"` : '', c.ph ? `placeholder="${esc(c.ph)}"` : '', c.max_len ? `maxlength="${c.max_len}"` : ''].join(' ');
    inp = `<input id="${id}" name="${c.k}" type="${c.t || 'text'}" value="${esc(val)}" ${at}${rq}>`;
  }
  return `<label class="fl${c.full ? ' full' : ''}" data-k="${c.k}"><span>${lab}</span>${inp}<span class="em"></span></label>`;
}
function leerCampos(root, campos) {
  const out = {}, errs = {};
  campos.forEach(c => {
    const el = root.querySelector(`[name="${c.k}"]`); if (!el) return;
    let v = el.value.trim();
    if (c.req && v === '') errs[c.k] = 'Obligatorio.';
    else if (v !== '' && c.t === 'number') {
      const n = Number(v);
      if (!isFinite(n)) errs[c.k] = 'Debe ser un número.';
      else if (c.min != null && n < c.min) errs[c.k] = `Mínimo ${c.min}.`;
      else if (c.max != null && n > c.max) errs[c.k] = `Máximo ${c.max}.`;
      else if (c.entero && !Number.isInteger(n)) errs[c.k] = 'Debe ser un número entero.';
      v = n;
    } else if (v !== '' && c.t === 'date') {
      if (c.max && v > c.max) errs[c.k] = 'La fecha no puede ser futura.';
      if (c.min && v < c.min) errs[c.k] = 'Fecha demasiado antigua.';
    } else if (v !== '' && c.t === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) errs[c.k] = 'Correo inválido.';
    if (v !== '' && c.pat && !errs[c.k] && !new RegExp(c.pat).test(String(v))) errs[c.k] = c.patMsg || 'Formato inválido.';
    out[c.k] = v === '' ? null : v;
  });
  root.querySelectorAll('.fl').forEach(l => { const k = l.dataset.k, e = errs[k]; l.classList.toggle('bad', !!e); const s = l.querySelector('.em'); if (s) s.textContent = e || ''; });
  return { vals: out, ok: !Object.keys(errs).length };
}
/* abre el diálogo con contenido y un manejador async; si devuelve false, queda abierto */
function abrirDialogo(titulo, cuerpo, alGuardar, textoOk = 'Guardar') {
  const d = $('dlg'), F = $('dlgF');
  F.innerHTML = `<h2>${esc(titulo)}</h2>${cuerpo}<p class="derr" id="dErr" role="alert"></p><div class="dacts"><button type="button" class="btn" id="dCancel">Cancelar</button>${alGuardar ? `<button type="submit" class="btn pri" id="dOk">${esc(textoOk)}</button>` : ''}</div>`;
  $('dCancel').onclick = () => d.close();
  F.onsubmit = async e => {
    e.preventDefault(); if (!alGuardar) return;
    const b = $('dOk'); b.disabled = true; $('dErr').textContent = '';
    try { const r = await alGuardar(F); if (r !== false) d.close(); }
    catch (err) { $('dErr').textContent = traducirError(err); }
    finally { b.disabled = false; }
  };
  d.showModal();
  return F;
}
const chk = r => { if (r.error) throw r.error; return r.data; };

/* ---------- catálogos en memoria ---------- */
async function cargarCatalogos() {
  const q = (t, s = '*', o = 'nombre') => sb.from(t).select(s).order(o);
  const rs = await Promise.all([q('marcas'), q('modelos'), q('segmentos', '*', 'orden'), q('combustibles', '*', 'id'), q('transmisiones', '*', 'id'),
    q('sucursales'), q('vendedores', '*', 'nombres'), q('monedas', '*', 'codigo')]);
  ['marcas', 'modelos', 'segmentos', 'combustibles', 'transmisiones', 'sucursales', 'vendedores', 'monedas'].forEach((k, i) => CAT[k] = rs[i].data || []);
  CAT.marcaDe = Object.fromEntries(CAT.marcas.map(m => [m.id, m]));
  CAT.combDe = Object.fromEntries(CAT.combustibles.map(m => [m.id, m.nombre]));
  CAT.transDe = Object.fromEntries(CAT.transmisiones.map(m => [m.id, m.nombre]));
  CAT.segDe = Object.fromEntries(CAT.segmentos.map(m => [m.id, m.nombre]));
}
const op = {
  marcas: (todas) => CAT.marcas.filter(m => todas || m.activo).map(m => [m.id, m.nombre]),
  modelos: (marca, todas) => CAT.modelos.filter(m => (!marca || String(m.marca_id) === String(marca)) && (todas || m.activo)).map(m => [m.id, m.nombre]),
  comb: () => CAT.combustibles.map(m => [m.id, m.nombre]),
  trans: () => CAT.transmisiones.map(m => [m.id, m.nombre]),
  seg: () => CAT.segmentos.map(m => [m.id, m.nombre]),
  suc: (todas) => CAT.sucursales.filter(m => todas || m.activo).map(m => [m.id, m.nombre]),
  ven: (todas) => CAT.vendedores.filter(m => todas || m.activo).map(m => [m.id, m.nombres]),
  mon: () => CAT.monedas.map(m => [m.codigo, `${m.codigo} · ${m.nombre}`])
};
const anioMax = () => new Date().getFullYear() + 1;

/* ---------- utilidades de listados ---------- */
function paginador(cont, total, pag, ir) {
  const n = Math.max(1, Math.ceil(total / PAG));
  cont.innerHTML = `<span>${nf(total)} registros · página ${pag + 1} de ${n}</span><button class="btn sm" ${pag <= 0 ? 'disabled' : ''} data-p="${pag - 1}">Anterior</button><button class="btn sm" ${pag >= n - 1 ? 'disabled' : ''} data-p="${pag + 1}">Siguiente</button>`;
  cont.querySelectorAll('button').forEach(b => b.onclick = () => ir(+b.dataset.p));
}
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const limpiaBusq = s => s.replace(/[%,()*\\]/g, ' ').trim();
async function enviarPapelera(tabla, id, nombre) {
  if (!await confirmar('Enviar a la papelera', `¿Enviar ${nombre} a la papelera? Un administrador podrá restaurarlo o eliminarlo definitivamente.`, 'Enviar a papelera', true)) return false;
  const r = await sb.from(tabla).update({ eliminado_en: new Date().toISOString() }).eq('id', id);
  if (r.error) { toast(traducirError(r.error), true); return false; }
  toast('Enviado a la papelera.'); return true;
}

/* =================================================================
   VENTAS
   ================================================================= */
const VV = { pag: 0, q: '', desde: '', hasta: '', marca: '', tipo: '' };
function vistaVentas() {
  const s = $('s-ventas');
  s.innerHTML = `<div class="pg"><h1>Ventas</h1><p class="ds">Cada venta está ligada a un vehículo del inventario. Al registrar una venta, el vehículo pasa a "vendido".</p>
  <div class="tb">
   <label>Buscar<input id="vQ" placeholder="Modelo, marca, placa o cliente" value="${esc(VV.q)}"></label>
   <label>Desde<input id="vD" type="date" value="${VV.desde}"></label>
   <label>Hasta<input id="vH" type="date" value="${VV.hasta}"></label>
   <label>Marca<select id="vM"><option value="">Todas</option>${op.marcas(true).map(([v, l]) => `<option value="${v}"${String(v) === VV.marca ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
   <label>Tipo<select id="vT"><option value="">Todas</option><option value="n"${VV.tipo === 'n' ? ' selected' : ''}>Registradas en la app</option><option value="h"${VV.tipo === 'h' ? ' selected' : ''}>Históricas</option></select></label>
   <span class="sp"></span>${puede.editar() ? '<button class="btn pri" id="vNueva">+ Nueva venta</button>' : ''}
  </div>
  <div class="tw"><table><thead><tr><th>Fecha</th><th>Vehículo</th><th class="n">Año</th><th class="n">Km</th><th>Combustible</th><th>Transmisión</th><th class="n">Precio</th><th class="n">Margen</th>${puede.editar() ? '<th>Cliente</th>' : ''}<th>Vendedor</th>${puede.editar() ? '<th></th>' : ''}</tr></thead><tbody id="vB"><tr><td class="vacio" colspan="11">Cargando…</td></tr></tbody></table></div>
  <div class="pag" id="vP"></div></div>`;
  const re = () => { VV.pag = 0; listarVentas(); };
  $('vQ').oninput = debounce(e => { VV.q = e.target.value; re(); });
  $('vD').onchange = e => { VV.desde = e.target.value; re(); };
  $('vH').onchange = e => { VV.hasta = e.target.value; re(); };
  $('vM').onchange = e => { VV.marca = e.target.value; re(); };
  $('vT').onchange = e => { VV.tipo = e.target.value; re(); };
  if ($('vNueva')) $('vNueva').onclick = () => formVenta(null);
  listarVentas();
}
async function listarVentas() {
  let q = sb.from('v_ventas').select('*', { count: 'exact' }).is('eliminado_en', null);
  const t = limpiaBusq(VV.q);
  if (t) q = q.or(`modelo.ilike.%${t}%,marca.ilike.%${t}%,placa.ilike.%${t}%` + (puede.editar() ? `,cliente.ilike.%${t}%` : ''));
  if (VV.desde) q = q.gte('fecha_venta', VV.desde);
  if (VV.hasta) q = q.lte('fecha_venta', VV.hasta);
  if (VV.marca) q = q.eq('marca_id', VV.marca);
  if (VV.tipo) q = q.eq('es_historico', VV.tipo === 'h');
  const r = await q.order('fecha_venta', { ascending: false }).order('id', { ascending: false }).range(VV.pag * PAG, VV.pag * PAG + PAG - 1);
  const B = $('vB'); if (!B) return;
  if (r.error) { B.innerHTML = `<tr><td class="vacio" colspan="11">${esc(traducirError(r.error))}</td></tr>`; return; }
  B.innerHTML = r.data.length ? r.data.map(v => `<tr>
   <td>${fecha(v.fecha_venta)}${v.es_historico ? ' <span class="badge">hist.</span>' : ''}</td>
   <td><b>${esc(v.marca)}</b> ${esc(v.modelo)}${v.placa ? `<br><small class="badge">${esc(v.placa)}</small>` : ''}</td>
   <td class="n">${v.anio_modelo}</td><td class="n">${nf(v.kilometraje_km)}</td>
   <td>${esc(CAT.combDe[v.combustible_id] || '')}</td><td>${esc(CAT.transDe[v.transmision_id] || '')}</td>
   <td class="n">${sol(v.precio_venta_pen)}</td>
   <td class="n ${v.margen_pen < 0 ? 'down' : v.margen_pen > 0 ? 'up' : ''}">${sol(v.margen_pen)}</td>
   ${puede.editar() ? `<td>${esc(v.cliente || '–')}</td>` : ''}<td>${esc(v.vendedor || '–')}</td>
   ${puede.editar() ? `<td class="acts-c"><button class="btn sm" data-e="${v.id}">Editar</button><button class="btn sm dan" data-d="${v.id}">Papelera</button></td>` : ''}
  </tr>`).join('') : '<tr><td class="vacio" colspan="11">No hay ventas con estos filtros.</td></tr>';
  B.querySelectorAll('[data-e]').forEach(b => b.onclick = () => formVenta(r.data.find(x => x.id == b.dataset.e)));
  B.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { const v = r.data.find(x => x.id == b.dataset.d); if (await enviarPapelera('ventas', v.id, `la venta del ${v.marca} ${v.modelo} (${fecha(v.fecha_venta)})`)) { listarVentas(); refrescarDashboard(); } });
  paginador($('vP'), r.count || 0, VV.pag, p => { VV.pag = p; listarVentas(); });
}

const camposVehiculo = (marca) => [
  { k: 'marca_id', l: 'Marca', t: 'select', req: true, vacio: '— Elige —', opts: () => op.marcas() },
  { k: 'modelo_id', l: 'Modelo', t: 'select', req: true, vacio: '— Elige —', opts: () => op.modelos(marca) },
  { k: 'anio_modelo', l: 'Año de modelo', t: 'number', req: true, min: 1950, max: anioMax(), entero: true },
  { k: 'combustible_id', l: 'Combustible', t: 'select', req: true, vacio: '— Elige —', opts: op.comb },
  { k: 'transmision_id', l: 'Transmisión', t: 'select', req: true, vacio: '— Elige —', opts: op.trans },
  { k: 'motor_litros', l: 'Motor (litros)', t: 'number', min: 0, max: 8, step: '0.1' },
  { k: 'kilometraje_km', l: 'Kilometraje (km)', t: 'number', req: true, min: 0, max: 2000000, entero: true },
  { k: 'placa', l: 'Placa', ph: 'ABC-123', pat: '^[A-Za-z0-9-]{5,8}$', patMsg: 'Placa de 5 a 8 caracteres (letras, números y guion).', max_len: 8 },
  { k: 'vin', l: 'VIN (17 caracteres)', pat: '^[A-HJ-NPR-Za-hj-npr-z0-9]{17}$', patMsg: 'El VIN tiene 17 caracteres, sin I, O ni Q.', max_len: 17 },
  { k: 'color', l: 'Color', max_len: 30 },
  { k: 'costo_compra', l: 'Costo de compra', t: 'number', min: 0, step: '0.01' },
  { k: 'fecha_ingreso', l: 'Fecha de ingreso', t: 'date', max: hoy() }
];
const camposVenta = () => [
  { k: 'fecha_venta', l: 'Fecha de venta', t: 'date', req: true, max: hoy(), min: '1990-01-01' },
  { k: 'precio_venta', l: 'Precio de venta', t: 'number', req: true, min: 0.01, step: '0.01' },
  { k: 'moneda', l: 'Moneda', t: 'select', req: true, opts: op.mon },
  { k: 'tipo_cambio', l: 'Tipo de cambio a S/', t: 'number', req: true, min: 0.0001, step: '0.0001' },
  { k: 'cliente_id', l: 'Cliente', t: 'select', opts: () => (CAT.clientes || []).map(c => [c.id, `${c.nombre_razon_social} · ${c.numero_documento}`]) },
  { k: 'vendedor_id', l: 'Vendedor', t: 'select', opts: () => op.ven() },
  { k: 'sucursal_id', l: 'Sucursal', t: 'select', opts: () => op.suc() },
  { k: 'observaciones', l: 'Observaciones', t: 'textarea', full: true }
];
async function cargarClientesCombo() {
  const r = await sb.from('clientes').select('id,nombre_razon_social,numero_documento').is('eliminado_en', null).order('nombre_razon_social').limit(2000);
  CAT.clientes = r.data || [];
}
function enlazarMarcaModelo(F, pref = '') {
  const ma = F.querySelector(`[name="${pref}marca_id"]`), mo = F.querySelector(`[name="${pref}modelo_id"]`);
  if (!ma || !mo) return;
  ma.onchange = () => { mo.innerHTML = '<option value="">— Elige —</option>' + op.modelos(ma.value).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join(''); };
}
function enlazarMoneda(F) {
  const m = F.querySelector('[name="moneda"]'), t = F.querySelector('[name="tipo_cambio"]');
  if (m && t) m.addEventListener('change', () => { if (m.value === 'PEN') t.value = 1; else if (+t.value === 1) t.value = ''; t.readOnly = m.value === 'PEN'; });
  if (m && t) t.readOnly = m.value === 'PEN';
}
async function formVenta(v) {
  await cargarClientesCombo();
  const nueva = !v;
  let veh = null;
  if (v) { const r = await sb.from('vehiculos').select('*').eq('id', v.vehiculo_id).single(); veh = r.data; if (veh) veh.marca_id = CAT.modelos.find(m => m.id === veh.modelo_id)?.marca_id; }
  let stock = [];
  if (nueva) { const r = await sb.from('v_vehiculos').select('id,marca,modelo,anio_modelo,placa,kilometraje_km').is('eliminado_en', null).neq('estado', 'vendido').order('creado_en', { ascending: false }).limit(1000); stock = r.data || []; }
  const cVen = camposVenta(), cVeh = camposVehiculo(veh?.marca_id);
  const valsVenta = v ? { ...v } : { fecha_venta: hoy(), moneda: 'PEN', tipo_cambio: 1 };
  const bloqueVeh = `<div class="fg" id="vehNuevo">${cVeh.map(c => campoHTML(c, veh ? veh[c.k] : null)).join('')}</div>`;
  const cuerpo = `
   <fieldset class="fs"><legend>Vehículo</legend>
    ${nueva ? `<div class="seg2"><button type="button" class="btn sm${stock.length ? ' pri' : ''}" data-m="stock" ${stock.length ? '' : 'disabled'}>Vehículo en stock (${stock.length})</button><button type="button" class="btn sm${stock.length ? '' : ' pri'}" data-m="nuevo">Vehículo nuevo</button></div>
    <label class="fl" id="vehStockW" ${stock.length ? '' : 'hidden'} data-k="vehiculo_id">Vehículo del inventario <span class="req">*</span><select name="vehiculo_id"><option value="">— Elige —</option>${stock.map(s => `<option value="${s.id}">${esc(`${s.marca} ${s.modelo} ${s.anio_modelo}${s.placa ? ' · ' + s.placa : ''} · ${nf(s.kilometraje_km)} km`)}</option>`).join('')}</select><span class="em"></span></label>` : ''}
    <div id="vehNuevoW" ${nueva && stock.length ? 'hidden' : ''}>${bloqueVeh}</div>
   </fieldset>
   <fieldset class="fs"><legend>Venta</legend><div class="fg">${cVen.map(c => campoHTML(c, valsVenta[c.k])).join('')}</div></fieldset>`;
  let modo = nueva && stock.length ? 'stock' : 'nuevo';
  const F = abrirDialogo(nueva ? 'Nueva venta' : 'Editar venta', cuerpo, async F => {
    const rv = leerCampos(F, cVen);
    let rveh = { ok: true, vals: null };
    if (modo === 'nuevo') rveh = leerCampos(F.querySelector('#vehNuevoW'), cVeh);
    let vehId = v ? v.vehiculo_id : null;
    if (nueva && modo === 'stock') { vehId = F.querySelector('[name="vehiculo_id"]').value || null; if (!vehId) { const l = $('vehStockW'); l.classList.add('bad'); l.querySelector('.em').textContent = 'Elige un vehículo.'; return false; } }
    if (!rv.ok || !rveh.ok) { $('dErr').textContent = 'Revisa los campos marcados.'; return false; }
    if (rv.vals.moneda === 'PEN') rv.vals.tipo_cambio = 1;
    if (rveh.vals) { rveh.vals.moneda = 'PEN'; rveh.vals.tipo_cambio = 1; delete rveh.vals.marca_id; }
    if (rveh.vals && rveh.vals.fecha_ingreso && rveh.vals.fecha_ingreso > rv.vals.fecha_venta) { $('dErr').textContent = 'La fecha de venta no puede ser anterior al ingreso del vehículo.'; return false; }
    const id = chk(await sb.rpc('guardar_venta', { p: { id: v ? v.id : null, vehiculo_id: vehId, vehiculo: rveh.vals, venta: rv.vals } }));
    toast(nueva ? `Venta #${id} registrada.` : 'Venta actualizada.');
    listarVentas(); refrescarDashboard();
  });
  enlazarMarcaModelo(F); enlazarMoneda(F);
  F.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    modo = b.dataset.m; F.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('pri', x === b));
    $('vehStockW').hidden = modo !== 'stock'; $('vehNuevoW').hidden = modo !== 'nuevo';
  });
}

/* =================================================================
   INVENTARIO (VEHÍCULOS)
   ================================================================= */
const VI = { pag: 0, q: '', estado: 'stock', marca: '' };
function vistaVehiculos() {
  const s = $('s-vehiculos');
  s.innerHTML = `<div class="pg"><h1>Inventario</h1><p class="ds">Vehículos en stock, reservados y vendidos. Un vehículo vendido cambia de estado solo desde su venta.</p>
  <div class="tb">
   <label>Buscar<input id="iQ" placeholder="Modelo, marca o placa" value="${esc(VI.q)}"></label>
   <label>Estado<select id="iE"><option value="stock"${VI.estado === 'stock' ? ' selected' : ''}>Sin vender</option><option value="en_stock"${VI.estado === 'en_stock' ? ' selected' : ''}>En stock</option><option value="reservado"${VI.estado === 'reservado' ? ' selected' : ''}>Reservado</option><option value="vendido"${VI.estado === 'vendido' ? ' selected' : ''}>Vendido</option><option value=""${VI.estado === '' ? ' selected' : ''}>Todos</option></select></label>
   <label>Marca<select id="iM"><option value="">Todas</option>${op.marcas(true).map(([v, l]) => `<option value="${v}"${String(v) === VI.marca ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
   <span class="sp"></span>${puede.editar() ? '<button class="btn pri" id="iNuevo">+ Nuevo vehículo</button>' : ''}
  </div>
  <div class="tw"><table><thead><tr><th>Vehículo</th><th class="n">Año</th><th>Combustible</th><th>Transmisión</th><th class="n">Motor</th><th class="n">Km</th><th>Placa</th><th>Estado</th><th class="n">Costo</th><th>Sucursal</th>${puede.editar() ? '<th></th>' : ''}</tr></thead><tbody id="iB"><tr><td class="vacio" colspan="11">Cargando…</td></tr></tbody></table></div>
  <div class="pag" id="iP"></div></div>`;
  const re = () => { VI.pag = 0; listarVehiculos(); };
  $('iQ').oninput = debounce(e => { VI.q = e.target.value; re(); });
  $('iE').onchange = e => { VI.estado = e.target.value; re(); };
  $('iM').onchange = e => { VI.marca = e.target.value; re(); };
  if ($('iNuevo')) $('iNuevo').onclick = () => formVehiculo(null);
  listarVehiculos();
}
async function listarVehiculos() {
  let q = sb.from('v_vehiculos').select('*', { count: 'exact' }).is('eliminado_en', null);
  const t = limpiaBusq(VI.q);
  if (t) q = q.or(`modelo.ilike.%${t}%,marca.ilike.%${t}%,placa.ilike.%${t}%`);
  if (VI.estado === 'stock') q = q.neq('estado', 'vendido'); else if (VI.estado) q = q.eq('estado', VI.estado);
  if (VI.marca) q = q.eq('marca_id', VI.marca);
  const r = await q.order('creado_en', { ascending: false }).order('id', { ascending: false }).range(VI.pag * PAG, VI.pag * PAG + PAG - 1);
  const B = $('iB'); if (!B) return;
  if (r.error) { B.innerHTML = `<tr><td class="vacio" colspan="11">${esc(traducirError(r.error))}</td></tr>`; return; }
  const est = { en_stock: '<span class="badge ok">En stock</span>', reservado: '<span class="badge">Reservado</span>', vendido: '<span class="badge co">Vendido</span>' };
  B.innerHTML = r.data.length ? r.data.map(v => `<tr>
   <td><b>${esc(v.marca)}</b> ${esc(v.modelo)}</td><td class="n">${v.anio_modelo}</td>
   <td>${esc(CAT.combDe[v.combustible_id] || '')}</td><td>${esc(CAT.transDe[v.transmision_id] || '')}</td>
   <td class="n">${v.motor_litros ?? '–'}</td><td class="n">${nf(v.kilometraje_km)}</td><td>${esc(v.placa || '–')}</td>
   <td>${est[v.estado] || v.estado}</td><td class="n">${sol(v.costo_compra_pen)}</td><td>${esc(v.sucursal || '–')}</td>
   ${puede.editar() ? `<td class="acts-c"><button class="btn sm" data-e="${v.id}">Editar</button>${v.estado !== 'vendido' ? `<button class="btn sm dan" data-d="${v.id}">Papelera</button>` : ''}</td>` : ''}
  </tr>`).join('') : '<tr><td class="vacio" colspan="11">No hay vehículos con estos filtros.</td></tr>';
  B.querySelectorAll('[data-e]').forEach(b => b.onclick = () => formVehiculo(r.data.find(x => x.id == b.dataset.e)));
  B.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { const v = r.data.find(x => x.id == b.dataset.d); if (await enviarPapelera('vehiculos', v.id, `el ${v.marca} ${v.modelo} ${v.anio_modelo}`)) { listarVehiculos(); refrescarDashboard(); } });
  paginador($('iP'), r.count || 0, VI.pag, p => { VI.pag = p; listarVehiculos(); });
}
function formVehiculo(v) {
  const campos = camposVehiculo(v?.marca_id).concat([
    { k: 'sucursal_id', l: 'Sucursal', t: 'select', opts: () => op.suc() },
    ...(v && v.estado === 'vendido' ? [] : [{ k: 'estado', l: 'Estado', t: 'select', req: true, opts: [['en_stock', 'En stock'], ['reservado', 'Reservado']] }]),
    { k: 'observaciones', l: 'Observaciones', t: 'textarea', full: true }
  ]);
  const vals = v ? { ...v } : { estado: 'en_stock', fecha_ingreso: hoy() };
  const F = abrirDialogo(v ? 'Editar vehículo' : 'Nuevo vehículo', `<div class="fg">${campos.map(c => campoHTML(c, vals[c.k])).join('')}</div>${v && v.estado === 'vendido' ? '<p>Este vehículo está vendido: su estado se maneja desde la venta.</p>' : ''}`, async F => {
    const r = leerCampos(F, campos); if (!r.ok) { $('dErr').textContent = 'Revisa los campos marcados.'; return false; }
    const d = r.vals; delete d.marca_id; d.moneda = 'PEN'; d.tipo_cambio = 1;
    if (d.placa) d.placa = d.placa.toUpperCase(); if (d.vin) d.vin = d.vin.toUpperCase();
    if (v) chk(await sb.from('vehiculos').update(d).eq('id', v.id)); else chk(await sb.from('vehiculos').insert(d));
    toast(v ? 'Vehículo actualizado.' : 'Vehículo agregado al inventario.'); listarVehiculos(); refrescarDashboard();
  });
  enlazarMarcaModelo(F);
}

/* =================================================================
   CLIENTES
   ================================================================= */
const VC = { pag: 0, q: '' };
const camposCliente = [
  { k: 'tipo_documento', l: 'Tipo de documento', t: 'select', req: true, opts: [['DNI', 'DNI'], ['RUC', 'RUC'], ['CE', 'Carné de extranjería'], ['PASAPORTE', 'Pasaporte']] },
  { k: 'numero_documento', l: 'Número de documento', req: true, max_len: 12 },
  { k: 'nombre_razon_social', l: 'Nombre o razón social', req: true, max_len: 150, full: true },
  { k: 'telefono', l: 'Teléfono', pat: '^[0-9+ ()-]{6,20}$', patMsg: 'Solo números, espacios, +, ( ) y guion.' },
  { k: 'email', l: 'Correo', t: 'email' },
  { k: 'direccion', l: 'Dirección', full: true, max_len: 200 }
];
function validarDoc(t, n) {
  if (t === 'DNI') return /^\d{8}$/.test(n) || 'El DNI tiene 8 dígitos.';
  if (t === 'RUC') return /^(10|15|17|20)\d{9}$/.test(n) || 'El RUC tiene 11 dígitos y empieza con 10, 15, 17 o 20.';
  return /^[A-Za-z0-9]{6,12}$/.test(n) || 'De 6 a 12 letras o números.';
}
function vistaClientes() {
  $('s-clientes').innerHTML = `<div class="pg"><h1>Clientes</h1><p class="ds">Datos personales: solo los ven administradores y editores.</p>
  <div class="tb"><label>Buscar<input id="cQ" placeholder="Nombre o documento" value="${esc(VC.q)}"></label><span class="sp"></span><button class="btn pri" id="cNuevo">+ Nuevo cliente</button></div>
  <div class="tw"><table><thead><tr><th>Documento</th><th>Nombre / razón social</th><th>Teléfono</th><th>Correo</th><th>Dirección</th><th></th></tr></thead><tbody id="cB"></tbody></table></div><div class="pag" id="cP"></div></div>`;
  $('cQ').oninput = debounce(e => { VC.q = e.target.value; VC.pag = 0; listarClientes(); });
  $('cNuevo').onclick = () => formCliente(null);
  listarClientes();
}
async function listarClientes() {
  let q = sb.from('clientes').select('*', { count: 'exact' }).is('eliminado_en', null);
  const t = limpiaBusq(VC.q); if (t) q = q.or(`nombre_razon_social.ilike.%${t}%,numero_documento.ilike.%${t}%`);
  const r = await q.order('nombre_razon_social').range(VC.pag * PAG, VC.pag * PAG + PAG - 1);
  const B = $('cB'); if (!B) return;
  if (r.error) { B.innerHTML = `<tr><td class="vacio" colspan="6">${esc(traducirError(r.error))}</td></tr>`; return; }
  B.innerHTML = r.data.length ? r.data.map(c => `<tr><td>${esc(c.tipo_documento)} ${esc(c.numero_documento)}</td><td>${esc(c.nombre_razon_social)}</td><td>${esc(c.telefono || '–')}</td><td>${esc(c.email || '–')}</td><td>${esc(c.direccion || '–')}</td>
   <td class="acts-c"><button class="btn sm" data-e="${c.id}">Editar</button><button class="btn sm dan" data-d="${c.id}">Papelera</button></td></tr>`).join('') : '<tr><td class="vacio" colspan="6">Aún no hay clientes.</td></tr>';
  B.querySelectorAll('[data-e]').forEach(b => b.onclick = () => formCliente(r.data.find(x => x.id == b.dataset.e)));
  B.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => { const c = r.data.find(x => x.id == b.dataset.d); if (await enviarPapelera('clientes', c.id, `al cliente ${c.nombre_razon_social}`)) listarClientes(); });
  paginador($('cP'), r.count || 0, VC.pag, p => { VC.pag = p; listarClientes(); });
}
function formCliente(c) {
  abrirDialogo(c ? 'Editar cliente' : 'Nuevo cliente', `<div class="fg">${camposCliente.map(x => campoHTML(x, c ? c[x.k] : (x.k === 'tipo_documento' ? 'DNI' : null))).join('')}</div>`, async F => {
    const r = leerCampos(F, camposCliente);
    if (r.ok) { const ok = validarDoc(r.vals.tipo_documento, r.vals.numero_documento); if (ok !== true) { const l = F.querySelector('[data-k="numero_documento"]'); l.classList.add('bad'); l.querySelector('.em').textContent = ok; return false; } }
    if (!r.ok) { $('dErr').textContent = 'Revisa los campos marcados.'; return false; }
    if (c) chk(await sb.from('clientes').update(r.vals).eq('id', c.id)); else chk(await sb.from('clientes').insert(r.vals));
    toast(c ? 'Cliente actualizado.' : 'Cliente registrado.'); listarClientes();
  });
}

/* =================================================================
   CATÁLOGOS (solo admin)
   ================================================================= */
const CATS = {
  marcas: { t: 'Marcas', tabla: 'marcas', orden: 'nombre', campos: [{ k: 'nombre', l: 'Nombre', req: true, max_len: 60 }, { k: 'pais_origen', l: 'País de origen', max_len: 60 }],
    cols: [['nombre', 'Marca'], ['pais_origen', 'País']] },
  modelos: { t: 'Modelos', tabla: 'modelos', orden: 'nombre', campos: [{ k: 'marca_id', l: 'Marca', t: 'select', req: true, vacio: '— Elige —', opts: () => op.marcas(true) }, { k: 'nombre', l: 'Modelo', req: true, max_len: 80 }, { k: 'segmento_id', l: 'Segmento', t: 'select', req: true, opts: op.seg }],
    cols: [['marca_id', 'Marca', v => CAT.marcaDe[v]?.nombre], ['nombre', 'Modelo'], ['segmento_id', 'Segmento', v => CAT.segDe[v]]] },
  sucursales: { t: 'Sucursales', tabla: 'sucursales', orden: 'nombre', campos: [{ k: 'nombre', l: 'Nombre', req: true, max_len: 80 }, { k: 'ciudad', l: 'Ciudad', max_len: 60 }, { k: 'direccion', l: 'Dirección', full: true, max_len: 200 }],
    cols: [['nombre', 'Sucursal'], ['ciudad', 'Ciudad'], ['direccion', 'Dirección']] },
  vendedores: { t: 'Vendedores', tabla: 'vendedores', orden: 'nombres', campos: [{ k: 'nombres', l: 'Nombres', req: true, max_len: 100 }, { k: 'sucursal_id', l: 'Sucursal', t: 'select', opts: () => op.suc(true) }, { k: 'telefono', l: 'Teléfono', pat: '^[0-9+ ()-]{6,20}$', patMsg: 'Solo números, espacios, +, ( ) y guion.' }, { k: 'email', l: 'Correo', t: 'email' }],
    cols: [['nombres', 'Vendedor'], ['sucursal_id', 'Sucursal', v => CAT.sucursales.find(s => s.id === v)?.nombre], ['telefono', 'Teléfono'], ['email', 'Correo']] }
};
let catSel = 'marcas';
function vistaCatalogos() {
  $('s-catalogos').innerHTML = `<div class="pg"><h1>Catálogos</h1><p class="ds">Listas que alimentan los formularios. Si un elemento ya tiene ventas, desactívalo en vez de eliminarlo.</p>
   <div class="subtabs" id="catT">${Object.entries(CATS).map(([k, c]) => `<button data-c="${k}" aria-pressed="${k === catSel}">${c.t}</button>`).join('')}</div>
   <div class="tb"><span class="sp"></span><button class="btn pri" id="catN">+ Agregar</button></div>
   <div class="tw"><table><thead id="catH"></thead><tbody id="catB"></tbody></table></div></div>`;
  $('catT').onclick = e => { const b = e.target.closest('button'); if (!b) return; catSel = b.dataset.c; vistaCatalogos(); };
  $('catN').onclick = () => formCat(null);
  listarCat();
}
async function listarCat() {
  const C = CATS[catSel]; await cargarCatalogos();
  const rows = CAT[C.tabla];
  $('catH').innerHTML = `<tr>${C.cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Estado</th><th></th></tr>`;
  $('catB').innerHTML = rows.length ? rows.map(r => `<tr>${C.cols.map(([k, , fn]) => `<td>${esc((fn ? fn(r[k]) : r[k]) ?? '–')}</td>`).join('')}
   <td>${r.activo ? '<span class="badge ok">Activo</span>' : '<span class="badge">Inactivo</span>'}</td>
   <td class="acts-c"><button class="btn sm" data-e="${r.id}">Editar</button><button class="btn sm" data-a="${r.id}">${r.activo ? 'Desactivar' : 'Activar'}</button><button class="btn sm dan" data-d="${r.id}">Eliminar</button></td></tr>`).join('') : '<tr><td class="vacio" colspan="6">Sin registros.</td></tr>';
  const B = $('catB');
  B.querySelectorAll('[data-e]').forEach(b => b.onclick = () => formCat(rows.find(x => x.id == b.dataset.e)));
  B.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { const r = rows.find(x => x.id == b.dataset.a); const q = await sb.from(C.tabla).update({ activo: !r.activo }).eq('id', r.id); if (q.error) toast(traducirError(q.error), true); else { toast(r.activo ? 'Desactivado.' : 'Activado.'); listarCat(); } });
  B.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    const r = rows.find(x => x.id == b.dataset.d);
    if (!await confirmar('Eliminar definitivamente', `¿Eliminar "${r.nombre || r.nombres}"? Esta acción no se puede deshacer. Si tiene ventas o vehículos asociados, la base no lo permitirá.`, 'Eliminar', true)) return;
    const q = await sb.from(C.tabla).delete().eq('id', r.id);
    if (q.error) toast(traducirError(q.error), true); else { toast('Eliminado.'); listarCat(); refrescarDashboard(); }
  });
}
function formCat(r) {
  const C = CATS[catSel];
  abrirDialogo((r ? 'Editar ' : 'Agregar ') + C.t.toLowerCase().replace(/s$/, '').replace(/e$/, ''), `<div class="fg">${C.campos.map(c => campoHTML(c, r ? r[c.k] : null)).join('')}</div>`, async F => {
    const x = leerCampos(F, C.campos); if (!x.ok) { $('dErr').textContent = 'Revisa los campos marcados.'; return false; }
    if (r) chk(await sb.from(C.tabla).update(x.vals).eq('id', r.id)); else chk(await sb.from(C.tabla).insert(x.vals));
    toast('Guardado.'); listarCat(); refrescarDashboard();
  });
}

/* =================================================================
   USUARIOS (solo admin)
   ================================================================= */
async function vistaUsuarios() {
  $('s-usuarios').innerHTML = `<div class="pg"><h1>Usuarios</h1><p class="ds">Para agregar a alguien, pídele que cree su cuenta en la pantalla de inicio. Aparecerá aquí como <b>pendiente</b> y no verá nada hasta que le asignes un rol.</p>
  <div class="tw"><table><thead><tr><th>Correo</th><th>Nombre</th><th>Rol</th><th>Activo</th><th>Vendedor vinculado</th><th>Creado</th><th></th></tr></thead><tbody id="uB"><tr><td class="vacio" colspan="7">Cargando…</td></tr></tbody></table></div>
  <p class="note2">Roles: <b>admin</b> todo (catálogos, usuarios, papelera, auditoría) · <b>editor</b> registra y modifica ventas, vehículos y clientes · <b>lector</b> solo ve el dashboard, ventas e inventario · <b>pendiente</b> sin acceso.</p></div>`;
  const r = await sb.from('perfiles').select('*').order('creado_en');
  if (r.error) { $('uB').innerHTML = `<tr><td class="vacio" colspan="7">${esc(traducirError(r.error))}</td></tr>`; return; }
  await cargarCatalogos();
  const vinc = Object.fromEntries(CAT.vendedores.filter(v => v.usuario_id).map(v => [v.usuario_id, v.id]));
  $('uB').innerHTML = r.data.map(u => `<tr data-u="${u.id}"><td>${esc(u.email)}</td><td>${esc(u.nombre || '')}</td>
   <td><select data-f="rol">${['admin', 'editor', 'lector', 'pendiente'].map(x => `<option${x === u.rol ? ' selected' : ''}>${x}</option>`).join('')}</select></td>
   <td><input type="checkbox" data-f="activo" ${u.activo ? 'checked' : ''} aria-label="Activo"></td>
   <td><select data-f="vend"><option value="">— Ninguno —</option>${CAT.vendedores.map(v => `<option value="${v.id}"${vinc[u.id] === v.id ? ' selected' : ''}>${esc(v.nombres)}</option>`).join('')}</select></td>
   <td>${fechaHora(u.creado_en)}</td><td class="acts-c"><button class="btn sm pri" data-g>Guardar</button></td></tr>`).join('');
  $('uB').querySelectorAll('[data-g]').forEach(b => b.onclick = async () => {
    const tr = b.closest('tr'), id = tr.dataset.u, u = r.data.find(x => x.id === id);
    const rol = tr.querySelector('[data-f=rol]').value, activo = tr.querySelector('[data-f=activo]').checked, vend = tr.querySelector('[data-f=vend]').value;
    if (id === ROL.perfil.id && (rol !== 'admin' || !activo) && !await confirmar('Quitarte el acceso de administrador', 'Estás cambiando tu propio rol. Perderás el acceso a esta pantalla. ¿Continuar?', 'Sí, continuar', true)) return;
    b.disabled = true;
    try {
      if (rol !== u.rol || activo !== u.activo) chk(await sb.from('perfiles').update({ rol, activo }).eq('id', id));
      if (String(vinc[id] || '') !== vend) {
        if (vinc[id]) chk(await sb.from('vendedores').update({ usuario_id: null }).eq('id', vinc[id]));
        if (vend) chk(await sb.from('vendedores').update({ usuario_id: id }).eq('id', vend));
      }
      toast('Usuario actualizado.'); vistaUsuarios();
    } catch (e) { toast(traducirError(e), true); b.disabled = false; }
  });
}

/* =================================================================
   PAPELERA (solo admin)
   ================================================================= */
let papSel = 'ventas';
const PAP = {
  ventas: { t: 'Ventas', vista: 'v_ventas', tabla: 'ventas', desc: v => `${fecha(v.fecha_venta)} · ${v.marca} ${v.modelo} ${v.anio_modelo} · ${sol(v.precio_venta_pen)}` },
  vehiculos: { t: 'Vehículos', vista: 'v_vehiculos', tabla: 'vehiculos', desc: v => `${v.marca} ${v.modelo} ${v.anio_modelo}${v.placa ? ' · ' + v.placa : ''} · ${nf(v.kilometraje_km)} km` },
  clientes: { t: 'Clientes', vista: 'clientes', tabla: 'clientes', desc: c => `${c.tipo_documento} ${c.numero_documento} · ${c.nombre_razon_social}` }
};
async function vistaPapelera() {
  const P = PAP[papSel];
  $('s-papelera').innerHTML = `<div class="pg"><h1>Papelera</h1><p class="ds">Registros enviados a la papelera. Puedes restaurarlos o eliminarlos para siempre.</p>
   <div class="subtabs" id="papT">${Object.entries(PAP).map(([k, c]) => `<button data-c="${k}" aria-pressed="${k === papSel}">${c.t}</button>`).join('')}</div>
   <div class="tb"><span class="sp"></span><button class="btn dan" id="papV">Vaciar toda la papelera</button></div>
   <div class="tw"><table><thead><tr><th>Registro</th><th>Enviado a papelera</th><th></th></tr></thead><tbody id="papB"><tr><td class="vacio" colspan="3">Cargando…</td></tr></tbody></table></div></div>`;
  $('papT').onclick = e => { const b = e.target.closest('button'); if (!b) return; papSel = b.dataset.c; vistaPapelera(); };
  $('papV').onclick = async () => {
    if (!await confirmar('Vaciar la papelera', 'Se eliminarán para siempre todas las ventas, vehículos y clientes de la papelera (los vehículos o clientes con ventas guardadas se conservan). No se puede deshacer.', 'Vaciar papelera', true)) return;
    const r = await sb.rpc('vaciar_papelera');
    if (r.error) toast(traducirError(r.error), true); else { toast(`Eliminados: ${r.data.ventas} ventas, ${r.data.vehiculos} vehículos, ${r.data.clientes} clientes.`); vistaPapelera(); }
  };
  const r = await sb.from(P.vista).select('*').not('eliminado_en', 'is', null).order('eliminado_en', { ascending: false }).limit(500);
  const B = $('papB');
  if (r.error) { B.innerHTML = `<tr><td class="vacio" colspan="3">${esc(traducirError(r.error))}</td></tr>`; return; }
  B.innerHTML = r.data.length ? r.data.map(x => `<tr><td>${esc(P.desc(x))}</td><td>${fechaHora(x.eliminado_en)}</td><td class="acts-c"><button class="btn sm te" data-r="${x.id}">Restaurar</button><button class="btn sm dan" data-d="${x.id}">Eliminar para siempre</button></td></tr>`).join('') : '<tr><td class="vacio" colspan="3">La papelera está vacía.</td></tr>';
  B.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => {
    const q = await sb.from(P.tabla).update({ eliminado_en: null }).eq('id', b.dataset.r);
    if (q.error) toast(traducirError(q.error), true); else { toast('Restaurado.'); vistaPapelera(); refrescarDashboard(); }
  });
  B.querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    const x = r.data.find(z => z.id == b.dataset.d);
    if (!await confirmar('Eliminar para siempre', `¿Eliminar definitivamente "${P.desc(x)}"? No se puede deshacer.`, 'Eliminar para siempre', true)) return;
    const q = await sb.from(P.tabla).delete().eq('id', x.id);
    if (q.error) toast(traducirError(q.error), true); else { toast('Eliminado definitivamente.'); vistaPapelera(); }
  });
}

/* =================================================================
   AUDITORÍA (solo admin)
   ================================================================= */
const VA = { pag: 0, tabla: '' };
async function vistaAuditoria() {
  $('s-auditoria').innerHTML = `<div class="pg"><h1>Auditoría</h1><p class="ds">Historial de cambios: quién agregó, modificó o eliminó cada dato y cuándo.</p>
  <div class="tb"><label>Tabla<select id="aT"><option value="">Todas</option>${['ventas', 'vehiculos', 'clientes', 'marcas', 'modelos', 'sucursales', 'vendedores', 'perfiles'].map(t => `<option${t === VA.tabla ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>
  <div class="tw"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Tabla</th><th>Acción</th><th class="n">ID</th><th>Cambios</th></tr></thead><tbody id="aB"></tbody></table></div><div class="pag" id="aP"></div></div>`;
  $('aT').onchange = e => { VA.tabla = e.target.value; VA.pag = 0; vistaAuditoria(); };
  let q = sb.from('auditoria').select('*', { count: 'exact' });
  if (VA.tabla) q = q.eq('tabla', VA.tabla);
  const r = await q.order('fecha', { ascending: false }).range(VA.pag * PAG, VA.pag * PAG + PAG - 1);
  if (r.error) { $('aB').innerHTML = `<tr><td class="vacio" colspan="6">${esc(traducirError(r.error))}</td></tr>`; return; }
  const ign = new Set(['actualizado_en', 'actualizado_por', 'creado_en', 'creado_por']);
  const acc = { INSERT: '<span class="badge ok">Creó</span>', UPDATE: '<span class="badge">Modificó</span>', DELETE: '<span class="badge co">Eliminó</span>' };
  const cambios = a => {
    if (a.accion === 'UPDATE') {
      const k = Object.keys(a.despues || {}).filter(k => !ign.has(k) && JSON.stringify(a.antes[k]) !== JSON.stringify(a.despues[k]));
      return k.map(x => x === 'eliminado_en' ? (a.despues[x] ? '→ enviado a papelera' : '→ restaurado de la papelera') : `${x}: ${JSON.stringify(a.antes[x])} → ${JSON.stringify(a.despues[x])}`).join('\n');
    }
    const o = a.despues || a.antes || {};
    return Object.entries(o).filter(([k, v]) => !ign.has(k) && v != null && k !== 'id').map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(' · ');
  };
  $('aB').innerHTML = r.data.length ? r.data.map(a => `<tr><td>${fechaHora(a.fecha)}</td><td>${esc(a.usuario_email || 'sistema')}</td><td>${esc(a.tabla)}</td><td>${acc[a.accion]}</td><td class="n">${esc(a.registro_id || '')}</td><td><pre class="diff">${esc(cambios(a))}</pre></td></tr>`).join('') : '<tr><td class="vacio" colspan="6">Sin cambios registrados todavía.</td></tr>';
  paginador($('aP'), r.count || 0, VA.pag, p => { VA.pag = p; vistaAuditoria(); });
}

/* =================================================================
   IMPORTAR CSV / EXCEL (admin y editor)
   ================================================================= */
function parseFecha(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
function normalizarFilas(rows, unidad) {
  const keys = [...new Set(rows.slice(0, 50).flatMap(r => Object.keys(r)))], c = LIB.col;
  const K = { ma: c(keys, ['marca', 'make', 'brand', 'fabricante']), md: c(keys, ['model', 'modelo', 'versión', 'version']), yr: c(keys, ['year', 'año', 'ano', 'anio', 'año modelo', 'año de fabricación']),
    pr: c(keys, ['price', 'precio', 'precio venta', 'valor', 'monto']), tr: c(keys, ['transmission', 'transmisión', 'transmision', 'caja']), mi: c(keys, ['mileage', 'kilometraje', 'km', 'millaje', 'recorrido']),
    fu: c(keys, ['fueltype', 'fuel type', 'fuel', 'combustible']), en: c(keys, ['enginesize', 'engine size', 'motor', 'cilindrada']), fe: c(keys, ['fecha venta', 'fecha_venta', 'fecha', 'date', 'sale date']),
    co: c(keys, ['costo', 'cost', 'costo compra', 'costo_compra', 'precio compra']) };
  if (!K.yr || !K.pr) throw new Error('No encontré las columnas de año y precio (por ejemplo "Año" y "Precio", o "year" y "price").');
  const fk = unidad === 'millas' ? 1.609344 : 1, out = []; let omit = 0;
  for (const r of rows) {
    const y = LIB.num(r[K.yr]), p = LIB.num(r[K.pr]);
    if (y == null || p == null || y < 1950 || y > anioMax() || p <= 0) { omit++; continue; }
    const km = K.mi ? Math.max(0, Math.round((LIB.num(r[K.mi]) || 0) * fk)) : 0, e = K.en ? (LIB.num(r[K.en]) || 0) : 0;
    out.push({ marca: K.ma ? String(r[K.ma] ?? '').trim() : '', modelo: K.md ? String(r[K.md] ?? '').trim() : '', anio: Math.round(y), precio: Math.round(p * 100) / 100,
      km, combustible: K.fu ? LIB.fuOf(r[K.fu]) + 1 : 2, transmision: K.tr ? LIB.trOf(r[K.tr]) + 1 : 1, motor: Math.min(8, Math.max(0, e)),
      fecha: K.fe ? parseFecha(r[K.fe]) : null, costo: K.co ? LIB.num(r[K.co]) : null });
  }
  return { filas: out, omit, K };
}
function abrirImportar() {
  let filas = [], unidad = 'km', rawRows = null, nombre = '';
  const F = abrirDialogo('Importar ventas desde CSV / Excel', `
   <p>Cada fila del archivo se guarda como un vehículo vendido con su venta. Columnas reconocidas: marca, modelo, año, precio, kilometraje, combustible, transmisión, motor, fecha de venta y costo.</p>
   <label class="fl">Archivo<input type="file" id="impF" accept=".csv,.txt,.xlsx,.xls,.xlsm"></label>
   <div class="fg">
    <label class="fl">Marca si el archivo no trae columna de marca<select id="impMa">${op.marcas().map(([v, l]) => `<option>${esc(l)}</option>`).join('')}</select></label>
    <label class="fl">Fecha de venta si el archivo no la trae<input type="date" id="impFe" value="${hoy()}" max="${hoy()}"></label>
    <label class="fl">Moneda de los precios<select id="impMo">${op.mon().map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
    <label class="fl">Tipo de cambio a S/<input type="number" id="impTc" value="1" min="0.0001" step="0.0001" readonly></label>
    <label class="fl">Recorrido del archivo en<select id="impU"><option value="km">Kilómetros</option><option value="millas">Millas</option></select></label>
   </div>
   <div id="impPrev"></div>`, async () => {
    if (!filas.length) { $('dErr').textContent = 'Elige un archivo con filas válidas.'; return false; }
    const ma = $('impMa').value, fe = $('impFe').value, mo = $('impMo').value, tc = +$('impTc').value;
    if (!fe || fe > hoy()) { $('dErr').textContent = 'Fecha de venta inválida.'; return false; }
    if (!(tc > 0)) { $('dErr').textContent = 'Tipo de cambio inválido.'; return false; }
    if (!await confirmar('Confirmar importación', `Se registrarán ${nf(filas.length)} ventas (y sus vehículos) en la base de datos. ¿Continuar?`, 'Importar')) return false;
    let ok = 0, malos = 0, errs = [];
    for (let i = 0; i < filas.length; i += 2000) {
      $('dErr').textContent = `Importando ${nf(Math.min(i + 2000, filas.length))} de ${nf(filas.length)}…`;
      const r = await sb.rpc('importar_ventas', { filas: filas.slice(i, i + 2000), marca_defecto: ma, fecha_defecto: fe, moneda_in: mo, tipo_cambio_in: tc });
      if (r.error) throw r.error;
      ok += r.data.insertadas; malos += r.data.con_error; errs = errs.concat(r.data.errores.map(e => ({ ...e, fila: e.fila + i })));
    }
    $('dErr').textContent = '';
    toast(`Importación lista: ${nf(ok)} ventas guardadas${malos ? `, ${nf(malos)} con error` : ''}.`, malos > 0);
    if (malos) { $('impPrev').innerHTML = `<p class="derr">Filas con error (primeras ${errs.length}):</p><div class="prev"><table>${errs.map(e => `<tr><td>Fila ${e.fila}</td><td>${esc(e.error)}</td></tr>`).join('')}</table></div>`; filas = []; }
    await cargarCatalogos(); refrescarDashboard();
    return malos ? false : true;
  }, 'Importar');
  const prev = () => {
    if (!rawRows) return;
    try {
      const n = normalizarFilas(rawRows, unidad); filas = n.filas;
      const enc = Object.entries({ ma: 'marca', md: 'modelo', fe: 'fecha', co: 'costo', mi: 'recorrido', fu: 'combustible', tr: 'transmisión', en: 'motor' }).filter(([k]) => !n.K[k]).map(x => x[1]);
      $('impPrev').innerHTML = `<p><b>${esc(nombre)}</b>: ${nf(filas.length)} filas válidas${n.omit ? `, ${nf(n.omit)} omitidas por año o precio inválido` : ''}.${enc.length ? ` Sin columna de: ${enc.join(', ')} (se usan los valores por defecto).` : ''}</p>
       <div class="prev"><table><thead><tr><th>Marca</th><th>Modelo</th><th>Año</th><th class="n">Precio</th><th class="n">Km</th><th>Comb.</th><th>Trans.</th><th>Fecha</th></tr></thead><tbody>${filas.slice(0, 8).map(r => `<tr><td>${esc(r.marca || '(defecto)')}</td><td>${esc(r.modelo || 'Sin modelo')}</td><td>${r.anio}</td><td class="n">${nf(r.precio)}</td><td class="n">${nf(r.km)}</td><td>${esc(CAT.combDe[r.combustible])}</td><td>${esc(CAT.transDe[r.transmision])}</td><td>${r.fecha ? fecha(r.fecha) : '(defecto)'}</td></tr>`).join('')}</tbody></table></div>`;
      $('dErr').textContent = '';
    } catch (e) { filas = []; $('impPrev').innerHTML = ''; $('dErr').textContent = e.message; }
  };
  $('impF').onchange = async e => {
    const file = e.target.files[0]; if (!file) return; nombre = file.name; $('dErr').textContent = 'Leyendo archivo…';
    try {
      const ext = file.name.split('.').pop().toLowerCase();
      if (['xlsx', 'xls', 'xlsm'].includes(ext)) { if (!window.XLSX) throw new Error('No se pudo cargar el lector de Excel. Guarda el archivo como CSV.'); const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true }); }
      else rawRows = LIB.parseCSV(await file.text());
      if (!rawRows.length) throw new Error('El archivo no tiene filas.');
      if (rawRows.length > 50000) throw new Error('Máximo 50,000 filas por archivo.');
      prev();
    } catch (err) { rawRows = null; filas = []; $('dErr').textContent = 'No se pudo leer: ' + err.message; }
  };
  $('impU').onchange = e => { unidad = e.target.value; prev(); };
  $('impMo').onchange = e => { const t = $('impTc'); t.readOnly = e.target.value === 'PEN'; if (e.target.value === 'PEN') t.value = 1; else t.value = ''; };
}

/* =================================================================
   EXPORTAR A EXCEL
   ================================================================= */
async function exportarExcel() {
  if (!window.XLSX) { toast('No se pudo cargar la librería de Excel.', true); return; }
  const b = $('bExportar'); b.disabled = true; b.textContent = 'Exportando…';
  try {
    const todo = []; let i = 0;
    for (;;) {
      const r = await sb.from('v_ventas').select('*').is('eliminado_en', null).order('id').range(i, i + 999);
      if (r.error) throw r.error; todo.push(...r.data); if (r.data.length < 1000) break; i += 1000;
    }
    const filas = todo.map(v => ({ ID: v.id, 'Fecha venta': v.fecha_venta, Marca: v.marca, Modelo: v.modelo, Segmento: CAT.segDe[v.segmento_id], 'Año modelo': v.anio_modelo,
      Combustible: CAT.combDe[v.combustible_id], Transmisión: CAT.transDe[v.transmision_id], 'Motor (L)': +v.motor_litros, 'Kilometraje (km)': v.kilometraje_km, Placa: v.placa || '',
      'Precio (S/)': +v.precio_venta_pen, 'Costo (S/)': v.costo_compra_pen == null ? '' : +v.costo_compra_pen, 'Margen (S/)': v.margen_pen == null ? '' : +v.margen_pen,
      ...(puede.editar() ? { Cliente: v.cliente || '', Documento: v.cliente_doc || '' } : {}), Vendedor: v.vendedor || '', Sucursal: v.sucursal || '', Histórico: v.es_historico ? 'Sí' : 'No' }));
    const ws = XLSX.utils.json_to_sheet(filas), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Ventas');
    XLSX.writeFile(wb, `ventas_${hoy()}.xlsx`); toast(`Exportadas ${nf(filas.length)} ventas.`);
  } catch (e) { toast(traducirError(e), true); }
  finally { b.disabled = false; b.textContent = 'Exportar a Excel'; }
}
