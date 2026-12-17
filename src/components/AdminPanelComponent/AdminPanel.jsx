// AdminPanel.jsx
import { useState, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { collection, query, orderBy, onSnapshot, getDocs, doc, updateDoc, deleteDoc, writeBatch, addDoc } from 'firebase/firestore'
import { db, eliminarSolicitudEquipo, autorizarCorreo, eliminarCorreoAutorizado } from '../../firebase'
import { saveSystemConfig } from '../../services/configService'
import { notificarApp } from '../../utils/notifications'
import { appAlert, appConfirm } from '../../utils/dialog'
import AdminConfigTab from './AdminConfigTab'
import AdminAccesosTab from './AdminAccesosTab'
import { descargarCSV, descargarJSON, fechaHoyArchivo } from './exportUtils'
import './AdminPanel.css'

const ROLES = ['estudiante', 'docente', 'servicio', 'soporte', 'administrativo', 'mantenimiento', 'admin']
const ETIQUETAS_ROL = { estudiante: 'Estudiante', docente: 'Docente', servicio: 'Servicio Social', soporte: 'Soporte Técnico', administrativo: 'Administrativo UTJ', mantenimiento: 'Mantenimiento', admin: 'Admin', superadmin: 'Superusuario' }
const ETIQUETAS_CORTAS = { estudiante: 'Estu', docente: 'Doc', servicio: 'Serv', soporte: 'Sop', administrativo: 'Admini', mantenimiento: 'Mant', admin: 'Admin', superadmin: 'Super' }
const COLORES_ROL = { estudiante: '#2e7d32', docente: '#1565c0', servicio: '#6d28d9', soporte: '#00763c', administrativo: '#e65100', mantenimiento: '#f97316', admin: '#c62828', superadmin: '#b71c1c' }

// ── Helpers e Inteligencia de Parseo para PDF y Texto ──

const esSalon = (str) => {
  const s = str.trim().toLowerCase();
  if (s.includes('definir') || s.includes('por definir') || s.includes('aula por')) return false;
  return (
    s.includes('aula') ||
    s.includes('laboratorio') ||
    s.includes('lab') ||
    s.includes('taller') ||
    s.includes('salon') ||
    s.includes('salón') ||
    /^(pb\d+|m\d+|\d{3})$/i.test(s)
  );
};

function agruparYFusionarItemsPDF(rawItems) {
  const items = rawItems.filter(it => it.str && it.str.trim() !== '');
  if (items.length === 0) return [];

  const rows = [];
  items.forEach(item => {
    const x = item.transform[4];
    const y = item.transform[5];
    const width = item.width || 0;
    const height = item.height || 0;

    let placed = false;
    for (const row of rows) {
      if (Math.abs(row.y - y) < 6) {
        row.items.push({ text: item.str, x, y, width, height });
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push({ y, items: [{ text: item.str, x, y, width, height }] });
    }
  });

  rows.sort((a, b) => b.y - a.y);

  const mergedItems = [];
  rows.forEach(row => {
    row.items.sort((a, b) => a.x - b.x);

    const rowMerged = [];
    let current = row.items[0];

    for (let i = 1; i < row.items.length; i++) {
      const next = row.items[i];
      const distance = next.x - (current.x + current.width);
      
      if (distance < 4) {
        const needsSpace = !current.text.endsWith(' ') && !next.text.startsWith(' ');
        current.text += (needsSpace ? ' ' : '') + next.text;
        current.width = (next.x + next.width) - current.x;
      } else {
        rowMerged.push(current);
        current = next;
      }
    }
    rowMerged.push(current);
    mergedItems.push(...rowMerged);
  });

  return mergedItems;
}

export function parsearUTJPdfConCoordenadas(rawItems, defaultCarrera = 'DSM', defaultTurno = 'Matutino', defaultGrupo = '1A') {
  const items = rawItems.length > 0 && 'text' in rawItems[0]
    ? rawItems
    : agruparYFusionarItemsPDF(rawItems);
  if (items.length === 0) return [];

  const diasBuscados = ['LUNES', 'MARTES', 'MIERCOLES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'];
  const diasSemanaMap = {
    'LUNES': 'Lunes',
    'MARTES': 'Martes',
    'MIERCOLES': 'Miércoles',
    'MIÉRCOLES': 'Miércoles',
    'JUEVES': 'Jueves',
    'VIERNES': 'Viernes'
  };

  const dayHeaders = items.filter(it => {
    const txt = it.text.trim().toUpperCase();
    return diasBuscados.includes(txt);
  });

  const dayAnchors = [];
  dayHeaders.forEach(h => {
    const txt = h.text.trim().toUpperCase();
    const name = diasSemanaMap[txt];
    if (name) {
      if (!dayAnchors.some(a => a.name === name)) {
        dayAnchors.push({ name, x: h.x });
      }
    }
  });

  dayAnchors.sort((a, b) => a.x - b.x);

  const diasSemana = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
  if (dayAnchors.length === 0) {
    dayAnchors.push({ name: 'Lunes', x: 120 });
    dayAnchors.push({ name: 'Martes', x: 220 });
    dayAnchors.push({ name: 'Miércoles', x: 320 });
    dayAnchors.push({ name: 'Jueves', x: 420 });
    dayAnchors.push({ name: 'Viernes', x: 520 });
  } else if (dayAnchors.length < 5) {
    let startX = 120;
    let dxCol = 100;
    
    if (dayAnchors.length > 1) {
      const diffs = [];
      for (let i = 0; i < dayAnchors.length - 1; i++) {
        diffs.push(dayAnchors[i+1].x - dayAnchors[i].x);
      }
      dxCol = diffs.reduce((sum, v) => sum + v, 0) / diffs.length;
    }
    
    const ref = dayAnchors[0];
    const refIdx = diasSemana.indexOf(ref.name);
    startX = ref.x - refIdx * dxCol;
    
    const completeDayAnchors = [];
    diasSemana.forEach((d, idx) => {
      const existing = dayAnchors.find(a => a.name === d);
      if (existing) {
        completeDayAnchors.push(existing);
      } else {
        completeDayAnchors.push({ name: d, x: startX + idx * dxCol });
      }
    });
    
    dayAnchors.length = 0;
    dayAnchors.push(...completeDayAnchors);
    dayAnchors.sort((a, b) => a.x - b.x);
  }

  const firstDayX = dayAnchors[0].x;
  const lastDayX = dayAnchors[dayAnchors.length - 1].x;
  const headerY = dayHeaders.length > 0 ? dayHeaders[0].y : 9999;

  // 1. Detectamos block items de la columna izquierda (números 1 a 8)
  const blockItems = items.filter(it => {
    const txt = it.text.trim();
    return /^[1-8](?:\s|$)/.test(txt) && it.x < firstDayX;
  });

  let blockAnchors = [];
  blockItems.forEach(b => {
    const match = b.text.trim().match(/^[1-8]/);
    if (match) blockAnchors.push({ num: Number(match[0]), y: b.y });
  });
  
  blockAnchors.sort((a, b) => b.y - a.y);

  // 2. Calcular la distancia vertical promedio (dy)
  let dy = 50; 
  if (blockAnchors.length > 1) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < blockAnchors.length - 1; i++) {
      const diff = Math.abs(blockAnchors[i].y - blockAnchors[i + 1].y);
      if (diff > 20 && diff < 100) {
        sum += diff;
        count++;
      }
    }
    if (count > 0) dy = sum / count;
  } else {
    const gridYs = items
      .filter(it => it.x >= firstDayX - 25 && it.x <= lastDayX + 65 && it.y < headerY - 10)
      .map(it => it.y)
      .sort((a, b) => b - a);
    
    const diffs = [];
    for (let i = 0; i < gridYs.length - 1; i++) {
      const diff = Math.abs(gridYs[i] - gridYs[i + 1]);
      if (diff > 25 && diff < 80) {
        diffs.push(diff);
      }
    }
    if (diffs.length > 0) {
      dy = diffs.reduce((sum, val) => sum + val, 0) / diffs.length;
    }
  }

  if (dy < 30 || dy > 90) {
    dy = 50;
  }

  // 3. Proyectar/Reconstruir un listado COMPLETO de 8 bloques para garantizar que no se pierda nada
  if (blockAnchors.length > 0) {
    const refBlock = blockAnchors[0]; 
    const completeAnchors = [];
    for (let b = 1; b <= 8; b++) {
      const steps = b - refBlock.num;
      const projectedY = refBlock.y - steps * dy;
      completeAnchors.push({ num: b, y: projectedY });
    }
    blockAnchors = completeAnchors;
  } else {
    const completeAnchors = [];
    const startY = headerY - 45; 
    for (let b = 1; b <= 8; b++) {
      completeAnchors.push({ num: b, y: startY - (b - 1) * dy });
    }
    blockAnchors = completeAnchors;
  }

  blockAnchors.sort((a, b) => b.y - a.y);

  // Límites verticales basados en la proyección completa de los 8 bloques
  const upperLimit = blockAnchors[0].y + dy * 0.6;
  const lowerLimit = blockAnchors[blockAnchors.length - 1].y - dy * 0.6;

  // Parsear leyenda a la derecha del viernes (usando la Friday X de anclaje)
  const legendItems = items.filter(it => it.x > lastDayX + 60);
  const legendRows = [];
  legendItems.forEach(item => {
    let placed = false;
    for (const row of legendRows) {
      if (Math.abs(row.y - item.y) < 6) {
        row.items.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) {
      legendRows.push({ y: item.y, items: [item] });
    }
  });

  const subjectTeacherMap = {};
  legendRows.forEach(row => {
    row.items.sort((a, b) => a.x - b.x);
    const LEGEND_SKIP = ['materia', 'profesor', 'materia', 'hrs', 'dif', 'n°', 'no.'];
    const texts = row.items
      .map(it => it.text.trim())
      .filter(t => t.length > 3 && !LEGEND_SKIP.some(s => t.toLowerCase().includes(s)));
    if (texts.length >= 2) {
      const materiaName = texts[0];
      const teacherName = texts[texts.length - 1];
      const cleanTeacher = teacherName.replace(/^(ing\.|lic\.|mtro\.|mtra\.|dr\.|dra\.)\s+/i, '');
      subjectTeacherMap[materiaName.toLowerCase()] = cleanTeacher;
    }
  });

  // Agrupar celdas del horario
  const cellGroups = {};
  const gridItems = items.filter(it => {
    // 1. Debe estar en el rango horizontal de los días de la semana
    const inXRange = it.x >= firstDayX - 25 && it.x <= lastDayX + 65;
    if (!inXRange) return false;

    // 2. Debe estar dentro del rango vertical completo proyectado de las clases
    if (it.y > upperLimit || it.y < lowerLimit) return false;

    // 3. Ignorar encabezados de días explicitamente
    const txt = it.text.trim().toUpperCase();
    if (diasBuscados.includes(txt)) return false;

    // 4. Ignorar textos comunes que son metadatos y no materias
    const txtLower = txt.toLowerCase();
    const blacklist = [
      'sede:', 'alumnos:', 'no. alumnos', 'grupo:', 'carrera:', 'periodo:', 'cuatrimestre:', 'turno:', 'edificio:',
      'universidad tecnológica', 'utj', 'plan de', 'generado', 'página', 'pagina', 'fecha', 'horario', 'bloque',
      'lunes', 'martes', 'miércoles', 'miercoles', 'jueves', 'viernes', 'sábado', 'sabado', 'domingo',
      'receso', 'matutino', 'vespertino', 'ccd', 'asignatura', 'asíncrona', 'asincrona',
      'virtual', 'integrada', 'horarios', 'distribución', 'distribucion', 'materia', 'profesor', 'hrs', 'dif'
    ];
    if (blacklist.some(term => txtLower.includes(term))) return false;

    // 5. Ignorar números de bloques aislados
    if (/^[1-8]$/.test(it.text.trim())) return false;

    return true;
  });
  
  // Extraer horarios de cada bloque (ej: "16:20 – 17:10")
  const timeMap = {};
  items.forEach(it => {
    const match = it.text.trim().match(/^(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})$/);
    if (match && it.x < firstDayX - 10) {
      let nearestBlock = blockAnchors[0]?.num || 1;
      let nearestDist = Math.abs(it.y - (blockAnchors[0]?.y || 0));
      for (let i = 1; i < blockAnchors.length; i++) {
        const dist = Math.abs(it.y - blockAnchors[i].y);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestBlock = blockAnchors[i].num;
        }
      }
      if (nearestDist < dy * 1.5) {
        timeMap[nearestBlock] = it.text;
      }
    }
  });
  
  // Asignar items a celdas por día y bloque
  // Primero agrupar por día
  const dayItemGroups = {};
  gridItems.forEach(it => {
    let closestDay = dayAnchors[0].name;
    let minDayDist = Math.abs(it.x - dayAnchors[0].x);
    for (let i = 1; i < dayAnchors.length; i++) {
      const dist = Math.abs(it.x - dayAnchors[i].x);
      if (dist < minDayDist) {
        minDayDist = dist;
        closestDay = dayAnchors[i].name;
      }
    }
    if (!dayItemGroups[closestDay]) dayItemGroups[closestDay] = [];
    dayItemGroups[closestDay].push(it);
  });
  
  // Dentro de cada día, ordenar por Y y asignar a bloques consecutivamente
  Object.entries(dayItemGroups).forEach(([day, items]) => {
    items.sort((a, b) => b.y - a.y);
    let blockIdx = 0;
    items.forEach(it => {
      if (blockIdx < blockAnchors.length - 1) {
        const curDist = Math.abs(it.y - blockAnchors[blockIdx].y);
        const nextDist = Math.abs(it.y - blockAnchors[blockIdx + 1].y);
        if (nextDist < curDist) {
          blockIdx++;
        }
      }
      const key = `${day}-${blockAnchors[blockIdx].num}`;
      if (!cellGroups[key]) cellGroups[key] = [];
      cellGroups[key].push(it);
    });
  });
  
  // Post-process: mover salones huérfanos al bloque anterior
  const diasList = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
  diasList.forEach(dia => {
    for (let b = 2; b <= 8; b++) {
      const key = `${dia}-${b}`;
      const prevKey = `${dia}-${b - 1}`;
      if (!cellGroups[key] || !cellGroups[prevKey]) continue;
      const tieneMateria = cellGroups[key].some(it => !esSalon(it.text));
      if (!tieneMateria) {
        cellGroups[key].forEach(it => cellGroups[prevKey].push(it));
        delete cellGroups[key];
      }
    }
  });

  const clases = [];
  Object.entries(cellGroups).forEach(([key, cellItems]) => {
    const [dia, bloqueStr] = key.split('-');
    const bloque = Number(bloqueStr);
    
    if (cellItems.length === 0) return;
    
    // Unir items por X y extraer salón y materia
    cellItems.sort((a, b) => a.x - b.x);
    const tokens = cellItems
      .map(it => it.text.trim())
      .filter(Boolean)
      .join(' ')
      .split(/\s+/);
    
    let salon = '';
    const materiaTokens = [];
    
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (esSalon(token)) {
        const roomParts = [token];
        let j = i + 1;
        while (j < tokens.length && (/^(?:pb)?\d+$/i.test(tokens[j]) || /^m\d+$/i.test(tokens[j]))) {
          roomParts.push(tokens[j]);
          j++;
        }
        salon = roomParts.join(' ');
        i = j - 1;
      } else if (!/^[1-9]$/.test(token)) {
        materiaTokens.push(token);
      }
    }
    
    // Fallback: si algo parece salón al final del texto combinado
    if (!salon) {
      const combined = tokens.join(' ');
      const salonMatch = combined.match(/(Aula|Laboratorio|Lab|Taller|Salón|Salon|PB\d+|M\d+)\s*:?\s*[\w\d]+/i);
      if (salonMatch) salon = salonMatch[0];
    }
    
    let materia = materiaTokens.join(' ').trim();
    if (!materia) return;
    
    // Filtro secundario de materia para evitar basuras
    const matLower = materia.toLowerCase();
    const blacklistMateria = [
      'sede:', 'alumnos:', 'no. alumnos', 'grupo:', 'carrera:', 'periodo:', 'cuatrimestre:', 'turno:', 'aula:', 'edificio:',
      'universidad', 'tecnológica', 'utj', 'generado', 'página', 'pagina', 'fecha', 'horario', 'bloque',
      'lunes', 'martes', 'miércoles', 'miercoles', 'jueves', 'viernes', 'sábado', 'sabado', 'domingo', 'receso',
      'materia', 'profesor', 'hrs', 'dif'
    ];
    if (blacklistMateria.some(term => matLower.includes(term))) return;
    if (materia.length < 3) return; // Filtramos materias extremadamente cortas
    
    if (!salon) salon = 'Aula por definir';
    
    let profesor = 'Por Asignar';
    const materiaLower = materia.toLowerCase();
    if (subjectTeacherMap[materiaLower]) {
      profesor = subjectTeacherMap[materiaLower];
    } else {
      const matchKey = Object.keys(subjectTeacherMap).find(k => 
        materiaLower.includes(k) || k.includes(materiaLower)
      );
      if (matchKey) {
        profesor = subjectTeacherMap[matchKey];
      }
    }
    
    clases.push({
      id: Math.random().toString(36).substr(2, 9),
      carrera: defaultCarrera,
      turno: defaultTurno,
      grupo: defaultGrupo,
      dia,
      diaVirtual: '',
      bloque,
      horario: timeMap[bloque] || '',
      materia,
      profesor,
      salon,
      proyector: ''
    });
  });
  
  return clases;
}

