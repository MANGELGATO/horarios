import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  serverTimestamp,
  getDocs,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../../firebase';
import {
  initialTasks,
  initialTickets,
  initialLaboratorios,
  initialMantenimiento,
  initialQuejas,
} from '../data/seedData';

export const SOPORTE_COLLECTIONS = {
  tareas: 'soporte_tareas',
  tickets: 'soporte_tickets',
  laboratorios: 'soporte_laboratorios',
  mantenimiento: 'soporte_mantenimiento',
  quejas: 'soporte_quejas',
  eventos: 'soporte_eventos',
  bitacoras: 'soporte_bitacoras',
  recurrentes: 'soporte_recurrentes',
  recurrentesChecks: 'soporte_recurrentes_checks',
  multimedia: 'soporte_multimedia',
  notificaciones: 'soporte_notificaciones',
};

const LOCAL_FALLBACK_PREFIX = 'utj_soporte_fallback_';

export function readLocalFallback(key, defaultValue) {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_PREFIX + key);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return defaultValue;
}

export function writeLocalFallback(key, value) {
  try {
    localStorage.setItem(LOCAL_FALLBACK_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function subscribeSoporteCollection(collectionName, onData, onError) {
  const q = query(collection(db, collectionName));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      onData(items);
    },
    (error) => {
      console.warn(`[Soporte Firestore] Error en ${collectionName}:`, error.code || error.message);
      if (onError) onError(error);
    }
  );
}

export async function addSoporteDoc(collectionName, data) {
  const ref = await addDoc(collection(db, collectionName), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function setSoporteDoc(collectionName, docId, data) {
  await setDoc(
    doc(db, collectionName, docId),
    {
      ...data,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function updateSoporteDoc(collectionName, docId, data) {
  await updateDoc(doc(db, collectionName, docId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteSoporteDoc(collectionName, docId) {
  await deleteDoc(doc(db, collectionName, docId));
}

/**
 * Carga datos iniciales únicamente en las colecciones de soporte que estén vacías.
 * Seguro de ejecutar múltiples veces (idempotente por colección).
 */
export async function seedColeccionesSoporteVacias() {
  const resultados = {};

  const cargarSiVacia = async (colName, items, useCustomId = false) => {
    const snap = await getDocs(collection(db, colName));
    if (!snap.empty) {
      resultados[colName] = 0;
      return;
    }
    const batch = writeBatch(db);
    items.forEach((item) => {
      const ref = useCustomId && item.id
        ? doc(db, colName, item.id)
        : doc(collection(db, colName));
      const docData = { ...item };
      if (!useCustomId) delete docData.id;
      batch.set(ref, {
        ...docData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    resultados[colName] = items.length;
  };

  await cargarSiVacia(SOPORTE_COLLECTIONS.tareas, initialTasks);
  await cargarSiVacia(SOPORTE_COLLECTIONS.tickets, initialTickets);
  await cargarSiVacia(SOPORTE_COLLECTIONS.laboratorios, initialLaboratorios, true);
  await cargarSiVacia(SOPORTE_COLLECTIONS.mantenimiento, initialMantenimiento);
  await cargarSiVacia(SOPORTE_COLLECTIONS.quejas, initialQuejas);

  return resultados;
}
