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
    renderMapa();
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

    const nivelEl = document.getElementById("infoNivel");
    nivelEl.innerHTML = `<span class="badge" style="background:${nivel.color}22;color:${nivel.color};border:1px solid ${nivel.color}44;padding:0.3rem 0.75rem;">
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
function renderMapa() {
    const s = sesionActual;
    if (!s.ubicacion || !s.ubicacion.lat) return;

    document.getElementById("mapaCard").style.display = "block";
    document.getElementById("coordenadas").textContent =
        `📍 Lat: ${s.ubicacion.lat.toFixed(6)}, Lng: ${s.ubicacion.lng.toFixed(6)}`;

    // Inicializar Leaflet
    mapa = L.map("mapa").setView([s.ubicacion.lat, s.ubicacion.lng], 16);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors"
    }).addTo(mapa);

    // Marcador
    const marcador = L.marker([s.ubicacion.lat, s.ubicacion.lng]).addTo(mapa);
    marcador.bindPopup(`
        <strong>Medición de iluminancia</strong><br>
        Promedio: ${(s.avgLux || 0).toFixed(1)} lux<br>
        Técnico: ${s.tecnico || "N/A"}<br>
        Fecha: ${s.inicio ? new Date(s.inicio * 1000).toLocaleDateString("es-AR") : "N/A"}
    `).openPopup();
}

// ── Renderizar gráfico ────────────────────────────────────────
function renderGrafico() {
    const s = sesionActual;
    if (!s.lecturas || s.lecturas.length === 0) return;

    document.getElementById("graficoCard").style.display = "block";

    const lecturas = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
    const labels = lecturas.map((l, i) => {
        if (l.timestamp) {
            return new Date(l.timestamp * 1000).toLocaleTimeString("es-AR");
        }
        return `#${i + 1}`;
    });
    const valores = lecturas.map(l => l.lux || 0);

    const ctx = document.getElementById("graficoLux").getContext("2d");
    new Chart(ctx, {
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
                tooltip: {
                    callbacks: {
                        label: (ctx) => `${ctx.parsed.y.toFixed(1)} lux`
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: { display: true, text: "Lux" }
                },
                x: {
                    ticks: {
                        maxTicksLimit: 10,
                        maxRotation: 0
                    }
                }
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
    const inicio = s.inicio ? new Date(s.inicio * 1000).toLocaleString("es-AR") : "N/A";
    const fin = s.fin ? new Date(s.fin * 1000).toLocaleString("es-AR") : "N/A";
    const nivel = NORMATIVA.clasificar(s.avgLux || 0);

    let csv = "Campo,Valor\n";
    csv += `Técnico,${s.tecnico || s.email || "N/A"}\n`;
    csv += `Inicio,${inicio}\n`;
    csv += `Fin,${fin}\n`;
    csv += `Duración,${formatDuracion(s.duracion || 0)}\n`;
    csv += `Promedio Lux,${(s.avgLux || 0).toFixed(2)}\n`;
    csv += `Mínimo Lux,${(s.minLux || 0).toFixed(2)}\n`;
    csv += `Máximo Lux,${(s.maxLux || 0).toFixed(2)}\n`;
    csv += `Nivel,${nivel.label}\n`;
    csv += `Descripción,${nivel.descripcion}\n`;
    csv += `Latitud,${s.ubicacion?.lat || "N/A"}\n`;
    csv += `Longitud,${s.ubicacion?.lng || "N/A"}\n`;
    csv += `Observaciones,${(s.observaciones || "").replace(/,/g, ";")}\n`;
    csv += `Normativa,Decreto 351/79 + IRAM-AADL J20-06\n`;

    if (s.lecturas) {
        csv += "\nHora,Lux\n";
        const lecturas = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
        lecturas.forEach(l => {
            const hora = l.timestamp ? new Date(l.timestamp * 1000).toLocaleTimeString("es-AR") : "N/A";
            csv += `${hora},${(l.lux || 0).toFixed(2)}\n`;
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

    const inicio = s.inicio ? new Date(s.inicio * 1000).toLocaleString("es-AR") : "N/A";
    const fin = s.fin ? new Date(s.fin * 1000).toLocaleString("es-AR") : "N/A";

    let y = 15;
    const margen = 15;
    const ancho = 180;

    // ── Encabezado ──
    doc.setFillColor(30, 64, 175);
    doc.rect(0, 0, 210, 35, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    doc.text("💡 LuxSensor", margen, 15);
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    doc.text("Reporte de Medición de Iluminancia", margen, 25);
    doc.setFontSize(9);
    doc.text(`Generado: ${new Date().toLocaleString("es-AR")}`, margen, 32);

    y = 45;
    doc.setTextColor(0, 0, 0);

    // ── Info general ──
    doc.setFillColor(241, 245, 249);
    doc.rect(margen, y, ancho, 8, "F");
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text("INFORMACIÓN DE LA SESIÓN", margen + 3, y + 5.5);
    y += 12;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);

    const filas = [
        ["Técnico:", s.tecnico || s.email || "N/A"],
        ["Inicio:", inicio],
        ["Fin:", fin],
        ["Duración:", formatDuracion(s.duracion || 0)],
        ["Ubicación GPS:", s.ubicacion ? `${s.ubicacion.lat.toFixed(5)}, ${s.ubicacion.lng.toFixed(5)}` : "No disponible"],
    ];

    filas.forEach(([label, valor]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, margen, y);
        doc.setFont("helvetica", "normal");
        doc.text(valor, margen + 40, y);
        y += 7;
    });

    y += 5;

    // ── Resultados ──
    doc.setFillColor(241, 245, 249);
    doc.rect(margen, y, ancho, 8, "F");
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text("RESULTADOS DE ILUMINANCIA", margen + 3, y + 5.5);
    y += 12;

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);

    // Nivel con color
    doc.setFont("helvetica", "bold");
    doc.text("Clasificación:", margen, y);
    doc.setFont("helvetica", "normal");
    doc.text(`${nivel.label} — ${nivel.descripcion}`, margen + 40, y);
    y += 7;

    const statsFilas = [
        ["Promedio:", `${(s.avgLux || 0).toFixed(2)} lux`],
        ["Mínimo:", `${(s.minLux || 0).toFixed(2)} lux`],
        ["Máximo:", `${(s.maxLux || 0).toFixed(2)} lux`],
        ["Cumple normativa:", nivel.cumple ? "✓ SÍ" : "✗ NO"],
    ];

    statsFilas.forEach(([label, valor]) => {
        doc.setFont("helvetica", "bold");
        doc.text(label, margen, y);
        doc.setFont("helvetica", "normal");
        doc.text(valor, margen + 40, y);
        y += 7;
    });

    y += 5;

    // ── Observaciones ──
    if (s.observaciones) {
        doc.setFillColor(241, 245, 249);
        doc.rect(margen, y, ancho, 8, "F");
        doc.setFontSize(11);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(30, 58, 138);
        doc.text("OBSERVACIONES", margen + 3, y + 5.5);
        y += 12;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        const lineas = doc.splitTextToSize(s.observaciones, ancho);
        doc.text(lineas, margen, y);
        y += lineas.length * 6 + 5;
    }

    // ── Lecturas (si hay espacio) ──
    if (s.lecturas) {
        const lecturas = Array.isArray(s.lecturas) ? s.lecturas : Object.values(s.lecturas);
        if (lecturas.length > 0) {
            if (y > 220) { doc.addPage(); y = 20; }

            doc.setFillColor(241, 245, 249);
            doc.rect(margen, y, ancho, 8, "F");
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(30, 58, 138);
            doc.text(`TABLA DE LECTURAS (${lecturas.length} registros)`, margen + 3, y + 5.5);
            y += 12;

            // Encabezado tabla
            doc.setFillColor(30, 64, 175);
            doc.rect(margen, y, ancho, 7, "F");
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(9);
            doc.text("Hora", margen + 3, y + 5);
            doc.text("Lux", margen + 60, y + 5);
            doc.text("Nivel", margen + 100, y + 5);
            y += 9;

            doc.setTextColor(0, 0, 0);
            const maxFilas = Math.min(lecturas.length, 40);
            lecturas.slice(0, maxFilas).forEach((l, i) => {
                if (y > 270) { doc.addPage(); y = 20; }
                if (i % 2 === 0) {
                    doc.setFillColor(248, 250, 252);
                    doc.rect(margen, y - 4, ancho, 7, "F");
                }
                const hora = l.timestamp ? new Date(l.timestamp * 1000).toLocaleTimeString("es-AR") : `#${i+1}`;
                const niv = NORMATIVA.clasificar(l.lux || 0);
                doc.setFontSize(8);
                doc.text(hora, margen + 3, y);
                doc.text(`${(l.lux || 0).toFixed(1)} lux`, margen + 60, y);
                doc.text(niv.label, margen + 100, y);
                y += 7;
            });

            if (lecturas.length > 40) {
                doc.setFontSize(8);
                doc.setTextColor(100, 116, 139);
                doc.text(`... y ${lecturas.length - 40} lecturas más. Exportá el CSV para verlas todas.`, margen, y + 5);
            }
        }
    }

    // ── Pie de página ──
    const totalPaginas = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPaginas; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(NORMATIVA.referencia, margen, 290);
        doc.text(`Página ${i} de ${totalPaginas}`, 175, 290);
    }

    doc.save(`LuxSensor_${sessionKey}.pdf`);
    mostrarToast("📄 PDF generado exitosamente");
};

// ── Helpers ───────────────────────────────────────────────────
function formatDuracion(seg) {
    const h = Math.floor(seg / 3600).toString().padStart(2, "0");
    const m = Math.floor((seg % 3600) / 60).toString().padStart(2, "0");
    const s = (seg % 60).toString().padStart(2, "0");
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
        z-index:9999;font-size:0.9rem;
        animation:fadeIn 0.3s ease;
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}