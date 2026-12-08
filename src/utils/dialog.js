// Diálogos globales con diseño ModernCSS (reemplazan window.alert / confirm / prompt)

function dispatchDialog(payload) {
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent('app-open-dialog', {
        detail: { ...payload, resolve },
      })
    )
  })
}

export function appAlert(messageOrOpts, title = 'Aviso del sistema') {
  const opts =
    typeof messageOrOpts === 'string'
      ? { title, message: messageOrOpts }
      : { title, ...messageOrOpts }
  return dispatchDialog({
    mode: 'alert',
    variant: opts.variant || 'info',
    title: opts.title || 'Aviso del sistema',
    message: opts.message || '',
    confirmText: opts.confirmText || 'Entendido',
  })
}

export function appConfirm(messageOrOpts, title = 'Confirmar acción') {
  const opts =
    typeof messageOrOpts === 'string'
      ? { title, message: messageOrOpts }
      : { title, ...messageOrOpts }
  return dispatchDialog({
    mode: 'confirm',
    variant: opts.variant || 'danger',
    title: opts.title || 'Confirmar acción',
    message: opts.message || '',
    confirmText: opts.confirmText || 'Confirmar',
    cancelText: opts.cancelText || 'Cancelar',
  })
}

export function appPrompt(messageOrOpts, defaultValue = '', title = 'Ingresa un dato') {
  const opts =
    typeof messageOrOpts === 'string'
      ? { title, message: messageOrOpts, defaultValue }
      : { title, defaultValue, ...messageOrOpts }
  return dispatchDialog({
    mode: 'prompt',
    variant: opts.variant || 'warning',
    title: opts.title || 'Ingresa un dato',
    message: opts.message || '',
    placeholder: opts.placeholder || '',
    defaultValue: opts.defaultValue ?? '',
    confirmText: opts.confirmText || 'Aceptar',
    cancelText: opts.cancelText || 'Cancelar',
  })
}
