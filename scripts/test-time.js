const http = require('http');

console.log('Probando conexión a WorldTimeAPI...');

const req = http.get('http://worldtimeapi.org/api/timezone/America/Bogota', (res) => {
    let data = '';
    
    res.on('data', (chunk) => {
        data += chunk;
    });
    
    res.on('end', () => {
        try {
            const parsed = JSON.parse(data);
            console.log('✅ Conexión exitosa!');
            console.log('Hora de Bogotá:', parsed.datetime);
        } catch (e) {
            console.log('❌ Error al parsear:', e.message);
            console.log('Data:', data);
        }
    });
});

req.on('error', (e) => {
    console.log('❌ Error de conexión:', e.message);
    console.log('Esto puede ser por políticas de red o firewall');
});

