import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react'
import { Search } from 'lucide-react'
import { signOut, onAuthStateChanged } from 'firebase/auth'
import { collection, query, onSnapshot } from 'firebase/firestore'
import { useNavigate, useLocation, Routes, Route, Navigate } from 'react-router-dom'
import { auth, obtenerCrearPerfilUsuario, db } from './firebase'
import { DEFAULT_SYSTEM_CONFIG, subscribeSystemConfig } from './services/configService'
import { horarios as horariosEstaticos, getClasesActuales, getClasesProximas, getClasesTerminando, getPiso, getTurnoActual, slugify } from './data/horarios'
import { horariosMixto as horariosMixtoEstaticos } from './data/horariosMixto'
import { generarICS, descargarICS } from './utils/calendar'
import { detectarConflictos } from './utils/conflictos'
import Navbar from './components/NavbarComponent/Navbar'
import CurrentClassPanel from './components/CurrentClassPanelComponent/CurrentClassPanel'
import ProjectorPanel from './components/ProjectorPanelComponent/ProjectorPanel'
import PrestamosPanel from './components/PrestamosPanelComponent/PrestamosPanel'
import ProjectorCard from './components/ProjectorCardComponent/ProjectorCard'
import FiltersBar from './components/FiltersBarComponent/FiltersBar'
import WeeklyTable from './components/WeeklyTableComponent/WeeklyTable'
import DailySchedule from './components/DailyScheduleComponent/DailySchedule'
import TeacherSchedule from './components/TeacherScheduleComponent/TeacherSchedule'
import ModalidadSwitch from './components/ModalidadSwitchComponent/ModalidadSwitch'
import OcupacionView from './components/OcupacionComponent/OcupacionView'
import ConflictosView from './components/ConflictosComponent/ConflictosView'
import RoomCard from './components/RoomCardComponent/RoomCard'
import LoginPage from './components/LoginPage/LoginPage'
import InfoPage from './components/InfoPage/InfoPage'
import AdminPanel from './components/AdminPanelComponent/AdminPanel'
import SetupProfile from './components/SetupProfileComponent/SetupProfile'
import ViewSelector from './components/ViewSelectorComponent/ViewSelector'
import SolicitudEquipoModal from './components/SolicitudEquipoModalComponent/SolicitudEquipoModal'
import MisClases from './components/MisClasesComponent/MisClases'
import MisPrestamos from './components/MisPrestamosComponent/MisPrestamos'
import PrestamoModal from './components/PrestamoModalComponent/PrestamoModal'
import NotificationCenter from './components/NotificationCenterComponent/NotificationCenter'
import AppDialog from './components/AppDialogComponent/AppDialog'
import { SolicitudSoporteModal, QuejaSugerenciaModal } from './components/DocenteSoporteModals/DocenteSoporteModals'
import DirectorioDocentes from './components/AlumnoPortalComponent/DirectorioDocentes'
import MantenimientoInstitucional from './components/MantenimientoViewComponent/MantenimientoInstitucional'
import { appAlert } from './utils/dialog'
import './App.css'

