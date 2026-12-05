// Unificado con NotificationCenter global (diseño ModernCSS para PC y móvil PWA)
// eslint-disable-next-line react-refresh/only-export-components
export const toast = (message, type = 'info', title = '') => {
  window.dispatchEvent(
    new CustomEvent('soporte-show-toast', { detail: { message, type, title } })
  );
};

const Toast = () => null;

export default Toast;
