const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const SITIO = 'Purdy Usados', BASE = 'https://www.purdyusados.com';
const COLORES = { PLAT: 'Plateado', BLAN: 'Blanco', NEGR: 'Negro', AZUL: 'Azul', ROJO: 'Rojo', GRIS: 'Gris' };

function leer(html) {
  const m = html.match(/id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Purdy cambió su página');
  // La página trae dos consultas; la de más resultados es el inventario sin filtros.
  const lista = JSON.parse(m[1]).props.pageProps.entries
    .filter(e => e.key.startsWith('/vehicles?')).map(e => e.data).sort((a, b) => b.totalRecords - a.totalRecords)[0];
  if (!lista) throw new Error('Purdy cambió su inventario');
  return {
    paginas: lista.totalPages,
    carros: lista.data.map(v => n.carro({
      s: SITIO, u: `${BASE}/auto/${encodeURIComponent(v.tarjeta)}`,
      t: n.titulo(`${v.marca} ${v.estilo.toLowerCase().startsWith(v.marca.toLowerCase()) ? v.estilo.slice(v.marca.length) : v.estilo}`),
      y: v.anno, ...n.precio(v.precioPromocion || v.precio, '$'), ...n.kilometraje(v.kilometraje),
      x: n.transmision(v.transmision), g: n.combustible(`${v.combustible} ${v.estilo}`), w: n.es4x4(v.estilo),
      f: true, i: v.imagenUrl || null, o: v.precioPromocion ? 'Promoción' : null,
      c: n.titulo(COLORES[v.color] || v.color), b: n.carroceria(v.categoria)
    }))
  };
}

async function inventario() {
  const primera = leer(await traer(`${BASE}/buscar?page=1`));
  const carros = [...primera.carros];
  for (let p = 2; p <= Math.min(primera.paginas, 60); p++) carros.push(...leer(await traer(`${BASE}/buscar?page=${p}`)).carros);
  return carros;
}
module.exports = { SITIO, leer, inventario };
