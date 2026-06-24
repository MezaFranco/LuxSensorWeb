// ============================================================
// firebase-config.js
// Configuración central de Firebase para toda la app web
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

// ⚠️ Reemplazá estos valores con los de tu proyecto Firebase
// Firebase Console → Configuración del proyecto → Tus apps → Web
const firebaseConfig = {
    apiKey: "AIzaSyCPoGzzx0MACgxWmUnB7_6vyhu0-d6xmYY",
    authDomain: "luxsensorvm.firebaseapp.com",
    databaseURL: "https://luxsensorvm-default-rtdb.firebaseio.com",
    projectId: "luxsensorvm",
    storageBucket: "luxsensorvm.firebasestorage.app",
    messagingSenderId: "773137584667",
    appId: "1:773137584667:web:9b9ecf56e5de72115c9ebe",
    measurementId: "G-MP4DE1ZGE1"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const googleProvider = new GoogleAuthProvider();

// ============================================================
// NORMATIVA ARGENTINA - Decreto 351/79 + IRAM-AADL J20-06
// ============================================================
export const NORMATIVA = {
    niveles: [
        {
            min: 0,
            max: 100,
            label: "Insuficiente",
            descripcion: "Visión ocasional solamente",
            color: "#ef4444",
            emoji: "❌",
            cumple: false
        },
        {
            min: 100,
            max: 300,
            label: "Básico",
            descripcion: "Tareas simples, depósitos, lugares de poco tránsito",
            color: "#f59e0b",
            emoji: "🟡",
            cumple: true
        },
        {
            min: 300,
            max: 750,
            label: "Moderado",
            descripcion: "Trabajos de oficina, lectura, escritura, archivo",
            color: "#22c55e",
            emoji: "🟢",
            cumple: true
        },
        {
            min: 750,
            max: 1500,
            label: "Óptimo",
            descripcion: "Trabajos finos mecánicos, montaje, inspección",
            color: "#3b82f6",
            emoji: "🔵",
            cumple: true
        },
        {
            min: 1500,
            max: 5000,
            label: "Alto",
            descripcion: "Trabajos muy finos, electrónica, costura oscura",
            color: "#8b5cf6",
            emoji: "🟣",
            cumple: true
        },
        {
            min: 5000,
            max: Infinity,
            label: "Especial",
            descripcion: "Casos especiales: quirófanos, cirugía",
            color: "#64748b",
            emoji: "⚪",
            cumple: true
        }
    ],

    // Obtener clasificación para un valor de lux
    clasificar(lux) {
        return this.niveles.find(n => lux >= n.min && lux < n.max) || this.niveles[0];
    },

    // Referencia normativa completa
    referencia: "Decreto N° 351/79 - Ley N° 19.587 de Higiene y Seguridad en el Trabajo (Cap. 12) + IRAM-AADL J20-06"
};

export { app, auth, db, googleProvider };