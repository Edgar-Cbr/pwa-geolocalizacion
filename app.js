'use strict';

// Coordenadas iniciales de referencia (UTXJ - Xicotepec de Juárez, Puebla)
const DEFAULT_COORDS = [20.2756, -97.9611];
const DEFAULT_ZOOM = 13;
const ACTIVE_ZOOM = 16;
const ARRIVAL_RADIUS_METERS = 50;

const GEO_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0
};

// Elementos de la interfaz
const btnUbicar = document.getElementById('btn-ubicar');
const btnRastrear = document.getElementById('btn-rastrear');
const btnVibrar = document.getElementById('btn-vibrar');
const btnLimpiarDestino = document.getElementById('btn-limpiar-destino');
const coordenadasEl = document.getElementById('coordenadas');
const precisionEl = document.getElementById('precision');
const destinoInfoEl = document.getElementById('destino-info');
const mensajeEstadoEl = document.getElementById('mensaje-estado');
const swEstadoEl = document.getElementById('sw-estado');

// Estado de la aplicación y del mapa
let map = null;
let userMarker = null;
let accuracyCircle = null;
let trackPolyline = null;
let trackPoints = [];
let destinationMarker = null;
let destinationCircle = null;
let destinationCoords = null;
let arrivalNotified = false;
let watchId = null;
let lastPosition = null;

/**
 * Muestra un mensaje de estado en el banner superior.
 * @param {string} texto
 * @param {'info'|'ok'|'warning'|'error'} tipo
 */
function mostrarEstado(texto, tipo = 'info') {
  mensajeEstadoEl.textContent = texto;
  mensajeEstadoEl.className = `mensaje-estado ${tipo}`;
}

/**
 * Calcula la distancia en metros entre dos coordenadas (fórmula de Haversine).
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number}
 */
function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Activa la Vibration API si está disponible en el dispositivo/navegador.
 * @param {number|number[]} patron
 * @returns {boolean}
 */
function activarVibracion(patron = [200, 100, 200]) {
  if (!('vibrate' in navigator)) {
    mostrarEstado(
      'Vibration API no soportada en este navegador o dispositivo (es común en navegadores de escritorio).',
      'warning'
    );
    return false;
  }

  const activada = navigator.vibrate(patron);
  if (!activada) {
    mostrarEstado(
      'El navegador bloqueó o ignoró la vibración (requiere dispositivo compatible o interacción previa).',
      'warning'
    );
  }
  return activada;
}

/**
 * Inicializa el mapa de Leaflet una sola vez para evitar errores de contenedor duplicado.
 */
function inicializarMapa() {
  if (map) return;

  if (typeof L === 'undefined') {
    mostrarEstado(
      'No se pudo cargar Leaflet.js (verifica tu conexión a internet para descargar los mapas).',
      'warning'
    );
    return;
  }

  map = L.map('mapa').setView(DEFAULT_COORDS, DEFAULT_ZOOM);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(map);

  map.on('click', (event) => {
    fijarDestino(event.latlng.lat, event.latlng.lng);
  });
}

/**
 * Fija o mueve el marcador de destino sobre el mapa.
 * @param {number} lat
 * @param {number} lng
 */
function fijarDestino(lat, lng) {
  if (!map) return;

  destinationCoords = { lat, lng };
  arrivalNotified = false;

  if (destinationMarker) {
    destinationMarker.setLatLng([lat, lng]);
  } else {
    destinationMarker = L.marker([lat, lng])
      .addTo(map)
      .bindPopup('Destino fijado')
      .openPopup();
  }

  if (destinationCircle) {
    destinationCircle.setLatLng([lat, lng]);
  } else {
    destinationCircle = L.circle([lat, lng], {
      radius: ARRIVAL_RADIUS_METERS,
      color: '#ea580c',
      fillColor: '#fb923c',
      fillOpacity: 0.2
    }).addTo(map);
  }

  btnLimpiarDestino.hidden = false;
  btnLimpiarDestino.disabled = false;

  actualizarProximidadDestino();
}

