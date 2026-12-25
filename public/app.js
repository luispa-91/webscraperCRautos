{
const { leer, ordenar, enColones, indice, plano, f } = Consulta;
const $ = id => document.getElementById(id), todos = s => [...document.querySelectorAll(s)];
const SITIOS = { CRAutos: '#d81f26', 'Purdy Usados': '#0a5cff', 'Star Cars': '#8a3ffc', 'EV Market': '#00a3a3', 'Banco Nacional': '#5b7f1e', Artesanos: '#b8860b' };
const EJEMPLOS = ['rav4 menos de 130 mil km', 'tucson automática financiada', 'diésel 4x4 desde 2016', 'eléctrico menos de 12 millones'];
const PMAX = 60, KMAX = 300, YMIN = 2000, TANDA = 60;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const post = (u, d) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d || {}) }).then(r => r.json());

let D = [], TC = 449, est = {}, moneda = 'c', vista = '', tope = TANDA, consultado = {}, error = '', pendientes = [], porLeer = null, reloj;
let fav = new Set(); const off = new Set();
try { fav = new Set(JSON.parse(localStorage.fav || '[]')); } catch {}

$('ej').innerHTML = EJEMPLOS.map(e => `<button>${e}</button>`).join('');
$('fs').insertAdjacentHTML('beforeend', Object.keys(SITIOS).map(s => `<label class="ck"><input type="checkbox" checked data-s="${s}"><span class="dot" style="background:${SITIOS[s]}"></span>${s}<i data-n="${s}"></i></label>`).join(''));
$('q').value = new URLSearchParams(location.search).get('q') || '';

const MARCAS = { ff: d => d.f, fr: d => d.r, f4: d => d.w, fg: d => fav.has(d.u) };

function filtrar() {
  const q = leer($('q').value, TC), P = +$('fp').value, K = +$('fk').value, Y = +$('fy').value;
  const p0 = +$('p0').value * 1e6, k0 = +$('k0').value, y1 = +$('y1').value, color = plano($('fo').value.trim());
  const g = $('fc').value, v = $('fv').value, x = $('fx').value, b = $('fb').value;
  const general = d => q.palabras.every(w => d.h.includes(w)) && q.filtros.every(a => a.km || a.prueba(d))
    && (P === PMAX || (d.c != null && d.c <= P * 1e6)) && (!p0 || d.c >= p0)
    && (Y === YMIN || d.y >= Y) && (!y1 || (d.y && d.y <= y1))
    && (!g || d.g === g) && (!v || d.v === v) && (!x || d.x === x) && (!b || d.b === b) && (!color || plano(d.c0).includes(color));
  const km = d => q.filtros.every(a => !a.km || a.prueba(d))
    && (d.k == null ? $('fn').checked && !k0 : (K === KMAX || d.k <= K * 1000) && d.k >= k0);
  const marcas = d => Object.keys(MARCAS).every(i => !$(i).checked || MARCAS[i](d));
  const amplia = D.filter(general);
  // Fichas de CRAutos sin leer que cumplen todo lo que ya se sabe: solo de esas vale la pena pedir el km.
  pendientes = off.has('CRAutos') ? [] : ordenar(amplia.filter(d => d.s === 'CRAutos' && !d.ficha && ['ff', 'f4', 'fg'].every(i => !$(i).checked || MARCAS[i](d))), $('so').value);
  const base = amplia.filter(km), lista = base.filter(d => !off.has(d.s));
  return { q, base, lista, marcas };
}

