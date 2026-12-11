import { useState, useMemo } from 'react'
import { Briefcase, Wrench, GraduationCap, HardHat, ArrowLeft, CheckCircle2 } from 'lucide-react'
import { horarios } from '../../data/horarios'
import { guardarPreferencias, guardarOnboardingArea, slugify } from '../../firebase'
import './SetupProfile.css'

const AREAS_ONBOARDING = [
  {
    id: 'administrativo',
    titulo: 'Administrativo',
    desc: 'Consulta de horarios generales, ocupación de salones y coordinación académica.',
    icon: Briefcase,
    accent: 'yellow',
  },
  {
    id: 'soporte',
    titulo: 'Soporte',
    desc: 'Atención a tickets asignados, laboratorios QR, bitácoras y rutinas diarias.',
    icon: Wrench,
    accent: 'purple',
  },
  {
    id: 'docente',
    titulo: 'Docente',
    desc: 'Agenda de Mis Clases, préstamos de equipo y solicitudes directas a soporte.',
    icon: GraduationCap,
    accent: 'blue',
  },
  {
    id: 'mantenimiento',
    titulo: 'Mantenimiento',
    desc: 'Horarios, ocupación y atención a Reportes de Mantenimiento Institucional.',
    icon: HardHat,
    accent: 'orange',
  },
]

function ordenarGruposNatural(a, b) {
  const ma = String(a).match(/^(\d+)(.*)$/)
  const mb = String(b).match(/^(\d+)(.*)$/)
  if (ma && mb) {
    const diff = Number(ma[1]) - Number(mb[1])
    if (diff !== 0) return diff
    return ma[2].localeCompare(mb[2], 'es', { numeric: true })
  }
  return String(a).localeCompare(String(b), 'es', { numeric: true })
}

