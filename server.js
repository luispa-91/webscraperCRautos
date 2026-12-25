const express = require('express');
const path = require('path');
const { abrir } = require('./lib/base');
const { traer } = require('./lib/http');
const crautos = require('./sources/crautos');

const FUENTES = ['purdy', 'starcars', 'evmarket', 'bancoNacional', 'artesanos'].map(f => require(`./sources/${f}`));
const CADA = 12 * 3600e3, REINTENTO = 3600e3;
const base = abrir(process.env.BASE || path.join(__dirname, 'data', 'carros.json'));
const actualizando = new Set();
let tarea = null, version = Date.now();

async function actualizar(fuente) {
  const { SITIO } = fuente;
  if (actualizando.has(SITIO)) return;
  actualizando.add(SITIO);
  try {
    const previos = base.todos().filter(c => c.s === SITIO);
    const carros = await fuente.inventario(previos, c => { base.poner([c]); base.guardar(); version++; });
    // Una caída fuerte casi siempre es un cambio en la página, no ventas: no se borra lo guardado.
    if (!carros.length || carros.length < previos.length / 3) throw new Error(`Solo se leyeron ${carros.length} carros; se conserva lo anterior`);
    base.reemplazar(SITIO, carros);
    console.log(`${SITIO}: ${carros.length} carros`);
  } catch (e) {
    console.error(`${SITIO}: ${e.message}`);
    base.d.fuentes[SITIO] = { ...base.d.fuentes[SITIO], error: e.message, fallo: Date.now() };
    base.guardar();
  } finally { actualizando.delete(SITIO); version++; }
}

async function cambio() {
  const hoy = new Date().toLocaleDateString('sv');
  if (base.d.cambio?.dia === hoy) return;
  try {
    const v = JSON.parse(await traer('https://api.hacienda.go.cr/indicadores/tc/dolar')).venta;
    if (!(v.valor > 100 && v.valor < 2000)) throw new Error('valor inesperado');
    base.d.cambio = { dia: hoy, valor: v.valor }; base.guardar(); version++;
  } catch (e) { console.error('Tipo de cambio:', e.message); }
}

function revisar() {
  cambio();
  for (const f of FUENTES) {
    const e = base.d.fuentes[f.SITIO] || {};
    if (Date.now() - (e.ok || 0) > CADA && Date.now() - (e.fallo || 0) > REINTENTO) actualizar(f);
  }
}

function lanzar(nombre, trabajo) {
  tarea = { nombre, paso: 'inicio', hecho: 0, total: 0, fin: false, error: null };
  const mia = tarea;
  trabajo(a => { Object.assign(mia, a); version++; })
    .catch(e => { console.error('CRAutos:', e.message); mia.error = e.message; base.guardar(); })
    .finally(() => { mia.fin = true; version++; });
}

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const estado = () => ({
  version, tarea, actualizando: [...actualizando], fuentes: base.d.fuentes,
  crautos: { quedan: crautos.quedan(base), tanda: crautos.MAX_FICHAS }
});
app.get('/api/estado', (_, res) => res.json(estado()));
app.get('/api/carros', (_, res) => res.json({
  ...estado(), cambio: base.d.cambio || { dia: null, valor: 449 },
  carros: base.todos().map(({ claves, mod, visto, ...c }) => c)
}));

app.get('/api/crautos', (req, res) => res.json({ vigente: crautos.vigente(base, String(req.query.q || '')) }));

// Se exige JSON para que otra página abierta en el navegador no pueda disparar consultas.
app.post('/api/*', (req, res, sig) => (req.is('application/json') ? sig() : res.status(415).json({ error: 'Se espera JSON' })));
app.post('/api/crautos', (req, res) => {
  const q = String(req.body.q || '').trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: 'Escriba una marca o un modelo' });
  if (crautos.vigente(base, q)) return res.json({ vigente: true });
  if (tarea && !tarea.fin) return res.status(409).json({ error: 'Ya hay una consulta en curso' });
  lanzar(q, avisar => crautos.buscar(base, q, avisar));
  res.status(202).json({ ok: true });
});
app.post('/api/crautos/km', (req, res) => {
  if (tarea && !tarea.fin) return res.status(409).json({ error: 'Ya hay una consulta en curso' });
  const enlaces = Array.isArray(req.body.enlaces) ? req.body.enlaces.filter(u => typeof u === 'string' && Object.hasOwn(base.d.carros, u)) : [];
  if (!enlaces.length) return res.status(400).json({ error: 'No hay fichas por leer' });
  lanzar('km', avisar => crautos.fichas(base, enlaces, avisar));
  res.status(202).json({ ok: true });
});
app.post('/api/actualizar', (_, res) => { FUENTES.forEach(actualizar); res.status(202).json({ ok: true }); });

if (require.main === module) {
  const puerto = process.env.PORT || 3000;
  // Solo en esta computadora: es una herramienta de uso personal.
  app.listen(puerto, '127.0.0.1', () => {
    console.log(`Buscador en http://localhost:${puerto}`);
    revisar(); setInterval(revisar, 10 * 60e3);
  });
}
module.exports = { app };