const SoporteModule = lazy(() => import('./modules/soporte/SoporteModule'))
const PrintPage = lazy(() => import('./components/PrintPageComponent/PrintPage'))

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

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const vista = location.pathname.replace(/^\//, '').split('/')[0] || 'tabla'

  const setVista = useCallback((key) => {
    navigate('/' + key)
  }, [navigate])

  useEffect(() => {
    const handleCambiarVista = (e) => {
      if (e.detail) navigate('/' + e.detail)
    }
    window.addEventListener('cambiar-vista', handleCambiarVista)

    const handleAbrirPrestamo = (e) => {
      setPrestamoAEditar(e.detail || null)
      setMostrarPrestamoModal(true)
    }
    window.addEventListener('abrir-prestamo-modal', handleAbrirPrestamo)

    return () => {
      window.removeEventListener('cambiar-vista', handleCambiarVista)
      window.removeEventListener('abrir-prestamo-modal', handleAbrirPrestamo)
    }
  }, [navigate])
  const [carreraFiltro, setCarreraFiltro] = useState('Todas')
  const [turnoFiltro, setTurnoFiltro] = useState('Todos')
  const [grupoFiltro, setGrupoFiltro] = useState('Todos')
  const [diaFiltro, setDiaFiltro] = useState('Todos')
  const [salonFiltro, setSalonFiltro] = useState('Todos')
  const [profesorFiltro, setProfesorFiltro] = useState('Todos')
  const [pisoFiltro, setPisoFiltro] = useState('Todos')
  const [textoBusqueda, setTextoBusqueda] = useState('')
  const [clasesAhora, setClasesAhora] = useState([])
  const [clasesProximas, setClasesProximas] = useState([])
  const [clasesProximas10, setClasesProximas10] = useState([])
  const [clasesTerminando, setClasesTerminando] = useState([])
  const [turnoActual, setTurnoActual] = useState(getTurnoActual())
  const [usuario, setUsuario] = useState(null)
  const [authCargando, setAuthCargando] = useState(true)
  const [mostrarInfo, setMostrarInfo] = useState(false)
  const [tema, setTema] = useState(() => {
    return localStorage.getItem('tema-horarios') || 'oscuro'
  })
  const [mostrarSolicitud, setMostrarSolicitud] = useState(false)
  const [mostrarSolicitudSoporte, setMostrarSolicitudSoporte] = useState(false)
  const [mostrarQuejaSoporte, setMostrarQuejaSoporte] = useState(false)
  const [mostrarPrestamoModal, setMostrarPrestamoModal] = useState(false)
  const [prestamoAEditar, setPrestamoAEditar] = useState(null)
  const [mostrarAyudaICS, setMostrarAyudaICS] = useState(false)
  const [solicitudesEquipo, setSolicitudesEquipo] = useState([])
  const [horariosFirestore, setHorariosFirestore] = useState(null)
  const [horariosMixtoFirestore, setHorariosMixtoFirestore] = useState(null)
  const [planModalidad, setPlanModalidad] = useState(() => {
    return localStorage.getItem('plan-modalidad-horarios') || 'normal'
  })
  const [bloqueMixto, setBloqueMixto] = useState(() => {
    const saved = Number(localStorage.getItem('bloque-mixto-horarios'))
    return saved === 2 ? 2 : 1
  })
  const [subVistaGeneral, setSubVistaGeneral] = useState('semanal')
  const [claseParaBitacora, setClaseParaBitacora] = useState(null)
  const [systemConfig, setSystemConfig] = useState(DEFAULT_SYSTEM_CONFIG)
  const [avisoOculto, setAvisoOculto] = useState(false)

  useEffect(() => {
    localStorage.setItem('plan-modalidad-horarios', planModalidad)
  }, [planModalidad])

  useEffect(() => {
    localStorage.setItem('bloque-mixto-horarios', String(bloqueMixto))
  }, [bloqueMixto])

  useEffect(() => {
    const unsubscribe = subscribeSystemConfig((cfg) => {
      setSystemConfig(cfg)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const q = query(collection(db, 'solicitudes_equipo'))
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setSolicitudesEquipo(data)
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    const mapDoc = (doc) => {
      const d = doc.data()
      return {
        id: doc.id,
        carrera: d.carrera || d.carreraLabel || '',
        turno: d.turno || d.turnoLabel || '',
        grupo: d.grupo || d.grupoLabel || '',
        dia: d.dia || '',
        diaVirtual: d.diaVirtual || '',
        bloque: Number(d.bloque ?? d.bloqueNumero ?? 1),
        materia: d.materia || d.materiaLabel || '',
        profesor: d.profesor || d.profesorLabel || '',
        salon: d.salon || d.salonLabel || '',
        proyector: d.proyector || d.proyectorAsignado || '',
        ...(d.bloqueMixto != null ? { bloqueMixto: Number(d.bloqueMixto) } : {}),
      }
    }

    const unsubNormal = onSnapshot(query(collection(db, 'horarios')), (snapshot) => {
      if (snapshot.empty) {
        setHorariosFirestore(null)
        return
      }
      setHorariosFirestore(snapshot.docs.map(mapDoc))
    }, (error) => {
      console.warn('[Firestore] Error al cargar horarios, usando datos estáticos:', error)
      setHorariosFirestore(null)
    })

    const unsubMixto = onSnapshot(query(collection(db, 'horarios_mixto')), (snapshot) => {
      if (snapshot.empty) {
        setHorariosMixtoFirestore(null)
        return
      }
      setHorariosMixtoFirestore(snapshot.docs.map(mapDoc))
    }, (error) => {
      console.warn('[Firestore] Error al cargar horarios_mixto:', error)
      setHorariosMixtoFirestore(null)
    })

    return () => {
      unsubNormal()
      unsubMixto()
    }
  }, [])

  const horariosNormalFuente = horariosFirestore || horariosEstaticos
  const horariosMixtoFuente = horariosMixtoFirestore || horariosMixtoEstaticos
  const horariosMixtoB1 = useMemo(
    () => horariosMixtoFuente.filter((h) => (Number(h.bloqueMixto) || 1) === 1),
    [horariosMixtoFuente]
  )
  const horariosMixtoB2 = useMemo(
    () => horariosMixtoFuente.filter((h) => Number(h.bloqueMixto) === 2),
    [horariosMixtoFuente]
  )
  const horariosMixtoActivo = bloqueMixto === 2 ? horariosMixtoB2 : horariosMixtoB1
  const fuenteHorarios = planModalidad === 'mixta' ? horariosMixtoActivo : horariosNormalFuente

  const horariosDinamicos = useMemo(() => {
    const arr = fuenteHorarios.map(h => ({ ...h }))
    const hoyDate = new Date()
    const hoyStr = hoyDate.getFullYear() + '-' + String(hoyDate.getMonth() + 1).padStart(2, '0') + '-' + String(hoyDate.getDate()).padStart(2, '0')

    solicitudesEquipo.forEach(req => {
      const isMatch = (h) =>
        h.materia === req.claseInfo.materia &&
        h.grupo === req.claseInfo.grupo &&
        h.dia === req.claseInfo.dia &&
        h.turno === req.claseInfo.turno &&
        h.salon === req.claseInfo.salon &&
        h.bloque === req.claseInfo.bloque;

      const applies = req.tipo === 'recurrente' || req.fechaFocal === hoyStr;

      if (applies) {
        arr.forEach(h => {
          if (isMatch(h)) {
            const eqStr = req.equipo.join(' + ')
            h.proyector = h.proyector ? `${h.proyector} | Req: ${eqStr}` : `Req: ${eqStr}`
          }
        })
      }
    })
    return arr
  }, [solicitudesEquipo, fuenteHorarios])

  useEffect(() => {
    document.documentElement.classList.toggle('dark-mode', tema === 'oscuro')
    localStorage.setItem('tema-horarios', tema)
  }, [tema])

  const esServicio = usuario?.rol === 'servicio'
  const esRolSoporte = usuario?.rol === 'soporte'
  const esAdministrativo = usuario?.rol === 'administrativo'
  const esMantenimiento = usuario?.rol === 'mantenimiento'
  const esAdmin = usuario?.rol === 'admin' || usuario?.rol === 'superadmin'
  const esSoporteCompleto = esAdmin || esRolSoporte
  const esSoporte = esSoporteCompleto || esServicio
  const esDocente = usuario?.rol === 'docente' || usuario?.preferencias?.tipo === 'docente'
  const puedePedirYSoporte = esDocente || esAdministrativo || esMantenimiento
  const esEstudiante = usuario?.rol === 'estudiante'
  const esVistaAlumno = esEstudiante || esServicio
  const esEstudianteFiltrado = esEstudiante || (usuario?.preferencias?.tipo === 'estudiante' && !esSoporte)
  const contraturnoServicio =
    usuario?.preferencias?.turno === 'Matutino'
      ? 'Vespertino'
      : usuario?.preferencias?.turno === 'Vespertino'
        ? 'Matutino'
        : 'Vespertino'

  const necesitaSetup = Boolean(
    usuario && (
      (esEstudiante && !usuario.preferencias) ||
      (esServicio && (!usuario.preferencias || !usuario.preferencias.grupo)) ||
      (usuario.rol === 'docente' && !usuario.preferencias) ||
      (!esAdmin && !esEstudiante && !esServicio && usuario.onboardingCompletado !== true)
    )
  )

  const vistasPermitidas = {
    tabla: true,
    'directorio-docentes': esVistaAlumno,
    'servicio-contraturno': esServicio,
    salones: !esVistaAlumno,
    prestamos: esSoporteCompleto,
    proyectores: esSoporteCompleto,
    ocupacion: !esVistaAlumno,
    'mantenimiento-institucional': esMantenimiento,
    conflictos: esSoporteCompleto,
    print: esSoporteCompleto,
    soporte: esSoporte,
    admin: esAdmin,
    'mis-clases': esDocente,
    'mis-prestamos': puedePedirYSoporte,
  }

  useEffect(() => {
    if (usuario && vista !== 'tabla' && !vistasPermitidas[vista]) {
      navigate('/tabla')
    }
  }, [usuario, vista, navigate])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const perfil = await obtenerCrearPerfilUsuario(firebaseUser)

          if (firebaseUser.email.toLowerCase() === 'josecarlosdominguezdiaz3@gmail.com' && !sessionStorage.getItem('temp_alert_shown')) {
            appAlert('Tienes acceso temporal de 1 semana a la plataforma como administrador.', 'Acceso temporal');
            sessionStorage.setItem('temp_alert_shown', 'true');
          }

          setUsuario({
            nombre: perfil.nombre,
            email: perfil.email,
            foto: perfil.foto,
            uid: perfil.uid,
            rol: perfil.rol,
            activo: perfil.activo,
            onboardingCompletado: perfil.onboardingCompletado === true,
            preferencias: perfil.preferencias || null,
          })
        } catch (err) {
          console.error('Error al cargar perfil:', err)
          setUsuario(null)
        }
      } else {
        setUsuario(null)
      }
      setAuthCargando(false)
    })
    return unsubscribe
  }, [])

  const prefsFilter = useMemo(() => {
    if (esSoporte) return null
    if (!usuario?.preferencias) return null
    const p = usuario.preferencias
    if (p.tipo === 'estudiante') {
      return (h) => h.carrera === p.carrera && h.grupo === p.grupo && h.turno === p.turno
    }
    if (p.tipo === 'docente') {
      return (h) => slugify(h.profesor) === p.profesorId
    }
    return null
  }, [usuario?.preferencias, esSoporte])

  const horariosPropiosAlumno = useMemo(() => {
    const p = usuario?.preferencias
    if (!p || !p.carrera || !p.grupo || !p.turno) return []
    return horariosDinamicos.filter(
      (h) => h.carrera === p.carrera && h.grupo === p.grupo && h.turno === p.turno
    )
  }, [horariosDinamicos, usuario?.preferencias])

  const baseHorarios = useMemo(() => {
    if (esSoporte || esDocente) return horariosDinamicos
    if (prefsFilter) return horariosDinamicos.filter(prefsFilter)
    return horariosDinamicos
  }, [prefsFilter, horariosDinamicos, esSoporte, esDocente])

  const filtrarPorPrefs = useMemo(() => {
    if (!prefsFilter) return (c) => c
    return (clases) => clases.filter(prefsFilter)
  }, [prefsFilter])

  useEffect(() => {
    const actualizar = () => {
      setClasesAhora(filtrarPorPrefs(getClasesActuales(null, horariosDinamicos)))
      setClasesProximas(filtrarPorPrefs(getClasesProximas(5, null, horariosDinamicos)))
      setClasesProximas10(filtrarPorPrefs(getClasesProximas(10, null, horariosDinamicos)))
      setClasesTerminando(filtrarPorPrefs(getClasesTerminando(5, null, horariosDinamicos)))
      setTurnoActual(getTurnoActual(null))
    }
    actualizar()
    const intervalo = setInterval(actualizar, 60000)
    return () => clearInterval(intervalo)
  }, [filtrarPorPrefs, horariosDinamicos])

  useEffect(() => {
    if (!vistasPermitidas[vista]) setVista('tabla')
  }, [usuario, vista])

  useEffect(() => {
    if (carreraFiltro === 'Todas') return
    const validos = ['Todas', ...new Set(
      baseHorarios.filter(h => turnoFiltro === 'Todos' || h.turno === turnoFiltro).map(h => h.carrera)
    )]
    if (!validos.includes(carreraFiltro)) setCarreraFiltro('Todas')
  }, [turnoFiltro, baseHorarios])

  useEffect(() => {
    if (turnoFiltro === 'Todos') return
    const validos = ['Todos', ...new Set(
      baseHorarios.filter(h => carreraFiltro === 'Todas' || h.carrera === carreraFiltro).map(h => h.turno)
    )]
    if (!validos.includes(turnoFiltro)) setTurnoFiltro('Todos')
  }, [carreraFiltro, baseHorarios])

  useEffect(() => {
    if (grupoFiltro === 'Todos') return
    const validos = ['Todos', ...new Set(
      baseHorarios
        .filter(h => carreraFiltro === 'Todas' || h.carrera === carreraFiltro)
        .filter(h => turnoFiltro === 'Todos' || h.turno === turnoFiltro)
        .map(h => h.grupo)
    )]
    if (!validos.includes(grupoFiltro)) setGrupoFiltro('Todos')
  }, [carreraFiltro, turnoFiltro, baseHorarios])

  const handleLogout = async () => {
    await signOut(auth)
    setUsuario(null)
  }

  function filtrar(omitir) {
    return baseHorarios.filter(h => {
      if (omitir !== 'carrera' && carreraFiltro !== 'Todas' && h.carrera !== carreraFiltro) return false
      if (omitir !== 'turno' && turnoFiltro !== 'Todos' && h.turno !== turnoFiltro) return false
      if (omitir !== 'grupo' && grupoFiltro !== 'Todos' && h.grupo !== grupoFiltro) return false
      if (omitir !== 'dia' && diaFiltro !== 'Todos' && h.dia !== diaFiltro) return false
      if (omitir !== 'salon' && salonFiltro !== 'Todos' && h.salon !== salonFiltro) return false
      if (omitir !== 'profesor' && profesorFiltro !== 'Todos' && h.profesor !== profesorFiltro) return false
      if (omitir !== 'piso' && pisoFiltro !== 'Todos' && getPiso(h.salon) !== pisoFiltro) return false
      return true
    })
  }

  const opcionesFiltros = useMemo(() => ({
    carreras: ['Todas', ...new Set(baseHorarios.map(h => h.carrera).filter(Boolean))].sort((a, b) => a === 'Todas' ? -1 : b === 'Todas' ? 1 : a.localeCompare(b, 'es')),
    turnos: ['Todos', ...new Set(baseHorarios.map(h => h.turno).filter(Boolean))],
    grupos: ['Todos', ...[...new Set(baseHorarios.map(h => h.grupo).filter(Boolean))].sort(ordenarGruposNatural)],
    salones: ['Todos', ...[...new Set(baseHorarios.map(h => h.salon).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))],
    profesores: ['Todos', ...[...new Set(baseHorarios.map(h => h.profesor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))],
    pisos: ['Todos', 'Planta Baja', 'Piso 1', 'Piso 5', 'Mezzanine'],
    dias: ['Todos', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'],
  }), [baseHorarios])

  const horariosFiltrados = useMemo(() => {
    const f = { carrera: carreraFiltro, turno: turnoFiltro, grupo: grupoFiltro, dia: diaFiltro, salon: salonFiltro, profesor: profesorFiltro, piso: pisoFiltro }
    const busq = textoBusqueda.trim().toLowerCase()
    let resultado = baseHorarios
    if (!Object.values(f).every(v => v === 'Todas' || v === 'Todos')) {
      resultado = baseHorarios.filter(h => {
        if (f.carrera !== 'Todas' && h.carrera !== f.carrera) return false
        if (f.turno !== 'Todos' && h.turno !== f.turno) return false
        if (f.grupo !== 'Todos' && h.grupo !== f.grupo) return false
        if (f.dia !== 'Todos' && h.dia !== f.dia) return false
        if (f.salon !== 'Todos' && h.salon !== f.salon) return false
        if (f.profesor !== 'Todos' && h.profesor !== f.profesor) return false
        if (f.piso !== 'Todos' && getPiso(h.salon) !== f.piso) return false
        return true
      })
    }
    if (busq) {
      resultado = resultado.filter(h =>
        h.materia?.toLowerCase().includes(busq) ||
        h.profesor?.toLowerCase().includes(busq)
      )
    }
    return resultado
  }, [baseHorarios, carreraFiltro, turnoFiltro, grupoFiltro, diaFiltro, salonFiltro, profesorFiltro, pisoFiltro, textoBusqueda])

  const salonesAgrupados = useMemo(() =>
    horariosFiltrados.reduce((acc, h) => {
      if (!acc[h.salon]) acc[h.salon] = []
      acc[h.salon].push(h)
      return acc
    }, {}),
    [horariosFiltrados])

  const limpiarFiltros = () => {
    setCarreraFiltro('Todas')
    setTurnoFiltro('Todos')
    setGrupoFiltro('Todos')
    setDiaFiltro('Todos')
    setSalonFiltro('Todos')
    setProfesorFiltro('Todos')
    setPisoFiltro('Todos')
    setTextoBusqueda('')
  }

  const conflictos = useMemo(() => detectarConflictos(horariosDinamicos), [horariosDinamicos])

  const ocupacion = useMemo(() => {
    const ahora = getClasesActuales(null, horariosDinamicos)
    const ocupados = new Set()
    const mapa = {}
    ahora.forEach(c => {
      if (c.salon) {
        ocupados.add(c.salon)
        if (!mapa[c.salon]) mapa[c.salon] = []
        mapa[c.salon].push(c)
      }
    })
    const todosSalones = [...new Set(horariosDinamicos.map(h => h.salon).filter(Boolean))].sort()
    return { ocupados: [...ocupados], mapa, todosSalones }
  }, [horariosDinamicos])

  const hayFiltros = carreraFiltro !== 'Todas' || turnoFiltro !== 'Todos' ||
    grupoFiltro !== 'Todos' || diaFiltro !== 'Todos' ||
    salonFiltro !== 'Todos' || profesorFiltro !== 'Todos' ||
    pisoFiltro !== 'Todos' || textoBusqueda !== ''

  if (authCargando) {
    return (
      <div className="app-loading">
        <div className="app-loading__spinner" />
        <p>Cargando...</p>
      </div>
    )
  }

  if (!usuario) {
    return <LoginPage />
  }

  if (necesitaSetup) {
    return (
      <div className="app">
        <SetupProfile usuario={usuario} onCompletado={(u) => setUsuario(u)} />
      </div>
    )
  }

  return (
    <div className="app">

      {necesitaSetup && (
        <SetupProfile usuario={usuario} onCompletado={(u) => setUsuario(u)} />
      )}

      <Navbar
        usuario={usuario}
        onLogout={handleLogout}
        onInfoClick={() => setMostrarInfo(true)}
        turnoActual={turnoActual}
        tema={tema}
        onToggleTema={() => setTema(t => t === 'claro' ? 'oscuro' : 'claro')}
        systemConfig={systemConfig}
      />

      {systemConfig?.avisoActivo && systemConfig?.avisoTexto && !avisoOculto && (
        <div className={`system-banner system-banner--${systemConfig.avisoTipo || 'info'}`} role="status">
          <span>{systemConfig.avisoTexto}</span>
          <button
            type="button"
            className="system-banner__close"
            onClick={() => setAvisoOculto(true)}
            aria-label="Cerrar aviso"
          >
            ×
          </button>
        </div>
      )}

      <main className={`app-main ${vista === 'soporte' ? 'app-main--wide' : ''}`}>

        <ViewSelector
          usuario={usuario}
          onPedirEquipo={() => { setPrestamoAEditar(null); setMostrarPrestamoModal(true) }}
          onAbrirSolicitudSoporte={() => setMostrarSolicitudSoporte(true)}
          onAbrirQuejaSoporte={() => setMostrarQuejaSoporte(true)}
          onMiHorario={() => {
            const p = usuario?.preferencias
            if (p?.carrera) setCarreraFiltro(p.carrera)
            if (p?.turno) setTurnoFiltro(p.turno)
            if (p?.grupo) setGrupoFiltro(p.grupo)
          }}
          onVerTodos={() => { setCarreraFiltro('Todas'); setTurnoFiltro('Todos'); setGrupoFiltro('Todos'); setDiaFiltro('Todos'); setSalonFiltro('Todos'); setProfesorFiltro('Todos'); setPisoFiltro('Todos'); setTextoBusqueda('') }}
          filtroActivo={
            esServicio && usuario?.preferencias?.tipo === 'estudiante' &&
            carreraFiltro === usuario?.preferencias?.carrera &&
            turnoFiltro === usuario?.preferencias?.turno &&
            grupoFiltro === usuario?.preferencias?.grupo
          }
        />

        {vista !== 'print' && vista !== 'admin' && vista !== 'soporte' && vista !== 'mis-prestamos' && vista !== 'directorio-docentes' && vista !== 'mantenimiento-institucional' && (
          <>
            {esVistaAlumno && vista !== 'servicio-contraturno' ? (
              usuario?.preferencias?.grupo && (
                <div className="alumno-schedule-banner">
                  <div>
                    <h2>Mi Horario Semanal — {usuario.preferencias.carrera} {usuario.preferencias.grupo}</h2>
                    <p>Turno {usuario.preferencias.turno} · Lunes a Viernes · {horariosPropiosAlumno.length} bloques</p>
                  </div>
                  <button
                    type="button"
                    className="alumno-schedule-banner__btn"
                    onClick={() => descargarICS(generarICS(horariosPropiosAlumno), `horario-${usuario.preferencias.carrera}-${usuario.preferencias.grupo}.ics`)}
                  >
                    Descargar calendario (.ics)
                  </button>
                </div>
              )
            ) : vista === 'servicio-contraturno' ? (
              <>
                <ProjectorPanel
                  clases={clasesAhora}
                  proximas={clasesProximas}
                  proximas10={clasesProximas10}
                  terminando={clasesTerminando}
                />

                <FiltersBar
                  carreras={opcionesFiltros.carreras} carreraFiltro={carreraFiltro} setCarreraFiltro={setCarreraFiltro}
                  turnos={opcionesFiltros.turnos} turnoFiltro={contraturnoServicio} setTurnoFiltro={setTurnoFiltro}
                  grupos={opcionesFiltros.grupos} grupoFiltro={grupoFiltro} setGrupoFiltro={setGrupoFiltro}
                  dias={opcionesFiltros.dias} diaFiltro="Todos" setDiaFiltro={setDiaFiltro}
                  salones={opcionesFiltros.salones} salonFiltro={salonFiltro} setSalonFiltro={setSalonFiltro}
                  profesores={opcionesFiltros.profesores} profesorFiltro={profesorFiltro} setProfesorFiltro={setProfesorFiltro}
                  pisos={opcionesFiltros.pisos} pisoFiltro={pisoFiltro} setPisoFiltro={setPisoFiltro}
                  textoBusqueda={textoBusqueda} setTextoBusqueda={setTextoBusqueda}
                  bloquearDiaTurno
                />

                {(hayFiltros || textoBusqueda) && (
                  <div className="resultados-meta">
                    <div className="resultados-acciones">
                      <button className="btn-limpiar" onClick={limpiarFiltros}>
                        Limpiar filtros
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <ModalidadSwitch
                  planModalidad={planModalidad}
                  onChangePlan={setPlanModalidad}
                  bloqueMixto={bloqueMixto}
                  onChangeBloqueMixto={setBloqueMixto}
                  totalNormal={horariosNormalFuente.length}
                  totalMixto={horariosMixtoFuente.length}
                  totalMixtoB1={horariosMixtoB1.length}
                  totalMixtoB2={horariosMixtoB2.length}
                  esAdmin={esAdmin}
                  onIrAdminHorarios={() => navigate('/admin/horarios')}
                />

                {(clasesAhora.length > 0 || esSoporte) && (
                  <CurrentClassPanel clases={clasesAhora} />
                )}

                {esSoporte && (
                  <ProjectorPanel
                    clases={clasesAhora}
                    proximas={clasesProximas}
                    proximas10={clasesProximas10}
                    terminando={clasesTerminando}
                  />
                )}
              </>
            )}

            {!esVistaAlumno && !esEstudianteFiltrado && (vista === 'tabla' || vista === 'salones') && (
              <>
                <FiltersBar
                  carreras={opcionesFiltros.carreras} carreraFiltro={carreraFiltro} setCarreraFiltro={setCarreraFiltro}
                  turnos={opcionesFiltros.turnos} turnoFiltro={turnoFiltro} setTurnoFiltro={setTurnoFiltro}
                  grupos={opcionesFiltros.grupos} grupoFiltro={grupoFiltro} setGrupoFiltro={setGrupoFiltro}
                  dias={opcionesFiltros.dias} diaFiltro={diaFiltro} setDiaFiltro={setDiaFiltro}
                  salones={opcionesFiltros.salones} salonFiltro={salonFiltro} setSalonFiltro={setSalonFiltro}
                  profesores={opcionesFiltros.profesores} profesorFiltro={profesorFiltro} setProfesorFiltro={setProfesorFiltro}
                  pisos={opcionesFiltros.pisos} pisoFiltro={pisoFiltro} setPisoFiltro={setPisoFiltro}
                  textoBusqueda={textoBusqueda} setTextoBusqueda={setTextoBusqueda}
                />

                <div className="resultados-meta">
                  <div className="resultados-acciones">
                    <span>
                      {horariosFiltrados.length === 0
                        ? 'Sin resultados'
                        : `${horariosFiltrados.length} clase${horariosFiltrados.length !== 1 ? 's' : ''}`}
                    </span>
                    {(hayFiltros || textoBusqueda) && (
                      <button className="btn-limpiar" onClick={limpiarFiltros}>
                        Limpiar filtros
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}

        <Routes>
          <Route path="/" element={
            esVistaAlumno
              ? <WeeklyTable horarios={horariosPropiosAlumno} />
              : (
                <div style={{ position: 'relative' }}>
                  <DailySchedule
                    horarios={horariosFiltrados}
                    diaFiltroExterno={diaFiltro}
                    turnoFiltroExterno={turnoFiltro}
                    planModalidad={planModalidad}
                  />
                </div>
              )
          } />
          <Route path="/tabla" element={
            esVistaAlumno
              ? <WeeklyTable horarios={horariosPropiosAlumno} />
              : (
                <div style={{ position: 'relative' }}>
                  <DailySchedule
                    horarios={horariosFiltrados}
                    diaFiltroExterno={diaFiltro}
                    turnoFiltroExterno={turnoFiltro}
                    planModalidad={planModalidad}
                  />
                </div>
              )
          } />
          <Route path="/servicio-contraturno" element={
            esServicio
              ? (
                <div style={{ position: 'relative' }}>
                  <DailySchedule
                    horarios={horariosFiltrados}
                    planModalidad={planModalidad}
                    bloquearControles
                    turnoFijo={contraturnoServicio}
                  />
                </div>
              )
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/mis-clases" element={
            esDocente
              ? <MisClases
                horarios={horariosDinamicos.filter(h => slugify(h.profesor) === usuario?.preferencias?.profesorId)}
                profesorNombre={usuario?.preferencias?.profesorLabel}
                onClaseClick={null}
              />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/mis-prestamos" element={
            puedePedirYSoporte
              ? <MisPrestamos
                usuario={usuario}
                onNuevoPrestamo={() => { setPrestamoAEditar(null); setMostrarPrestamoModal(true) }}
                onEditarPrestamo={(p) => { setPrestamoAEditar(p); setMostrarPrestamoModal(true) }}
              />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/directorio-docentes" element={
            esVistaAlumno
              ? <DirectorioDocentes
                usuario={usuario}
                horariosAlumno={horariosPropiosAlumno}
              />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/mantenimiento-institucional" element={
            esMantenimiento
              ? <MantenimientoInstitucional
                usuario={usuario}
                horariosDinamicos={horariosDinamicos}
              />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/salones" element={
            <div className="general-schedule-view">
              <div className="general-subtabs">
                <div className="general-subtabs__group" role="tablist" aria-label="Vistas de horario general">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={subVistaGeneral === 'semanal'}
                    className={`general-subtabs__btn ${subVistaGeneral === 'semanal' ? 'general-subtabs__btn--active' : ''}`}
                    onClick={() => setSubVistaGeneral('semanal')}
                  >
                    Horario general
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={subVistaGeneral === 'salon'}
                    className={`general-subtabs__btn ${subVistaGeneral === 'salon' ? 'general-subtabs__btn--active' : ''}`}
                    onClick={() => setSubVistaGeneral('salon')}
                  >
                    Por salón
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={subVistaGeneral === 'maestro'}
                    className={`general-subtabs__btn ${subVistaGeneral === 'maestro' ? 'general-subtabs__btn--active' : ''}`}
                    onClick={() => setSubVistaGeneral('maestro')}
                  >
                    Por maestro
                  </button>
                </div>

                {horariosFiltrados.length > 0 && (
                  <div className="general-subtabs__actions">
                    <button
                      className="btn-exportar"
                      onClick={() => descargarICS(generarICS(horariosFiltrados))}
                      title="Exportar horario a calendario (.ics)"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <polyline points="7 10 12 15 17 10" />
                        <line x1="12" y1="15" x2="12" y2="3" />
                      </svg>
                      Exportar .ics
                    </button>
                    <button
                      className="btn-ayuda-ics"
                      onClick={() => setMostrarAyudaICS(true)}
                      title="Cómo importar el archivo .ics en tu calendario"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="16" x2="12" y2="12" />
                        <line x1="12" y1="8" x2="12.01" y2="8" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>

              {subVistaGeneral === 'semanal' && (
                <WeeklyTable horarios={horariosFiltrados} />
              )}

              {subVistaGeneral === 'salon' && (
                horariosFiltrados.length === 0
                  ? <div className="weekly-empty"><Search size={20} /><p>Sin resultados — intenta cambiar los filtros</p></div>
                  : <div className="rooms-grid">
                    {Object.entries(salonesAgrupados).sort(([a], [b]) => a.localeCompare(b)).map(([salon, clases]) => (
                      <RoomCard
                        key={salon}
                        salon={salon}
                        clases={clases}
                        onReportarFalla={esSoporte ? (s) => navigate(`/soporte/fallas?aula=${encodeURIComponent(s)}`) : null}
                      />
                    ))}
                  </div>
              )}

              {subVistaGeneral === 'maestro' && (
                <TeacherSchedule horarios={horariosFiltrados} />
              )}
            </div>
          } />
          <Route path="/ocupacion" element={
            <OcupacionView
              horariosDinamicos={horariosDinamicos}
              esSoporte={esSoporte}
              planModalidad={planModalidad}
              onReportarFalla={(salon, claseActual) => {
                const params = new URLSearchParams({ aula: salon })
                if (claseActual?.materia) params.set('materia', claseActual.materia)
                if (claseActual?.profesor) params.set('profesor', claseActual.profesor)
                navigate(`/soporte/fallas?${params.toString()}`)
              }}
            />
          } />
          <Route path="/prestamos" element={
            esSoporteCompleto
              ? <PrestamosPanel usuario={usuario} />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/proyectores" element={
            esSoporteCompleto
              ? <Navigate to="/prestamos" replace />
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/print" element={
            esSoporteCompleto
              ? (
                <Suspense fallback={<div className="app-loading" style={{ minHeight: '300px' }}><div className="app-loading__spinner" /><p>Cargando centro de impresión...</p></div>}>
                  <PrintPage
                    horariosNormal={horariosNormalFuente}
                    horariosMixto={horariosMixtoFuente}
                    planInicial={planModalidad}
                    bloqueMixtoInicial={bloqueMixto}
                    systemConfig={systemConfig}
                    onVolver={() => navigate('/tabla')}
                  />
                </Suspense>
              )
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/conflictos" element={
            esSoporteCompleto
              ? (
                <ConflictosView
                  conflictos={conflictos}
                  totalClasesAnalizadas={horariosDinamicos.length}
                  planModalidad={planModalidad}
                  esAdmin={esAdmin}
                  onIrAdminHorarios={() => navigate('/admin/horarios')}
                  onReportarTicket={(conf) => {
                    const params = new URLSearchParams({
                      aula: conf.recurso || '',
                      materia: `Conflicto: ${conf.mensaje}`,
                    })
                    navigate(`/soporte/fallas?${params.toString()}`)
                  }}
                />
              )
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/soporte/*" element={
            esSoporte
              ? (
                <Suspense fallback={<div className="app-loading" style={{ minHeight: '300px' }}><div className="app-loading__spinner" /><p>Cargando panel de soporte...</p></div>}>
                  <SoporteModule
                    usuario={usuario}
                    horariosDinamicos={horariosDinamicos}
                    simulacion={null}
                    ocupacion={ocupacion}
                    systemConfig={systemConfig}
                  />
                </Suspense>
              )
              : <Navigate to="/tabla" replace />
          } />
          <Route path="/admin/*" element={
            esAdmin
              ? (
                <AdminPanel
                  usuario={usuario}
                  horariosDinamicos={horariosNormalFuente}
                  horariosMixto={horariosMixtoFuente}
                  setVista={setVista}
                  systemConfig={systemConfig}
                  conflictosCount={conflictos.length}
                />
              )
              : <Navigate to="/tabla" replace />
          } />
          <Route path="*" element={<Navigate to="/tabla" replace />} />
        </Routes>

      </main>

      <NotificationCenter />
      <AppDialog />

      {mostrarSolicitudSoporte && (
        <SolicitudSoporteModal
          usuario={usuario}
          horarios={horariosDinamicos}
          onClose={() => setMostrarSolicitudSoporte(false)}
        />
      )}

      {mostrarQuejaSoporte && (
        <QuejaSugerenciaModal
          usuario={usuario}
          horarios={horariosDinamicos}
          onClose={() => setMostrarQuejaSoporte(false)}
        />
      )}

      {mostrarSolicitud && (
        <SolicitudEquipoModal
          usuario={usuario}
          horarios={horariosDinamicos.filter(h => slugify(h.profesor) === usuario?.preferencias?.profesorId)}
          onClose={() => setMostrarSolicitud(false)}
        />
      )}
      {mostrarPrestamoModal && (
        <PrestamoModal
          prestamoAEditar={prestamoAEditar}
          defaultMaestro={esDocente ? usuario?.preferencias?.profesorLabel : (usuario?.nombre || '')}
          usuario={usuario}
          esSoporte={esSoporte}
          onClose={() => { setMostrarPrestamoModal(false); setPrestamoAEditar(null) }}
        />
      )}

      {mostrarInfo && (
        <InfoPage onClose={() => setMostrarInfo(false)} systemConfig={systemConfig} />
      )}

      {mostrarAyudaICS && (
        <div className="crud-modal-backdrop" onClick={() => setMostrarAyudaICS(false)}>
          <div className="crud-modal" style={{ maxWidth: '580px' }} onClick={e => e.stopPropagation()}>
            <div className="crud-modal-header">
              <h3>Como importar tu horario</h3>
              <button className="crud-modal-close" onClick={() => setMostrarAyudaICS(false)}>x</button>
            </div>
            <div className="crud-modal-body">
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--color-primary)' }}>Google Calendar (Web)</h4>
                <ol style={{ margin: 0, paddingLeft: 'var(--space-6)', fontSize: 'var(--text-sm)', lineHeight: '1.8' }}>
                  <li>Abre <a href="https://calendar.google.com" target="_blank" rel="noopener">calendar.google.com</a></li>
                  <li>Haz clic en el engranaje (arriba a la derecha) y selecciona <strong>Configuracion</strong></li>
                  <li>Ve a <strong>Importar y exportar</strong></li>
                  <li>En "Importar", selecciona el archivo <code>.ics</code> descargado</li>
                  <li>Elige el calendario destino y haz clic en <strong>Importar</strong></li>
                </ol>
                <p style={{ margin: 'var(--space-2) 0 0', fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>Tambien puedes arrastrar el archivo .ics directamente a la ventana de Google Calendar.</p>
              </div>
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--color-primary)' }}>Google Calendar (Android)</h4>
                <ol style={{ margin: 0, paddingLeft: 'var(--space-6)', fontSize: 'var(--text-sm)', lineHeight: '1.8' }}>
                  <li>Abre la app <strong>Google Calendar</strong></li>
                  <li>Toca las 3 lineas (menu) y luego <strong>Configuracion</strong></li>
                  <li>Toca <strong>Importar</strong> y selecciona el archivo <code>.ics</code></li>
                </ol>
              </div>
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--color-primary)' }}>Apple Calendar (iPhone / Mac)</h4>
                <ol style={{ margin: 0, paddingLeft: 'var(--space-6)', fontSize: 'var(--text-sm)', lineHeight: '1.8' }}>
                  <li>Descarga el archivo <code>.ics</code> en tu dispositivo</li>
                  <li>Abrelo desde la app <strong>Archivos</strong> o desde <strong>Descargas</strong></li>
                  <li>Selecciona <strong>Calendario</strong> para importarlo</li>
                  <li>Elige el calendario donde agregarlo</li>
                </ol>
              </div>
              <div style={{ marginBottom: 'var(--space-4)' }}>
                <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--color-primary)' }}>Outlook (Web / Escritorio)</h4>
                <ol style={{ margin: 0, paddingLeft: 'var(--space-6)', fontSize: 'var(--text-sm)', lineHeight: '1.8' }}>
                  <li>Abre <a href="https://outlook.live.com/calendar" target="_blank" rel="noopener">Outlook Calendar</a></li>
                  <li>Haz clic en <strong>Agregar calendario</strong> y luego <strong>Cargar desde archivo</strong></li>
                  <li>Selecciona el archivo <code>.ics</code> descargado</li>
                </ol>
              </div>
            </div>
            <div className="crud-modal-footer" style={{ justifyContent: 'space-between', gap: 'var(--space-4)' }}>
              <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>Los eventos se generan respetando los dias festivos del calendario academico. Las clases apareceran como eventos semanales hasta el fin del cuatrimestre.</p>
              <button className="crud-btn-guardar" onClick={() => setMostrarAyudaICS(false)}>Entendido</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default App
