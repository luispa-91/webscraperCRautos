const express = require('express');
const path = require('path');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
const port = process.env.PORT || 3000;

// Serve static files from the "public" directory
app.use(express.static(path.join(__dirname, 'public')));

// Helper function to fetch car details from the detail page
async function fetchCarDetails(url) {
    try {
        const fullUrl = `https://crautos.com/autosusados/${url}`;
        const response = await axios.get(fullUrl);

        const $ = cheerio.load(response.data);

        // Extract the detailed information from the table
        const detailsTable = {};
        $('table.table-striped tbody tr').each((index, element) => {
            const key = $(element).find('td').first().text().trim();
            const value = $(element).find('td').last().text().trim().replace(/\s+/g, ' '); // Clean up spaces and newlines
            detailsTable[key] = value;
        });

        // Extract the first image URL
        const firstImage = $('img[src*="clasificados/usados"]').attr('src');

        // Return the extracted details along with the image URL
        return {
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
            imageUrl: firstImage ? `${firstImage}` : null, // Include the full image URL
            url: fullUrl // Include the full URL in the details
        };
    } catch (error) {
        console.error(`Error fetching details for ${url}:`, error.message);
        return {};
    }
}

// Helper function to extract the numeric value from the price string
function parsePrice(priceString) {
    return parseInt(priceString.replace(/[^\d]/g, ''), 10) || 0; // Extract numbers and handle cases where price is not available
}

async function fetchCars(filters) {
    try {
        const baseUrl = 'https://crautos.com/autosusados/searchresults.cfm?p=';
        let currentPage = 1;
        let cars = [];
        let hasMorePages = true;

        while (hasMorePages) {
            const url = `${baseUrl}${currentPage}&c=08160`;

            const formData = {
                brand: filters.brand || '00',
                modelstr: filters.model || '',
                style: '00',
                fuel: '0',
                trans: '0',
                financed: '00',
                recibe: '0',
                province: '0',
                doors: '0',
                yearfrom: filters.minYear || '0',
                yearto: filters.maxYear || '9999',
                pricefrom: '100000',
                priceto: '800000000',
                orderby: '0',
                newused: '1',
                lformat: '0',
                l: '1'
            };

            const headers = {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
                'Accept-Encoding': 'gzip, deflate, br',
                'Accept-Language': 'en-US,en;q=0.9,es;q=0.8',
                'Cache-Control': 'max-age=0',
                'Origin': 'https://crautos.com',
                'Referer': 'https://crautos.com/autosusados/',
                'Upgrade-Insecure-Requests': '1',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'
            };

            const response = await axios.post(url, new URLSearchParams(formData).toString(), { headers });

            const $ = cheerio.load(response.data);

            const carPromises = $('.card').map(async (index, element) => {
                let car = {};
                let priceColon = $(element).find('.precio, .precio-sm').text().trim();
                let priceUSD = $(element).find('.preciodolares, .preciodolares-sm').text().trim();

                // Ensure Colones price is first, and USD price is in parentheses
                if (priceUSD && !priceColon) {
                    priceColon = priceUSD;
                    priceUSD = '';
                }

                car.title = $(element).find('.brandtitle').text().trim().replace(/\s+/g, ' ');
                car.priceColon = priceColon;
                car.priceUSD = priceUSD;
                const detailsUrl = $(element).find('a').attr('href');

                // Fetch additional details for each car
                const additionalDetails = await fetchCarDetails(detailsUrl);

                // Merge the additional details and include the full URL
                car.details = { ...additionalDetails };
                car.priceValue = parsePrice(car.priceColon) || parsePrice(car.priceUSD); // Convert price to numeric value for sorting

                return car;
            }).get();

            // Wait for all promises to resolve
            cars = cars.concat(await Promise.all(carPromises));

            // Check if there is a next page by examining the pagination buttons
            const nextPageButton = $('.pagination .page-item.page-next a');
            hasMorePages = nextPageButton.length > 0;
            currentPage++;
        }

        // Apply the filters after getting full details, including kilometers (kilometraje)
        cars = cars.filter(car => {
            const kilometrajeParsed = parseInt(car.details.kilometraje.replace(/\D/g, ''), 10);
            return (
                (!filters.color || car.details.exteriorColor.toLowerCase().includes(filters.color.toLowerCase())) &&
                (!filters.minKms || (!isNaN(kilometrajeParsed) && kilometrajeParsed >= parseInt(filters.minKms, 10))) &&
                (!filters.maxKms || (!isNaN(kilometrajeParsed) && kilometrajeParsed <= parseInt(filters.maxKms, 10)))
            );
        });

        // Sort cars by price (ascending)
        cars.sort((a, b) => a.priceValue - b.priceValue);

        return cars;

    } catch (error) {
        console.error('Error fetching cars:', error.message);
        return { error: 'Error fetching cars' };
    }
}

// Serve static files from the "public" directory
app.use(express.static(path.join(__dirname, 'public')));

// Create an endpoint for fetching cars with filters
app.get('/fetch-cars', async (req, res) => {
    const filters = {
        brand: req.query.brand || '00',
        model: req.query.model || '',
        minYear: req.query.minYear || '0',  // Default to 0 if not provided
        maxYear: req.query.maxYear || '9999',  // Default to 9999 if not provided
        color: req.query.color || '',
        minKms: req.query.minKms || '0',  // Default to 0 if not provided
        maxKms: req.query.maxKms || '999999'  // Default to 999999 if not provided
    };

    const cars = await fetchCars(filters);
    res.json(cars);
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start the server
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
