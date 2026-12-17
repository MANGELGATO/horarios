/**
 * Script: upload-horarios.mjs
 * Reemplaza las colecciones 'horarios' (Plan Normal) y 'horarios_mixto' (Modalidad Mixta B1+B2)
 * en Firestore con los registros verificados del ciclo 2027A.
 * Uso: node scripts/upload-horarios.mjs
 */
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import admin from 'firebase-admin';
import { horarios } from '../src/data/horarios2027A.js';
import { horariosMixto } from '../src/data/horariosMixto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const keyPath =
  process.env.GOOGLE_APPLICATION_CREDENTIALS ||
  path.join(__dirname, 'horarios-ccd-firebase-adminsdk-fbsvc-e2e3b8cba6.json');
const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf-8'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function limpiarColeccion(nombre) {
  console.log(`Borrando registros viejos de '${nombre}'...`);
  const snap = await db.collection(nombre).get();

  const CHUNK = 500;
  for (let i = 0; i < snap.docs.length; i += CHUNK) {
    const batch = db.batch();
    snap.docs.slice(i, i + CHUNK).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  console.log(`  OK: ${snap.docs.length} registros eliminados de '${nombre}'.`);
}

async function subirColeccion(nombre, lista, esMixto = false) {
  console.log(`Subiendo ${lista.length} horarios del ciclo 2027A a '${nombre}'...`);
  const colRef = db.collection(nombre);

  const CHUNK = 500;
  for (let i = 0; i < lista.length; i += CHUNK) {
    const chunk = lista.slice(i, i + CHUNK);
    const batch = db.batch();
    chunk.forEach((h) => {
      const ref = colRef.doc();
      const payload = {
        carrera: h.carrera || '',
        carreraLabel: h.carrera || '',
        turno: h.turno || '',
        turnoLabel: h.turno || '',
        grupo: h.grupo || '',
        grupoLabel: h.grupo || '',
        dia: h.dia || '',
        diaVirtual: h.diaVirtual || '',
        bloque: Number(h.bloque || 1),
        bloqueNumero: Number(h.bloque || 1),
        materia: h.materia || '',
        materiaLabel: h.materia || '',
        profesor: h.profesor || '',
        profesorLabel: h.profesor || '',
        salon: h.salon || '',
        salonLabel: h.salon || '',
        proyector: h.proyector || '',
        proyectorAsignado: h.proyector || '',
        requiereProyector: Boolean(h.proyector),
        ciclo: '2027A',
      };
      if (esMixto) {
        payload.bloqueMixto = Number(h.bloqueMixto || 1);
      }
      batch.set(ref, payload);
    });
    await batch.commit();
    console.log(`  ${Math.min(i + CHUNK, lista.length)} / ${lista.length} subidos`);
  }
  console.log(`Colección '${nombre}' actualizada exitosamente.`);
}

async function main() {
  try {
    await limpiarColeccion('horarios');
    await subirColeccion('horarios', horarios, false);

    await limpiarColeccion('horarios_mixto');
    await subirColeccion('horarios_mixto', horariosMixto, true);

    await db.doc('config/sistema').set(
      {
        ciclo: 'Ciclo 2027A',
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    console.log('¡Ciclo 2027A (Normal + Mixto) subido exitosamente!');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();
