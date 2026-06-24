// ============================================================
// auth.js - Manejo de autenticación con Google
// ============================================================

import { auth, googleProvider } from "./firebase-config.js";
import {
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

// ── Login con Google ──────────────────────────────────────────
export async function loginConGoogle() {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        return result.user;
    } catch (error) {
        console.error("Error al iniciar sesión:", error);
        throw error;
    }
}

// ── Logout ────────────────────────────────────────────────────
export async function cerrarSesion() {
    try {
        await signOut(auth);
        window.location.href = "index.html";
    } catch (error) {
        console.error("Error al cerrar sesión:", error);
    }
}

// ── Observador de estado de autenticación ────────────────────
export function observarAuth(callback) {
    return onAuthStateChanged(auth, callback);
}

// ── Obtener usuario actual ────────────────────────────────────
export function getUsuarioActual() {
    return auth.currentUser;
}

// ── Proteger páginas (redirige a login si no está autenticado) ──
export function protegerPagina() {
    return new Promise((resolve) => {
        const unsubscribe = onAuthStateChanged(auth, (user) => {
            unsubscribe();
            if (!user) {
                window.location.href = "index.html";
            } else {
                resolve(user);
            }
        });
    });
}

// ============================================================
// Lógica de la página de LOGIN (index.html)
// ============================================================
const btnLogin = document.getElementById("btnGoogleLogin");
const errorDiv = document.getElementById("loginError");

if (btnLogin) {
    // Si ya está logueado, redirigir al dashboard
    onAuthStateChanged(auth, (user) => {
        if (user) {
            window.location.href = "dashboard.html";
        }
    });

    btnLogin.addEventListener("click", async () => {
        btnLogin.disabled = true;
        btnLogin.textContent = "Iniciando sesión...";

        try {
            await loginConGoogle();
            // onAuthStateChanged se encarga de redirigir
        } catch (error) {
            btnLogin.disabled = false;
            btnLogin.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                Iniciar sesión con Google`;

            if (errorDiv) {
                errorDiv.textContent = "Error al iniciar sesión. Intentá de nuevo.";
                errorDiv.classList.remove("hidden");
            }
        }
    });
}