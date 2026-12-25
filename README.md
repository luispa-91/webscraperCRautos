# Buscador de carros usados

Herramienta de uso personal que reúne en una sola búsqueda los carros usados de varios sitios de Costa Rica.

## Uso

Requiere Node 20 o superior.

```bash
npm install
npm start
```

Se abre en <http://localhost:3000>; en local solo es accesible desde la misma computadora. La primera lectura tarda unos minutos.

## Render

`master` se publica solo en Render. Allá siempre pide usuario y contraseña. Para cambiarlos, defina en Render las variables de entorno `CLAVE` y, si quiere, `USUARIO` (por defecto, `luis`). En el plan gratuito el disco se borra al dormirse, así que al despertar vuelve a leer los sitios y el tope diario de CRAutos empieza de cero.

## Sitios

| Sitio | Cómo se lee |
|---|---|
| Purdy Usados, Star Cars, EV Market, Banco Nacional, Artesanos | Inventario completo cada 12 horas, mientras el programa está abierto |
| CRAutos | Solo lo que se busca, con Enter o el botón «Buscar en CRAutos» |

Los datos quedan en `data/carros.json`, que no se sube al repositorio.

## CRAutos

Sus términos piden autorización escrita para el acceso automatizado; **está pendiente de solicitarse**. Mientras tanto:

- una consulta cada 1,5 segundos y un máximo de 400 por día;
- la misma búsqueda no se repite antes de 12 horas, y lee como máximo 15 páginas;
- el km está solo en la ficha de cada carro: se lee automáticamente después de buscar, primero los que cumplen los filtros, y no se vuelve a leer. Una búsqueda nueva interrumpe la lectura.

Los límites están al inicio de `sources/crautos.js`. No publique esta herramienta sin ese permiso.

## Reglas de los datos

- El precio se guarda en la moneda en que se publicó y se convierte con el tipo de cambio de venta de Hacienda.
- Un precio imposible (₡2, $26.000.000) se muestra como «Consultar precio».
- Las millas se convierten a km y se muestran ambas.
- Lo que un sitio no indica queda como «no indicado» y no se supone.

## Agregar un sitio

Cree `sources/nombre.js` con `SITIO` e `inventario()`, que devuelve registros de `carro()` (vea `lib/normalizar.js`), y agréguelo a `FUENTES` en `server.js` y a `SITIOS` en `public/app.js`.
