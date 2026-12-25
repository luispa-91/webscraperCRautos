// Cliente HTTP con cola por sitio: una consulta a la vez y con pausa entre ellas.
const net = require('net');
// Node da solo 250 ms a cada dirección; desde un servidor lejano no siempre alcanza.
net.setDefaultAutoSelectFamilyAttemptTimeout?.(3000);

const AGENTE = 'BuscadorCarros/2.0 (uso personal)';
const PAUSA_MS = 1000;
const colas = new Map();
const esperar = ms => new Promise(r => setTimeout(r, ms));

async function pedir(url, opciones) {
  const r = await fetch(url, {
    ...opciones,
    headers: { 'User-Agent': AGENTE, 'Accept-Language': 'es-CR,es;q=0.9', ...opciones.headers },
    signal: AbortSignal.timeout(25000)
  });
  if (!r.ok) throw new Error(`${new URL(url).hostname} respondió ${r.status}`);
  return r.text();
}

function traer(url, { pausa = PAUSA_MS, ...opciones } = {}) {
  const sitio = new URL(url).hostname;
  const anterior = colas.get(sitio) || Promise.resolve();
  // Un corte de conexión se reintenta una sola vez; una respuesta de error del sitio, nunca.
  const actual = anterior.then(() => pedir(url, opciones)).catch(async e => {
    if (e.message !== 'fetch failed') throw e;
    await esperar(Math.max(pausa * 2, 1000));
    return pedir(url, opciones).catch(f => {
      throw f.message === 'fetch failed' ? new Error(`no se pudo conectar (${f.cause?.code || 'sin detalle'})`) : f;
    });
  });
  colas.set(sitio, actual.catch(() => {}).then(() => esperar(pausa)));
  return actual;
}

module.exports = { traer };
