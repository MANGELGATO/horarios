import * as XLSX from 'xlsx'
import { getFormattedGrupo } from '../../data/horarios'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']

const BLOQUES_MAT = [
  '7:00-7:50', '7:50-8:40', '9:10-10:00',
  '10:00-10:50', '10:50-11:40', '11:40-12:30',
  '12:30-13:20', '13:20-14:10',
]

const BLOQUES_VES = [
  '15:30-16:20', '16:20-17:10', '17:10-18:00',
  '18:00-18:50', '18:50-19:40', '19:40-20:30',
  '20:30-21:20',
]

function sanitizeSheetName(raw, usedNames) {
  let clean = String(raw || 'Hoja')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28) || 'Hoja'

  let candidate = clean
  let counter = 2
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`
    candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`
    counter += 1
  }
  usedNames.add(candidate.toLowerCase())
  return candidate
}

function separarTipoEspacio(salon = '') {
  const s = salon.toLowerCase()
  if (s.includes('lab') || s.includes('laboratorio')) {
    return { tipo: 'LABORATORIO', nombre: salon.replace(/Laboratorio|Lab/i, '').trim() || salon }
  }
  if (s.includes('taller')) {
    return { tipo: 'TALLER', nombre: salon.replace(/Taller/i, '').trim() || salon }
  }
  if (s.includes('aula')) {
    return { tipo: 'AULA', nombre: salon.replace(/Aula/i, '').trim() || salon }
  }
  return { tipo: 'ESPACIO', nombre: salon }
}

function getCeldaTexto(clases, dia, turno, bloqueId, modo = 'salon') {
  const matches = clases.filter(
    (h) =>
      h.dia?.toLowerCase().trim() === dia.toLowerCase() &&
      h.turno?.toLowerCase().trim() === turno.toLowerCase() &&
      Number(h.bloque) === Number(bloqueId)
  )
  if (matches.length === 0) return ''

  const materias = [...new Set(matches.map((m) => m.materia).filter(Boolean))].join(' / ')
  const profesores = [...new Set(matches.map((m) => m.profesor).filter(Boolean))].join(' / ')
  const grupos = [
    ...new Set(matches.map((m) => `${m.carrera || ''} ${getFormattedGrupo(m.carrera, m.grupo)}`.trim()).filter(Boolean)),
  ].join(' / ')
  const salones = [...new Set(matches.map((m) => m.salon).filter(Boolean))].join(' / ')

  if (modo === 'docente') {
    return [materias, grupos, salones].filter(Boolean).join('\n')
  }
  if (modo === 'grupo') {
    return [materias, profesores, salones].filter(Boolean).join('\n')
  }
  // modo === 'salon' (machote oficial Tabloide UTJ)
  return [materias, profesores, grupos].filter(Boolean).join('\n')
}

function buildHojaMachote(tituloPrincipal, subtituloCiclo, clasesFiltradas, modo = 'salon') {
  const rows = [
    ['UNIVERSIDAD TECNOLÓGICA DE JALISCO · CAMPUS CCD'],
    [tituloPrincipal],
    [`Horarios | ${subtituloCiclo}`],
    [],
    ['HORARIO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES'],
  ]

  // Matutino
  BLOQUES_MAT.forEach((rango, idx) => {
    const fila = [rango]
    DIAS.forEach((dia) => {
      fila.push(getCeldaTexto(clasesFiltradas, dia, 'Matutino', idx + 1, modo))
    })
    rows.push(fila)
  })

  // Fila RECESO
  const recesoRowIdx = rows.length
  rows.push(['RECESO', '', '', '', '', ''])

  // Vespertino
  BLOQUES_VES.forEach((rango, idx) => {
    const fila = [rango]
    DIAS.forEach((dia) => {
      fila.push(getCeldaTexto(clasesFiltradas, dia, 'Vespertino', idx + 1, modo))
    })
    rows.push(fila)
  })

  rows.push([])
  rows.push([`Generado por Sistema Integral UTJ-CCD · ${subtituloCiclo}`])

  const ws = XLSX.utils.aoa_to_sheet(rows)

  // Combinar celdas de encabezados y fila RECESO como en el machote oficial
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } },
    { s: { r: recesoRowIdx, c: 0 }, e: { r: recesoRowIdx, c: 5 } },
    { s: { r: rows.length - 1, c: 0 }, e: { r: rows.length - 1, c: 5 } },
  ]

  ws['!cols'] = [
    { wch: 14 }, // HORARIO
    { wch: 30 }, // LUNES
    { wch: 30 }, // MARTES
    { wch: 30 }, // MIÉRCOLES
    { wch: 30 }, // JUEVES
    { wch: 30 }, // VIERNES
  ]

  ws['!rows'] = rows.map((_, idx) => {
    if (idx === 0) return { hpt: 22 }
    if (idx === 1) return { hpt: 28 }
    if (idx === 2 || idx === 4) return { hpt: 20 }
    if (idx === recesoRowIdx) return { hpt: 22 }
    if (idx >= 5 && idx < rows.length - 2) return { hpt: 48 }
    return { hpt: 18 }
  })

  return ws
}