export function parsearHorariosDeTexto(texto, defaultCarrera = 'DSM', defaultTurno = 'Matutino') {
  const lineas = texto.split('\n');
  const clases = [];
  let diaActual = 'Lunes';

  const buscarDia = (str) => {
    const s = str.toLowerCase();
    if (s.includes('lunes')) return 'Lunes';
    if (s.includes('martes')) return 'Martes';
    if (s.includes('miercoles') || s.includes('miércoles')) return 'Miércoles';
    if (s.includes('jueves')) return 'Jueves';
    if (s.includes('viernes')) return 'Viernes';
    return null;
  };

  for (let linea of lineas) {
    linea = linea.trim();
    if (!linea) continue;

    const diaEncontrado = buscarDia(linea);
    if (diaEncontrado && linea.length < 20) {
      diaActual = diaEncontrado;
      continue;
    }

    let partes = linea.split(/\t|\||\s{2,}/).map(p => p.trim()).filter(Boolean);
    if (partes.length < 2) {
      partes = linea.split(' ').map(p => p.trim()).filter(Boolean);
    }

    if (partes.length < 2) continue;

    let salon = '';
    let bloque = 1;
    let diaEnLinea = diaActual;
    let materia = '';
    let profesor = '';

    partes.forEach(part => {
      const d = buscarDia(part);
      if (d) diaEnLinea = d;
    });

    const bloquePartIndex = partes.findIndex(p => /^(b|bloque)?\s*[1-8]$/i.test(p));
    if (bloquePartIndex !== -1) {
      const match = partes[bloquePartIndex].match(/[1-8]/);
      if (match) bloque = Number(match[0]);
      partes.splice(bloquePartIndex, 1);
    }

    const salonPartIndex = partes.findIndex(p => esSalon(p));
    if (salonPartIndex !== -1) {
      salon = partes[salonPartIndex];
      partes.splice(salonPartIndex, 1);
    } else {
      salon = 'Aula 501';
    }

    if (partes.length === 1) {
      materia = partes[0];
      profesor = 'Por Asignar';
    } else if (partes.length >= 2) {
      materia = partes[0];
      profesor = partes.slice(1).join(' ');
    } else {
      continue;
    }

    clases.push({
      id: Math.random().toString(36).substr(2, 9),
      carrera: defaultCarrera,
      turno: defaultTurno,
      grupo: '1A',
      dia: diaEnLinea,
      diaVirtual: '',
      bloque,
      materia,
      profesor,
      salon,
      proyector: ''
    });
  }

  return clases;
}

