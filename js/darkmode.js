// ============================================================
// darkmode.js - Toggle modo oscuro persistente
// ============================================================

// Aplicar preferencia guardada ANTES de que se pinte la página
// (evita el "flash" de modo claro al cargar)
(function () {
    if (localStorage.getItem("darkmode") === "true") {
        document.body.classList.add("dark");
    }
})();

// Inicializar botón toggle cuando el DOM esté listo
document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("btnDarkMode");
    if (!btn) return;

    // Setear ícono inicial
    actualizarIcono(btn);

    btn.addEventListener("click", () => {
        document.body.classList.toggle("dark");
        const isDark = document.body.classList.contains("dark");
        localStorage.setItem("darkmode", isDark);
        actualizarIcono(btn);
    });
});

function actualizarIcono(btn) {
    const isDark = document.body.classList.contains("dark");
    btn.textContent = isDark ? "☀️" : "🌙";
    btn.title = isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
}