function tarjeta(d) {
  const col = d.c && '₡' + f(Math.round(d.c / 1e4) * 1e4), usd = d.c && '$' + f(Math.round(d.c / TC / 10) * 10), orig = d.m + f(d.p || 0);
  const propia = (moneda === 'c') === (d.m === '₡');
  const precio = d.c ? `<div class="pr">${propia ? orig : moneda === 'c' ? col : usd}</div><div class="al">${propia ? 'Precio publicado' : 'Publicado en ' + orig}</div>`
    : '<div class="pr">Consultar precio</div><div class="al">El anuncio no trae un precio válido</div>';
  const km = d.k != null ? f(d.k) + ' km' + (d.mi ? ` (${f(d.mi)} millas)` : '') : d.ficha === false ? 'Km sin leer' : 'Km no indicado';
  const notas = [d.f && 'Financiamiento', d.r && 'Recibe vehículo', d.o].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('');
  return `<article class="c"><a href="${esc(d.u)}" target="_blank" rel="noopener noreferrer"><div class="ph">${d.i ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(d.i)}" alt="">` : 'Sin foto'}</div><div class="pb">${precio}</div><div class="ti">${esc(d.t)}${d.y ? ' ' + d.y : ''}</div><div class="sp">${[km, d.x, d.g].filter(Boolean).map(esc).join(' · ')}</div>${notas && `<div class="tg">${notas}</div>`}<div class="src"><span class="dot" style="background:${SITIOS[d.s]}"></span>${esc(d.s)}${d.v ? ' · ' + d.v : ''}</div></a><button class="fv" data-u="${esc(d.u)}" aria-label="Guardar ${esc(d.t)}" aria-pressed="${fav.has(d.u)}"><svg viewBox="0 0 24 24"><path d="M12 20.500C5 15.500 2.500 12 2.500 8.300A5 5 0 0 1 12 6a5 5 0 0 1 9.500 2.300c0 3.700-2.500 7.200-9.500 12.200z"/></svg></button></article>`;
}

function barraCrautos(q) {
  const t = est.tarea, activa = t && !t.fin, clave = q.texto, quedan = est.crautos?.quedan ?? 0;
  let h = '';
  if (activa) {
    const que = t.paso === 'km' ? 'Leyendo el km de cada carro' : `Buscando «${esc(t.nombre)}» en CRAutos`;
    h = `<span>${que}${t.total ? `: ${t.hecho} de ${t.total}${t.paso === 'km' ? '' : ' páginas'}` : '…'}<progress ${t.total ? `value="${t.hecho}" max="${t.total}"` : ''}></progress></span>`;
  } else if (error || t?.error) h = `<span class="err">CRAutos: ${esc(error || t.error)}</span>`;
  if (!activa && !off.has('CRAutos')) {
    if (clave && consultado[clave] === false) h += `<span>Falta consultar CRAutos por «${esc(clave)}».</span><button id="ir">Buscar en CRAutos</button>`;
    else if (pendientes.length) {
      const n = Math.min(pendientes.length, est.crautos?.tanda || 225, quedan);
      h += `<span>${pendientes.length} de CRAutos sin km leído con estos filtros.</span>` + (n ? `<button id="km">Leer km de ${n}</button>` : '<span>Se llegó al límite de consultas de hoy.</span>');
    } else if (!clave && !D.some(d => d.s === 'CRAutos')) h += '<span>Escriba una marca o modelo y presione Enter para incluir CRAutos.</span>';
  }
  $('cr').hidden = !h;
  if ($('cr').dataset.h !== h) { $('cr').innerHTML = h; $('cr').dataset.h = h; }
}

const hace = ms => { const h = Math.round((Date.now() - ms) / 36e5); return h < 1 ? 'hace menos de una hora' : h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`; };
function pie() {
  const F = est.fuentes || {};
  $('pie').innerHTML = `<p>${Object.keys(SITIOS).map(s => {
    const e = F[s] || {}, corre = est.actualizando?.includes(s);
    return `${s}: ${corre ? 'actualizando…' : e.error ? `<span class="err">falló la última lectura</span>${e.ok ? `, datos de ${hace(e.ok)}` : ''}` : e.ok ? hace(e.ok) : 'sin datos'}`;
  }).join(' · ')}</p><p>Conversión a ₡${TC} por dólar${est.cambio?.dia ? ` (Hacienda, venta, ${est.cambio.dia})` : ' (valor de respaldo)'}. El anuncio original manda.</p><button id="act">Actualizar sitios ahora</button>`;
}