function AdminPanel({ usuario, horariosDinamicos = [], horariosMixto = [], setVista, systemConfig, conflictosCount = 0 }) {
  const location = useLocation()
  const navigate = useNavigate()
  const adminSegments = location.pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const rawSub = adminSegments[0] || ''
  const tabActiva = ['usuarios', 'horarios', 'accesos', 'config'].includes(rawSub) ? rawSub : ''
  const rolSubruta = tabActiva === 'accesos' ? (adminSegments[1] || '') : ''
  const irASeccion = (sub) => navigate(sub ? `/admin/${sub}` : '/admin')

  const [planAdminHorarios, setPlanAdminHorarios] = useState('normal')
  const coleccionHorarios = planAdminHorarios === 'mixta' ? 'horarios_mixto' : 'horarios'
  const horariosActivosAdmin = planAdminHorarios === 'mixta' ? horariosMixto : horariosDinamicos

  const [usuarios, setUsuarios] = useState([])
  const [solicitudes, setSolicitudes] = useState([])
  const [correosAutorizados, setCorreosAutorizados] = useState([])
  const [cargando, setCargando] = useState(true)
  const [editandoRol, setEditandoRol] = useState(null)
  const [mensaje, setMensaje] = useState('')
  const [confirmandoReset, setConfirmandoReset] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [vistaTarjetas, setVistaTarjetas] = useState(false)
  const [paginaUsuarios, setPaginaUsuarios] = useState(1)
  const [paginaHorarios, setPaginaHorarios] = useState(1)
  const ITEMS_POR_PAGINA = 50

  // Filtros de Usuarios
  const [busquedaUsuario, setBusquedaUsuario] = useState('')
  const [filtroRolUsuario, setFiltroRolUsuario] = useState('Todos')
  const [filtroEstadoUsuario, setFiltroEstadoUsuario] = useState('Todos')

  useEffect(() => { setPaginaUsuarios(1) }, [busquedaUsuario, filtroRolUsuario, filtroEstadoUsuario])

  // Estados del CRUD de Horarios
  const [filtroCarrera, setFiltroCarrera] = useState('Todas')
  const [filtroTurno, setFiltroTurno] = useState('Todos')
  const [filtroSalon, setFiltroSalon] = useState('Todos')
  const [filtroBloqueMixto, setFiltroBloqueMixto] = useState('Todos')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => { setPaginaHorarios(1) }, [filtroCarrera, filtroTurno, filtroSalon, filtroBloqueMixto, busqueda])

  // ── Estados para el Importador Inteligente (PDF & Texto) ──
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false)
  const [tabImportar, setTabImportar] = useState('pdf') // 'pdf' o 'texto'
  const [textoImportar, setTextoImportar] = useState('')
  const [cargandoImportar, setCargandoImportar] = useState(false)
  const [clasesImportadas, setClasesImportadas] = useState([]) // Clases parsed
  
  // Controles de lote para la importación
  const [carreraImportar, setCarreraImportar] = useState('DSM')
  const [grupoImportar, setGrupoImportar] = useState('1A')
  const [turnoImportar, setTurnoImportar] = useState('Matutino')
  const [diaVirtualImportar, setDiaVirtualImportar] = useState('')
  const [guardandoImportacion, setGuardandoImportacion] = useState(false)

  // Carga dinámica de Mozilla PDF.js
  const cargarPdfJs = () => {
    return new Promise((resolve, reject) => {
      if (window.pdfjsLib) {
        resolve(window.pdfjsLib);
        return;
      }
      
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      script.onerror = (err) => {
        reject(new Error('No se pudo cargar la librería PDF.js. Verifica tu conexión.'));
      };
      document.body.appendChild(script);
    });
  };

  const MAP_GRADO = {
    'primero': '1', 'segundo': '2', 'tercero': '3', 'cuarto': '4',
    'quinto': '5', 'sexto': '6', 'septimo': '7', 'octavo': '8',
    'noveno': '9', 'decimo': '10'
  };

  const extraerCarreraTurno = (items) => {
    const titleIdx = items.findIndex(it =>
      it.text.toUpperCase().includes('HORARIOS')
    );
    if (titleIdx === -1) return { carrera: 'DSM', turno: 'Matutino' };
    let titleText = items[titleIdx].text;
    const titleItem = items[titleIdx];
    if (titleItem.y !== undefined) {
      const sameLine = items
        .slice(titleIdx + 1)
        .filter(it => it.y !== undefined && Math.abs(it.y - titleItem.y) < 6)
        .sort((a, b) => a.x - b.x);
      if (sameLine.length > 0) {
        titleText += ' ' + sameLine.map(it => it.text).join(' ');
      }
    }
    const match = titleText.match(/HORARIOS\s+(.+?)\s+TURNO\s+(.+)/i);
    if (!match) return { carrera: 'DSM', turno: 'Matutino' };
    const rawCarrera = match[1].trim().toUpperCase();
    const rawTurno = match[2].trim();
    const turno = rawTurno.charAt(0).toUpperCase() + rawTurno.slice(1).toLowerCase();
    let carrera = 'DSM';
    if (rawCarrera.includes('DGS')) carrera = 'IDGS';
    else if (rawCarrera.includes('EVND')) carrera = 'EVND';
    else if (rawCarrera.includes('TIDSM') || rawCarrera.includes('DSM')) carrera = 'DSM';
    else if (rawCarrera.includes('ITI')) carrera = 'ITI';
    else carrera = rawCarrera;
    return { carrera, turno };
  };

  const extraerGrupo = (items, desdeIdx = 0) => {
    const grupoIdx = items.findIndex((it, i) => i >= desdeIdx && /^Grupo/i.test(it.text.trim()));
    if (grupoIdx === -1) return '';
    const grupoItem = items[grupoIdx];
    let text = grupoItem.text.replace(/^Grupo:\s*/i, '').trim();
    if (!text && grupoItem.y !== undefined) {
      const grupoY = grupoItem.y;
      const rightItems = items
        .slice(grupoIdx + 1)
        .filter(it => it.y !== undefined && Math.abs(it.y - grupoY) < 6)
        .sort((a, b) => a.x - b.x);
      text = rightItems.map(it => it.text).join(' ').trim();
    }
    if (!text) return '';
    const match = text.match(/(\S+)\s+(\S+)/);
    if (match) {
      const grado = MAP_GRADO[match[1].toLowerCase()] || match[1];
      return grado + match[2];
    }
    return text;
  };

  const procesarArchivoPDF = async (file) => {
    if (!file) return;
    setCargandoImportar(true);
    try {
      const pdfjs = await cargarPdfJs();
      const arrayBuffer = await file.arrayBuffer();
      const typedarray = new Uint8Array(arrayBuffer);
      const pdfDoc = await pdfjs.getDocument({ data: typedarray }).promise;

      let todasLasClases = [];
      let metadataGlobal = { carrera: 'DSM', turno: 'Matutino' };

      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const textContent = await page.getTextContent();
        const items = agruparYFusionarItemsPDF(textContent.items);
        if (items.length === 0) continue;

        if (p === 1) metadataGlobal = extraerCarreraTurno(items);

        const grupoIndices = [];
        items.forEach((item, idx) => {
          if (/^Grupo:\s/i.test(item.text.trim())) grupoIndices.push(idx);
        });

        if (grupoIndices.length === 0) {
          const clases = parsearUTJPdfConCoordenadas(
            items, metadataGlobal.carrera, metadataGlobal.turno, ''
          );
          todasLasClases = [...todasLasClases, ...clases];
        } else {
          for (let g = 0; g < grupoIndices.length; g++) {
            const startIdx = grupoIndices[g];
            const endIdx = g < grupoIndices.length - 1 ? grupoIndices[g + 1] : items.length;
            const groupItems = items.slice(startIdx, endIdx);
            const grupo = extraerGrupo(items, startIdx);
            const clases = parsearUTJPdfConCoordenadas(
              groupItems, metadataGlobal.carrera, metadataGlobal.turno, grupo
            );
            todasLasClases = [...todasLasClases, ...clases];
          }
        }
      }

      if (todasLasClases.length === 0) {
        await appAlert('No se detectaron clases en la cuadrícula. Intenta con la pestaña de pegado manual.', 'Sin clases detectadas');
      } else {
        setClasesImportadas(todasLasClases.map(c => ({ ...c, seleccionado: true })));
        const primera = todasLasClases[0];
        if (primera) {
          if (primera.carrera) setCarreraImportar(primera.carrera);
          if (primera.grupo) setGrupoImportar(primera.grupo);
          if (primera.turno) setTurnoImportar(primera.turno);
        }
        mostrarMensaje(`PDF procesado: se detectaron ${todasLasClases.length} clases.`);
      }
    } catch (err) {
      console.error(err);
      await appAlert({ title: 'Error al leer PDF', message: err.message, variant: 'danger' });
    } finally {
      setCargandoImportar(false);
    }
  };

  const procesarTextoImportar = async () => {
    if (!textoImportar.trim()) {
      await appAlert('Por favor, pega el texto del horario primero.', 'Texto vacío');
      return;
    }
    setCargandoImportar(true);
    try {
      const clases = parsearHorariosDeTexto(textoImportar, carreraImportar, turnoImportar);
      if (clases.length === 0) {
        await appAlert('No se detectaron clases en el texto. Verifica el formato.', 'Sin resultados');
      } else {
        setClasesImportadas(clases.map(c => ({ 
          ...c, 
          seleccionado: true, 
          carrera: carreraImportar, 
          turno: turnoImportar,
          grupo: grupoImportar
        })));
        mostrarMensaje(`Se reconocieron ${clases.length} clases del texto.`);
      }
    } catch (err) {
      await appAlert({ title: 'Error al analizar texto', message: err.message, variant: 'danger' });
    } finally {
      setCargandoImportar(false);
    }
  };

  const BATCH_LIMIT = 500;

  const confirmarImportacion = async () => {
    const clasesAImportar = clasesImportadas.filter(c => c.seleccionado);
    if (clasesAImportar.length === 0) {
      await appAlert('No has seleccionado ninguna clase para importar.', 'Sin selección');
      return;
    }
    
    const ok = await appConfirm({
      title: 'Confirmar importación de horarios',
      message: `¿Deseas importar ${clasesAImportar.length} clases al vaciado de ${planAdminHorarios === 'mixta' ? 'Modalidad Mixta (horarios_mixto)' : 'Plan Normal (horarios)'}?`,
      confirmText: 'Sí, importar',
      variant: 'info',
    });
    if (!ok) {
      return;
    }
    
    setGuardandoImportacion(true);
    try {
      for (let i = 0; i < clasesAImportar.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db);
        const chunk = clasesAImportar.slice(i, i + BATCH_LIMIT);
        
        chunk.forEach(clase => {
          const docRef = doc(collection(db, coleccionHorarios));
          batch.set(docRef, {
            carrera: clase.carrera,
            carreraLabel: clase.carrera,
            turno: clase.turno,
            turnoLabel: clase.turno,
            grupo: clase.grupo,
            grupoLabel: clase.grupo,
            dia: clase.dia,
            diaVirtual: clase.diaVirtual || '',
            bloque: Number(clase.bloque),
            bloqueNumero: Number(clase.bloque),
            materia: clase.materia.trim(),
            materiaLabel: clase.materia.trim(),
            profesor: clase.profesor.trim(),
            profesorLabel: clase.profesor.trim(),
            salon: clase.salon.trim(),
            salonLabel: clase.salon.trim(),
            proyector: clase.proyector || '',
            proyectorAsignado: clase.proyector || '',
            requiereProyector: !!clase.proyector
          });
        });
        
        await batch.commit();
      }
      mostrarMensaje(`¡Éxito! Se importaron ${clasesAImportar.length} clases correctamente.`);
      setModalImportarAbierto(false);
      setClasesImportadas([]);
      setTextoImportar('');
    } catch (err) {
      console.error(err);
      await appAlert({ title: 'Error al guardar la importación', message: err.message, variant: 'danger' });
    } finally {
      setGuardandoImportacion(false);
    }
  };

  const [modalAbierto, setModalAbierto] = useState(false)
  const [claseEdicion, setClaseEdicion] = useState(null)
  const [guardandoClase, setGuardandoClase] = useState(false)

  const [formClase, setFormClase] = useState({
    carrera: 'DSM',
    turno: 'Matutino',
    grupo: '1A',
    dia: 'Lunes',
    diaVirtual: '',
    bloque: 1,
    bloqueMixto: 1,
    materia: '',
    profesor: '',
    salon: 'Aula 501',
    proyector: ''
  })

  const opcionesCRUD = useMemo(() => {
    const carreras = [...new Set(horariosDinamicos.map(h => h.carrera))].filter(Boolean).sort()
    const grupos = [...new Set(horariosDinamicos.map(h => h.grupo))].filter(Boolean).sort()
    const salones = [...new Set(horariosDinamicos.map(h => h.salon))].filter(Boolean).sort()
    const turnos = [...new Set(horariosDinamicos.map(h => h.turno))].filter(Boolean).sort()
    return {
      carreras: carreras.length > 0 ? carreras : ['DSM', 'ITI'],
      grupos: grupos.length > 0 ? grupos : ['1A', '1B', '2A', '2B', '3A', '3B'],
      salones: salones.length > 0 ? salones : ['Aula 501', 'Aula 502', 'Laboratorio M02', 'Laboratorio M05'],
      turnos: turnos.length > 0 ? turnos : ['Matutino', 'Vespertino']
    }
  }, [horariosDinamicos])

  const abrirModalCrear = () => {
    setClaseEdicion(null)
    setFormClase({
      carrera: opcionesCRUD.carreras[0] || 'DSM',
      turno: 'Matutino',
      grupo: opcionesCRUD.grupos[0] || '1A',
      dia: 'Lunes',
      diaVirtual: '',
      bloque: 1,
      bloqueMixto: filtroBloqueMixto === '2' ? 2 : 1,
      materia: '',
      profesor: '',
      salon: opcionesCRUD.salones[0] || 'Aula 501',
      proyector: ''
    })
    setModalAbierto(true)
  }

  const abrirModalEditar = (clase) => {
    setClaseEdicion(clase)
    setFormClase({
      carrera: clase.carrera || '',
      turno: clase.turno || 'Matutino',
      grupo: clase.grupo || '',
      dia: clase.dia || 'Lunes',
      diaVirtual: clase.diaVirtual || '',
      bloque: Number(clase.bloque) || 1,
      bloqueMixto: Number(clase.bloqueMixto) === 2 ? 2 : 1,
      materia: clase.materia || '',
      profesor: clase.profesor || '',
      salon: clase.salon || '',
      proyector: clase.proyector || ''
    })
    setModalAbierto(true)
  }

  const guardarClaseDB = async (e) => {
    e.preventDefault()
    if (!formClase.carrera || !formClase.grupo || !formClase.materia || !formClase.profesor || !formClase.salon) {
      await appAlert('Por favor, llena todos los campos obligatorios.', 'Campos incompletos')
      return
    }
    setGuardandoClase(true)
    try {
      const docData = {
        carrera: formClase.carrera,
        carreraLabel: formClase.carrera,
        turno: formClase.turno,
        turnoLabel: formClase.turno,
        grupo: formClase.grupo,
        grupoLabel: formClase.grupo,
        dia: formClase.dia,
        diaVirtual: formClase.diaVirtual || '',
        bloque: Number(formClase.bloque),
        bloqueNumero: Number(formClase.bloque),
        materia: formClase.materia.trim(),
        materiaLabel: formClase.materia.trim(),
        profesor: formClase.profesor.trim(),
        profesorLabel: formClase.profesor.trim(),
        salon: formClase.salon,
        salonLabel: formClase.salon,
        proyector: formClase.proyector || '',
        proyectorAsignado: formClase.proyector || '',
        requiereProyector: !!formClase.proyector,
        ...(planAdminHorarios === 'mixta' ? { bloqueMixto: Number(formClase.bloqueMixto) === 2 ? 2 : 1 } : {})
      }

      if (claseEdicion) {
        await updateDoc(doc(db, coleccionHorarios, claseEdicion.id), docData)
        mostrarMensaje('Clase actualizada con éxito')
      } else {
        await addDoc(collection(db, coleccionHorarios), docData)
        mostrarMensaje('Clase creada con éxito')
      }
      setModalAbierto(false)
    } catch (err) {
      console.error('Error al guardar clase:', err)
      mostrarMensaje('Error al guardar: ' + err.message)
    }
    setGuardandoClase(false)
  }

  const eliminarClaseDB = async (claseId) => {
    const ok = await appConfirm({
      title: 'Eliminar clase',
      message: '¿Eliminar esta clase permanentemente del horario?',
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, coleccionHorarios, claseId))
      mostrarMensaje('Clase eliminada')
    } catch (err) {
      console.error('Error al eliminar clase:', err)
      mostrarMensaje('Error: ' + err.message)
    }
  }

  const inicializarSemilla = async () => {
    const [{ horarios: horariosNormal2027A }, { horariosMixto: horariosMixto2027A }] = await Promise.all([
      import('../../data/horarios2027A'),
      import('../../data/horariosMixto'),
    ])

    const ok = await appConfirm({
      title: 'Sincronizar Ciclo 2027A en Firestore',
      message:
        `¿Deseas reemplazar las colecciones de horarios en Firestore con el vaciado verificado del Ciclo 2027A?\n\n` +
        `• Plan Normal (horarios): ${horariosNormal2027A.length} clases\n` +
        `• Modalidad Mixta (horarios_mixto): ${horariosMixto2027A.length} clases (Bloque 1 y Bloque 2)\n` +
        `• Ciclo global activo: Ciclo 2027A\n\n` +
        `Los registros anteriores de ambas colecciones serán reemplazados. Puedes usar "Respaldar JSON" antes si deseas guardar copia.`,
      confirmText: 'Sí, sincronizar 2027A',
      variant: 'warning',
    })
    if (!ok) return
    setSeeding(true)
    mostrarMensaje('Sincronizando Ciclo 2027A en Firestore...')
    try {
      const BATCH_SIZE = 450

      const reemplazarColeccion = async (nombreCol, lista, esMixto) => {
        const snap = await getDocs(collection(db, nombreCol))
        for (let i = 0; i < snap.docs.length; i += BATCH_SIZE) {
          const batchDel = writeBatch(db)
          snap.docs.slice(i, i + BATCH_SIZE).forEach((d) => batchDel.delete(d.ref))
          await batchDel.commit()
        }

        let subidos = 0
        for (let i = 0; i < lista.length; i += BATCH_SIZE) {
          const batchSet = writeBatch(db)
          const chunk = lista.slice(i, i + BATCH_SIZE)
          chunk.forEach((h) => {
            const docRef = doc(collection(db, nombreCol))
            const payload = {
              carrera: h.carrera,
              carreraLabel: h.carrera,
              turno: h.turno,
              turnoLabel: h.turno,
              grupo: h.grupo,
              grupoLabel: h.grupo,
              dia: h.dia,
              diaVirtual: h.diaVirtual || '',
              bloque: Number(h.bloque),
              bloqueNumero: Number(h.bloque),
              materia: h.materia,
              materiaLabel: h.materia,
              profesor: h.profesor,
              profesorLabel: h.profesor,
              salon: h.salon,
              salonLabel: h.salon,
              proyector: h.proyector || '',
              proyectorAsignado: h.proyector || '',
              requiereProyector: !!h.proyector,
              ciclo: '2027A',
            }
            if (esMixto) {
              payload.bloqueMixto = Number(h.bloqueMixto || 1)
            }
            batchSet.set(docRef, payload)
          })
          await batchSet.commit()
          subidos += chunk.length
          mostrarMensaje(`Cargando ${nombreCol}: ${subidos} / ${lista.length}...`)
        }
        return subidos
      }

      const totalNormal = await reemplazarColeccion('horarios', horariosNormal2027A, false)
      const totalMixto = await reemplazarColeccion('horarios_mixto', horariosMixto2027A, true)

      await saveSystemConfig({ ciclo: 'Ciclo 2027A' }, usuario?.email || '')

      mostrarMensaje(`¡Ciclo 2027A sincronizado! ${totalNormal} clases Normal y ${totalMixto} clases Mixta (B1+B2).`)
    } catch (err) {
      console.error('Error al sincronizar Ciclo 2027A:', err)
      mostrarMensaje('Error al sincronizar: ' + err.message)
    }
    setSeeding(false)
  }

  useEffect(() => {
    const qUsuarios = query(collection(db, 'usuarios'), orderBy('createdAt', 'desc'))
    const unsubsUsuarios = onSnapshot(qUsuarios, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setUsuarios(data)
      setCargando(false)
    }, (err) => {
      setMensaje('Error al cargar usuarios: ' + err.message)
      setCargando(false)
    })

    const qSol = query(collection(db, 'solicitudes_equipo'), orderBy('timestamp', 'desc'))
    const unsubsSol = onSnapshot(qSol, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setSolicitudes(data)
    })

    const qAuth = query(collection(db, 'correos_autorizados'), orderBy('timestamp', 'desc'))
    const unsubsAuth = onSnapshot(qAuth, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ email: doc.id, ...doc.data() }))
      setCorreosAutorizados(data)
    })

    return () => {
      unsubsUsuarios()
      unsubsSol()
      unsubsAuth()
    }
  }, [])

  useEffect(() => {
    const handleResize = () => {
      setVistaTarjetas(window.innerWidth <= 768)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const mostrarMensaje = (texto) => {
    const esError = /^error|no se pudo/i.test(String(texto || ''))
    notificarApp('Panel Admin', texto, esError ? 'error' : 'success')
  }

  const cambiarRol = async (userId, nuevoRol) => {
    try {
      await updateDoc(doc(db, 'usuarios', userId), { rol: nuevoRol })
      mostrarMensaje(`Rol actualizado a ${ETIQUETAS_ROL[nuevoRol]}`)
      setEditandoRol(null)
    } catch (err) {
      mostrarMensaje('Error al actualizar rol: ' + err.message)
    }
  }

  const toggleActivo = async (userId, activo) => {
    try {
      await updateDoc(doc(db, 'usuarios', userId), { activo: !activo })
      mostrarMensaje(activo ? 'Usuario desactivado' : 'Usuario activado')
    } catch (err) {
      mostrarMensaje('Error: ' + err.message)
    }
  }

  const eliminarUsuario = async (userId) => {
    const ok = await appConfirm({
      title: 'Eliminar usuario',
      message: '¿Eliminar este usuario permanentemente del sistema?',
      confirmText: 'Sí, eliminar',
      variant: 'danger',
    })
    if (!ok) return
    try {
      await deleteDoc(doc(db, 'usuarios', userId))
      mostrarMensaje('Usuario eliminado')
    } catch (err) {
      mostrarMensaje('Error: ' + err.message)
    }
  }

  const reiniciarPreferencias = async (userId) => {
    const ok = await appConfirm({
      title: 'Reiniciar preferencias',
      message: '¿Reiniciar carrera, grupo y turno guardados de este usuario?',
      confirmText: 'Sí, reiniciar',
      variant: 'warning',
    })
    if (!ok) return
    try {
      await updateDoc(doc(db, 'usuarios', userId), { preferencias: null })
      mostrarMensaje('Preferencias reiniciadas')
    } catch (err) {
      mostrarMensaje('Error: ' + err.message)
    }
  }

  const reiniciarTodosEstudiantes = async () => {
    const ok = await appConfirm({
      title: 'Reiniciar a todos los estudiantes',
      message: '¿Reiniciar preferencias de TODOS los estudiantes?\n\nEsto borrará su carrera, grupo y turno guardados y tendrán que configurarlo de nuevo al iniciar sesión.',
      confirmText: 'Sí, reiniciar a todos',
      variant: 'danger',
    })
    if (!ok) return
    setConfirmandoReset(true)
    try {
      const estudiantes = usuarios.filter(u => u.rol === 'estudiante' && u.preferencias)
      const batch = writeBatch(db)
      estudiantes.forEach(u => {
        batch.update(doc(db, 'usuarios', u.id), { preferencias: null })
      })
      await batch.commit()
      mostrarMensaje(`${estudiantes.length} estudiantes reiniciados`)
    } catch (err) {
      mostrarMensaje('Error al reiniciar estudiantes: ' + err.message)
    }
    setConfirmandoReset(false)
  }

  const usuariosFiltrados = useMemo(() => {
    const q = busquedaUsuario.trim().toLowerCase()
    return usuarios.filter((u) => {
      if (filtroRolUsuario !== 'Todos' && u.rol !== filtroRolUsuario) return false
      if (filtroEstadoUsuario === 'Activos' && !u.activo) return false
      if (filtroEstadoUsuario === 'Inactivos' && u.activo) return false
      if (filtroEstadoUsuario === 'Sin configurar' && u.preferencias) return false
      if (q) {
        const nombre = (u.nombre || '').toLowerCase()
        const email = (u.email || '').toLowerCase()
        if (!nombre.includes(q) && !email.includes(q)) return false
      }
      return true
    })
  }, [usuarios, busquedaUsuario, filtroRolUsuario, filtroEstadoUsuario])

  const conteoRoles = useMemo(() => ({
    docentes: usuarios.filter((u) => u.rol === 'docente').length,
    soporte: usuarios.filter((u) => u.rol === 'soporte' || u.rol === 'servicio').length,
    admins: usuarios.filter((u) => u.rol === 'admin' || u.rol === 'superadmin').length,
    inactivos: usuarios.filter((u) => !u.activo).length,
  }), [usuarios])

  if (cargando) {
    return (
      <div className="admin-panel">
        <div className="admin-loading">Cargando usuarios...</div>
      </div>
    )
  }

  const totalEstudiantes = usuarios.filter(u => u.rol === 'estudiante').length
  const estudiantesConPrefs = usuarios.filter(u => u.rol === 'estudiante' && u.preferencias)

  // Componente de tarjeta para móvil
  const TarjetaUsuario = ({ u }) => {
    const prefs = u.preferencias
    const esEstudiante = u.rol === 'estudiante'

    return (
      <div className={`admin-tarjeta ${!u.activo ? 'admin-tarjeta--inactivo' : ''}`}>
        <div className="admin-tarjeta-header">
          <div className="admin-tarjeta-avatar">
            {u.foto ? (
              <img className="admin-avatar" src={u.foto} alt="" />
            ) : (
              <div className="admin-avatar admin-avatar--placeholder">
                {(u.nombre || '?')[0].toUpperCase()}
              </div>
            )}
          </div>
          <div className="admin-tarjeta-info">
            <div className="admin-tarjeta-nombre">{u.nombre || 'Sin nombre'}</div>
            <div className="admin-tarjeta-email">{u.email}</div>
          </div>
          <div className="admin-tarjeta-acciones">
            {u.id !== usuario.uid && (
              <>
                <button
                  className="admin-btn admin-btn--editar"
                  onClick={() => setEditandoRol(editandoRol === u.id ? null : u.id)}
                  title="Cambiar rol"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
                <button
                  className="admin-btn admin-btn--eliminar"
                  onClick={() => eliminarUsuario(u.id)}
                  title="Eliminar usuario"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="admin-tarjeta-body">
          <div className="admin-tarjeta-campo">
            <span className="admin-tarjeta-campo-label">Rol:</span>
            {editandoRol === u.id ? (
              <select
                className="admin-select"
                defaultValue={u.rol}
                onChange={(e) => cambiarRol(u.id, e.target.value)}
                onBlur={() => setEditandoRol(null)}
                autoFocus
              >
                {ROLES.map(r => (
                  <option key={r} value={r}>{ETIQUETAS_ROL[r]}</option>
                ))}
              </select>
            ) : (
              <span
                className="admin-rol-badge"
                style={{ background: COLORES_ROL[u.rol] + '20', color: COLORES_ROL[u.rol] }}
              >
                {ETIQUETAS_ROL[u.rol] || u.rol}
              </span>
            )}
          </div>

          <div className="admin-tarjeta-campo">
            <span className="admin-tarjeta-campo-label">Estado:</span>
            <span className={`admin-estado ${u.activo ? 'admin-estado--activo' : 'admin-estado--inactivo'}`}>
              {u.activo ? 'Activo' : 'Inactivo'}
            </span>
            {u.id !== usuario.uid && (
              <button
                className={`admin-btn-small ${u.activo ? 'admin-btn-small--desactivar' : 'admin-btn-small--activar'}`}
                onClick={() => toggleActivo(u.id, u.activo)}
              >
                {u.activo ? 'Desactivar' : 'Activar'}
              </button>
            )}
          </div>

          {esEstudiante && (
            <div className="admin-tarjeta-campo">
              <span className="admin-tarjeta-campo-label">Horario:</span>
              {prefs ? (
                <div className="admin-prefs-badges">
                  <span className="admin-prefs-badge admin-prefs-badge--carrera">{prefs.carrera}</span>
                  <span className="admin-prefs-badge admin-prefs-badge--grupo">{prefs.grupo}</span>
                  <span className="admin-prefs-badge admin-prefs-badge--turno">{prefs.turno}</span>
                </div>
              ) : (
                <span className="admin-prefs-empty">Sin configurar</span>
              )}
              {prefs && u.id !== usuario.uid && (
                <button
                  className="admin-btn-small admin-btn-small--reset"
                  onClick={() => reiniciarPreferencias(u.id)}
                >
                  Reiniciar
                </button>
              )}
            </div>
          )}

          {!esEstudiante && prefs && (
            <div className="admin-tarjeta-campo">
              <span className="admin-tarjeta-campo-label">Preferencias:</span>
              <span className="admin-prefs-docente">{prefs.profesorLabel || prefs.profesorId || 'Configurado'}</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  const bloques = formClase.turno === 'Vespertino'
    ? [
        { id: 1, label: 'Bloque 1 (15:30 - 16:20)' },
        { id: 2, label: 'Bloque 2 (16:20 - 17:10)' },
        { id: 3, label: 'Bloque 3 (17:10 - 18:00)' },
        { id: 4, label: 'Bloque 4 (18:00 - 18:50)' },
        { id: 5, label: 'Bloque 5 (18:50 - 19:40)' },
        { id: 6, label: 'Bloque 6 (19:40 - 20:30)' },
        { id: 7, label: 'Bloque 7 (20:30 - 21:20)' },
      ]
    : [
        { id: 1, label: 'Bloque 1 (07:00 - 07:50)' },
        { id: 2, label: 'Bloque 2 (07:50 - 08:40)' },
        { id: 3, label: 'Bloque 3 (09:10 - 10:00)' },
        { id: 4, label: 'Bloque 4 (10:00 - 10:50)' },
        { id: 5, label: 'Bloque 5 (10:50 - 11:40)' },
        { id: 6, label: 'Bloque 6 (11:40 - 12:30)' },
        { id: 7, label: 'Bloque 7 (12:30 - 13:20)' },
        { id: 8, label: 'Bloque 8 (13:20 - 14:10)' },
      ]

  const filtrosCarreras = ['Todas', ...new Set(horariosActivosAdmin.map(h => h.carrera))].filter(Boolean).sort()
  const filtrosTurnos = ['Todos', ...new Set(horariosActivosAdmin.map(h => h.turno))].filter(Boolean).sort()
  const filtrosSalones = ['Todos', ...new Set(horariosActivosAdmin.map(h => h.salon))].filter(Boolean).sort()

  const horariosFiltradosAdmin = horariosActivosAdmin.filter(h => {
    if (filtroCarrera !== 'Todas' && h.carrera !== filtroCarrera) return false
    if (filtroTurno !== 'Todos' && h.turno !== filtroTurno) return false
    if (filtroSalon !== 'Todos' && h.salon !== filtroSalon) return false
    if (planAdminHorarios === 'mixta' && filtroBloqueMixto !== 'Todos') {
      const bm = Number(h.bloqueMixto) || 1
      if (String(bm) !== filtroBloqueMixto) return false
    }
    if (busqueda) {
      const b = busqueda.toLowerCase()
      const materia = (h.materia || '').toLowerCase()
      const profesor = (h.profesor || '').toLowerCase()
      if (!materia.includes(b) && !profesor.includes(b)) return false
    }
    return true
  })

  const exportarUsuariosCSV = () => {
    descargarCSV(
      usuariosFiltrados,
      [
        { label: 'Nombre', get: (u) => u.nombre || '' },
        { label: 'Email', get: (u) => u.email || '' },
        { label: 'Rol', get: (u) => u.rol || '' },
        { label: 'Estado', get: (u) => (u.activo ? 'Activo' : 'Inactivo') },
        { label: 'Carrera', get: (u) => u.preferencias?.carrera || '' },
        { label: 'Grupo', get: (u) => u.preferencias?.grupo || '' },
        { label: 'Turno', get: (u) => u.preferencias?.turno || '' },
        { label: 'Docente', get: (u) => u.preferencias?.profesorLabel || '' },
      ],
      `usuarios-utjccd-${fechaHoyArchivo()}.csv`
    )
    mostrarMensaje(`Exportados ${usuariosFiltrados.length} usuarios a CSV`)
  }

  const ADMIN_SECCIONES = [
    {
      id: 'usuarios',
      titulo: 'Gestión de Usuarios',
      descripcion: 'Administra cuentas registradas, roles, activación, reinicio de preferencias y exportación CSV.',
      metrica: `${usuarios.length} usuarios · ${conteoRoles.inactivos} inactivo${conteoRoles.inactivos !== 1 ? 's' : ''}`,
      acento: 'purple',
      icono: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      id: 'horarios',
      titulo: 'Gestión de Horarios',
      descripcion: 'Crea, edita o elimina clases, importa PDFs/texto en lote, respalda en JSON y revisa conflictos.',
      metrica: `${horariosDinamicos.length} clases${conflictosCount > 0 ? ` · ${conflictosCount} conflicto${conflictosCount !== 1 ? 's' : ''}` : ''}`,
      acento: 'blue',
      icono: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      id: 'accesos',
      titulo: 'Accesos y Roles',
      descripcion: 'Control independiente por rol en cuadrícula: Administrativos UTJ, Soporte Técnico, Servicio Social, Docentes y Estudiantes.',
      metrica: `5 roles · ${correosAutorizados.length} autorizado${correosAutorizados.length !== 1 ? 's' : ''}`,
      acento: 'pink',
      icono: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    {
      id: 'config',
      titulo: 'Configuración y Respaldos',
      descripcion: 'Ciclo escolar, banner global de avisos, equipo de auto-asignación de soporte, salud y copias JSON/CSV.',
      metrica: `${systemConfig?.ciclo || 'Ciclo 2026C'}${systemConfig?.avisoActivo ? ' · Aviso activo' : ''}`,
      acento: 'green',
      icono: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      ),
    },
  ]

  const seccionActualMeta = ADMIN_SECCIONES.find((s) => s.id === tabActiva)

  return (
    <div className="admin-panel">
      {mensaje && <div className="admin-toast">{mensaje}</div>}

      {/* ── HUB INICIAL EN CUADRÍCULA (/admin) ── */}
      {!tabActiva && (
        <div className="admin-hub">
          <div className="admin-hub__header">
            <div>
              <h2 className="admin-hub__title">Panel de Administración</h2>
              <p className="admin-hub__subtitle">
                Selecciona una sección para consultar o gestionar su información de forma independiente.
              </p>
            </div>
            <span className="admin-hub__badge">
              {systemConfig?.ciclo || 'Ciclo 2026C'} · Acceso restringido
            </span>
          </div>

          <div className="admin-hub-grid">
            {ADMIN_SECCIONES.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`admin-hub-card admin-hub-card--${sec.acento}`}
                onClick={() => irASeccion(sec.id)}
              >
                <div className="admin-hub-card__top">
                  <div className={`admin-hub-card__icon admin-hub-card__icon--${sec.acento}`}>
                    {sec.icono}
                  </div>
                  <span className="admin-hub-card__arrow" aria-hidden="true">→</span>
                </div>

                <div className="admin-hub-card__body">
                  <h3 className="admin-hub-card__title">{sec.titulo}</h3>
                  <p className="admin-hub-card__desc">{sec.descripcion}</p>
                </div>

                <div className="admin-hub-card__footer">
                  <span className="admin-hub-card__metric">{sec.metrica}</span>
                  <span className="admin-hub-card__cta">Abrir sección</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── BARRA DE NAVEGACIÓN DE SUBPÁGINA (/admin/:seccion) ── */}
      {tabActiva && (
        <div className="admin-subpage-bar no-print">
          <button
            type="button"
            className="admin-back-btn"
            onClick={() => irASeccion('')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            Panel Admin
          </button>

          <span className="admin-subpage-sep">/</span>
          <span className="admin-subpage-current">{seccionActualMeta?.titulo}</span>

          <div className="admin-subpage-quick">
            {ADMIN_SECCIONES.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`admin-quick-pill ${tabActiva === sec.id ? 'admin-quick-pill--active' : ''}`}
                onClick={() => irASeccion(sec.id)}
              >
                {sec.titulo}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
         PESTAÑA 1: USUARIOS
         ───────────────────────────────────────────── */}
      {tabActiva === 'usuarios' && (
        <>
          <div className="admin-header">
            <div className="admin-header-top">
              <div>
                <h2 className="admin-title">Administración de usuarios</h2>
                <p className="admin-subtitle">
                  Mostrando {usuariosFiltrados.length} de {usuarios.length} usuarios · {estudiantesConPrefs.length}/{totalEstudiantes} estudiantes con horario configurado
                </p>
              </div>
              <div className="admin-header-actions">
                <button
                  className="admin-btn-reset-global"
                  onClick={exportarUsuariosCSV}
                  title="Descargar lista actual en CSV compatible con Excel"
                >
                  Exportar CSV
                </button>
                {estudiantesConPrefs.length > 0 && (
                  <button
                    className="admin-btn-reset-global"
                    onClick={reiniciarTodosEstudiantes}
                    disabled={confirmandoReset}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="1 4 1 10 7 10" />
                      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                    </svg>
                    Reiniciar todos los estudiantes
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Resumen rápido de comunidad */}
          <div className="admin-kpi-strip">
            <div className="admin-kpi-mini">
              <span>Total</span>
              <strong>{usuarios.length}</strong>
            </div>
            <div className="admin-kpi-mini admin-kpi-mini--green">
              <span>Estudiantes</span>
              <strong>{totalEstudiantes}</strong>
            </div>
            <div className="admin-kpi-mini admin-kpi-mini--blue">
              <span>Docentes</span>
              <strong>{conteoRoles.docentes}</strong>
            </div>
            <div className="admin-kpi-mini admin-kpi-mini--purple">
              <span>Soporte / Servicio</span>
              <strong>{conteoRoles.soporte}</strong>
            </div>
            <div className="admin-kpi-mini admin-kpi-mini--pink">
              <span>Admins · Inactivos</span>
              <strong>{conteoRoles.admins} · {conteoRoles.inactivos}</strong>
            </div>
          </div>

          {/* Barra de búsqueda y filtros de usuarios */}
          <div className="admin-filters-bar">
            <div className="admin-filter-group admin-filter-group--search">
              <label>Buscar nombre o correo</label>
              <input
                type="text"
                placeholder="Ej. miguel, @utj.edu.mx..."
                value={busquedaUsuario}
                onChange={(e) => setBusquedaUsuario(e.target.value)}
              />
            </div>
            <div className="admin-filter-group">
              <label>Rol</label>
              <select value={filtroRolUsuario} onChange={(e) => setFiltroRolUsuario(e.target.value)}>
                <option value="Todos">Todos</option>
                {ROLES.map((r) => (
                  <option key={r} value={r}>{ETIQUETAS_ROL[r]}</option>
                ))}
                <option value="superadmin">Super Admin</option>
              </select>
            </div>
            <div className="admin-filter-group">
              <label>Estado</label>
              <select value={filtroEstadoUsuario} onChange={(e) => setFiltroEstadoUsuario(e.target.value)}>
                <option value="Todos">Todos</option>
                <option value="Activos">Activos</option>
                <option value="Inactivos">Inactivos</option>
                <option value="Sin configurar">Sin horario configurado</option>
              </select>
            </div>
          </div>

          {vistaTarjetas ? (
            <div className="admin-tarjetas">
              {usuariosFiltrados.length === 0 ? (
                <div className="admin-tarjeta admin-tarjeta--empty">Sin usuarios con los filtros actuales</div>
              ) : (
                usuariosFiltrados.slice((paginaUsuarios-1)*ITEMS_POR_PAGINA, paginaUsuarios*ITEMS_POR_PAGINA).map(u => (
                  <TarjetaUsuario key={u.id} u={u} />
                ))
              )}
            </div>
          ) : (
            <div className="admin-tabla-container">
              <div className="admin-tabla">
                <div className="admin-tabla-header">
                  <span className="admin-col admin-col--foto"></span>
                  <span className="admin-col admin-col--nombre">Nombre</span>
                  <span className="admin-col admin-col--email">Email</span>
                  <span className="admin-col admin-col--rol">Rol</span>
                  <span className="admin-col admin-col--prefs">Horario</span>
                  <span className="admin-col admin-col--estado">Estado</span>
                  <span className="admin-col admin-col--acciones">Acciones</span>
                </div>

                {usuariosFiltrados.length === 0 ? (
                  <div className="admin-fila" style={{ justifyContent: 'center', color: 'var(--color-text-muted)', padding: 'var(--space-6)' }}>
                    No se encontraron usuarios con los filtros aplicados.
                  </div>
                ) : usuariosFiltrados.slice((paginaUsuarios-1)*ITEMS_POR_PAGINA, paginaUsuarios*ITEMS_POR_PAGINA).map(u => {
                  const prefs = u.preferencias
                  const esEstudiante = u.rol === 'estudiante'

                  return (
                    <div key={u.id} className={`admin-fila ${!u.activo ? 'admin-fila--inactivo' : ''}`}>
                      <div className="admin-col admin-col--foto">
                        <div className="admin-avatar-wrapper">
                          {u.foto && (
                            <img
                              className="admin-avatar"
                              src={u.foto}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.target.style.display = 'none'
                                const placeholder = e.target.parentElement.querySelector('.admin-avatar--placeholder')
                                if (placeholder) placeholder.style.display = 'flex'
                              }}
                            />
                          )}
                          <div
                            className="admin-avatar admin-avatar--placeholder"
                            style={{ display: u.foto ? 'none' : 'flex' }}
                          >
                            {(u.nombre || '?')[0].toUpperCase()}
                          </div>
                        </div>
                      </div>

                      <div className="admin-col admin-col--nombre">
                        <span className="admin-nombre">{u.nombre || 'Sin nombre'}</span>
                      </div>

                      <div className="admin-col admin-col--email">
                        <span className="admin-email">{u.email}</span>
                      </div>

                      <div className="admin-col admin-col--rol">
                        {editandoRol === u.id ? (
                          <select
                            className="admin-select"
                            defaultValue={u.rol}
                            onChange={(e) => cambiarRol(u.id, e.target.value)}
                            onBlur={() => setEditandoRol(null)}
                          >
                            {ROLES.map(r => (
                              <option key={r} value={r}>{ETIQUETAS_ROL[r]}</option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className="admin-rol-badge"
                            title={ETIQUETAS_ROL[u.rol] || u.rol}
                            style={{ background: COLORES_ROL[u.rol] + '20', color: COLORES_ROL[u.rol], borderColor: COLORES_ROL[u.rol] + '40' }}
                          >
                            {ETIQUETAS_ROL[u.rol] || u.rol}
                          </span>
                        )}
                      </div>

                      <div className="admin-col admin-col--prefs">
                        {esEstudiante && prefs ? (
                          <div className="admin-prefs-badges">
                            <span className="admin-prefs-badge admin-prefs-badge--carrera" title="Carrera">
                              {prefs.carrera}
                            </span>
                            <span className="admin-prefs-badge admin-prefs-badge--grupo" title="Grupo">
                              {prefs.grupo}
                            </span>
                            <span className="admin-prefs-badge admin-prefs-badge--turno" title="Turno">
                              {prefs.turno}
                            </span>
                          </div>
                        ) : esEstudiante ? (
                          <span className="admin-prefs-empty">Sin configurar</span>
                        ) : prefs ? (
                          <span className="admin-prefs-docente">
                            {prefs.profesorLabel || prefs.profesorId}
                          </span>
                        ) : (
                          <span className="admin-prefs-empty">—</span>
                        )}
                      </div>

                      <div className="admin-col admin-col--estado">
                        <span className={`admin-estado ${u.activo ? 'admin-estado--activo' : 'admin-estado--inactivo'}`}>
                          {u.activo ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>

                      <div className="admin-col admin-col--acciones">
                        {u.id !== usuario.uid && (
                          <div className="admin-acciones">
                            <button
                              className="admin-btn admin-btn--editar"
                              onClick={() => setEditandoRol(editandoRol === u.id ? null : u.id)}
                              title="Cambiar rol"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>
                            {esEstudiante && prefs && (
                              <button
                                className="admin-btn admin-btn--reset-prefs"
                                onClick={() => reiniciarPreferencias(u.id)}
                                title="Reiniciar horario (carrera, grupo, turno)"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="1 4 1 10 7 10" />
                                  <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                                </svg>
                              </button>
                            )}
                            <button
                              className={`admin-btn ${u.activo ? 'admin-btn--desactivar' : 'admin-btn--activar'}`}
                              onClick={() => toggleActivo(u.id, u.activo)}
                              title={u.activo ? 'Desactivar' : 'Activar'}
                            >
                              {u.activo ? (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <circle cx="12" cy="12" r="10" />
                                  <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                                </svg>
                              ) : (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                  <circle cx="12" cy="12" r="3" />
                                </svg>
                              )}
                            </button>
                            <button
                              className="admin-btn admin-btn--eliminar"
                              onClick={() => eliminarUsuario(u.id)}
                              title="Eliminar usuario"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                              </svg>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          {Math.ceil(usuariosFiltrados.length / ITEMS_POR_PAGINA) > 1 && (
            <div className="admin-paginacion">
              <button className="admin-paginacion__btn" disabled={paginaUsuarios <= 1} onClick={() => setPaginaUsuarios(p => Math.max(1, p - 1))}>‹ Anterior</button>
              <span className="admin-paginacion__info">{paginaUsuarios} de {Math.ceil(usuariosFiltrados.length / ITEMS_POR_PAGINA)}</span>
              <button className="admin-paginacion__btn" disabled={paginaUsuarios >= Math.ceil(usuariosFiltrados.length / ITEMS_POR_PAGINA)} onClick={() => setPaginaUsuarios(p => Math.min(Math.ceil(usuariosFiltrados.length / ITEMS_POR_PAGINA), p + 1))}>Siguiente ›</button>
            </div>
          )}
        </>
      )}

      {/* ─────────────────────────────────────────────
         PESTAÑA 2: CRUD DE HORARIOS (¡NUEVO!)
         ───────────────────────────────────────────── */}
      {tabActiva === 'horarios' && (
        <>
          <div className="admin-header">
            <div className="admin-header-top">
              <div>
                <h2 className="admin-title">
                  Gestión de Horarios CCD · {planAdminHorarios === 'mixta' ? 'Modalidad Mixta' : 'Plan Normal'}
                </h2>
                <p className="admin-subtitle">
                  {horariosActivosAdmin.length} clases en <code>{coleccionHorarios}</code> ({horariosDinamicos.length} Plan Normal · {horariosMixto.length} Modalidad Mixta)
                </p>
              </div>
              <div className="admin-header-actions">
                <div className="modalidad-segmented" role="group" aria-label="Plan a gestionar">
                  <button
                    type="button"
                    className={`modalidad-segmented__btn ${planAdminHorarios === 'normal' ? 'modalidad-segmented__btn--active' : ''}`}
                    onClick={() => { setPlanAdminHorarios('normal'); setPaginaHorarios(1) }}
                  >
                    Plan Normal ({horariosDinamicos.length})
                  </button>
                  <button
                    type="button"
                    className={`modalidad-segmented__btn ${planAdminHorarios === 'mixta' ? 'modalidad-segmented__btn--active modalidad-segmented__btn--mixta' : ''}`}
                    onClick={() => { setPlanAdminHorarios('mixta'); setPaginaHorarios(1) }}
                  >
                    Modalidad Mixta ({horariosMixto.length})
                  </button>
                </div>
                {conflictosCount > 0 && setVista && (
                  <button
                    className="admin-btn-reset-global admin-btn-conflictos"
                    onClick={() => setVista('conflictos')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    title="Ver conflictos de salones, grupos o profesores"
                  >
                    <AlertTriangle size={14} /> {conflictosCount} conflicto{conflictosCount !== 1 ? 's' : ''}
                  </button>
                )}
                <button
                  className="admin-btn-reset-global"
                  onClick={() => {
                    descargarJSON(horariosActivosAdmin, `horarios-${planAdminHorarios}-utjccd-${fechaHoyArchivo()}.json`)
                    mostrarMensaje(`Respaldo JSON descargado (${horariosActivosAdmin.length} clases)`)
                  }}
                  title="Descargar respaldo JSON antes de editar o importar"
                >
                  Respaldar JSON
                </button>
                <button
                  className="admin-btn-reset-global admin-btn-seed"
                  onClick={inicializarSemilla}
                  disabled={seeding}
                  title="Reemplazar horarios y horarios_mixto en Firestore con el Ciclo 2027A verificado"
                >
                  <span className="btn-icon"></span>
                  {seeding ? 'Sincronizando 2027A...' : 'Sincronizar Ciclo 2027A'}
                </button>
                <button
                  className="admin-btn-crear"
                  onClick={abrirModalCrear}
                >
                  <span className="btn-icon"></span>
                  Crear Clase
                </button>
                <button
                  className="admin-btn-reset-global admin-btn-seed"
                  style={{ background: 'var(--color-primary-soft)', color: 'var(--color-primary)', borderColor: 'var(--color-primary)' }}
                  onClick={() => setModalImportarAbierto(true)}
                  title="Importar horarios desde un archivo PDF o pegando texto"
                >
                  <span className="btn-icon"></span>
                  Importar PDF / Texto
                </button>
              </div>
            </div>
          </div>

          {/* Filtros del CRUD */}
          <div className="admin-filters-bar">
            <div className="admin-filter-group">
              <label>Carrera</label>
              <select value={filtroCarrera} onChange={e => setFiltroCarrera(e.target.value)}>
                {filtrosCarreras.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="admin-filter-group">
              <label>Turno</label>
              <select value={filtroTurno} onChange={e => setFiltroTurno(e.target.value)}>
                {filtrosTurnos.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="admin-filter-group">
              <label>Salón</label>
              <select value={filtroSalon} onChange={e => setFiltroSalon(e.target.value)}>
                {filtrosSalones.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            {planAdminHorarios === 'mixta' && (
              <div className="admin-filter-group">
                <label>Bloque Mixto</label>
                <select value={filtroBloqueMixto} onChange={e => setFiltroBloqueMixto(e.target.value)}>
                  <option value="Todos">Todos (B1 y B2)</option>
                  <option value="1">Bloque 1</option>
                  <option value="2">Bloque 2</option>
                </select>
              </div>
            )}
            <div className="admin-filter-group admin-filter-group--search">
              <label>Buscar Materia / Profesor</label>
              <input
                type="text"
                placeholder="Escribe para filtrar..."
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
              />
            </div>
          </div>

          {vistaTarjetas ? (
            /* Vista Móvil para Horarios */
            <div className="admin-tarjetas admin-tarjetas--horarios">
              {horariosFiltradosAdmin.length === 0 ? (
                <div className="admin-tarjeta admin-tarjeta--empty">Sin resultados</div>
              ) : (
                horariosFiltradosAdmin.slice((paginaHorarios-1)*ITEMS_POR_PAGINA, paginaHorarios*ITEMS_POR_PAGINA).map((h, idx) => (
                  <div key={h.id || `${h.carrera}-${h.grupo}-${h.dia}-${h.bloque}-${h.bloqueMixto || 0}-${idx}`} className="admin-tarjeta">
                    <div className="admin-tarjeta-header">
                      <span className="admin-prefs-badge admin-prefs-badge--carrera">
                        {h.carrera} · {h.grupo}{planAdminHorarios === 'mixta' ? ` · Bloque ${h.bloqueMixto || 1}` : ''}
                      </span>
                      <span className="admin-tarjeta-salon">{h.salon}</span>
                    </div>
                    <div className="admin-tarjeta-body">
                      <div className="admin-tarjeta-materia" style={{ fontWeight: '700', fontSize: 'var(--text-sm)', color: 'var(--color-text)' }}>
                        {h.materia}
                      </div>
                      <div className="admin-tarjeta-profesor" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                         {h.profesor}
                      </div>
                      <div className="admin-tarjeta-meta" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' }}>
                        <span className="admin-prefs-badge admin-prefs-badge--turno" style={{ background: 'rgba(0,0,0,0.05)', color: 'inherit' }}>
                          {h.dia} · B{h.bloque} ({h.turno})
                        </span>
                        {h.diaVirtual && (
                          <span className="admin-prefs-badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#0284c7' }}>
                             Virtual: {h.diaVirtual}
                          </span>
                        )}
                        {h.proyector && (
                          <span className="admin-prefs-badge" style={{ background: 'rgba(192, 132, 252, 0.15)', color: '#7e22ce' }}>
                             {h.proyector}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="admin-tarjeta-acciones" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '8px', marginTop: '8px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button className="admin-btn admin-btn--editar" onClick={() => abrirModalEditar(h)}>Editar</button>
                      <button className="admin-btn admin-btn--eliminar" onClick={() => eliminarClaseDB(h.id)}>Eliminar</button>
                    </div>
                  </div>
                ))
              )}
              {Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA) > 1 && (
                <div className="admin-paginacion">
                  <button className="admin-paginacion__btn" disabled={paginaHorarios <= 1} onClick={() => setPaginaHorarios(p => Math.max(1, p - 1))}>‹ Anterior</button>
                  <span className="admin-paginacion__info">{paginaHorarios} de {Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA)}</span>
                  <button className="admin-paginacion__btn" disabled={paginaHorarios >= Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA)} onClick={() => setPaginaHorarios(p => Math.min(Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA), p + 1))}>Siguiente ›</button>
                </div>
              )}
            </div>
          ) : (
            /* Vista Desktop para Horarios */
            <div className="admin-tabla-container">
              <div className="admin-tabla admin-tabla--horarios">
                <div className="admin-tabla-header">
                  <span className="admin-col admin-col--carrera" style={{ flex: '0.8' }}>Carrera</span>
                  <span className="admin-col admin-col--grupo" style={{ flex: '0.6' }}>Grupo</span>
                  <span className="admin-col admin-col--turno" style={{ flex: '0.8' }}>Turno</span>
                  <span className="admin-col admin-col--dia" style={{ flex: '0.8' }}>Día</span>
                  <span className="admin-col admin-col--bloque" style={{ flex: '0.6' }}>Bloque</span>
                  <span className="admin-col admin-col--materia" style={{ flex: '2' }}>Materia</span>
                  <span className="admin-col admin-col--profesor" style={{ flex: '2' }}>Profesor</span>
                  <span className="admin-col admin-col--salon" style={{ flex: '1.2' }}>Salón</span>
                  <span className="admin-col admin-col--acciones" style={{ flex: '1' }}>Acciones</span>
                </div>

                {horariosFiltradosAdmin.length === 0 ? (
                  <div className="admin-fila admin-fila--empty" style={{ justifyContent: 'center', color: 'var(--color-text-muted)', padding: 'var(--space-6)' }}>
                    No se encontraron clases con los filtros aplicados.
                  </div>
                ) : (
                  horariosFiltradosAdmin.slice((paginaHorarios-1)*ITEMS_POR_PAGINA, paginaHorarios*ITEMS_POR_PAGINA).map((h, idx) => (
                    <div key={h.id || `${h.carrera}-${h.grupo}-${h.dia}-${h.bloque}-${h.bloqueMixto || 0}-${idx}`} className="admin-fila">
                      <span className="admin-col admin-col--carrera" style={{ flex: '0.8' }}>
                        <span className="admin-prefs-badge admin-prefs-badge--carrera">{h.carrera}</span>
                      </span>
                      <span className="admin-col admin-col--grupo" style={{ flex: '0.6' }}>
                        {h.grupo}
                        {planAdminHorarios === 'mixta' && (
                          <span className="admin-prefs-badge" style={{ marginLeft: '4px', background: 'rgba(211, 103, 193, 0.16)', color: 'var(--mc-secondary)' }}>
                            B{h.bloqueMixto || 1}
                          </span>
                        )}
                      </span>
                      <span className="admin-col admin-col--turno" style={{ flex: '0.8' }}>{h.turno}</span>
                      <span className="admin-col admin-col--dia" style={{ flex: '0.8' }}>
                        {h.dia}
                        {h.diaVirtual && <span className="admin-virtual-tag" title={`Clase virtual los ${h.diaVirtual}`}></span>}
                      </span>
                      <span className="admin-col admin-col--bloque" style={{ flex: '0.6' }}>B{h.bloque}</span>
                      <span className="admin-col admin-col--materia admin-materia-txt" style={{ flex: '2', fontWeight: '500' }}>{h.materia}</span>
                      <span className="admin-col admin-col--profesor admin-profesor-txt" style={{ flex: '2' }}>{h.profesor}</span>
                      <span className="admin-col admin-col--salon" style={{ flex: '1.2' }}>
                        {h.salon}
                        {h.proyector && <span className="admin-proyector-tag" title={`Proyector asignado: ${h.proyector}`}></span>}
                      </span>
                      <div className="admin-col admin-col--acciones" style={{ flex: '1' }}>
                        <div className="admin-acciones">
                          <button
                            className="admin-btn admin-btn--editar"
                            onClick={() => abrirModalEditar(h)}
                            title="Editar clase"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                          <button
                            className="admin-btn admin-btn--eliminar"
                            onClick={() => eliminarClaseDB(h.id)}
                            title="Eliminar clase"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA) > 1 && (
                <div className="admin-paginacion">
                  <button className="admin-paginacion__btn" disabled={paginaHorarios <= 1} onClick={() => setPaginaHorarios(p => Math.max(1, p - 1))}>‹ Anterior</button>
                  <span className="admin-paginacion__info">{paginaHorarios} de {Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA)}</span>
                  <button className="admin-paginacion__btn" disabled={paginaHorarios >= Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA)} onClick={() => setPaginaHorarios(p => Math.min(Math.ceil(horariosFiltradosAdmin.length / ITEMS_POR_PAGINA), p + 1))}>Siguiente ›</button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ── Modal de Creación / Edición de Clase (Formulario Premium Overlay) ── */}
      {modalAbierto && (
        <div className="crud-modal-backdrop">
          <div className="crud-modal">
            <div className="crud-modal-header">
              <h3>{claseEdicion ? ' Editar Clase' : ' Crear Nueva Clase'}</h3>
              <button className="crud-modal-close" onClick={() => setModalAbierto(false)}>×</button>
            </div>
            <form onSubmit={guardarClaseDB} className="crud-modal-body">
              <div className="crud-form-row">
                <div className="crud-form-group">
                  <label>Carrera *</label>
                  <select
                    value={formClase.carrera}
                    onChange={e => setFormClase(prev => ({ ...prev, carrera: e.target.value }))}
                  >
                    {opcionesCRUD.carreras.map(c => <option key={c} value={c}>{c}</option>)}
                    <option value="Custom">+ Agregar Otra...</option>
                  </select>
                  {formClase.carrera === 'Custom' && (
                    <input
                      type="text"
                      placeholder="Nombre de carrera (ej. DSM)..."
                      className="crud-custom-input"
                      onChange={e => setFormClase(prev => ({ ...prev, carrera: e.target.value.toUpperCase() }))}
                      required
                    />
                  )}
                </div>

                <div className="crud-form-group">
                  <label>Grupo *</label>
                  <select
                    value={formClase.grupo}
                    onChange={e => setFormClase(prev => ({ ...prev, grupo: e.target.value }))}
                  >
                    {opcionesCRUD.grupos.map(g => <option key={g} value={g}>{g}</option>)}
                    <option value="Custom">+ Agregar Otro...</option>
                  </select>
                  {formClase.grupo === 'Custom' && (
                    <input
                      type="text"
                      placeholder="Grupo (ej. 5B)..."
                      className="crud-custom-input"
                      onChange={e => setFormClase(prev => ({ ...prev, grupo: e.target.value.toUpperCase() }))}
                      required
                    />
                  )}
                </div>
              </div>

              <div className="crud-form-row">
                <div className="crud-form-group">
                  <label>Turno *</label>
                  <select
                    value={formClase.turno}
                    onChange={e => setFormClase(prev => ({ ...prev, turno: e.target.value }))}
                  >
                    <option value="Matutino">Matutino</option>
                    <option value="Vespertino">Vespertino</option>
                  </select>
                </div>

                <div className="crud-form-group">
                  <label>Día *</label>
                  <select
                    value={formClase.dia}
                    onChange={e => setFormClase(prev => ({ ...prev, dia: e.target.value }))}
                  >
                    <option value="Lunes">Lunes</option>
                    <option value="Martes">Martes</option>
                    <option value="Miércoles">Miércoles</option>
                    <option value="Jueves">Jueves</option>
                    <option value="Viernes">Viernes</option>
                  </select>
                </div>
              </div>

              <div className="crud-form-row">
                <div className="crud-form-group">
                  <label>Día Virtual (Opcional)</label>
                  <select
                    value={formClase.diaVirtual}
                    onChange={e => setFormClase(prev => ({ ...prev, diaVirtual: e.target.value }))}
                  >
                    <option value="">Ninguno</option>
                    <option value="Lunes">Lunes</option>
                    <option value="Martes">Martes</option>
                    <option value="Miércoles">Miércoles</option>
                    <option value="Jueves">Jueves</option>
                    <option value="Viernes">Viernes</option>
                  </select>
                </div>

                <div className="crud-form-group">
                  <label>Bloque Horario *</label>
                  <select
                    value={formClase.bloque}
                    onChange={e => setFormClase(prev => ({ ...prev, bloque: Number(e.target.value) }))}
                  >
                    {bloques.map(b => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="crud-form-group">
                <label>Materia *</label>
                <input
                  type="text"
                  placeholder="Nombre de la materia (ej. Desarrollo Móvil Multiplataforma)"
                  value={formClase.materia}
                  onChange={e => setFormClase(prev => ({ ...prev, materia: e.target.value }))}
                  required
                />
              </div>

              <div className="crud-form-group">
                <label>Profesor *</label>
                <input
                  type="text"
                  placeholder="Nombre del docente completo (ej. Nelida Abril Zaragoza Carrillo)"
                  value={formClase.profesor}
                  onChange={e => setFormClase(prev => ({ ...prev, profesor: e.target.value }))}
                  required
                />
              </div>

              <div className="crud-form-row">
                <div className="crud-form-group">
                  <label>Salón *</label>
                  <select
                    value={formClase.salon}
                    onChange={e => setFormClase(prev => ({ ...prev, salon: e.target.value }))}
                  >
                    {opcionesCRUD.salones.map(s => <option key={s} value={s}>{s}</option>)}
                    <option value="Custom">+ Agregar Otro...</option>
                  </select>
                  {formClase.salon === 'Custom' && (
                    <input
                      type="text"
                      placeholder="Salón (ej. Taller PB07)..."
                      className="crud-custom-input"
                      onChange={e => setFormClase(prev => ({ ...prev, salon: e.target.value }))}
                      required
                    />
                  )}
                </div>

                <div className="crud-form-group">
                  <label>Proyector asignado (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej. Proyector 1, o deja vacío"
                    value={formClase.proyector}
                    onChange={e => setFormClase(prev => ({ ...prev, proyector: e.target.value }))}
                  />
                </div>
              </div>

              {planAdminHorarios === 'mixta' && (
                <div className="crud-form-group">
                  <label>Bloque de Modalidad Mixta *</label>
                  <select
                    value={formClase.bloqueMixto}
                    onChange={e => setFormClase(prev => ({ ...prev, bloqueMixto: Number(e.target.value) }))}
                  >
                    <option value={1}>Bloque 1 (Primera mitad del cuatrimestre)</option>
                    <option value={2}>Bloque 2 (Segunda mitad del cuatrimestre)</option>
                  </select>
                </div>
              )}

              <div className="crud-modal-footer">
                <button type="button" className="crud-btn-cancelar" onClick={() => setModalAbierto(false)}>
                  Cancelar
                </button>
                <button type="submit" className="crud-btn-guardar" disabled={guardandoClase}>
                  {guardandoClase ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal de Importación Inteligente (PDF & Texto) ── */}
      {modalImportarAbierto && (
        <div className="crud-modal-backdrop">
          <div className="crud-modal import-modal">
            <div className="crud-modal-header">
              <h3> Importador Inteligente de Horarios</h3>
              <button className="crud-modal-close" onClick={() => { setModalImportarAbierto(false); setClasesImportadas([]); }}>×</button>
            </div>
            <div className="crud-modal-body">
              <div className="import-tabs">
                <button
                  type="button"
                  className={`import-tab-btn ${tabImportar === 'pdf' ? 'import-tab-btn--active' : ''}`}
                  onClick={() => setTabImportar('pdf')}
                >
                   Cargar Archivo PDF
                </button>
                <button
                  type="button"
                  className={`import-tab-btn ${tabImportar === 'texto' ? 'import-tab-btn--active' : ''}`}
                  onClick={() => setTabImportar('texto')}
                >
                   Pegar Texto Plano
                </button>
              </div>

              {tabImportar === 'pdf' && (
                <div>
                  <div
                    className="import-dropzone"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                        procesarArchivoPDF(e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => document.getElementById('import-file-input').click()}
                  >
                    <span className="import-dropzone-icon"></span>
                    <span className="import-dropzone-text">Arrastra tu PDF aquí o haz clic para buscar</span>
                    <span className="import-dropzone-subtext">Procesa automáticamente la cuadrícula de horarios oficiales de la UTJ</span>
                    <input
                      type="file"
                      id="import-file-input"
                      accept="application/pdf"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          procesarArchivoPDF(e.target.files[0]);
                        }
                      }}
                    />
                  </div>
                  {cargandoImportar && (
                    <div style={{ textAlign: 'center', padding: 'var(--space-4)', color: 'var(--color-primary)', fontWeight: 'bold' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Loader2 size={15} /> Procesando archivo y reconociendo celdas por coordenadas...
                    </span>
                    </div>
                  )}
                </div>
              )}

              {tabImportar === 'texto' && (
                <div>
                  <textarea
                    className="import-textarea"
                    placeholder="Pega las filas de tu horario copiadas aquí...&#10;Ejemplo:&#10;Lunes&#10;1 | Inglés I | Mario Oscar | Aula 501&#10;2 | Física | Héctor Jesús | Aula 501"
                    value={textoImportar}
                    onChange={(e) => setTextoImportar(e.target.value)}
                  />
                  <div style={{ textAlign: 'right', marginTop: 'var(--space-2)' }}>
                    <button
                      type="button"
                      className="admin-btn-crear"
                      onClick={procesarTextoImportar}
                      disabled={cargandoImportar}
                    >
                      {cargandoImportar ? 'Procesando...' : 'Reconocer Clases'}
                    </button>
                  </div>
                </div>
              )}

              {/* Vista Previa Interactiva de Clases */}
              {clasesImportadas.length > 0 && (
                <div className="import-preview-section">
                  <div className="import-preview-header">
                    <h4 className="import-preview-title">Vista Previa de Clases Detectadas</h4>
                    <span className="import-preview-count">{clasesImportadas.length} encontradas</span>
                  </div>

                  <div className="import-preview-table-container">
                    <table className="import-preview-table">
                      <thead>
                        <tr>
                          <th className="import-preview-th" style={{ width: '40px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={clasesImportadas.every(c => c.seleccionado)}
                              onChange={(e) => {
                                const val = e.target.checked;
                                setClasesImportadas(prev => prev.map(c => ({ ...c, seleccionado: val })));
                              }}
                            />
                          </th>
                          <th className="import-preview-th">Carrera</th>
                          <th className="import-preview-th">Grupo</th>
                          <th className="import-preview-th">Turno</th>
                          <th className="import-preview-th">Día</th>
                          <th className="import-preview-th">Bloque</th>
                          <th className="import-preview-th">Horario</th>
                          <th className="import-preview-th">Materia</th>
                          <th className="import-preview-th">Profesor</th>
                          <th className="import-preview-th">Salón</th>
                          <th className="import-preview-th">Proyector</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clasesImportadas.map((clase, idx) => (
                          <tr key={clase.id} className="import-preview-row">
                            <td className="import-preview-td" style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={clase.seleccionado}
                                onChange={(e) => {
                                  const val = e.target.checked;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, seleccionado: val } : c));
                                }}
                              />
                            </td>
                            <td className="import-preview-td" style={{ width: '80px' }}>
                              <span style={{ fontSize: 'var(--text-xs)' }}>{clase.carrera}</span>
                            </td>
                            <td className="import-preview-td" style={{ width: '50px' }}>
                              <span style={{ fontSize: 'var(--text-xs)' }}>{clase.grupo}</span>
                            </td>
                            <td className="import-preview-td" style={{ width: '80px' }}>
                              <span style={{ fontSize: 'var(--text-xs)' }}>{clase.turno}</span>
                            </td>
                            <td className="import-preview-td" style={{ width: '100px' }}>
                              <select
                                value={clase.dia}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, dia: val } : c));
                                }}
                                style={{ padding: '2px 4px', fontSize: 'var(--text-xs)', background: 'var(--color-bg)', color: 'var(--color-text)', border: '1px solid var(--color-border)' }}
                              >
                                <option value="Lunes">Lunes</option>
                                <option value="Martes">Martes</option>
                                <option value="Miércoles">Miércoles</option>
                                <option value="Jueves">Jueves</option>
                                <option value="Viernes">Viernes</option>
                              </select>
                            </td>
                            <td className="import-preview-td" style={{ width: '60px' }}>
                              <input
                                type="number"
                                min="1"
                                max="8"
                                value={clase.bloque}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, bloque: val } : c));
                                }}
                              />
                            </td>
                            <td className="import-preview-td" style={{ width: '120px' }}>
                              <span style={{ fontSize: 'var(--text-xs)' }}>{clase.horario}</span>
                            </td>
                            <td className="import-preview-td">
                              <input
                                type="text"
                                value={clase.materia}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, materia: val } : c));
                                }}
                              />
                            </td>
                            <td className="import-preview-td">
                              <input
                                type="text"
                                value={clase.profesor}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, profesor: val } : c));
                                }}
                              />
                            </td>
                            <td className="import-preview-td" style={{ width: '100px' }}>
                              <input
                                type="text"
                                value={clase.salon}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, salon: val } : c));
                                }}
                              />
                            </td>
                            <td className="import-preview-td" style={{ width: '100px' }}>
                              <input
                                type="text"
                                placeholder="Proyector 1"
                                value={clase.proyector}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setClasesImportadas(prev => prev.map((c, i) => i === idx ? { ...c, proyector: val } : c));
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Acciones de Lote */}
                  <div className="import-preview-actions">
                    <div className="import-preview-action-group">
                      <label>Carrera:</label>
                      <select
                        value={carreraImportar}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCarreraImportar(val);
                          setClasesImportadas(prev => prev.map(c => ({ ...c, carrera: val })));
                        }}
                      >
                        {[...new Set([...opcionesCRUD.carreras, ...clasesImportadas.map(c => c.carrera).filter(Boolean)])].sort().map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>

                    <div className="import-preview-action-group">
                      <label>Grupo:</label>
                      <select
                        value={grupoImportar}
                        onChange={(e) => {
                          const val = e.target.value;
                          setGrupoImportar(val);
                          setClasesImportadas(prev => prev.map(c => ({ ...c, grupo: val })));
                        }}
                      >
                        {[...new Set([...opcionesCRUD.grupos, ...clasesImportadas.map(c => c.grupo).filter(Boolean)])].sort().map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </div>

                    <div className="import-preview-action-group">
                      <label>Turno:</label>
                      <select
                        value={turnoImportar}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTurnoImportar(val);
                          setClasesImportadas(prev => prev.map(c => ({ ...c, turno: val })));
                        }}
                      >
                        <option value="Matutino">Matutino</option>
                        <option value="Vespertino">Vespertino</option>
                      </select>
                    </div>

                    <div className="import-preview-action-group">
                      <label>Día Virtual:</label>
                      <select
                        value={diaVirtualImportar}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDiaVirtualImportar(val);
                          setClasesImportadas(prev => prev.map(c => ({ ...c, diaVirtual: val })));
                        }}
                      >
                        <option value="">Ninguno</option>
                        <option value="Lunes">Lunes</option>
                        <option value="Martes">Martes</option>
                        <option value="Miércoles">Miércoles</option>
                        <option value="Jueves">Jueves</option>
                        <option value="Viernes">Viernes</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <div className="crud-modal-footer" style={{ marginTop: 'var(--space-4)' }}>
              <button
                type="button"
                className="crud-btn-cancelar"
                onClick={() => { setModalImportarAbierto(false); setClasesImportadas([]); }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="crud-btn-guardar"
                onClick={confirmarImportacion}
                disabled={guardandoImportacion || clasesImportadas.filter(c => c.seleccionado).length === 0}
              >
                {guardandoImportacion ? 'Guardando lote...' : `Importar ${clasesImportadas.filter(c => c.seleccionado).length} Clases`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────
         PESTAÑA 3: ACCESOS Y CONTROL DE ROLES EN CUADRÍCULA
         ───────────────────────────────────────────── */}
      {tabActiva === 'accesos' && (
        <AdminAccesosTab
          rolSubruta={rolSubruta}
          onNavigateRol={(rolId) => navigate(rolId ? `/admin/accesos/${rolId}` : '/admin/accesos')}
          usuarioActual={usuario}
          usuarios={usuarios}
          correosAutorizados={correosAutorizados}
          onAutorizarCorreo={autorizarCorreo}
          onEliminarCorreoAutorizado={eliminarCorreoAutorizado}
          onCambiarRolUsuario={cambiarRol}
          onToggleActivoUsuario={toggleActivo}
          mostrarMensaje={mostrarMensaje}
        />
      )}

      {/* ─────────────────────────────────────────────
         PESTAÑA 4: CONFIGURACIÓN DEL SISTEMA Y RESPALDOS
         ───────────────────────────────────────────── */}
      {tabActiva === 'config' && (
        <AdminConfigTab
          usuario={usuario}
          systemConfig={systemConfig}
          usuarios={usuarios}
          horariosDinamicos={horariosDinamicos}
          mostrarMensaje={mostrarMensaje}
        />
      )}

      <div className="admin-footer">
        <p>Los cambios en horarios, roles y usuarios se guardan en tiempo real.</p>
      </div>

    </div>
  )
}

export default AdminPanel