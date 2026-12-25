const cheerio = require('cheerio');
const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const SITIO = 'EV Market', BASE = 'https://evmarket.cr/';

function leer(html) {
  const $ = cheerio.load(html);
  const carros = $('.price-tag').map((_, el) => {
    // La tarjeta es el primer ancestro que también contiene el título.
    const $c = $(el).parents().filter((_, p) => $(p).find('h3 a').length > 0).first();
    const a = $c.find('h3 a').first(), t = n.texto(a.text());
    if (!a.attr('href') || !t) return null;
    const datos = $c.find('ul.list-unstyled li').map((_, x) => n.texto($(x).text())).get();
    const foto = $c.find('img').first().attr('src');
    return n.carro({
      s: SITIO, u: new URL(a.attr('href'), BASE).href, t: n.texto(t.replace(/\b20\d\d\b/, '')), y: n.anno(t),
      ...n.precio(n.entero($(el).text()), '$'), ...n.kilometraje(datos[2] || ''),
      x: 'Automática', g: 'Eléctrico', v: n.provincia($c.find('p.location').first().text()),
      i: foto ? new URL(foto, BASE).href : null, o: datos[0] ? `Autonomía ${datos[0]}` : null, b: n.carroceria(datos[1])
    });
  }).get();
  const paginas = Math.max(1, ...$('.pagination a.page_ajax').map((_, a) => +$(a).attr('id') || 1).get());
  return { carros, paginas };
}

// Sin un orden fijo el sitio baraja los carros en cada consulta y las páginas se repiten.
const enlace = p => `${BASE}listings?sort_car=date_desc&page=${p}`;

async function inventario() {
  const primera = leer(await traer(enlace(1)));
  const carros = [...primera.carros];
  for (let p = 2; p <= Math.min(primera.paginas, 60); p++) carros.push(...leer(await traer(enlace(p))).carros);
  return carros;
}
module.exports = { SITIO, leer, inventario };
