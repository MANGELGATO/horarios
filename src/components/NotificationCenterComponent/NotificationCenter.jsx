import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, AlertTriangle, Bell, CheckCircle2, Info, X } from 'lucide-react'
import './NotificationCenter.css'

const ICON_MAP = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  notif: Bell,
}

export default function NotificationCenter() {
  const [items, setItems] = useState([])
  const navigate = useNavigate()

  useEffect(() => {
    const pushItem = ({ title, body, type = 'info', duration = 4500, url = '' }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const hora = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })

      setItems((prev) => [{ id, title, body, type, duration, url, hora }, ...prev].slice(0, 4))

      if (duration > 0) {
        setTimeout(() => {
          setItems((prev) => prev.filter((item) => item.id !== id))
        }, duration)
      }
    }

    const handleAppNotify = (e) => {
      const d = e.detail || {}
      pushItem({
        title: d.title || 'Notificación',
        body: d.body || '',
        type: d.type || 'info',
        duration: d.duration ?? 4800,
        url: d.url || '',
      })
    }

    const handleSoporteToast = (e) => {
      const d = e.detail || {}
      const type = d.type || 'info'
      const defaultTitle =
        type === 'success' ? 'Listo' : type === 'error' ? 'Aviso' : type === 'warning' ? 'Atención' : 'Soporte UTJ-CCD'
      pushItem({
        title: d.title || defaultTitle,
        body: d.message || '',
        type,
        duration: d.duration ?? 4200,
      })
    }

    window.addEventListener('app-notify', handleAppNotify)
    window.addEventListener('soporte-show-toast', handleSoporteToast)
    return () => {
      window.removeEventListener('app-notify', handleAppNotify)
      window.removeEventListener('soporte-show-toast', handleSoporteToast)
    }
  }, [])

  if (items.length === 0) return null

  const dismiss = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }

  return (
    <div className="mc-notif-stack" role="region" aria-label="Notificaciones" aria-live="polite">
      {items.map((item) => {
        const Icon = ICON_MAP[item.type] || Bell
        const clickable = Boolean(item.url)

        return (
          <div
            key={item.id}
            className={`mc-notif mc-notif--${item.type} ${clickable ? 'mc-notif--clickable' : ''}`}
            style={{ '--notif-duration': `${item.duration}ms` }}
            onClick={() => {
              if (item.url) {
                navigate(item.url)
                dismiss(item.id)
              }
            }}
          >
            <div className={`mc-notif__icon mc-notif__icon--${item.type}`}>
              <Icon size={18} />
            </div>

            <div className="mc-notif__content">
              <div className="mc-notif__top">
                <strong className="mc-notif__title">{item.title}</strong>
                <span className="mc-notif__time">{item.hora}</span>
              </div>
              {item.body && <p className="mc-notif__body">{item.body}</p>}
            </div>

            <button
              type="button"
              className="mc-notif__close"
              onClick={(e) => {
                e.stopPropagation()
                dismiss(item.id)
              }}
              aria-label="Cerrar notificación"
            >
              <X size={15} />
            </button>

            <span className={`mc-notif__bar mc-notif__bar--${item.type}`} aria-hidden="true" />
          </div>
        )
      })}
    </div>
  )
}
