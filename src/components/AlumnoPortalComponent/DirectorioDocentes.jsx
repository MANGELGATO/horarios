import { useMemo, useState } from 'react'
import { Mail, Copy, Check, Search, GraduationCap, BookOpen, ExternalLink } from 'lucide-react'
import { getEmailPorDocente } from '../../firebase'
import './DirectorioDocentes.css'

function getIniciales(nombre = '') {
  const parts = nombre.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0][0].toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function DirectorioDocentes({ usuario, horariosAlumno = [] }) {
  const [busqueda, setBusqueda] = useState('')
  const [copiadoEmail, setCopiadoEmail] = useState('')

  const prefs = usuario?.preferencias || {}

  const maestrosDeGrupo = useMemo(() => {
    const mapa = new Map()
    horariosAlumno.forEach((h) => {
      const nombre = (h.profesor || '').trim()
      if (!nombre) return
      if (!mapa.has(nombre)) {
        mapa.set(nombre, {
          nombre,
          email: getEmailPorDocente(nombre),
          materias: new Set(),
          salones: new Set(),
        })
      }
      const entry = mapa.get(nombre)
      if (h.materia) entry.materias.add(h.materia)
      if (h.salon) entry.salones.add(h.salon)
    })
    return [...mapa.values()]
      .map((item) => ({
        ...item,
        materias: [...item.materias],
        salones: [...item.salones],
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [horariosAlumno])

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return maestrosDeGrupo
    return maestrosDeGrupo.filter(
      (d) =>
        d.nombre.toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q) ||
        d.materias.some((m) => m.toLowerCase().includes(q))
    )
  }, [maestrosDeGrupo, busqueda])

  const handleCopiar = async (email) => {
    if (!email) return
    try {
      await navigator.clipboard.writeText(email)
      setCopiadoEmail(email)
      setTimeout(() => setCopiadoEmail(''), 2000)
    } catch {
      // Fallback silencioso
    }
  }

  return (
    <div className="dir-docentes">
      <div className="dir-docentes__hero">
        <div className="dir-docentes__hero-left">
          <div className="dir-docentes__icon">
            <Mail size={24} />
          </div>
          <div>
            <h2>Correos Institucionales de mis Maestros</h2>
            <p>
              {prefs.carrera && prefs.grupo
                ? `${prefs.carrera} · Grupo ${prefs.grupo} · Turno ${prefs.turno || ''} · ${maestrosDeGrupo.length} docente${maestrosDeGrupo.length !== 1 ? 's' : ''}`
                : `${maestrosDeGrupo.length} docente${maestrosDeGrupo.length !== 1 ? 's' : ''} asignados a tu horario`}
            </p>
          </div>
        </div>

        <div className="dir-docentes__controls">
          <div className="dir-docentes__search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Buscar entre mis maestros o materias..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="dir-docentes__empty">
          <GraduationCap size={32} style={{ color: 'var(--color-primary)' }} />
          <h3>No se encontraron maestros</h3>
          <p>
            {maestrosDeGrupo.length === 0
              ? 'No hay docentes registrados para tu grupo actualmente.'
              : 'Prueba con otro nombre o materia de tu horario.'}
          </p>
        </div>
      ) : (
        <div className="dir-docentes__grid">
          {filtrados.map((doc) => {
            const copiado = copiadoEmail === doc.email
            return (
              <article key={doc.nombre} className="dir-card">
                <div className="dir-card__top">
                  <div className="dir-card__avatar">{getIniciales(doc.nombre)}</div>
                  <div className="dir-card__identity">
                    <h3>{doc.nombre}</h3>
                    <span className="dir-card__email">{doc.email || 'Correo por confirmar'}</span>
                  </div>
                </div>

                {doc.materias.length > 0 && (
                  <div className="dir-card__materias">
                    {doc.materias.map((mat) => (
                      <span key={mat} className="dir-card__mat-pill">
                        <BookOpen size={11} /> {mat}
                      </span>
                    ))}
                  </div>
                )}

                {doc.email && (
                  <div className="dir-card__actions">
                    <button
                      type="button"
                      className={`dir-card__btn ${copiado ? 'dir-card__btn--ok' : ''}`}
                      onClick={() => handleCopiar(doc.email)}
                    >
                      {copiado ? <Check size={14} /> : <Copy size={14} />}
                      {copiado ? 'Correo copiado' : 'Copiar correo'}
                    </button>
                    <a
                      href={`mailto:${doc.email}`}
                      className="dir-card__btn dir-card__btn--primary"
                    >
                      <ExternalLink size={14} />
                      Escribir correo
                    </a>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
