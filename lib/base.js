// Base local en un archivo JSON (data/carros.json). Se escribe de forma atómica.
const fs = require('fs');
const path = require('path');

function abrir(archivo) {
  let d = { carros: {}, fuentes: {}, consultas: {}, cambio: null, cuota: {} };
  try { d = { ...d, ...JSON.parse(fs.readFileSync(archivo, 'utf8')) }; }
  catch (e) {
    if (e.code !== 'ENOENT') { // dañado: se aparta en vez de sobrescribirlo
      fs.renameSync(archivo, `${archivo}.danado-${Date.now()}`);
      console.error('La base estaba dañada; se apartó y se empieza una nueva:', e.message);
    }
  }

  function guardar() {
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(d));
    fs.renameSync(`${archivo}.tmp`, archivo);
  }

  function poner(carros, ahora = Date.now()) {
    for (const c of carros) {
      const previo = d.carros[c.u];
      d.carros[c.u] = { ...c, desde: previo?.desde ?? ahora, visto: ahora };
    }
  }

  // Inventario completo de un sitio: lo que ya no aparece se vendió o se retiró.
  function reemplazar(sitio, carros) {
    const vigentes = new Set(carros.map(c => c.u));
    for (const c of Object.values(d.carros)) if (c.s === sitio && !vigentes.has(c.u)) delete d.carros[c.u];
    poner(carros);
    d.fuentes[sitio] = { ok: Date.now(), n: vigentes.size, error: null };
    guardar();
  }

  return { d, guardar, poner, reemplazar, todos: () => Object.values(d.carros) };
}

module.exports = { abrir };
