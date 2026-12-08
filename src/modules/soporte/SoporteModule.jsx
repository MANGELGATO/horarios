import { Routes, Route, Navigate } from 'react-router-dom';
import { SoporteProvider } from './SoporteContext';
import SoporteLayout from './components/SoporteLayout';
import SoporteDashboard from './pages/SoporteDashboard';
import Eventos from './pages/Eventos';
import Asignaciones from './pages/Asignaciones';
import TareasRecurrentes from './pages/TareasRecurrentes';
import Tickets from './pages/Tickets';
import Laboratorios from './pages/Laboratorios';
import Bitacoras from './pages/Bitacoras';
import Mantenimiento from './pages/Mantenimiento';
import Quejas from './pages/Quejas';

export default function SoporteModule({ usuario, horariosDinamicos, simulacion, ocupacion, systemConfig }) {
  return (
    <SoporteProvider
      usuario={usuario}
      horariosDinamicos={horariosDinamicos}
      simulacion={simulacion}
      ocupacion={ocupacion}
      systemConfig={systemConfig}
    >
      <Routes>
        <Route element={<SoporteLayout />}>
          <Route index element={<SoporteDashboard />} />
          <Route path="eventos" element={<Eventos />} />
          <Route path="asignaciones" element={<Asignaciones />} />
          <Route path="recurrentes" element={<TareasRecurrentes />} />
          <Route path="fallas" element={<Tickets />} />
          <Route path="laboratorios" element={<Laboratorios />} />
          <Route path="bitacoras" element={<Bitacoras />} />
          <Route path="mantenimiento" element={<Mantenimiento />} />
          <Route path="quejas" element={<Quejas />} />
          <Route path="*" element={<Navigate to="/soporte" replace />} />
        </Route>
      </Routes>
    </SoporteProvider>
  );
}
