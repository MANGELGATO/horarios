import { useEffect, useRef, useState } from 'react'
import { AlertCircle, AlertTriangle, HelpCircle, Info, X } from 'lucide-react'
import './AppDialog.css'

const VARIANT_ICON = {
  danger: AlertTriangle,
  warning: AlertCircle,
  info: Info,
  confirm: HelpCircle,
}

export default function AppDialog() {
  const [queue, setQueue] = useState([])
  const [inputVal, setInputVal] = useState('')
  const inputRef = useRef(null)

  const current = queue[0] || null

  useEffect(() => {
    const onOpen = (e) => {
      const detail = e.detail
      if (!detail) return
      setQueue((prev) => [...prev, detail])
    }
    window.addEventListener('app-open-dialog', onOpen)
    return () => window.removeEventListener('app-open-dialog', onOpen)
  }, [])

  useEffect(() => {
    if (!current) return
    const timer = setTimeout(() => {
      setInputVal(current.defaultValue ?? '')
      if (current.mode === 'prompt') {
        inputRef.current?.focus()
        inputRef.current?.select()
      }
    }, 0)
    return () => clearTimeout(timer)
  }, [current])

  useEffect(() => {
    if (!current) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        const result = current.mode === 'prompt' ? null : false
        current.resolve(result)
        setQueue((prev) => prev.slice(1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [current])

  if (!current) return null

  const finish = (value) => {
    current.resolve(value)
    setQueue((prev) => prev.slice(1))
  }

  const handleConfirm = (e) => {
    if (e) e.preventDefault()
    if (current.mode === 'prompt') {
      finish(inputVal)
    } else if (current.mode === 'confirm') {
      finish(true)
    } else {
      finish(undefined)
    }
  }

  const handleCancel = () => {
    if (current.mode === 'prompt') finish(null)
    else if (current.mode === 'confirm') finish(false)
    else finish(undefined)
  }

  const Icon = VARIANT_ICON[current.variant] || Info

  return (
    <div className="mc-dialog-overlay" onClick={handleCancel} role="presentation">
      <div
        className={`mc-dialog mc-dialog--${current.variant || 'info'}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mc-dialog__head">
          <div className={`mc-dialog__icon mc-dialog__icon--${current.variant || 'info'}`}>
            <Icon size={20} />
          </div>
          <div className="mc-dialog__titles">
            <h3 id="mc-dialog-title">{current.title}</h3>
          </div>
          <button
            type="button"
            className="mc-dialog__close"
            onClick={handleCancel}
            aria-label="Cerrar ventana"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="mc-dialog__body">
          {current.message && (
            <p className="mc-dialog__message">{current.message}</p>
          )}

          {current.mode === 'prompt' && (
            <input
              ref={inputRef}
              type="text"
              className="mc-dialog__input"
              placeholder={current.placeholder || 'Escribe aquí...'}
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
            />
          )}

          <div className="mc-dialog__actions">
            {current.mode !== 'alert' && (
              <button
                type="button"
                className="mc-dialog__btn mc-dialog__btn--cancel"
                onClick={handleCancel}
              >
                {current.cancelText || 'Cancelar'}
              </button>
            )}
            <button
              type="submit"
              className={`mc-dialog__btn mc-dialog__btn--confirm mc-dialog__btn--${current.variant || 'info'}`}
            >
              {current.confirmText || 'Aceptar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
