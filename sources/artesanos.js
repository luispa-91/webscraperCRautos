const cheerio = require('cheerio');
const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const SITIO = 'Artesanos';

const leerMapa = xml => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, u]) => ({
  u: (u.match(/<loc>([^<]+)/) || [])[1], mod: (u.match(/<lastmod>([^<]+)/) || [])[1] || ''
})).filter(x => /\/vehiculo\/[^/]+\/?$/.test(x.u || ''));

function leerFicha(html, u) {
  const $ = cheerio.load(html);
  const foto = $('meta[property="og:image"]').attr('content') || null;
  $('script,style,svg').remove();
  // Se conservan los cortes entre elementos para leer pares «etiqueta | valor».
  const todo = $('body').find('*').contents().filter((_, x) => x.type === 'text').map((_, x) => n.texto(x.data)).get().filter(Boolean).join(' | ');
  const t = todo.slice(Math.max(0, todo.indexOf('Galería Exterior'))), dato = e => (t.match(new RegExp(`\\| ${e} \\| ([^|]+)`)) || [])[1]?.trim() || '';
  const nombre = (t.match(/Galería Interior \| ([^|]+)/) || [])[1] || $('title').text().split('|')[0];
  return n.carro({
    s: SITIO, u, t: n.titulo(nombre.replace(/[–-]\s*(19|20)\d\d\.?\s*$/, '').replace(/[–-]\s*\d+ pas\s*/i, '')), y: n.anno(dato('Año')) || n.anno(nombre),
    ...n.precio(n.entero((t.match(/US\$ \| ([\d.,]+)/) || [])[1]), '$'), ...n.kilometraje(dato('Kilometraje')),
    x: n.transmision(dato('Transmisión')), g: n.combustible(dato('Combustible')), w: n.es4x4(dato('Tracción')),
    f: true, r: /acepta veh[íi]culos/i.test(t) && !/no acepta veh[íi]culos/i.test(t), i: foto,
    c: dato('Color exterior') || null, b: n.carroceria(dato('Carrocería'))
  });
}

// La primera vez lee todas las fichas; luego solo las que cambiaron.
// Cada ficha se guarda al leerla, para retomar si el programa se cierra a medias.
async function inventario(previos = [], guardar = () => {}) {
  const guardados = new Map(previos.map(c => [c.u, c])), carros = [];
  for (const { u, mod } of leerMapa(await traer('https://artesanoscarclub.com/vehiculo-sitemap.xml'))) {
    const g = guardados.get(u);
    if (g && mod && g.mod === mod) { carros.push(g); continue; }
    try { const c = { ...leerFicha(await traer(u), u), mod }; carros.push(c); guardar(c); }
    catch (e) { console.warn(SITIO, u, e.message); if (g) carros.push(g); }
  }
  return carros;
}
module.exports = { SITIO, leerMapa, leerFicha, inventario };