function pintar() {
  const { q, base, lista, marcas } = filtrar(), P = +$('fp').value, K = +$('fk').value, Y = +$('fy').value;
  $('op').textContent = P === PMAX ? 'Sin límite' : moneda === 'c' ? `₡${P} millones` : `$${f(Math.round(P * 1e6 / TC / 100) * 100)}`;
  $('ok').textContent = K === KMAX ? 'Sin límite' : `${K}.000 km`;
  $('oy').textContent = Y === YMIN ? 'Todos' : Y;
  todos('[data-n]').forEach(e => { e.textContent = base.filter(d => d.s === e.dataset.n && marcas(d)).length; });
  for (const [i, o] of [['ff', 'nf'], ['fr', 'nr'], ['f4', 'n4'], ['fg', 'ng']]) $(o).textContent = lista.filter(MARCAS[i]).length;
  const L = ordenar(lista.filter(marcas), $('so').value);
  $('n').textContent = !D.length && est.actualizando?.length ? 'Leyendo los sitios…' : `${f(L.length)} ${L.length === 1 ? 'carro' : 'carros'}`;
  $('chips').innerHTML = q.filtros.map((a, i) => `<button data-i="${i}" aria-label="Quitar ${esc(a.texto)}">${esc(a.texto)} ×</button>`).join('');
  $('g').className = vista;
  $('g').innerHTML = L.slice(0, tope).map(tarjeta).join('') || (D.length ? '<div class="no"><p>Ningún carro cumple con todo eso.</p><button id="lim">Quitar filtros</button></div>' : '<div class="no"><p>La primera lectura tarda unos minutos. Los carros van apareciendo por sitio.</p></div>');
  $('mas').hidden = L.length <= tope;
  todos('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === moneda));
  todos('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === vista));
  barraCrautos(q); pie();
}
const nuevo = () => { tope = TANDA; pintar(); };

async function cargar() {
  const r = await fetch('api/carros').then(x => x.json());
  est = r; TC = r.cambio.valor;
  D = r.carros.map(d => ({ ...d, c0: d.c || '', c: enColones(d, TC), h: indice(d.t) }));
  pintar();
}
// Consulta el estado; solo vuelve a traer los carros si algo cambió.
async function vigilar() {
  clearTimeout(reloj);
  try {
    const e = await fetch('api/estado').then(x => x.json());
    if (e.version !== est.version) { if (e.tarea?.fin) consultado = {}; await cargar(); await revisarTexto(); seguirConKm(); }
  } catch { $('pie').innerHTML = '<p class="err">Se perdió la conexión con el buscador. ¿Está abierto en la terminal?</p>'; }
  const ocupado = (est.tarea && !est.tarea.fin) || est.actualizando?.length;
  reloj = setTimeout(vigilar, ocupado ? 2000 : 30000);
}
async function revisarTexto() {
  const t = leer($('q').value, TC).texto;
  if (t.length < 2 || t in consultado) return;
  const r = await fetch('api/crautos?q=' + encodeURIComponent(t)).then(x => x.json());
  consultado[t] = r.vigente; pintar();
}
let espera;
function escribir() {
  const v = $('q').value; error = '';
  history.replaceState(null, '', v ? '?q=' + encodeURIComponent(v) : location.pathname);
  nuevo(); clearTimeout(espera); espera = setTimeout(revisarTexto, 350);
}
async function pedir(url, datos) {
  error = ''; const r = await post(url, datos);
  if (r.error) { error = r.error; pintar(); }
  vigilar();
  return r;
}
// Tras buscar en CRAutos se lee el km de todos: primero los que cumplen los filtros, luego el resto.
function leerKm(t) {
  const w = leer(t, TC).palabras, antes = new Set(pendientes);
  const resto = D.filter(d => d.s === 'CRAutos' && !d.ficha && !antes.has(d) && w.every(x => d.h.includes(x)));
  const enlaces = [...pendientes.filter(d => w.every(x => d.h.includes(x))), ...resto].map(d => d.u);
  if (enlaces.length) pedir('api/crautos/km', { enlaces });
}
function seguirConKm() {
  const t = est.tarea;
  if (!porLeer || !t?.fin || t.nombre !== porLeer) return;
  const q = porLeer; porLeer = null;
  if (!t.error) leerKm(q);
}
async function irCrautos() {
  const t = leer($('q').value, TC).texto.slice(0, 80);
  if (t.length < 2 || off.has('CRAutos')) return;
  porLeer = t;
  const r = await pedir('api/crautos', { q: t });
  if (r.vigente) { porLeer = null; leerKm(t); } else if (r.error) porLeer = null;
}

$('q').oninput = escribir;
$('q').onkeydown = e => { if (e.key === 'Enter') irCrautos(); };
$('ej').onclick = e => { if (e.target.tagName === 'BUTTON') { $('q').value = e.target.textContent; escribir(); } };
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const a = leer($('q').value, TC).filtros[b.dataset.i];
  $('q').value = plano($('q').value).replace(/\s+/g, ' ').replace(a.frag, '').replace(/\s+/g, ' ').trim(); escribir();
};
$('cr').onclick = e => {
  if (e.target.id === 'ir') irCrautos();
  if (e.target.id === 'km') pedir('api/crautos/km', { enlaces: pendientes.slice(0, est.crautos.tanda).map(d => d.u) });
};
$('g').onclick = e => {
  const b = e.target.closest('.fv');
  if (b) {
    const u = b.dataset.u, si = !fav.has(u);
    si ? fav.add(u) : fav.delete(u);
    try { localStorage.fav = JSON.stringify([...fav]); } catch {}
    if ($('fg').checked) pintar(); else { b.setAttribute('aria-pressed', si); $('ng').textContent = filtrar().lista.filter(MARCAS.fg).length; }
  }
  if (e.target.id === 'lim') {
    $('q').value = ''; $('fp').value = PMAX; $('fk').value = KMAX; $('fy').value = YMIN; $('fn').checked = true;
    for (const i of Object.keys(MARCAS)) $(i).checked = false;
    for (const i of ['fc', 'fv', 'fx', 'fb', 'fo', 'p0', 'k0', 'y1']) $(i).value = '';
    off.clear(); todos('[data-s]').forEach(x => { x.checked = true; }); escribir();
  }
};
$('so').onchange = nuevo;
$('mas').onclick = () => { tope += TANDA; pintar(); };
$('pie').onclick = e => { if (e.target.id === 'act') pedir('api/actualizar'); };
document.querySelector('aside').oninput = e => { const s = e.target.dataset.s; if (s) e.target.checked ? off.delete(s) : off.add(s); nuevo(); };
document.querySelector('.bar').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) moneda = b.dataset.m; else vista = b.dataset.v; pintar(); };
document.addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG') return;
  // CRAutos a veces solo tiene la miniatura (-t) y no la foto grande (-1).
  if (/crautos.*-1\.jpg$/.test(i.src)) i.src = i.src.replace('-1.jpg', '-t.jpg'); else i.replaceWith('Sin foto');
}, true);
const mq = matchMedia('(max-width:820px)'), ajustar = () => { $('fil').open = !mq.matches; }; mq.onchange = ajustar; ajustar();

cargar().then(revisarTexto).then(vigilar).catch(() => { $('n').textContent = 'No se pudo cargar'; });
}