/**
 * Elimina el destino marcado en el mapa.
 */
function limpiarDestino() {
  if (map && destinationMarker) {
    map.removeLayer(destinationMarker);
  }
  if (map && destinationCircle) {
    map.removeLayer(destinationCircle);
  }

  destinationMarker = null;
  destinationCircle = null;
  destinationCoords = null;
  arrivalNotified = false;

  btnLimpiarDestino.hidden = true;
  btnLimpiarDestino.disabled = true;
  destinoInfoEl.textContent =
    'Haz clic en cualquier punto del mapa para fijar un destino (radio de llegada: 50 m).';
}

/**
 * Evalúa la distancia actual respecto al destino y dispara vibración al llegar.
 */
function actualizarProximidadDestino() {
  if (!destinationCoords) return;

  if (!lastPosition) {
    destinoInfoEl.textContent = `Destino: ${destinationCoords.lat.toFixed(5)}, ${destinationCoords.lng.toFixed(5)}. Obtén tu ubicación para medir distancia.`;
    return;
  }

  const distancia = calcularDistanciaMetros(
    lastPosition.latitude,
    lastPosition.longitude,
    destinationCoords.lat,
    destinationCoords.lng
  );

  const distanciaTexto =
    distancia >= 1000
      ? `${(distancia / 1000).toFixed(2)} km`
      : `${Math.round(distancia)} m`;

  if (distancia <= ARRIVAL_RADIUS_METERS) {
    destinoInfoEl.textContent = `¡Llegaste al destino! Distancia restante: ${distanciaTexto}.`;
    if (!arrivalNotified) {
      arrivalNotified = true;
      mostrarEstado('¡Has llegado a tu destino! Activando alerta háptica.', 'ok');
      activarVibracion([250, 100, 250, 100, 400]);
    }
  } else {
    arrivalNotified = false;
    destinoInfoEl.textContent = `Distancia al destino: ${distanciaTexto} (radio de llegada: ${ARRIVAL_RADIUS_METERS} m).`;
  }
}

/**
 * Actualiza interfaz y mapa al recibir una posición exitosa.
 * @param {GeolocationPosition} pos
 * @param {boolean} registrarRuta
 */
function manejarPosicion(pos, registrarRuta = false) {
  const { latitude, longitude, accuracy } = pos.coords;
  lastPosition = { latitude, longitude };

  coordenadasEl.textContent = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
  const hora = new Date(pos.timestamp).toLocaleTimeString('es-MX');
  precisionEl.textContent = `Precisión aproximada: ±${Math.round(accuracy)} m · Actualizado a las ${hora}`;

  inicializarMapa();

  if (map) {
    const latLng = [latitude, longitude];
    const currentZoom = Math.max(map.getZoom(), ACTIVE_ZOOM);
    map.setView(latLng, currentZoom);

    if (userMarker) {
      userMarker.setLatLng(latLng);
    } else {
      userMarker = L.marker(latLng)
        .addTo(map)
        .bindPopup('Ubicación actual')
        .openPopup();
    }

    if (accuracyCircle) {
      accuracyCircle.setLatLng(latLng).setRadius(accuracy);
    } else {
      accuracyCircle = L.circle(latLng, {
        radius: accuracy,
        color: '#0d9488',
        fillColor: '#14b8a6',
        fillOpacity: 0.15
      }).addTo(map);
    }

    if (registrarRuta) {
      trackPoints.push(latLng);
      if (trackPolyline) {
        trackPolyline.setLatLngs(trackPoints);
      } else {
        trackPolyline = L.polyline(trackPoints, {
          color: '#0d9488',
          weight: 4
        }).addTo(map);
      }
    }
  }

  actualizarProximidadDestino();
}

/**
 * Traduce los códigos de error de GeolocationPositionError en mensajes claros.
 * @param {GeolocationPositionError} err
 */
