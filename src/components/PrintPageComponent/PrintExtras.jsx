import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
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

const CARTA_PX_W = 816  // 8.5in * 96dpi
const CARTA_PX_H = 1056 // 11in * 96dpi
const STICKERS_POR_HOJA = 21 // 3 cols × 7 filas cómodas por hoja Carta

function QrMiniImg({ value }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let active = true
    QRCode.toDataURL(value, { width: 240, margin: 1, color: { dark: '#111827', light: '#FFFFFF' } })
      .then((url) => { if (active) setSrc(url) })
      .catch(() => {})
    return () => { active = false }
  }, [value])

  if (!src) return <div className="qr-sticker__placeholder">QR</div>
  return <img src={src} alt={value} className="qr-sticker__img" />
}

/**
 * Planilla imprimible tamaño Carta (8.5×11") paginada en hojas de 21 etiquetas QR
 * (3 columnas × 7 filas) para que ninguna etiqueta se corte en el borde de página.
 */
export function QrStickersSheet({ lab, ciclo = 'Ciclo 2026C', zoom = 0.75 }) {
  if (!lab) return null
  const pcs = lab.pcs || []

  const paginas = []
  for (let i = 0; i < Math.max(1, pcs.length); i += STICKERS_POR_HOJA) {
    paginas.push(pcs.slice(i, i + STICKERS_POR_HOJA))
  }

  return (
    <>
      {paginas.map((grupoPcs, pageIdx) => (
        <div
          key={`${lab.id}-p${pageIdx}`}
          className="print-page__sheet-wrap"
          style={{
            '--preview-scale': zoom,
            width: `${Math.round(CARTA_PX_W * zoom)}px`,
            height: `${Math.round(CARTA_PX_H * zoom)}px`,
          }}
        >
          <div className="print-carta-sheet print-carta-sheet--qr" data-print-sheet="true">
            <div className="print-carta-sheet__head">
              <div className="print-carta-sheet__head-main">
                <span className="print-carta-sheet__brand">UNIVERSIDAD TECNOLÓGICA DE JALISCO · CAMPUS CCD</span>
                <h2>Etiquetas QR de Inventario — {lab.nombre} ({lab.codigo})</h2>
                <p>
                  {lab.ubicacion || 'Soporte Técnico'} · {pcs.length} equipos · {ciclo}
                  {paginas.length > 1 ? ` · Hoja ${pageIdx + 1} de ${paginas.length}` : ''}
                </p>
              </div>
            </div>

            <div className="qr-stickers-grid">
              {grupoPcs.map((pc) => (
                <div key={pc.id} className="qr-sticker">
                  <QrMiniImg value={pc.qrNumero || pc.id} />
                  <div className="qr-sticker__info">
                    <span className="qr-sticker__lab">{lab.codigo} · {pc.etiqueta}</span>
                    <strong className="qr-sticker__code">{pc.qrNumero || pc.id}</strong>
                    <span className="qr-sticker__spec">{pc.marcaModelo || 'Estación UTJ'}</span>
                    {(pc.ram || pc.almacenamiento) && (
                      <span className="qr-sticker__spec">
                        {[pc.ram, pc.almacenamiento].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="print-carta-sheet__foot">
              <span>Soporte Técnico UTJ-CCD · Inventario Oficial</span>
              <span>Recortar por la línea punteada</span>
            </div>
          </div>
        </div>
      ))}
    </>
  )
}

/**
 * Hoja limpia tamaño Carta (8.5×11") de horario semanal para un Grupo o un Docente.
 * Si tiene ambos turnos (Matutino + Vespertino), activa el modo compacto para que
 * ambos entren completos en una sola hoja Carta sin cortes.
 */
export function EntidadScheduleSheet({
  tipo = 'grupo',
  etiqueta = '',
  clases = [],
  ciclo = 'Ciclo 2026C',
  planLabel = 'Plan Normal',
  zoom = 0.75,
}) {
  const tieneMat = clases.some((c) => c.turno === 'Matutino')
  const tieneVes = clases.some((c) => c.turno === 'Vespertino')
  const ambosTurnos = tieneMat && tieneVes

  const getCelda = (dia, turno, bloqueId) => {
    const matches = clases.filter(
      (h) =>
        h.dia?.toLowerCase() === dia.toLowerCase() &&
        h.turno?.toLowerCase() === turno.toLowerCase() &&
        Number(h.bloque) === Number(bloqueId)
    )
    if (!matches.length) return null
    return {
      materia: [...new Set(matches.map((m) => m.materia).filter(Boolean))].join(' / '),
      linea2:
        tipo === 'docente'
          ? [...new Set(matches.map((m) => `${m.carrera} ${getFormattedGrupo(m.carrera, m.grupo)}`.trim()))].join(' / ')
          : [...new Set(matches.map((m) => m.profesor).filter(Boolean))].join(' / '),
      salon: [...new Set(matches.map((m) => m.salon).filter(Boolean))].join(' / '),
    }
  }

  const renderTurnoTable = (tituloTurno, bloques, turnoKey) => (
    <div className="ent-sheet-block">
      <div className="ent-sheet-turno">{tituloTurno}</div>
      <table className="ent-sheet-table">
        <colgroup>
          <col style={{ width: '11.5%' }} />
          <col style={{ width: '17.7%' }} />
          <col style={{ width: '17.7%' }} />
          <col style={{ width: '17.7%' }} />
          <col style={{ width: '17.7%' }} />
          <col style={{ width: '17.7%' }} />
        </colgroup>
        <thead>
          <tr>
            <th>HORARIO</th>
            {DIAS.map((d) => <th key={d}>{d.toUpperCase()}</th>)}
          </tr>
        </thead>
        <tbody>
          {bloques.map((rango, idx) => (
            <tr key={rango}>
              <td className="ent-sheet-hora">{rango}</td>
              {DIAS.map((dia) => {
                const celda = getCelda(dia, turnoKey, idx + 1)
                return (
                  <td key={dia} className={celda ? 'ent-sheet-cell ent-sheet-cell--on' : 'ent-sheet-cell'}>
                    {celda && (
                      <div className="ent-sheet-cell-inner">
                        <strong>{celda.materia}</strong>
                        <span>{celda.linea2}</span>
                        <em>{celda.salon}</em>
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <div
      className="print-page__sheet-wrap"
      style={{
        '--preview-scale': zoom,
        width: `${Math.round(CARTA_PX_W * zoom)}px`,
        height: `${Math.round(CARTA_PX_H * zoom)}px`,
      }}
    >
      <div
        className={`print-carta-sheet ${ambosTurnos ? 'print-carta-sheet--compact' : ''}`}
        data-print-sheet="true"
      >
        <div className="print-carta-sheet__head">
          <div className="print-carta-sheet__head-main">
            <span className="print-carta-sheet__brand">UNIVERSIDAD TECNOLÓGICA DE JALISCO · CAMPUS CCD</span>
            <h2>{tipo === 'docente' ? 'Horario Docente' : 'Horario de Grupo'} — {etiqueta}</h2>
            <p>{ciclo} · {planLabel} · {clases.length} bloques semanales</p>
          </div>
        </div>

        <div className="ent-sheet-tables-wrap">
          {(tieneMat || (!tieneMat && !tieneVes)) &&
            renderTurnoTable('TURNO MATUTINO (07:00 – 14:10)', BLOQUES_MAT, 'Matutino')}
          {tieneVes &&
            renderTurnoTable('TURNO VESPERTINO (15:30 – 21:20)', BLOQUES_VES, 'Vespertino')}
        </div>

        <div className="print-carta-sheet__foot">
          <span>Sistema Integral de Horarios UTJ-CCD</span>
          <span>{ciclo} · {planLabel}</span>
        </div>
      </div>
    </div>
  )
}
