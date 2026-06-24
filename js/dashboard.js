// ============================================================
// dashboard.js - Lux en tiempo real + gestión de sesiones
// ============================================================

import { auth, db, NORMATIVA } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { ref, onValue, set, push, update } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

// ── Variables globales ────────────────────────────────────────
let usuarioActual = null;
let sessionActiva = false;
let sessionKey = null;
let sessionInicio = null;
let timerInterval = null;
let lecturas = [];
let minLux = Infinity, maxLux = -Infinity, sumLux = 0;
let ubicacionGPS = null;

// ── Proteger página: redirigir si no está logueado ───────────
onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }
    usuarioActual = user;

    // Mostrar datos del usuario en navbar
    document.getElementById("userAvatar").src = user.photoURL || "";
    document.getElementById("userName").textContent = user.displayName || user.email;

    // Comenzar escucha de datos en vivo
    escucharLiveData();
});

// ── Cerrar sesión ─────────────────────────────────────────────
window.cerrarSesion = async () => {
    if (sessionActiva) await finalizarSesion();
    await signOut(auth);
    window.location.href = "index.html";
};

// ── Escuchar datos en tiempo real del Arduino ─────────────────
function escucharLiveData() {
    const liveRef = ref(db, "/live_data/currentLux");

    onValue(liveRef, (snapshot) => {
        if (!snapshot.exists()) return;

        const data = snapshot.val();
        const lux = data.lux ?? 0;
        const timestamp = data.timestamp ?? 0;

        actualizarUI(lux, timestamp);

        // Si hay sesión activa, guardar lectura
        if (sessionActiva && sessionKey) {
            guardarLectura(lux, timestamp);
        }
    });
}

// ── Actualizar UI con nuevo valor de lux ─────────────────────
function actualizarUI(lux, timestamp) {
    // Valor principal
    document.getElementById("luxValue").textContent = lux.toFixed(1);

    // Timestamp formateado
    if (timestamp > 0) {
        const fecha = new Date(timestamp * 1000);
        document.getElementById("luxTimestamp").textContent =
            fecha.toLocaleDateString("es-AR") + " " + fecha.toLocaleTimeString("es-AR");
    }

    // Clasificación según normativa
    const nivel = NORMATIVA.clasificar(lux);
    const clsEl = document.getElementById("luxClasificacion");
    clsEl.textContent = `${nivel.emoji} ${nivel.label}`;
    clsEl.style.background = nivel.color + "22";
    clsEl.style.color = nivel.color;
    clsEl.style.border = `1px solid ${nivel.color}44`;

    document.getElementById("luxDescripcion").textContent = nivel.descripcion;

    // Barras de progreso
    actualizarBarras(lux);
}

// ── Barras de progreso ────────────────────────────────────────
function actualizarBarras(lux) {
    const barras = [
        { id: "barra1", estadoId: "estado1", min: 0,    max: 100  },
        { id: "barra2", estadoId: "estado2", min: 100,  max: 300  },
        { id: "barra3", estadoId: "estado3", min: 300,  max: 750  },
        { id: "barra4", estadoId: "estado4", min: 750,  max: 1500 },
        { id: "barra5", estadoId: "estado5", min: 1500, max: 5000 },
    ];

    barras.forEach(b => {
        const fill = document.getElementById(b.id);
        const estado = document.getElementById(b.estadoId);

        let pct = 0;
        if (lux >= b.max) {
            pct = 100;
        } else if (lux > b.min) {
            pct = ((lux - b.min) / (b.max - b.min)) * 100;
        }

        fill.style.width = pct + "%";

        if (lux >= b.max) {
            estado.textContent = "✅ Cumple";
            estado.style.color = "#16a34a";
        } else if (lux > b.min) {
            estado.textContent = "🟡 Parcial";
            estado.style.color = "#d97706";
        } else {
            estado.textContent = "❌ No alcanza";
            estado.style.color = "#dc2626";
        }
    });
}

