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

function normalizeOpts(messageOrOpts, titleOrOpts, defaultTitle) {
  let opts
  if (typeof messageOrOpts === 'string') {
    opts =
      titleOrOpts && typeof titleOrOpts === 'object'
        ? { ...titleOrOpts, message: messageOrOpts }
        : { title: typeof titleOrOpts === 'string' ? titleOrOpts : defaultTitle, message: messageOrOpts }
  } else {
    opts = { ...(messageOrOpts || {}) }
  }
  return {
    ...opts,
    title: typeof opts.title === 'string' && opts.title ? opts.title : defaultTitle,
    message: typeof opts.message === 'string' ? opts.message : String(opts.message ?? ''),
    variant: opts.variant || opts.tone,
  }
}

export function appAlert(messageOrOpts, titleOrOpts = 'Aviso del sistema') {
  const opts = normalizeOpts(messageOrOpts, titleOrOpts, 'Aviso del sistema')
  return dispatchDialog({
    mode: 'alert',
    variant: opts.variant || 'info',
    title: opts.title,
    message: opts.message,
    confirmText: opts.confirmText || 'Entendido',
  })
}

export function appConfirm(messageOrOpts, titleOrOpts = 'Confirmar acción') {
  const opts = normalizeOpts(messageOrOpts, titleOrOpts, 'Confirmar acción')
  return dispatchDialog({
    mode: 'confirm',
    variant: opts.variant || 'danger',
    title: opts.title,
    message: opts.message,
    confirmText: opts.confirmText || 'Confirmar',
    cancelText: opts.cancelText || 'Cancelar',
  })
}

export function appPrompt(messageOrOpts, defaultValue = '', title = 'Ingresa un dato') {
  const opts =
    typeof messageOrOpts === 'string'
      ? { title: typeof title === 'string' ? title : 'Ingresa un dato', message: messageOrOpts, defaultValue }
      : { title: 'Ingresa un dato', defaultValue, ...(messageOrOpts || {}) }
  return dispatchDialog({
    mode: 'prompt',
    variant: opts.variant || opts.tone || 'warning',
    title: typeof opts.title === 'string' ? opts.title : 'Ingresa un dato',
    message: typeof opts.message === 'string' ? opts.message : String(opts.message ?? ''),
    placeholder: opts.placeholder || '',
    defaultValue: opts.defaultValue ?? '',
    confirmText: opts.confirmText || 'Aceptar',
    cancelText: opts.cancelText || 'Cancelar',
  })
}
