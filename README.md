# GeoPWA UTXJ · Práctica de Geolocalización y Sensores Web

Mini Aplicación Web Progresiva (PWA) desarrollada para **UTXJ · IDGS 10° (Unidad II - Laboratorio 1)**.

🔗 **Demo en GitHub Pages:** https://edgar-cbr.github.io/pwa-geolocalizacion/

## Características
- **Geolocation API**: Lectura puntual (`getCurrentPosition`) y rastreo continuo (`watchPosition` / `clearWatch`).
- **Leaflet.js + OpenStreetMap**: Mapa interactivo con marcador de usuario, círculo de precisión, polilínea de ruta y selección de destino con radio de llegada de 50 m.
- **Vibration API**: Respuesta háptica manual y alerta automática al llegar al destino.
- **PWA Offline-Ready**: `manifest.json` y Service Worker (`sw.js`) con rutas relativas compatibles con **GitHub Pages** (HTTPS).
