// ============================================================
// detalle.js - Detalle de sesión + mapa + gráfico + PDF + CSV
// ============================================================

import { auth, db, NORMATIVA } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { ref, get, update, remove } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

let sesionActual = null;
let usuarioActual = null;
let sessionKey = null;
let mapa = null;

// ── Obtener key de la URL ─────────────────────────────────────
const params = new URLSearchParams(window.location.search);
sessionKey = params.get("key");

if (!sessionKey) {
    window.location.href = "historial.html";
}

// ── Proteger página ───────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }
    usuarioActual = user;
    document.getElementById("userAvatar").src = user.photoURL || "";
    document.getElementById("userName").textContent = user.displayName || user.email;
    await cargarSesion(user.uid);
});

// ── Cerrar sesión ─────────────────────────────────────────────
window.cerrarSesion = async () => {
    await signOut(auth);
    window.location.href = "index.html";
};

// ── Cargar sesión desde Firebase ──────────────────────────────
async function cargarSesion(uid) {
    const sesionRef = ref(db, `/sesiones/${uid}/${sessionKey}`);
    const snapshot = await get(sesionRef);

    if (!snapshot.exists()) {
        alert("Sesión no encontrada.");
        window.location.href = "historial.html";
        return;
    }

    sesionActual = snapshot.val();
    sesionActual._key = sessionKey;

    document.getElementById("loadingMsg").style.display = "none";
    document.getElementById("contenido").style.display = "block";

    renderInfo();
    renderStats();
    await renderMapa();
    renderGrafico();
}

// ── Renderizar info general ───────────────────────────────────
function renderInfo() {
    const s = sesionActual;
    const nivel = NORMATIVA.clasificar(s.avgLux || 0);

    document.getElementById("infoTecnico").textContent = s.tecnico || s.email || "N/A";

    const inicio = s.inicio ? new Date(s.inicio * 1000) : null;
    const fin = s.fin ? new Date(s.fin * 1000) : null;

    document.getElementById("infoInicio").textContent = inicio
        ? inicio.toLocaleDateString("es-AR") + " " + inicio.toLocaleTimeString("es-AR")
        : "N/A";

    document.getElementById("infoFin").textContent = fin
        ? fin.toLocaleDateString("es-AR") + " " + fin.toLocaleTimeString("es-AR")
        : "En curso";

    document.getElementById("infoDuracion").textContent = formatDuracion(s.duracion || 0);

    document.getElementById("infoNivel").innerHTML = `
        <span class="badge" style="background:${nivel.color}22;color:${nivel.color};border:1px solid ${nivel.color}44;padding:0.3rem 0.75rem;">
            ${nivel.emoji} ${nivel.label} — ${nivel.descripcion}
        </span>`;

    document.getElementById("txtObservaciones").value = s.observaciones || "";
}

// ── Renderizar estadísticas ───────────────────────────────────
function renderStats() {
    const s = sesionActual;
    document.getElementById("statAvg").textContent = (s.avgLux || 0).toFixed(1);
    document.getElementById("statMin").textContent = (s.minLux || 0).toFixed(1);
    document.getElementById("statMax").textContent = (s.maxLux || 0).toFixed(1);
}

