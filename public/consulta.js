// Convierte una frase en filtros. Lo que sobra se busca como marca o modelo.
(raiz => {
  const PROVINCIAS = ['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón'];
  const IGNORAR = ['de', 'con', 'en', 'y', 'o', 'un', 'una', 'carro', 'carros', 'que', 'menos', 'usado', 'usados'];
  const plano = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const f = n => Math.round(n).toLocaleString('de-DE');
  const num = s => +s.replace(/[.,]/g, '');
  const indice = t => plano(t).replace(/[^a-z0-9 ]/g, '') + ' ' + plano(t).replace(/[^a-z0-9]/g, '');

  // Cada filtro: { texto, prueba, frag, km } — km marca los que dependen de la ficha de CRAutos.
  function leer(q, tc) {
    let t = ' ' + plano(q).replace(/\s+/g, ' ') + ' ';
    const filtros = [];
    const tomar = (re, hacer) => {
      const m = t.match(re);
      if (m) { t = t.replace(m[0], ' '); filtros.push({ frag: m[0].trim(), ...hacer(m) }); }
    };
    const TOPE = '(?:menos de |max(?:imo)? |hasta )?';
    tomar(new RegExp(` (?:con |de )?${TOPE}([\\d.,]+) ?(mil|k)? ?(?:kms?|kilometros)(?= )`), m => {
      const n = num(m[1]) * (m[2] ? 1000 : 1);
      return { texto: `Hasta ${f(n)} km`, km: true, prueba: d => d.k != null && d.k <= n };
    });
    tomar(new RegExp(` ${TOPE}₡?(\\d+(?:[.,]\\d)?) ?(?:millones|millon|m)(?= )`), m => {
      const n = parseFloat(m[1].replace(',', '.'));
      return { texto: `Hasta ₡${m[1]} millones`, prueba: d => d.c != null && d.c <= n * 1e6 };
    });
    tomar(new RegExp(` ${TOPE}(?:\\$ ?([\\d.,]+)( ?(?:mil|k))?|([\\d.,]+)( mil|k)? (?:dolares|usd))(?= )`), m => {
      const n = num(m[1] || m[3]) * (m[2] || m[4] ? 1000 : 1);
      return { texto: `Hasta $${f(n)}`, prueba: d => d.c != null && d.c / tc <= n };
    });
    tomar(/ (?:desde |del? )?((?:19|20)\d\d)( en adelante|\+)?(?= )/, m => {
      const y = +m[1], desde = /desde|\+|adelante/.test(m[0]);
      return { texto: desde ? `Desde ${y}` : `Año ${y}`, prueba: d => (desde ? d.y >= y : d.y === y) };
    });
    tomar(/ automatic[oa]s?(?= )/, () => ({ texto: 'Automática', prueba: d => d.x === 'Automática' }));
    tomar(/ manual(?:es)?(?= )/, () => ({ texto: 'Manual', prueba: d => d.x === 'Manual' }));
    tomar(/ (?:con |que )?(?:financ\w*|credito)(?= )/, () => ({ texto: 'Con financiamiento', prueba: d => d.f }));
    tomar(/ (?:4x4|awd|4wd)(?= )/, () => ({ texto: '4x4 / AWD', prueba: d => d.w }));
    for (const [re, g] of [['diesel', 'Diésel'], ['gasolina', 'Gasolina'], ['hibrid[oa]s?', 'Híbrido'], ['electric[oa]s?', 'Eléctrico']]) {
      tomar(new RegExp(` ${re}(?= )`), () => ({ texto: g, prueba: d => d.g === g }));
    }
    for (const p of PROVINCIAS) tomar(new RegExp(` (?:en )?${plano(p)}(?= )`), () => ({ texto: p, prueba: d => d.v === p }));
    const crudas = t.split(' ').filter(x => x && !IGNORAR.includes(x));
    return { filtros, texto: crudas.join(' '), palabras: crudas.map(x => x.replace(/[^a-z0-9]/g, '')).filter(Boolean) };
  }

  // Los que no tienen el dato van siempre al final, sea cual sea el sentido.
  const ORDEN = { p: ['c', 1], P: ['c', -1], k: ['k', 1], y: ['y', -1], n: ['desde', -1] };
  function ordenar(lista, por) {
    const [campo, s] = ORDEN[por];
    return lista.sort((a, b) => (a[campo] == null ? (b[campo] == null ? 0 : 1) : b[campo] == null ? -1 : (a[campo] - b[campo]) * s));
  }
  const enColones = (d, tc) => (d.p == null ? null : d.m === '$' ? d.p * tc : d.p);

  const api = { leer, ordenar, enColones, indice, plano, f };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Consulta = api;
})(this);