// ── INICIAR SESIÓN ────────────────────────────────────────────
window.iniciarSesion = async () => {
    if (sessionActiva) return;

    // Obtener GPS primero
    document.getElementById("btnIniciar").disabled = true;
    document.getElementById("btnIniciar").textContent = "📍 Obteniendo GPS...";

    try {
        ubicacionGPS = await obtenerGPS();
        document.getElementById("gpsInfo").textContent =
            `📍 ${ubicacionGPS.lat.toFixed(5)}, ${ubicacionGPS.lng.toFixed(5)}`;
        document.getElementById("gpsInfo").classList.remove("sin-gps");
    } catch (e) {
        ubicacionGPS = null;
        document.getElementById("gpsInfo").textContent = "📍 GPS no disponible";
    }

    // Inicializar sesión
    sessionActiva = true;
    sessionInicio = Math.floor(Date.now() / 1000);
    lecturas = [];
    minLux = Infinity;
    maxLux = -Infinity;
    sumLux = 0;

    // Guardar sesión inicial en Firebase
    const sesionesRef = ref(db, `/sesiones/${usuarioActual.uid}`);
    const nuevaSesionRef = push(sesionesRef);
    sessionKey = nuevaSesionRef.key;

    const sesionData = {
        tecnico: usuarioActual.displayName || usuarioActual.email,
        email: usuarioActual.email,
        inicio: sessionInicio,
        fin: 0,
        duracion: 0,
        observaciones: "",
        minLux: 0,
        maxLux: 0,
        avgLux: 0,
        ubicacion: ubicacionGPS ? {
            lat: ubicacionGPS.lat,
            lng: ubicacionGPS.lng
        } : null
    };

    await set(nuevaSesionRef, sesionData);

    // Actualizar UI
    document.getElementById("sessionStatus").textContent = "🟢 SESIÓN ACTIVA";
    document.getElementById("sessionStatus").className = "session-status activa";
    document.getElementById("btnIniciar").disabled = true;
    document.getElementById("btnIniciar").textContent = "▶ Iniciar sesión";
    document.getElementById("btnFinalizar").disabled = false;
    document.getElementById("obsContainer").style.display = "block";
    document.getElementById("statsCard").style.display = "block";

    // Iniciar contador
    iniciarTimer();

    console.log("Sesión iniciada:", sessionKey);
};

// ── FINALIZAR SESIÓN ──────────────────────────────────────────
window.finalizarSesion = async () => {
    if (!sessionActiva || !sessionKey) return;

    sessionActiva = false;
    const fin = Math.floor(Date.now() / 1000);
    const duracion = fin - sessionInicio;

    // Calcular estadísticas finales
    const avg = lecturas.length > 0 ? sumLux / lecturas.length : 0;
    const min = lecturas.length > 0 ? minLux : 0;
    const max = lecturas.length > 0 ? maxLux : 0;

    // Actualizar sesión en Firebase
    const sesionRef = ref(db, `/sesiones/${usuarioActual.uid}/${sessionKey}`);
    await update(sesionRef, {
        fin,
        duracion,
        observaciones: document.getElementById("txtObservaciones").value.trim(),
        minLux: min,
        maxLux: max,
        avgLux: parseFloat(avg.toFixed(2))
    });

    // Detener timer
    clearInterval(timerInterval);

    // Resetear UI
    document.getElementById("sessionStatus").textContent = "SIN SESIÓN ACTIVA";
    document.getElementById("sessionStatus").className = "session-status inactiva";
    document.getElementById("sessionTimer").textContent = "00:00:00";
    document.getElementById("btnIniciar").disabled = false;
    document.getElementById("btnFinalizar").disabled = true;
    document.getElementById("obsContainer").style.display = "none";
    document.getElementById("gpsInfo").textContent = "📍 Sin ubicación GPS";
    document.getElementById("gpsInfo").className = "gps-badge sin-gps";

    // Resetear variables
    sessionKey = null;
    sessionInicio = null;
    ubicacionGPS = null;
    lecturas = [];

    console.log("Sesión finalizada. Duración:", duracion, "seg");
};

// ── Guardar lectura individual ────────────────────────────────
function guardarLectura(lux, timestamp) {
    lecturas.push({ lux, timestamp });

    // Actualizar estadísticas
    if (lux < minLux) minLux = lux;
    if (lux > maxLux) maxLux = lux;
    sumLux += lux;

    const avg = sumLux / lecturas.length;

    // Actualizar stats en UI
    document.getElementById("statMin").textContent = minLux.toFixed(1);
    document.getElementById("statMax").textContent = maxLux.toFixed(1);
    document.getElementById("statAvg").textContent = avg.toFixed(1);

    // Actualizar Firebase cada 10 lecturas para no saturar
    if (lecturas.length % 10 === 0) {
        const sesionRef = ref(db, `/sesiones/${usuarioActual.uid}/${sessionKey}`);
        update(sesionRef, {
            minLux: parseFloat(minLux.toFixed(2)),
            maxLux: parseFloat(maxLux.toFixed(2)),
            avgLux: parseFloat(avg.toFixed(2)),
            lecturas: lecturas.slice(-100) // Últimas 100 lecturas
        });
    }
}

// ── Contador de tiempo ────────────────────────────────────────
function iniciarTimer() {
    timerInterval = setInterval(() => {
        const ahora = Math.floor(Date.now() / 1000);
        const elapsed = ahora - sessionInicio;

        const h = Math.floor(elapsed / 3600).toString().padStart(2, "0");
        const m = Math.floor((elapsed % 3600) / 60).toString().padStart(2, "0");
        const s = (elapsed % 60).toString().padStart(2, "0");

        document.getElementById("sessionTimer").textContent = `${h}:${m}:${s}`;
    }, 1000);
}

// ── Obtener GPS ───────────────────────────────────────────────
function obtenerGPS() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("GPS no soportado"));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude
            }),
            (err) => reject(err),
            { timeout: 10000, enableHighAccuracy: true }
        );
    });
}