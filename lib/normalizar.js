// Todas las fuentes entregan el mismo tipo de registro; aquí se limpian los valores.
const PROVINCIAS = ['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón'];
const KM_POR_MILLA = 1.609344;

const plano = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const texto = s => String(s ?? '').replace(/×/g, 'x').replace(/\s+/g, ' ').trim();
const entero = s => { const n = parseInt(String(s ?? '').replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : null; };

function titulo(s) {
  return texto(s).split(' ')
    .map(p => (/\d/.test(p) || p.length <= 3 ? p : p[0].toUpperCase() + p.slice(1).toLowerCase())).join(' ');
}

// Un monto imposible para su moneda (₡2, $6, $26.000.000) se trata como «sin precio»: no se adivina.
function precio(monto, moneda) {
  const [min, max] = moneda === '$' ? [500, 500000] : [300000, 300000000];
  return monto >= min && monto <= max ? { p: monto, m: moneda } : { p: null, m: moneda };
}

// «86,000 millas» → 138.400 km, conservando las millas originales. 0 y «ND» son «no indicado».
function kilometraje(s) {
  const n = entero(s);
  if (!n || n > 2000000) return { k: null, mi: null };
  return /mill?as?\b|\bmi\b/i.test(s) ? { k: Math.round(n * KM_POR_MILLA / 100) * 100, mi: n } : { k: n, mi: null };
}

const anno = s => { const m = String(s ?? '').match(/\b(19[5-9]\d|20[0-3]\d)\b/); return m ? +m[1] : null; };
const provincia = s => PROVINCIAS.find(p => plano(s).includes(plano(p))) || null;
const transmision = s => (/autom|cvt|tiptronic|secuencial|dual/i.test(s) ? 'Automática' : /manual/i.test(s) ? 'Manual' : null);

function combustible(s) {
  const t = plano(s);
  if (/hibrid|hybrid|phev/.test(t)) return 'Híbrido';
  if (/electric/.test(t)) return 'Eléctrico';
  if (/diesel/.test(t)) return 'Diésel';
  return /gasolina/.test(t) ? 'Gasolina' : null;
}

function carroceria(s) {
  const t = plano(s);
  if (/pick/.test(t)) return 'Pick up';
  if (/suv|crossover|todo terreno/.test(t)) return 'SUV';
  if (/sedan/.test(t)) return 'Sedán';
  if (/hatch/.test(t)) return 'Hatchback';
  if (/van|microbus|panel|wagon|familiar/.test(t)) return 'Van / familiar';
  if (/coupe|convertible|cabrio|deportivo/.test(t)) return 'Deportivo';
  return /comercial|camion|trabajo/.test(t) ? 'Comercial' : null;
}

const es4x4 = s => /4\s?[x×]\s?4|\bawd\b|4wd|4matic|xdrive|quattro/i.test(s);

// s sitio, u enlace, t título, y año, p precio, m moneda, k km, mi millas, x transmisión, g combustible,
// w 4x4, v provincia, f financiamiento, r recibe vehículo, i foto, o nota, c color, b carrocería
const carro = d => ({
  y: null, p: null, m: '$', k: null, mi: null, x: null, g: null, w: false,
  v: null, f: false, r: false, i: null, o: null, c: null, b: null, ...d
});

module.exports = { plano, texto, entero, titulo, precio, kilometraje, anno, provincia, transmision, combustible, carroceria, es4x4, carro };
