const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const n = require('../lib/normalizar');
const { abrir } = require('../lib/base');
const { leer, ordenar, enColones, indice } = require('../public/consulta');
const cr = require('../sources/crautos');

const tarjeta = (id, t, precio, otro, fin) => `<div class="card"><table><tr><td class="brandtitle"><a href="cardetail.cfm?c=${id}">${t}</a></td></tr>
<tr><td class="mytext1">Combustible:</td><td class="carfeature">Diesel</td><td class="mytext1">Color Exterior:</td><td class="carfeature">BLANCO</td><td><span class="precio">${precio}</span><span class="preciodolares">(${otro})*${fin ? '<img src="/autosusados/images/financeicon.png">' : ''}</span></td></tr>
<tr><td class="mytext1">Transmisi&oacute;n:</td><td class="carfeature">Autom&aacute;tica</td></tr><tr><td class="mytext1">Estilo:</td><td class="carfeature">SUV 4WD/AWD</td><td class="mytext1">Provincia:</td><td class="carfeature">Heredia</td></tr></table></div>`;
const LISTA = tarjeta(1, 'Toyota&nbsp;PRADO&nbsp;2019&nbsp;', '$42,000', '&cent; 19,320,000', true) + tarjeta(2, 'Toyota&nbsp;PRADO&nbsp;TX&nbsp;2016', '&cent;  14,000,000', '$ 30,435', false);

test('CRAutos: toma la moneda en que se publicó y el financiamiento', () => {
  const [a, b] = cr.leerLista(LISTA).carros;
  assert.deepEqual([a.t, a.y, a.p, a.m, a.f, a.w, a.v, a.x, a.g], ['Toyota Prado', 2019, 42000, '$', true, true, 'Heredia', 'Automática', 'Diésel']);
  assert.deepEqual([b.t, b.y, b.p, b.m, b.f], ['Toyota Prado TX', 2016, 14000000, '₡', false]);
});

test('el orden por precio mezcla dólares y colones, y deja al final los que no tienen precio', () => {
  const L = [{ p: 42000, m: '$' }, { p: null, m: '₡' }, { p: 14e6, m: '₡' }, { p: 10000, m: '$' }].map(d => ({ ...d, c: enColones(d, 450) }));
  assert.deepEqual(ordenar([...L], 'p').map(d => d.p), [10000, 14e6, 42000, null]);
  assert.deepEqual(ordenar([...L], 'P').map(d => d.p), [42000, 14e6, 10000, null]);
});

test('kilometraje: millas a km, y ND o 0 como no indicado', () => {
  assert.deepEqual(n.kilometraje('133,000 millas'), { k: 214000, mi: 133000 });
  assert.deepEqual(n.kilometraje('102,600 kms'), { k: 102600, mi: null });
  for (const s of ['ND', '0 km', '', null]) assert.equal(n.kilometraje(s).k, null);
});

test('un precio imposible no se adivina', () => {
  assert.equal(n.precio(2, '₡').p, null);
  assert.equal(n.precio(26000000, '$').p, null);
  assert.equal(n.precio(null, '$').p, null);
  assert.equal(n.precio(4200000, '₡').p, 4200000);
});

test('la ficha de CRAutos trae km y si recibe vehículo; si cambia, avisa', () => {
  const h = '<table><tr><td>Kilometraje</td><td> 86,000 millas</td></tr><tr><td>Se recibe vehículo</td><td>SI</td></tr></table>';
  assert.deepEqual(cr.leerFicha(h), { k: 138400, mi: 86000, r: true, ficha: true });
  assert.throws(() => cr.leerFicha('<p>otra cosa</p>'));
});

