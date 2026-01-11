const express = require('express');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Helper: numeric price from string
function parsePrice(priceString) {
  return parseInt(String(priceString || '').replace(/[^\d]/g, ''), 10) || 0;
}

// Helper: numeric kms from "120,000 kms"
function parseKms(kmString) {
  const n = parseInt(String(kmString || '').replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : NaN;
}

// Try to infer year from details table or title
function extractYear(detailsTable, title) {
  const fromTable = detailsTable['Año'] || detailsTable['Ano'] || '';
  const y1 = parseInt(String(fromTable).replace(/\D/g, ''), 10);
  if (y1 >= 1900 && y1 <= 2100) return String(y1);

  const m = String(title || '').match(/\b(19|20)\d{2}\b/);
  return m ? m[0] : '';
}

async function fetchCarDetails(url) {
  try {
    const fullUrl = `https://crautos.com/autosusados/${url}`;
    const response = await axios.get(fullUrl);
    const $ = cheerio.load(response.data);

    const detailsTable = {};
    $('table.table-striped tbody tr').each((index, element) => {
      const key = $(element).find('td').first().text().trim();
      const value = $(element).find('td').last().text().trim().replace(/\s+/g, ' ');
      if (key) detailsTable[key] = value;
    });

    const firstImage = $('img[src*="clasificados/usados"]').attr('src');

    return {
      year: extractYear(detailsTable, $('h1, .title, .brandtitle').first().text().trim()),
      cilindrada: detailsTable['Cilindrada'] || '',
      passengers: detailsTable['# de pasajeros'] || '',
      estado: detailsTable['Estado'] || '',
      kilometraje: detailsTable['Kilometraje'] || '',
      puertas: detailsTable['# de puertas'] || '',
      impuestosPagados: detailsTable['Ya pagó impuestos'] || '',
      precioNegociable: detailsTable['Precio negociable'] || '',
      recibeVehiculo: detailsTable['Se recibe vehículo'] || '',
      province: detailsTable['Provincia'] || '',
      fuel: detailsTable['Combustible'] || '',
      transmission: detailsTable['Transmisión'] || '',
      style: detailsTable['Estilo'] || '',
      exteriorColor: detailsTable['Color exterior'] || '',
      interiorColor: detailsTable['Color interior'] || '',
      imageUrl: firstImage ? `${firstImage}` : null,
      url: fullUrl
    };
  } catch (error) {
    console.error(`Error fetching details for ${url}:`, error.message);
    return {};
  }
}

async function fetchCars(filters) {
  try {
    const baseUrl = 'https://crautos.com/autosusados/searchresults.cfm?p=';
    let currentPage = 1;
    let cars = [];
    let hasMorePages = true;

    // CRAutos constants you already used
    const fixedQuery = '&c=08160';

    // Build the CRAutos form payload (same names as their form)
    const formDataBase = {
      brand: filters.brand,
      modelstr: filters.modelstr,
      style: filters.style,
      fuel: filters.fuel,
      trans: filters.trans,
      financed: filters.financed,
      recibe: filters.recibe,
      province: filters.province,
      doors: filters.doors,
      yearfrom: filters.yearfrom,
      yearto: filters.yearto,
      pricefrom: filters.pricefrom,
      priceto: filters.priceto,
      orderby: filters.orderby,
      newused: filters.newused,
      lformat: filters.lformat,
      l: filters.l
    };

    // Checkbox: only send if set (CRAutos expects value=1)
    if (filters.splitmode === '1') {
      formDataBase.splitmode = '1';
    }

    const headers = {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Encoding': 'gzip, deflate, br',
      'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
      'Cache-Control': 'max-age=0',
      'Origin': 'https://crautos.com',
      'Referer': 'https://crautos.com/autosusados/',
      'Upgrade-Insecure-Requests': '1',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'
    };

    while (hasMorePages) {
      const url = `${baseUrl}${currentPage}${fixedQuery}`;
      const response = await axios.post(url, new URLSearchParams(formDataBase).toString(), { headers });

      const $ = cheerio.load(response.data);

      const carPromises = $('.card').map(async (index, element) => {
        let priceColon = $(element).find('.precio, .precio-sm').text().trim();
        let priceUSD = $(element).find('.preciodolares, .preciodolares-sm').text().trim();

        if (priceUSD && !priceColon) {
          priceColon = priceUSD;
          priceUSD = '';
        }

        const title = $(element).find('.brandtitle').text().trim().replace(/\s+/g, ' ');
        const detailsUrl = $(element).find('a').attr('href');

        const additionalDetails = detailsUrl ? await fetchCarDetails(detailsUrl) : {};

        return {
          title,
          priceColon,
          priceUSD,
          priceValue: parsePrice(priceColon) || parsePrice(priceUSD),
          details: { ...additionalDetails }
        };
      }).get();

      cars = cars.concat(await Promise.all(carPromises));

      const nextPageButton = $('.pagination .page-item.page-next a');
      hasMorePages = nextPageButton.length > 0;
      currentPage++;
    }

    // Post filters (custom)
    const color = String(filters.color || '').trim().toLowerCase();
    const minKms = parseInt(filters.minKms, 10);
    const maxKms = parseInt(filters.maxKms, 10);

    cars = cars.filter(car => {
      const extColor = String(car.details.exteriorColor || '').toLowerCase();
      const kms = parseKms(car.details.kilometraje);

      const okColor = !color || extColor.includes(color);
      const okMin = !Number.isFinite(minKms) || (Number.isFinite(kms) && kms >= minKms);
      const okMax = !Number.isFinite(maxKms) || (Number.isFinite(kms) && kms <= maxKms);

      return okColor && okMin && okMax;
    });

    // Sort (orderby: 0 price, 1 year, 2 brand, 3 model)
    const orderby = String(filters.orderby || '0');
    if (orderby === '1') {
      cars.sort((a, b) => {
        const ya = parseInt(String(a.details.year || '').replace(/\D/g, ''), 10) || 0;
        const yb = parseInt(String(b.details.year || '').replace(/\D/g, ''), 10) || 0;
        return yb - ya; // newest first feels better
      });
    } else if (orderby === '2') {
      cars.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'es'));
    } else if (orderby === '3') {
      cars.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'es'));
    } else {
      cars.sort((a, b) => a.priceValue - b.priceValue);
    }

    return cars;
  } catch (error) {
    console.error('Error fetching cars:', error.message);
    return { error: 'Error fetching cars' };
  }
}

app.get('/fetch-cars', async (req, res) => {
  const q = req.query;

  // Defaults aligned with CRAutos form
  const filters = {
    brand: q.brand || '00',
    modelstr: q.model || q.modelstr || '',
    style: q.style || '00',
    fuel: q.fuel || '0',
    trans: q.trans || '0',
    financed: q.financed || '00',
    recibe: q.recibe || '0',
    province: q.province || '0',
    doors: q.doors || '0',
    yearfrom: q.yearfrom || '1960',
    yearto: q.yearto || '2026',
    pricefrom: q.pricefrom || '100000',
    priceto: q.priceto || '800000000',
    orderby: q.orderby || '0',
    newused: q.newused || '1',
    splitmode: q.splitmode === '1' ? '1' : '0',
    lformat: q.lformat || '0',
    l: q.l || '1',

    // Custom filters (post-scrape)
    color: q.color || '',
    minKms: q.minKms || '',
    maxKms: q.maxKms || ''
  };

  const cars = await fetchCars(filters);
  res.json(cars);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
