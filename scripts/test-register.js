// Test script para registrar estudiante
const http = require('http');

const data = JSON.stringify({
    documento: '555555',
    nombre_completo: 'Juan Perez',
    programa_academico: 'INGENIERIA DE SISTEMAS'
});

const options = {
    hostname: 'localhost',
    port: 3500,
    path: '/api/estudiantes',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

const req = http.request(options, (res) => {
    let body = '';
    res.on('data', (chunk) => {
        body += chunk;
    });
    res.on('end', () => {
        console.log('Status:', res.statusCode);
        console.log('Response:', body);
    });
});

req.on('error', (e) => {
    console.error('Error:', e.message);
});

req.write(data);
req.end();

