/**
 * Script: upload-horarios.mjs
 * Borra la coleccion 'horarios' en Firestore y sube todos los registros de horarios2026C.js
 * Uso: node scripts/upload-horarios.mjs
 */
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import admin from 'firebase-admin';
import { horarios } from '../src/data/horarios2026C.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceAccount = JSON.parse(
  readFileSync(path.join(__dirname, 'horarios-ccd-firebase-adminsdk-fbsvc-e2e3b8cba6.json'), 'utf-8')
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

async function limpiarColeccion() {
  console.log('Borrando horarios viejos de Firestore...');
  const snap = await db.collection('horarios').get();
  
  const CHUNK = 500;
  for (let i = 0; i < snap.docs.length; i += CHUNK) {
    const batch = db.batch();
    snap.docs.slice(i, i + CHUNK).forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
  console.log(`  OK: ${snap.docs.length} registros eliminados.`);
}

async function subirHorarios() {
  console.log(`Subiendo ${horarios.length} horarios del ciclo 2026C...`);
  const colRef = db.collection('horarios');
  
  const CHUNK = 500;
  for (let i = 0; i < horarios.length; i += CHUNK) {
    const chunk = horarios.slice(i, i + CHUNK);
    const batch = db.batch();
    chunk.forEach(h => {
      const ref = colRef.doc();
      batch.set(ref, {
        carrera:    h.carrera    || '',
        turno:      h.turno      || '',
        grupo:      h.grupo      || '',
        dia:        h.dia        || '',
        diaVirtual: h.diaVirtual || '',
        bloque:     h.bloque     || 1,
        materia:    h.materia    || '',
        profesor:   h.profesor   || '',
        salon:      h.salon      || '',
        proyector:  h.proyector  || '',
      });
    });
    await batch.commit();
    console.log(`  ${Math.min(i + CHUNK, horarios.length)} / ${horarios.length} subidos`);
  }
  console.log('Todos los horarios 2026C fueron subidos exitosamente!');
}

async function main() {
  try {
    await limpiarColeccion();
    await subirHorarios();
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();
