// vozMateriales.js — compatibilidad: reexporta el resolver desde el módulo
// de Inteligencia de Materiales (única fuente de verdad: prioridad histórico >
// inventario > IA). cotizarPorVoz y bidaiAnalizar siguen importando desde aquí.
export { resolverCostosMateriales, historialMaterial, historialFromData } from './materialInteligencia.js';