// ── Renderizar mapa ───────────────────────────────────────────
async function renderMapa() {
    const s = sesionActual;
    if (!s.ubicacion || !s.ubicacion.lat) return;

    document.getElementById("mapaCard").style.display = "block";

    const lat = s.ubicacion.lat;
    const lng = s.ubicacion.lng;

    // Obtener dirección via Nominatim (gratuito)
    let direccion = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
    try {
        const resp = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=es`
        );
        const data = await resp.json();
        if (data && data.display_name) direccion = data.display_name;
    } catch (e) {
        console.warn("No se pudo obtener la dirección:", e);
    }

    document.getElementById("coordenadas").innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:flex-start;">
            <span>📍 <strong>Lat:</strong> ${lat.toFixed(6)}, <strong>Lng:</strong> ${lng.toFixed(6)}</span>
            <span style="color:var(--text-muted);">|</span>
            <span style="color:var(--text-muted);font-size:0.82rem;">📬 ${direccion.split(",").slice(0,4).join(",")}</span>
        </div>`;

    // Capas del mapa
    const capaCalles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors", maxZoom: 19
    });
    const capaSatelite = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        attribution: "© Esri, Maxar", maxZoom: 19
    });

    // Inicializar mapa
    mapa = L.map("mapa", { layers: [capaCalles] }).setView([lat, lng], 17);

    // Control de capas
    L.control.layers(
        { "🗺️ Calles": capaCalles, "🛰️ Satélite": capaSatelite },
        {}, { position: "topright" }
    ).addTo(mapa);

    // Círculo de precisión GPS
    L.circle([lat, lng], {
        radius: 15,
        color: "#3b82f6",
        fillColor: "#3b82f6",
        fillOpacity: 0.15,
        weight: 2
    }).addTo(mapa);

    // Marcador personalizado
    const icono = L.divIcon({
        html: `<div style="
            background:#1e40af;width:36px;height:36px;
            border-radius:50% 50% 50% 0;transform:rotate(-45deg);
            border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4);
            display:flex;align-items:center;justify-content:center;">
            <span style="transform:rotate(45deg);font-size:16px;">💡</span>
        </div>`,
        className: "", iconSize: [36, 36], iconAnchor: [18, 36], popupAnchor: [0, -38]
    });

    const nivel = NORMATIVA.clasificar(s.avgLux || 0);
    L.marker([lat, lng], { icon: icono }).addTo(mapa)
        .bindPopup(`
            <div style="font-family:system-ui;min-width:180px;">
                <div style="font-weight:700;font-size:1rem;margin-bottom:0.4rem;">💡 Medición de iluminancia</div>
                <div style="color:#64748b;font-size:0.82rem;margin-bottom:0.5rem;">${direccion.split(",").slice(0,3).join(",")}</div>
                <hr style="border:none;border-top:1px solid #e2e8f0;margin:0.4rem 0;">
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.3rem;font-size:0.85rem;">
                    <span style="color:#64748b;">Promedio</span><strong>${(s.avgLux||0).toFixed(1)} lux</strong>
                    <span style="color:#64748b;">Nivel</span><span style="color:${nivel.color};font-weight:600;">${nivel.emoji} ${nivel.label}</span>
                    <span style="color:#64748b;">Técnico</span><span>${s.tecnico || "N/A"}</span>
                    <span style="color:#64748b;">Fecha</span><span>${s.inicio ? new Date(s.inicio*1000).toLocaleDateString("es-AR") : "N/A"}</span>
                </div>
            </div>`, { maxWidth: 260 })
        .openPopup();

    // Botón pantalla completa
    const btnFS = L.control({ position: "topleft" });
    btnFS.onAdd = () => {
        const btn = L.DomUtil.create("button", "");
        btn.innerHTML = "⛶";
        btn.title = "Pantalla completa";
        btn.style.cssText = `
            background:white;border:2px solid rgba(0,0,0,0.2);
            border-radius:4px;width:34px;height:34px;
            font-size:18px;cursor:pointer;
            display:flex;align-items:center;justify-content:center;`;
        L.DomEvent.on(btn, "click", toggleFullscreen);
        return btn;
    };
    btnFS.addTo(mapa);

    // Actualizar mapa al cambiar fullscreen
    document.addEventListener("fullscreenchange", () => {
        setTimeout(() => { if (mapa) mapa.invalidateSize(); }, 200);
    });
}

// ── Pantalla completa (API nativa del navegador) ──────────────
window.toggleFullscreen = function () {
    const mapaEl = document.getElementById("mapa");
    if (!document.fullscreenElement) {
        mapaEl.requestFullscreen().catch(err => console.warn("Fullscreen error:", err));
    } else {
        document.exitFullscreen();
    }
};

window.salirFullscreen = function () {
    if (document.fullscreenElement) document.exitFullscreen();
};

// ── Renderizar gráfico ────────────────────────────────────────
function renderGrafico() {
    const s = sesionActual;
    if (!s.lecturas) return;

    const lecturas = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
    if (lecturas.length === 0) return;

    document.getElementById("graficoCard").style.display = "block";

    const labels = lecturas.map((l, i) =>
        l.timestamp ? new Date(l.timestamp * 1000).toLocaleTimeString("es-AR") : `#${i+1}`
    );
    const valores = lecturas.map(l => l.lux || 0);

    new Chart(document.getElementById("graficoLux").getContext("2d"), {
        type: "line",
        data: {
            labels,
            datasets: [{
                label: "Lux",
                data: valores,
                borderColor: "#3b82f6",
                backgroundColor: "rgba(59,130,246,0.1)",
                tension: 0.3,
                fill: true,
                pointRadius: lecturas.length > 50 ? 0 : 3
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: c => `${c.parsed.y.toFixed(1)} lux` } }
            },
            scales: {
                y: { beginAtZero: true, title: { display: true, text: "Lux" } },
                x: { ticks: { maxTicksLimit: 10, maxRotation: 0 } }
            }
        }
    });
}