function SetupProfile({ usuario, onCompletado }) {
  const esEstudianteOServicio = usuario.rol === 'estudiante' || usuario.rol === 'servicio'
  const requiereElegirArea = !esEstudianteOServicio && usuario.onboardingCompletado !== true

  const [areaElegida, setAreaElegida] = useState(
    requiereElegirArea ? '' : (usuario.rol === 'docente' ? 'docente' : '')
  )
  const [pasoDocente, setPasoDocente] = useState(!requiereElegirArea && usuario.rol === 'docente')
  const [turno, setTurno] = useState('')
  const [carrera, setCarrera] = useState('')
  const [grupo, setGrupo] = useState('')
  const [profesorId, setProfesorId] = useState(usuario?.preferencias?.profesorLabel || '')
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const profesoresDisponibles = useMemo(
    () => [...new Set(horarios.map((h) => h.profesor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    []
  )

  const turnosDisponibles = useMemo(
    () => [...new Set(horarios.map((h) => h.turno).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    []
  )

  const carrerasDisponibles = useMemo(() => {
    if (!turno) return []
    return [...new Set(horarios.filter((h) => h.turno === turno).map((h) => h.carrera).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'es')
    )
  }, [turno])

  const gruposDisponibles = useMemo(() => {
    if (!carrera || !turno) return []
    return [...new Set(
      horarios
        .filter((h) => h.carrera === carrera && h.turno === turno)
        .map((h) => h.grupo)
        .filter(Boolean)
    )].sort(ordenarGruposNatural)
  }, [carrera, turno])

  const handleConfirmarArea = async () => {
    if (!areaElegida) return
    if (areaElegida === 'docente') {
      setPasoDocente(true)
      return
    }
    setGuardando(true)
    setErrorMsg('')
    try {
      const prefs = { tipo: areaElegida }
      await guardarOnboardingArea(usuario.uid, areaElegida, prefs)
      onCompletado({
        ...usuario,
        rol: areaElegida,
        areaSeleccionada: areaElegida,
        onboardingCompletado: true,
        preferencias: prefs,
      })
    } catch (err) {
      console.error('[SetupProfile] Error guardando área:', err)
      setErrorMsg('No se pudo guardar tu perfil. Intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  const handleGuardarDocente = async () => {
    if (!profesorId) return
    setGuardando(true)
    setErrorMsg('')
    try {
      const prefs = { tipo: 'docente', profesorId: slugify(profesorId), profesorLabel: profesorId }
      if (requiereElegirArea) {
        await guardarOnboardingArea(usuario.uid, 'docente', prefs)
      } else {
        await guardarPreferencias(usuario.uid, prefs)
      }
      onCompletado({
        ...usuario,
        rol: 'docente',
        areaSeleccionada: 'docente',
        onboardingCompletado: true,
        preferencias: prefs,
      })
    } catch (err) {
      console.error('[SetupProfile] Error guardando docente:', err)
      setErrorMsg('No se pudo guardar tu selección de docente.')
    } finally {
      setGuardando(false)
    }
  }

  const handleGuardarEstudiante = async () => {
    if (!turno || !carrera || !grupo) return
    setGuardando(true)
    setErrorMsg('')
    try {
      const prefs = { tipo: 'estudiante', carrera, turno, grupo }
      await guardarPreferencias(usuario.uid, prefs)
      onCompletado({
        ...usuario,
        onboardingCompletado: true,
        preferencias: prefs,
      })
    } catch (err) {
      console.error('[SetupProfile] Error guardando estudiante:', err)
      setErrorMsg('No se pudo guardar tu horario.')
    } finally {
      setGuardando(false)
    }
  }

  const primerNombre = usuario.nombre?.split(' ')[0] || 'usuario'

  // ── PASO 1 OBLIGATORIO PARA PERSONAL: ¿A QUÉ ÁREA PERTENECES? ──
  if (requiereElegirArea && !pasoDocente) {
    return (
      <div className="setup-overlay">
        <div className="setup-card setup-card--wide">
          <div className="setup-header">
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <rect x="4" y="4" width="14" height="14" rx="3" fill="currentColor" opacity="0.9" />
              <rect x="22" y="4" width="14" height="14" rx="3" fill="currentColor" opacity="0.6" />
              <rect x="4" y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.6" />
              <rect x="22" y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.3" />
            </svg>
            <h2>Bienvenido, {primerNombre}</h2>
            <p>Antes de continuar, selecciona el área a la que perteneces para configurar tus vistas y permisos.</p>
          </div>

          <div className="setup-areas-grid" role="radiogroup" aria-label="Área de trabajo">
            {AREAS_ONBOARDING.map((area) => {
              const Icon = area.icon
              const selected = areaElegida === area.id
              return (
                <button
                  key={area.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`setup-area-card setup-area-card--${area.accent} ${selected ? 'setup-area-card--selected' : ''}`}
                  onClick={() => setAreaElegida(area.id)}
                >
                  <div className="setup-area-card__top">
                    <span className="setup-area-card__icon">
                      <Icon size={20} />
                    </span>
                    {selected && <CheckCircle2 size={18} className="setup-area-card__check" />}
                  </div>
                  <strong>{area.titulo}</strong>
                  <span>{area.desc}</span>
                </button>
              )
            })}
          </div>

          {errorMsg && <p className="setup-error">{errorMsg}</p>}

          <button
            type="button"
            className="setup-btn"
            disabled={!areaElegida || guardando}
            onClick={handleConfirmarArea}
          >
            {guardando
              ? 'Configurando acceso...'
              : areaElegida === 'docente'
                ? 'Continuar y elegir mi nombre docente'
                : 'Confirmar área e ingresar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="setup-overlay">
      <div className="setup-card">
        <div className="setup-header">
          <svg width="40" height="40" viewBox="0 0 40 40" fill="none" aria-hidden="true">
            <rect x="4" y="4" width="14" height="14" rx="3" fill="currentColor" opacity="0.9" />
            <rect x="22" y="4" width="14" height="14" rx="3" fill="currentColor" opacity="0.6" />
            <rect x="4" y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.6" />
            <rect x="22" y="22" width="14" height="14" rx="3" fill="currentColor" opacity="0.3" />
          </svg>
          <h2>Bienvenido, {primerNombre}</h2>
          <p>{pasoDocente ? 'Vincula tu nombre de docente para mostrar Mis Clases' : 'Configura tu grupo para ver tu horario'}</p>
        </div>

        <div className="setup-form">
          {pasoDocente ? (
            <>
              <div className="setup-field">
                <label>Tu Nombre / Profesor</label>
                <select value={profesorId} onChange={(e) => setProfesorId(e.target.value)}>
                  <option value="">Selecciona tu nombre</option>
                  {profesoresDisponibles.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              {errorMsg && <p className="setup-error">{errorMsg}</p>}
              <div className="setup-actions-row">
                {requiereElegirArea && (
                  <button
                    type="button"
                    className="setup-btn-secondary"
                    onClick={() => setPasoDocente(false)}
                    disabled={guardando}
                  >
                    <ArrowLeft size={15} /> Volver
                  </button>
                )}
                <button
                  type="button"
                  className="setup-btn"
                  style={{ flex: 1, marginTop: 0 }}
                  onClick={handleGuardarDocente}
                  disabled={!profesorId || guardando}
                >
                  {guardando ? 'Guardando...' : 'Ver mis clases'}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="setup-field">
                <label>Turno</label>
                <select value={turno} onChange={(e) => { setTurno(e.target.value); setCarrera(''); setGrupo('') }}>
                  <option value="">Selecciona tu turno</option>
                  {turnosDisponibles.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="setup-field">
                <label>Carrera</label>
                <select value={carrera} onChange={(e) => { setCarrera(e.target.value); setGrupo('') }} disabled={!turno}>
                  <option value="">Selecciona tu carrera</option>
                  {carrerasDisponibles.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="setup-field">
                <label>Grupo</label>
                <select value={grupo} onChange={(e) => setGrupo(e.target.value)} disabled={!carrera}>
                  <option value="">Selecciona tu grupo</option>
                  {gruposDisponibles.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              {errorMsg && <p className="setup-error">{errorMsg}</p>}

              <button
                type="button"
                className="setup-btn"
                onClick={handleGuardarEstudiante}
                disabled={!turno || !carrera || !grupo || guardando}
              >
                {guardando ? 'Guardando...' : 'Ver mi horario'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default SetupProfile