function manejarErrorGeolocalizacion(err) {
  let detalle = err.message || 'Error desconocido al obtener la ubicación.';

  switch (err.code) {
    case 1: // PERMISSION_DENIED
      detalle =
        'PERMISSION_DENIED (1): Permiso de ubicación denegado. Habilítalo en el navegador o en los permisos del sitio.';
      break;
    case 2: // POSITION_UNAVAILABLE
      detalle =
        'POSITION_UNAVAILABLE (2): Señal GPS o de red no disponible en este momento.';
      break;
    case 3: // TIMEOUT
      detalle =
        'TIMEOUT (3): Se agotó el tiempo de espera (10 s) para obtener la posición.';
      break;
    default:
      break;
  }

  mostrarEstado(detalle, 'error');
}

/**
 * Paso 1 del flujo: verifica soporte de Geolocation API en el navegador.
 * @returns {boolean}
 */
function verificarSoporteGeolocalizacion() {
  if (!('geolocation' in navigator)) {
    mostrarEstado(
      'Tu navegador no soporta la Geolocation API (navigator.geolocation).',
      'error'
    );
    return false;
  }
  return true;
}

/**
 * Obtiene una lectura única con getCurrentPosition().
 */
function obtenerUbicacionUnica() {
  if (!verificarSoporteGeolocalizacion()) return;

  mostrarEstado('Consultando coordenadas GPS...', 'info');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      manejarPosicion(pos, false);
      mostrarEstado('Ubicación obtenida correctamente.', 'ok');
    },
    manejarErrorGeolocalizacion,
    GEO_OPTIONS
  );
}

/**
 * Inicia o detiene el rastreo continuo mediante watchPosition() / clearWatch().
 */
function alternarRastreoContinuo() {
  if (!verificarSoporteGeolocalizacion()) return;

  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
    btnRastrear.textContent = 'Iniciar Rastreo Continuo';
    btnRastrear.classList.remove('tracking-active');
    mostrarEstado('Rastreo continuo detenido.', 'info');
    return;
  }

  trackPoints = [];
  if (map && trackPolyline) {
    map.removeLayer(trackPolyline);
    trackPolyline = null;
  }

  mostrarEstado('Rastreo continuo activo. Esperando cambios de posición...', 'info');
  btnRastrear.textContent = 'Detener Rastreo Continuo';
  btnRastrear.classList.add('tracking-active');

  watchId = navigator.geolocation.watchPosition(
    (pos) => {
      manejarPosicion(pos, true);
      mostrarEstado('Rastreo continuo activo (posición actualizada).', 'ok');
    },
    (err) => {
      manejarErrorGeolocalizacion(err);
    },
    GEO_OPTIONS
  );
}

/**
 * Registra el Service Worker en la raíz para habilitar caché e instalación PWA.
 */
function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    swEstadoEl.textContent = 'SW: No soportado';
    swEstadoEl.className = 'badge badge-warn';
    return;
  }

  window.addEventListener('load', async () => {
    try {
      const registro = await navigator.serviceWorker.register('./sw.js');
      swEstadoEl.textContent = registro.active
        ? 'SW: Activo'
        : 'SW: Registrado';
      swEstadoEl.className = 'badge badge-ok';
    } catch (error) {
      swEstadoEl.textContent = 'SW: Error';
      swEstadoEl.className = 'badge badge-warn';
      console.error('Error al registrar Service Worker:', error);
    }
  });
}

// Eventos de la interfaz
btnUbicar.addEventListener('click', obtenerUbicacionUnica);
btnRastrear.addEventListener('click', alternarRastreoContinuo);
btnVibrar.addEventListener('click', () => {
  if (activarVibracion([200, 100, 200])) {
    mostrarEstado('Vibración ejecutada mediante Vibration API.', 'ok');
  }
});
btnLimpiarDestino.addEventListener('click', limpiarDestino);

// Inicialización al cargar el DOM
document.addEventListener('DOMContentLoaded', () => {
  inicializarMapa();
});
registrarServiceWorker();