// ── Guardar observaciones ─────────────────────────────────────
window.guardarObservaciones = async () => {
    const obs = document.getElementById("txtObservaciones").value.trim();
    const sesionRef = ref(db, `/sesiones/${usuarioActual.uid}/${sessionKey}`);
    try {
        await update(sesionRef, { observaciones: obs });
        sesionActual.observaciones = obs;
        mostrarToast("✅ Observaciones guardadas");
    } catch (e) {
        mostrarToast("❌ Error al guardar", true);
    }
};

// ── Eliminar sesión ───────────────────────────────────────────
window.eliminarSesion = async () => {
    if (!confirm("¿Eliminar esta sesión? Esta acción no se puede deshacer.")) return;
    const sesionRef = ref(db, `/sesiones/${usuarioActual.uid}/${sessionKey}`);
    try {
        await remove(sesionRef);
        window.location.href = "historial.html";
    } catch (e) {
        mostrarToast("❌ Error al eliminar", true);
    }
};

// ── Exportar CSV ──────────────────────────────────────────────
window.exportarCSV = () => {
    const s = sesionActual;
    const nivel = NORMATIVA.clasificar(s.avgLux || 0);

    let csv = "Campo,Valor\n";
    csv += `Técnico,${s.tecnico || s.email || "N/A"}\n`;
    csv += `Inicio,${s.inicio ? new Date(s.inicio*1000).toLocaleString("es-AR") : "N/A"}\n`;
    csv += `Fin,${s.fin ? new Date(s.fin*1000).toLocaleString("es-AR") : "N/A"}\n`;
    csv += `Duración,${formatDuracion(s.duracion || 0)}\n`;
    csv += `Promedio Lux,${(s.avgLux||0).toFixed(2)}\n`;
    csv += `Mínimo Lux,${(s.minLux||0).toFixed(2)}\n`;
    csv += `Máximo Lux,${(s.maxLux||0).toFixed(2)}\n`;
    csv += `Nivel,${nivel.label}\n`;
    csv += `Descripción,${nivel.descripcion}\n`;
    csv += `Latitud,${s.ubicacion?.lat || "N/A"}\n`;
    csv += `Longitud,${s.ubicacion?.lng || "N/A"}\n`;
    csv += `Observaciones,${(s.observaciones||"").replace(/,/g,";")}\n`;
    csv += `Normativa,Decreto 351/79 + IRAM-AADL J20-06\n`;

    if (s.lecturas) {
        csv += "\nHora,Lux\n";
        const lects = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
        lects.forEach(l => {
            const hora = l.timestamp ? new Date(l.timestamp*1000).toLocaleTimeString("es-AR") : "N/A";
            csv += `${hora},${(l.lux||0).toFixed(2)}\n`;
        });
    }

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LuxSensor_${sessionKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
};

// ── Exportar PDF ──────────────────────────────────────────────
window.exportarPDF = () => {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const s = sesionActual;
    const nivel = NORMATIVA.clasificar(s.avgLux || 0);
    const margen = 15, ancho = 180;
    let y = 15;

    // Encabezado azul
    doc.setFillColor(30, 64, 175);
    doc.rect(0, 0, 210, 35, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20); doc.setFont("helvetica", "bold");
    doc.text("LuxSensor", margen, 15);
    doc.setFontSize(11); doc.setFont("helvetica", "normal");
    doc.text("Reporte de Medición de Iluminancia", margen, 25);
    doc.setFontSize(9);
    doc.text(`Generado: ${new Date().toLocaleString("es-AR")}`, margen, 32);
    y = 45; doc.setTextColor(0, 0, 0);

    const seccion = (titulo) => {
        doc.setFillColor(241, 245, 249);
        doc.rect(margen, y, ancho, 8, "F");
        doc.setFontSize(11); doc.setFont("helvetica", "bold");
        doc.setTextColor(30, 58, 138);
        doc.text(titulo, margen + 3, y + 5.5);
        y += 12; doc.setTextColor(0,0,0);
    };

    const fila = (label, valor) => {
        doc.setFont("helvetica", "bold"); doc.setFontSize(10);
        doc.text(label, margen, y);
        doc.setFont("helvetica", "normal");
        doc.text(String(valor), margen + 45, y);
        y += 7;
    };

    // Info sesión
    seccion("INFORMACIÓN DE LA SESIÓN");
    fila("Técnico:", s.tecnico || s.email || "N/A");
    fila("Inicio:", s.inicio ? new Date(s.inicio*1000).toLocaleString("es-AR") : "N/A");
    fila("Fin:", s.fin ? new Date(s.fin*1000).toLocaleString("es-AR") : "N/A");
    fila("Duración:", formatDuracion(s.duracion || 0));
    fila("GPS:", s.ubicacion ? `${s.ubicacion.lat.toFixed(5)}, ${s.ubicacion.lng.toFixed(5)}` : "No disponible");
    y += 5;

    // Resultados
    seccion("RESULTADOS DE ILUMINANCIA");
    fila("Clasificación:", `${nivel.label} — ${nivel.descripcion}`);
    fila("Promedio:", `${(s.avgLux||0).toFixed(2)} lux`);
    fila("Mínimo:", `${(s.minLux||0).toFixed(2)} lux`);
    fila("Máximo:", `${(s.maxLux||0).toFixed(2)} lux`);
    fila("Cumple normativa:", nivel.cumple ? "SI" : "NO");
    y += 5;

    // Observaciones
    if (s.observaciones) {
        seccion("OBSERVACIONES");
        doc.setFont("helvetica", "normal"); doc.setFontSize(10);
        const lineas = doc.splitTextToSize(s.observaciones, ancho);
        doc.text(lineas, margen, y);
        y += lineas.length * 6 + 5;
    }

    // Lecturas
    if (s.lecturas) {
        const lects = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
        if (lects.length > 0) {
            if (y > 220) { doc.addPage(); y = 20; }
            seccion(`TABLA DE LECTURAS (${lects.length} registros)`);

            doc.setFillColor(30, 64, 175); doc.rect(margen, y, ancho, 7, "F");
            doc.setTextColor(255,255,255); doc.setFontSize(9);
            doc.text("Hora", margen+3, y+5);
            doc.text("Lux", margen+60, y+5);
            doc.text("Nivel", margen+100, y+5);
            y += 9; doc.setTextColor(0,0,0);

            lects.slice(0, 40).forEach((l, i) => {
                if (y > 270) { doc.addPage(); y = 20; }
                if (i % 2 === 0) {
                    doc.setFillColor(248,250,252);
                    doc.rect(margen, y-4, ancho, 7, "F");
                }
                const hora = l.timestamp ? new Date(l.timestamp*1000).toLocaleTimeString("es-AR") : `#${i+1}`;
                const niv = NORMATIVA.clasificar(l.lux||0);
                doc.setFontSize(8);
                doc.text(hora, margen+3, y);
                doc.text(`${(l.lux||0).toFixed(1)} lux`, margen+60, y);
                doc.text(niv.label, margen+100, y);
                y += 7;
            });

            if (lects.length > 40) {
                doc.setFontSize(8); doc.setTextColor(100,116,139);
                doc.text(`... y ${lects.length-40} lecturas mas. Exporta el CSV para verlas todas.`, margen, y+5);
            }
        }
    }

    // Pie de página
    const total = doc.internal.getNumberOfPages();
    for (let i = 1; i <= total; i++) {
        doc.setPage(i);
        doc.setFontSize(8); doc.setTextColor(148,163,184);
        doc.text(NORMATIVA.referencia, margen, 290);
        doc.text(`Pagina ${i} de ${total}`, 175, 290);
    }

    doc.save(`LuxSensor_${sessionKey}.pdf`);
    mostrarToast("PDF generado exitosamente");
};

// ── Helpers ───────────────────────────────────────────────────
function formatDuracion(seg) {
    const h = Math.floor(seg/3600).toString().padStart(2,"0");
    const m = Math.floor((seg%3600)/60).toString().padStart(2,"0");
    const s = (seg%60).toString().padStart(2,"0");
    return `${h}:${m}:${s}`;
}

function mostrarToast(msg, esError = false) {
    const toast = document.createElement("div");
    toast.textContent = msg;
    toast.style.cssText = `
        position:fixed;bottom:1.5rem;right:1.5rem;
        background:${esError ? "#ef4444" : "#22c55e"};
        color:white;padding:0.75rem 1.25rem;
        border-radius:10px;font-weight:600;
        box-shadow:0 4px 12px rgba(0,0,0,0.2);
        z-index:9999;font-size:0.9rem;`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}