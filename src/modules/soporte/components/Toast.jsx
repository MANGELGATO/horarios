import { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';

// eslint-disable-next-line react-refresh/only-export-components
export const toast = (message, type = 'info') => {
  window.dispatchEvent(new CustomEvent('soporte-show-toast', { detail: { message, type } }));
};

const Toast = () => {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handleShowToast = (e) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, ...e.detail }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    };

    window.addEventListener('soporte-show-toast', handleShowToast);
    return () => window.removeEventListener('soporte-show-toast', handleShowToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="soporte-toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`soporte-toast soporte-toast-${t.type}`}>
          {t.type === 'success' && <CheckCircle size={18} style={{ color: 'var(--sp-status-concluido)' }} />}
          {t.type === 'error' && <AlertCircle size={18} style={{ color: 'var(--sp-status-alta)' }} />}
          {t.type === 'info' && <Info size={18} style={{ color: 'var(--sp-status-proceso)' }} />}
          <span>{t.message}</span>
          <button
            type="button"
            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
            aria-label="Cerrar notificación"
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default Toast;