test('la frase se convierte en filtros', () => {
  const q = leer('Toyota RAV4 automática financiada menos de 130 mil km desde 2016 en San José', 450);
  assert.equal(q.texto, 'toyota rav4');
  const d = { k: 120000, y: 2017, x: 'Automática', f: true, v: 'San José' };
  assert.ok(q.filtros.every(a => a.prueba(d)));
  for (const mal of [{ k: 140000 }, { k: null }, { y: 2015 }, { f: false }, { x: 'Manual' }, { v: 'Limón' }]) assert.ok(!q.filtros.every(a => a.prueba({ ...d, ...mal })));
  assert.equal(leer('hilux $15 mil', 450).filtros[0].texto, 'Hasta $15.000');
  assert.equal(leer('hilux 10 millones', 450).filtros[0].texto, 'Hasta ₡10 millones');
  assert.ok(indice('Honda CR-V').includes(leer('cr-v', 450).palabras[0]) && indice('Honda CRV').includes(leer('cr-v', 450).palabras[0]));
});

test('marca y modelo se separan para CRAutos', () => {
  assert.deepEqual(cr.interpretar('toyota rav4'), { marca: '35', modelo: 'rav4' });
  assert.deepEqual(cr.interpretar('land rover discovery'), { marca: '21', modelo: 'discovery' });
  assert.deepEqual(cr.interpretar('rav4'), { marca: '00', modelo: 'rav4' });
});

test('la base quita los vendidos, conserva la fecha y aparta un archivo dañado', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carros-')), a = path.join(dir, 'c.json');
  const b = abrir(a), car = u => ({ s: 'X', u });
  b.reemplazar('X', [car('1'), car('2')]); const desde = b.d.carros[1].desde;
  b.poner([{ s: 'Y', u: '9' }]); b.reemplazar('X', [car('1')]);
  assert.deepEqual(Object.keys(abrir(a).d.carros), ['1', '9']);
  assert.equal(b.d.carros[1].desde, desde);
  fs.writeFileSync(a, '{mal'); assert.equal(abrir(a).todos().length, 0);
  assert.ok(fs.readdirSync(dir).some(x => x.includes('danado')));
  fs.rmSync(dir, { recursive: true });
});

test('la clave protege todo el sitio cuando está definida', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carros-'));
  process.env.BASE = path.join(dir, 'c.json');
  const srv = require('../server').app.listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}`, con = (c, u = 'luis') => ({ headers: { Authorization: 'Basic ' + Buffer.from(u + ':' + c).toString('base64') } });
  try {
    assert.equal((await fetch(url + '/api/carros')).status, 200);
    process.env.CLAVE = 'a:b';
    for (const r of ['/', '/api/carros', '/app.js']) assert.equal((await fetch(url + r)).status, 401);
    assert.equal((await fetch(url, con('otra'))).status, 401);
    assert.equal((await fetch(url, con('a:b'))).status, 200);
    assert.equal((await fetch(url, con('a:b', 'otro'))).status, 401);
    delete process.env.CLAVE; process.env.RENDER = 'true'; // en Render nunca queda abierto
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, con('otra'))).status, 401);
  } finally { delete process.env.CLAVE; delete process.env.RENDER; delete process.env.BASE; srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true }); }
});

test('la lectura de km se detiene cuando se cancela', async () => {
  const u = 'https://crautos.com/autosusados/cardetail.cfm?c=1';
  const base = { d: { cuota: {}, carros: { [u]: { s: 'CRAutos', u, ficha: false } } }, guardar() {} };
  await cr.fichas(base, [u], () => {}, () => false);
  assert.equal(base.d.carros[u].ficha, false);
  assert.equal(base.d.cuota.n, undefined);
});

test('un corte de conexión se reintenta una vez; un rechazo del sitio no', async () => {
  const { traer } = require('../lib/http'), original = global.fetch;
  let n = 0;
  try {
    global.fetch = async () => { if (++n === 1) throw new TypeError('fetch failed'); return { ok: true, text: async () => 'bien' }; };
    assert.equal(await traer('https://a.test/', { pausa: 1 }), 'bien');
    assert.equal(n, 2);
    n = 0; global.fetch = async () => { n++; return { ok: false, status: 403 }; };
    await assert.rejects(traer('https://b.test/', { pausa: 1 }), /403/);
    assert.equal(n, 1);
    n = 0; global.fetch = async () => { n++; throw new TypeError('fetch failed'); };
    await assert.rejects(traer('https://c.test/', { pausa: 1 }), /no se pudo conectar/);
    assert.equal(n, 2);
  } finally { global.fetch = original; }
});
