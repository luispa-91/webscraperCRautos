// CRAutos: solo por búsqueda, para uso personal y a bajo volumen.
// Sus términos piden autorización escrita para el acceso automatizado; está pendiente de solicitarse.
const cheerio = require('cheerio');
const { traer } = require('../lib/http');
const n = require('../lib/normalizar');
const MARCAS = require('../lib/marcas.json');
const SITIO = 'CRAutos', BASE = 'https://crautos.com/autosusados/';

const PAUSA = 1500;                 // una consulta cada segundo y medio
const MAX_PAGINAS = 15;             // por búsqueda (15 carros por página)
const MAX_FICHAS = 225;             // por búsqueda; las fichas traen el km y no se vuelven a leer
const MAX_DIARIO = 400;             // consultas por día en total
const VIGENCIA = 12 * 3600e3;       // no se repite la misma búsqueda antes de 12 horas

const sinSignos = s => n.plano(s).replace(/[^a-z0-9]/g, '');
const ALIAS = { vw: 'Volkswagen', mercedes: 'Mercedes Benz', ram: 'Dodge/RAM', dodge: 'Dodge/RAM', chevy: 'Chevrolet', ssangyong: 'Ssang Yong' };

// «toyota rav4» → { marca: '35', modelo: 'rav4' }
function interpretar(q) {
  const palabras = n.plano(q).split(/\s+/).filter(Boolean);
  const nombres = new Map([...Object.keys(MARCAS).map(m => [sinSignos(m), m]), ...Object.entries(ALIAS)]);
  for (let largo = Math.min(3, palabras.length); largo > 0; largo--) {
    for (let i = 0; i + largo <= palabras.length; i++) {
      const m = nombres.get(sinSignos(palabras.slice(i, i + largo).join('')));
      if (m) return { marca: MARCAS[m], modelo: [...palabras.slice(0, i), ...palabras.slice(i + largo)].join(' ') };
    }
  }
  return { marca: '00', modelo: palabras.join(' ') };
}

function leerLista(html) {
  const $ = cheerio.load(html);
  const carros = $('.card').map((_, el) => {
    const $c = $(el), id = ($c.find('a[href*="cardetail.cfm?c="]').attr('href') || '').match(/c=(\d+)/)?.[1];
    const precio = n.texto($c.find('.precio').first().text());
    if (!id || !precio) return null;
    const d = {};
    $c.find('td.mytext1').each((_, td) => { d[n.plano($(td).text()).replace(':', '').trim()] = n.texto($(td).next().text()); });
    const t = n.texto($c.find('.brandtitle a').first().text());
    return n.carro({
      s: SITIO, u: `${BASE}cardetail.cfm?c=${id}`, t: n.titulo(t.replace(/\s*\b(19|20)\d\d$/, '')), y: n.anno(t.slice(-4)),
      // .precio trae la moneda en que se publicó; el otro monto (con *) es solo la conversión.
      ...n.precio(n.entero(precio), precio.includes('$') ? '$' : '₡'),
      x: n.transmision(d.transmision), g: n.combustible(d.combustible), w: n.es4x4(d.estilo || ''), v: n.provincia(d.provincia),
      f: $c.find('img[src*="financeicon"]').length > 0, i: `https://crautos.com/clasificados/usados/${id}-1.jpg`,
      c: n.titulo(d['color exterior']) || null, b: n.carroceria(d.estilo), ficha: false
    });
  }).get();
  const paginas = Math.max(1, ...[...html.matchAll(/javascript:p\('(\d+)'\)/g)].map(m => +m[1]));
  return { carros: [...new Map(carros.map(c => [c.u, c])).values()], paginas, sigue: $('.pagination .page-next a').length > 0 };
}

function leerFicha(html) {
  const $ = cheerio.load(html), d = {};
  $('tr').each((_, tr) => {
    const td = $(tr).children('td');
    if (td.length >= 2) d[n.plano(n.texto(td.first().text()))] ??= n.texto(td.last().text());
  });
  if (!('kilometraje' in d)) throw new Error('La ficha de CRAutos no trae kilometraje; puede haber cambiado');
  return { ...n.kilometraje(d.kilometraje), r: /^si$/i.test(n.plano(d['se recibe vehiculo'])), ficha: true };
}

