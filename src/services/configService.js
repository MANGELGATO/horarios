import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { SOPORTE_CATEGORY_ASSIGNEES, SOPORTE_TEAM } from '../modules/soporte/data/seedData';

export const DEFAULT_SYSTEM_CONFIG = {
  nombreSistema: 'Sistema Integral UTJ-CCD',
  ciclo: 'Ciclo 2026C',
  avisoActivo: false,
  avisoTexto: '',
  avisoTipo: 'info', // 'info' | 'warning' | 'success'
  equipoSoporte: [...SOPORTE_TEAM],
  soporteAutoAsignacion: { modo: 'equitativo', habilidad: 'General' },
};

const CONFIG_DOC_REF = () => doc(db, 'config', 'sistema');

export function subscribeSystemConfig(onData) {
  return onSnapshot(
    CONFIG_DOC_REF(),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_SYSTEM_CONFIG });
        return;
      }
      const data = snap.data();
      onData({
        ...DEFAULT_SYSTEM_CONFIG,
        ...data,
        equipoSoporte:
          Array.isArray(data.equipoSoporte) && data.equipoSoporte.length > 0
            ? data.equipoSoporte
            : [...SOPORTE_TEAM],
        soporteAutoAsignacion: {
          ...SOPORTE_CATEGORY_ASSIGNEES,
          ...(data.soporteAutoAsignacion || {}),
        },
      });
    },
    (err) => {
      console.warn('[configService] Usando configuración por defecto:', err.code || err.message);
      onData({ ...DEFAULT_SYSTEM_CONFIG });
    }
  );
}

export async function saveSystemConfig(updates, updatedBy = '') {
  await setDoc(
    CONFIG_DOC_REF(),
    {
      ...updates,
      updatedBy,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