/**
 * Exporta 1 o varios salones/laboratorios en un solo libro Excel (.xlsx)
 * con 1 hoja por espacio siguiendo el machote oficial del Tabloide UTJ.
 */
export function exportarTabloidesExcel({ salones = [], horarios = [], ciclo = 'Ciclo 2026C', planLabel = 'Plan Normal' }) {
  if (!salones.length) return
  const wb = XLSX.utils.book_new()
  const usedNames = new Set()

  salones.forEach((salon) => {
    const clasesSalon = horarios.filter(
      (h) => h.salon && h.salon.toLowerCase().trim() === salon.toLowerCase().trim()
    )
    const { tipo, nombre } = separarTipoEspacio(salon)
    const titulo = `${tipo} | ${nombre}`
    const ws = buildHojaMachote(titulo, `${ciclo} · ${planLabel}`, clasesSalon, 'salon')
    const sheetName = sanitizeSheetName(nombre || salon, usedNames)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  })

  const fecha = new Date().toISOString().slice(0, 10)
  const sufijo = salones.length === 1 ? salones[0].replace(/[^a-zA-Z0-9]+/g, '_') : `lote_${salones.length}_espacios`
  XLSX.writeFile(wb, `horario-tabloide-${sufijo}-${fecha}.xlsx`)
}

/**
 * Exporta horario de un Grupo o de un Docente con el mismo machote oficial en Excel (.xlsx).
 */
export function exportarHorarioEntidadExcel({
  tipo = 'grupo', // 'grupo' | 'docente'
  etiqueta = '',
  clases = [],
  ciclo = 'Ciclo 2026C',
  planLabel = 'Plan Normal',
}) {
  const wb = XLSX.utils.book_new()
  const usedNames = new Set()
  const prefijo = tipo === 'docente' ? 'DOCENTE' : 'GRUPO'
  const ws = buildHojaMachote(`${prefijo} | ${etiqueta}`, `${ciclo} · ${planLabel}`, clases, tipo)
  XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(etiqueta, usedNames))

  const fecha = new Date().toISOString().slice(0, 10)
  const slug = etiqueta.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32)
  XLSX.writeFile(wb, `horario-${tipo}-${slug}-${fecha}.xlsx`)
}

/**
 * Exporta inventario y códigos QR de un Laboratorio a Excel (.xlsx).
 */
export function exportarInventarioQrLabExcel(lab) {
  if (!lab) return
  const wb = XLSX.utils.book_new()
  const rows = [
    ['UNIVERSIDAD TECNOLÓGICA DE JALISCO · INVENTARIO DE CÓDIGOS QR'],
    [`${lab.nombre} (${lab.codigo}) · ${lab.ubicacion || ''}`],
    [],
    ['Equipo', 'No. QR', 'Estado', 'Modelo', 'Procesador', 'RAM', 'Almacenamiento', 'SO', 'IP', 'Observaciones'],
  ]

  ;(lab.pcs || []).forEach((pc) => {
    rows.push([
      pc.etiqueta || '',
      pc.qrNumero || '',
      pc.estado || 'Operativa',
      pc.marcaModelo || '',
      pc.procesador || '',
      pc.ram || '',
      pc.almacenamiento || '',
      pc.sistemaOperativo || '',
      pc.ip || '',
      pc.observaciones || '',
    ])
  })

  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 9 } },
  ]
  ws['!cols'] = [
    { wch: 10 },
    { wch: 18 },
    { wch: 15 },
    { wch: 28 },
    { wch: 24 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 15 },
    { wch: 34 },
  ]
  XLSX.utils.book_append_sheet(wb, ws, (lab.codigo || 'Lab').slice(0, 31))
  const fecha = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `etiquetas-qr-${(lab.codigo || 'lab').toLowerCase()}-${fecha}.xlsx`)
}
