const cheerio = require('cheerio');
const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const SITIO = 'Banco Nacional';

function leerLista(html) {
  const $ = cheerio.load(html);
  return $('a.bnv_col_ventas').filter((_, a) => /\/vehiculos-y-maquinaria\//.test($(a).attr('href'))).map((_, a) => {
    const $a = $(a), crudo = n.texto($a.find('.title').first().text());
    // Se quitan el código del bien, la placa y el año del título.
    const t = crudo.replace(/\(\d+-\d+\).*$/, '').replace(/^veh[íi]culo\s+/i, '').replace(/,?\s*(año|modelo)?\s*\b20\d\d\b/i, '')
      .replace(/estilo:/i, '').replace(/,\s*[A-Z]{3}\d{3}/, '').replace(/,/g, ' ');
    const foto = ($a.find('.bnv_col_img').attr('style') || '').match(/url\(['"]?([^'")]+)/);
    return n.carro({
      s: SITIO, u: $a.attr('href'), t: n.titulo(t), y: n.anno(crudo),
      ...n.precio(n.entero($a.find('.bnv_col_precio').first().text().split(',')[0]), '₡'),
      v: n.provincia($a.find('[data-provincia]').text()), i: foto ? foto[1] : null,
      o: n.texto($a.find('.bnv_tag_descuento').first().text()) || null
    });
  }).get();
}

function leerFicha(html) {
  const $ = cheerio.load(html); $('script,style').remove();
  const t = n.texto($('body').text()), dato = r => (t.match(r) || [])[1] || '';
  return {
    ...n.kilometraje(dato(/Kilometraje:?\s*([\d.,]+(?:\s*millas)?)/i)), x: n.transmision(dato(/Transmisi[óo]n:?\s*(\S+)/i)),
    g: n.combustible(dato(/Combustible:?\s*(\S+)/i)), w: /tracci[óo]n\s*4\s*x\s*4/i.test(t),
    c: n.titulo(dato(/, color\s+([a-záéíóú]+)/i)) || null, f: /contado o con financiamiento/i.test(t)
  };
}

async function inventario() {
  const carros = leerLista(await traer('https://ventadebienes.bncr.fi.cr/vehiculos-y-maquinaria'));
  for (const c of carros) {
    try { Object.assign(c, leerFicha(await traer(c.u))); } catch (e) { console.warn(SITIO, c.t, e.message); }
  }
  return carros;
}
module.exports = { SITIO, leerLista, leerFicha, inventario };
