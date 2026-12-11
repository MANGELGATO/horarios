import { Routes, Route, Navigate } from 'react-router-dom';
import { SoporteProvider } from './SoporteContext';
import SoporteLayout from './components/SoporteLayout';
import SoporteDashboard from './pages/SoporteDashboard';
import ServicioDashboard from './pages/ServicioDashboard';
import Eventos from './pages/Eventos';
import TicketsAsignaciones from './pages/TicketsAsignaciones';
import TareasRecurrentes from './pages/TareasRecurrentes';
import Laboratorios from './pages/Laboratorios';
import DispositivosMultimedia from './pages/DispositivosMultimedia';
import Bitacoras from './pages/Bitacoras';
import Mantenimiento from './pages/Mantenimiento';
import Quejas from './pages/Quejas';

export default function SoporteModule({ usuario, horariosDinamicos, simulacion, ocupacion, systemConfig }) {
  const esServicio = usuario?.rol === 'servicio';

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
          {esServicio ? (
            <>
              <Route index element={<ServicioDashboard />} />
              <Route path="tickets" element={<TicketsAsignaciones />} />
              <Route path="asignaciones" element={<Navigate to="/soporte/tickets?vista=asignaciones" replace />} />
              <Route path="fallas" element={<TicketsAsignaciones />} />
              <Route path="*" element={<Navigate to="/soporte" replace />} />
            </>
          ) : (
            <>
              <Route index element={<SoporteDashboard />} />
              <Route path="eventos" element={<Eventos />} />
              <Route path="tickets" element={<TicketsAsignaciones />} />
              <Route path="asignaciones" element={<Navigate to="/soporte/tickets?vista=asignaciones" replace />} />
              <Route path="fallas" element={<TicketsAsignaciones />} />
              <Route path="recurrentes" element={<TareasRecurrentes />} />
              <Route path="laboratorios" element={<Laboratorios />} />
              <Route path="multimedia" element={<DispositivosMultimedia />} />
              <Route path="bitacoras" element={<Bitacoras />} />
              <Route path="mantenimiento" element={<Mantenimiento />} />
              <Route path="quejas" element={<Quejas />} />
              <Route path="*" element={<Navigate to="/soporte" replace />} />
            </>
          )}
        </Route>
      </Routes>
    </SoporteProvider>
  );
}
