export const NOTIFICATION_TAG = {
  PROXIMA: 'clase-proxima',
  PROXIMA_10: 'clase-proxima-10',
  TERMINANDO: 'clase-terminando',
  EVENTO: 'soporte-evento',
  TICKET: 'soporte-ticket',
}

let permisoResuelto = false

export function getEstadoPermisoNotificacion() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission // 'granted' | 'denied' | 'default'
}

export async function solicitarPermiso() {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission === 'granted') {
    permisoResuelto = true
    return true
  }
  if (Notification.permission === 'denied') return false
  if (permisoResuelto) return Notification.permission === 'granted'

  try {
    const result = await Notification.requestPermission()
    permisoResuelto = true
    return result === 'granted'
  } catch {
    return false
  }
}

/**
 * Muestra una notificación visual dentro de la aplicación (PC y móvil PWA) con el diseño ModernCSS.
 */
export function notificarApp(title, body = '', type = 'info', options = {}) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('app-notify', {
      detail: {
        title,
        body,
        type,
        duration: options.duration ?? 4800,
        url: options.url || '',
      },
    })
  )
}

/**
 * Envía notificación nativa (PC y móvil PWA) + tarjeta visual ModernCSS dentro de la app.
 */
export async function enviarNotificacion(title, body, tag, options = {}) {
  const tipoVisual =
    options.type ||
    (tag === NOTIFICATION_TAG.TERMINANDO
      ? 'warning'
      : tag === NOTIFICATION_TAG.PROXIMA || tag === NOTIFICATION_TAG.PROXIMA_10
        ? 'info'
        : 'info')

  // 1. Siempre mostrar la notificación visual ModernCSS (PC abajo-derecha, móvil arriba)
  if (options.inApp !== false) {
    notificarApp(title, body, tipoVisual, {
      duration: options.duration ?? 6000,
      url: options.url || '',
    })
  }

  // 2. Notificación nativa del sistema operativo / PWA
  const tienePermiso = await solicitarPermiso()
  if (!tienePermiso) return

  const notifOptions = {
    body: body || '',
    icon: '/pwa-192x192.webp',
    badge: '/pwa-192x192.webp',
    tag: tag || 'utjccd-notif',
    renotify: true,
    vibrate: [180, 90, 180],
    requireInteraction: Boolean(options.requireInteraction),
    timestamp: Date.now(),
    data: { url: options.url || '/' },
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions)
        return
      }
    }
    // Respaldo para escritorio (PC) si el Service Worker aún no controla la pestaña
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(title, notifOptions)
      n.onclick = () => {
        window.focus()
        n.close()
      }
    }
  } catch {
    // Notification API no disponible en este contexto
  }
}