function gastar(base) {
  const hoy = new Date().toLocaleDateString('sv');
  if (base.d.cuota.dia !== hoy) base.d.cuota = { dia: hoy, n: 0 };
  if (base.d.cuota.n >= MAX_DIARIO) throw new Error(`Se llegó al máximo de ${MAX_DIARIO} consultas de hoy a CRAutos`);
  base.d.cuota.n++;
}
const quedan = base => (base.d.cuota.dia === new Date().toLocaleDateString('sv') ? MAX_DIARIO - base.d.cuota.n : MAX_DIARIO);

const FORMA = {
  style: '00', fuel: '0', trans: '0', financed: '00', recibe: '0', province: '0', doors: '0', yearfrom: '1960',
  pricefrom: '100000', priceto: '800000000', orderby: '0', newused: '0', lformat: '0', l: '1'
};

async function pagina(base, { marca, modelo }, p) {
  gastar(base);
  const cuerpo = new URLSearchParams({ ...FORMA, brand: marca, modelstr: modelo, yearto: String(new Date().getFullYear() + 1) });
  return leerLista(await traer(`${BASE}searchresults.cfm?p=${p}&c=08160`, { method: 'POST', body: cuerpo, headers: { Referer: BASE }, pausa: PAUSA }));
}

const claveDe = q => { const i = interpretar(q); return `${i.marca}|${sinSignos(i.modelo)}`; };
const vigente = (base, q) => Date.now() - (base.d.consultas[claveDe(q)]?.ok || 0) < VIGENCIA;

async function buscar(base, q, avisar = () => {}) {
  if (vigente(base, q)) return;
  let forma = interpretar(q);
  if (forma.marca === '00' && sinSignos(forma.modelo).length < 2) throw new Error('Escriba una marca o un modelo');
  const clave = claveDe(q);
  let r = await pagina(base, forma, 1);
  // CRAutos distingue «crv» de «cr-v»: si no hay nada, se prueba sin signos.
  if (!r.carros.length && forma.modelo !== forma.modelo.replace(/[^a-z0-9 ]/g, '')) {
    forma = { ...forma, modelo: forma.modelo.replace(/[^a-z0-9 ]/g, '') };
    r = await pagina(base, forma, 1);
  }
  const vistos = new Set();
  for (let p = 1; ; p++) {
    if (p > 1) r = await pagina(base, forma, p);
    const nuevos = r.carros.filter(c => !vistos.has(c.u));
    nuevos.forEach(c => vistos.add(c.u));
    // Se conserva el km de las fichas ya leídas.
    base.poner(nuevos.map(c => {
      const g = base.d.carros[c.u];
      const claves = [...new Set([...(g?.claves || []), clave])];
      return g?.ficha ? { ...c, k: g.k, mi: g.mi, r: g.r, ficha: true, claves } : { ...c, claves };
    }));
    avisar({ paso: 'lista', hecho: p, total: Math.min(Math.max(r.paginas, p), MAX_PAGINAS) });
    if (!r.sigue || !nuevos.length) { // se vio completa: lo que falta ya no está publicado
      for (const c of base.todos()) if (c.s === SITIO && c.claves?.includes(clave) && !vistos.has(c.u)) delete base.d.carros[c.u];
      break;
    }
    if (p >= MAX_PAGINAS) break;
  }
  base.d.consultas[clave] = { ok: Date.now(), n: vistos.size };
  base.d.fuentes[SITIO] = { ok: Date.now(), n: base.todos().filter(c => c.s === SITIO).length, error: null };
  base.guardar();
}

// Lee el km de los carros en el orden recibido: la página envía primero los que cumplen los filtros.
async function fichas(base, enlaces, avisar = () => {}, seguir = () => true) {
  const faltan = enlaces.map(u => base.d.carros[u]).filter(c => c && c.s === SITIO && !c.ficha).slice(0, MAX_FICHAS);
  let hecho = 0;
  try {
    for (const c of faltan) {
      if (!seguir()) break;
      gastar(base);
      Object.assign(c, leerFicha(await traer(c.u, { headers: { Referer: BASE }, pausa: PAUSA })));
      avisar({ paso: 'km', hecho: ++hecho, total: faltan.length });
    }
  } finally { base.guardar(); }
}

module.exports = { SITIO, MAX_FICHAS, interpretar, leerLista, leerFicha, buscar, fichas, vigente, quedan };
