// ============================================================
// historial.js - Lista de sesiones con filtros
// ============================================================

import { auth, db, NORMATIVA } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

let todasLasSesiones = [];

// ── Proteger página ───────────────────────────────────────────
onAuthStateChanged(auth, (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }
    document.getElementById("userAvatar").src = user.photoURL || "";
    document.getElementById("userName").textContent = user.displayName || user.email;

    cargarSesiones(user.uid);
});

// ── Cerrar sesión ─────────────────────────────────────────────
window.cerrarSesion = async () => {
    const { signOut: so } = await import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js");
    await so(auth);
    window.location.href = "index.html";
};

// ── Cargar sesiones desde Firebase ───────────────────────────
function cargarSesiones(uid) {
    const sesionesRef = ref(db, `/sesiones/${uid}`);

    onValue(sesionesRef, (snapshot) => {
        todasLasSesiones = [];

        if (snapshot.exists()) {
            snapshot.forEach((child) => {
                const s = child.val();
                s._key = child.key;
                todasLasSesiones.push(s);
            });

            // Ordenar por inicio descendente (más reciente primero)
            todasLasSesiones.sort((a, b) => (b.inicio || 0) - (a.inicio || 0));
        }

        document.getElementById("loadingMsg").style.display = "none";
        aplicarFiltros();
    });
}

// ── Aplicar filtros ───────────────────────────────────────────
function aplicarFiltros() {
    const buscar = document.getElementById("txtBuscar").value.toLowerCase();
    const fecha = document.getElementById("filtroFecha").value;
    const lux = document.getElementById("filtroLux").value;

    const filtradas = todasLasSesiones.filter(s => {
        // Filtro texto
        if (buscar && !(s.observaciones || "").toLowerCase().includes(buscar)) return false;

        // Filtro fecha
        if (fecha) {
            const d = new Date((s.inicio || 0) * 1000);
            const dStr = d.toISOString().split("T")[0];
            if (dStr !== fecha) return false;
        }

        // Filtro lux
        if (lux) {
            const [min, max] = lux.split("-").map(Number);
            const avg = s.avgLux || 0;
            if (avg < min || avg >= max) return false;
        }

        return true;
    });

    renderTabla(filtradas);
}

// ── Renderizar tabla ──────────────────────────────────────────
function renderTabla(sesiones) {
    const tbody = document.getElementById("tablaBody");
    const tableContainer = document.getElementById("tableContainer");
    const emptyMsg = document.getElementById("emptyMsg");

    tbody.innerHTML = "";

    if (sesiones.length === 0) {
        tableContainer.style.display = "none";
        emptyMsg.style.display = "block";
        return;
    }

    tableContainer.style.display = "block";
    emptyMsg.style.display = "none";

    sesiones.forEach(s => {
        const inicio = s.inicio ? new Date(s.inicio * 1000) : null;
        const fechaStr = inicio
            ? inicio.toLocaleDateString("es-AR") + " " + inicio.toLocaleTimeString("es-AR")
            : "N/A";

        const duracion = formatDuracion(s.duracion || 0);
        const nivel = NORMATIVA.clasificar(s.avgLux || 0);
        const tieneGPS = s.ubicacion && s.ubicacion.lat;

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${fechaStr}</td>
            <td>⏱ ${duracion}</td>
            <td><strong>${(s.avgLux || 0).toFixed(1)}</strong> lux</td>
            <td>${(s.minLux || 0).toFixed(1)}</td>
            <td>${(s.maxLux || 0).toFixed(1)}</td>
            <td>
                <span class="badge" style="background:${nivel.color}22;color:${nivel.color};border:1px solid ${nivel.color}44;">
                    ${nivel.emoji} ${nivel.label}
                </span>
            </td>
            <td>${tieneGPS ? "📍 Sí" : "❌ No"}</td>
            <td>
                <button class="btn btn-outline" style="padding:0.35rem 0.75rem;font-size:0.8rem;"
                    onclick="verDetalle('${s._key}')">
                    👁 Ver
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// ── Ver detalle ───────────────────────────────────────────────
window.verDetalle = (key) => {
    window.location.href = `detalle.html?key=${key}`;
};

// ── Limpiar filtros ───────────────────────────────────────────
window.limpiarFiltros = () => {
    document.getElementById("txtBuscar").value = "";
    document.getElementById("filtroFecha").value = "";
    document.getElementById("filtroLux").value = "";
    aplicarFiltros();
};

// ── Escuchar cambios en filtros ───────────────────────────────
document.getElementById("txtBuscar").addEventListener("input", aplicarFiltros);
document.getElementById("filtroFecha").addEventListener("change", aplicarFiltros);
document.getElementById("filtroLux").addEventListener("change", aplicarFiltros);

// ── Formatear duración ────────────────────────────────────────
function formatDuracion(seg) {
    const h = Math.floor(seg / 3600).toString().padStart(2, "0");
    const m = Math.floor((seg % 3600) / 60).toString().padStart(2, "0");
    const s = (seg % 60).toString().padStart(2, "0");
    return `${h}:${m}:${s}`;
}