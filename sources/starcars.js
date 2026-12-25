const cheerio = require('cheerio');
const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const SITIO = 'Star Cars';

function leer(html) {
  const $ = cheerio.load(html);
  return $('.vehica-inventory-v1__results__card').map((_, el) => {
    const $c = $(el), a = $c.find('a.vehica-car-card__name'), t = n.texto(a.text()).replace(/ - \d+$/, '');
    if (!a.attr('href')) return null;
    const datos = $c.find('.vehica-car-card__info__single').map((_, x) => n.texto($(x).text())).get(), todo = datos.join(' ');
    const km = datos.find(x => /\d.*km/i.test(x));
    return n.carro({
      s: SITIO, u: a.attr('href'), t: n.titulo(t.replace(/\b20\d\d\b/, '')), y: n.anno(datos[0]) || n.anno(t),
      ...n.precio(n.entero($c.find('.vehica-car-card__price').first().text()), '$'), ...n.kilometraje(km || ''),
      x: n.transmision(todo), g: n.combustible(todo), w: n.es4x4(todo), f: true,
      i: $c.find('.vehica-car-card__image img').attr('data-src') || null
    });
  }).get();
}
const inventario = async () => leer(await traer('https://starcars.com/vehiculosenventa/'));
module.exports = { SITIO, leer, inventario };
