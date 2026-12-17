import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  CheckSquare,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Info,
  Printer,
  QrCode,
  Search,
  Square,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { collection, onSnapshot, query } from 'firebase/firestore'
import { db } from '../../firebase'
import { getPiso } from '../../data/horarios'
import { esSalonLaboratorio } from '../../modules/soporte/utils/bitacorasExcel'
import { notificarApp } from '../../utils/notifications'
import TabloideView from '../TabloideViewComponent/TabloideView'
import { QrStickersSheet, EntidadScheduleSheet } from './PrintExtras'
import {
  exportarTabloidesExcel,
  exportarHorarioEntidadExcel,
  exportarInventarioQrLabExcel,
} from './printExcelExport'
import { exportarHojasPdf } from './printPdfExport'
import './PrintPage.css'

const ZOOM_STEPS = [0.4, 0.55, 0.7, 0.85, 1]
const TABLOIDE_PX = { w: 1056, h: 1632 } // 11in × 17in @ 96dpi
const CARTA_PX = { w: 816, h: 1056 }     // 8.5in × 11in @ 96dpi

function PrintPage({
  horariosNormal = [],
  horariosMixto = [],
  planInicial = 'normal',
  bloqueMixtoInicial = 1,
  systemConfig,
  onVolver,
}) {
  const [modoDoc, setModoDoc] = useState('tabloides') // 'tabloides' | 'grupo' | 'docente' | 'qr'
  const [planPrint, setPlanPrint] = useState(planInicial)
  const [bloqueMixtoPrint, setBloqueMixtoPrint] = useState(bloqueMixtoInicial === 2 ? 2 : 1)
  const [tamanoPapel, setTamanoPapel] = useState('tabloide') // 'tabloide' | 'carta'
  const [cicloTexto, setCicloTexto] = useState(() => systemConfig?.ciclo || 'Ciclo 2027A')
  const [zoomIdx, setZoomIdx] = useState(1) // 55% por defecto
  const [generandoPdf, setGenerandoPdf] = useState(false)

  // Selección Tabloides (individual o lote)
  const [busquedaSalon, setBusquedaSalon] = useState('')
  const [salonesSeleccionados, setSalonesSeleccionados] = useState([])

  // Selección Grupo / Docente
  const [grupoSeleccionado, setGrupoSeleccionado] = useState('')
  const [docenteSeleccionado, setDocenteSeleccionado] = useState('')

  // Laboratorios desde Firestore para Etiquetas QR
  const [labsQr, setLabsQr] = useState([])
  const [labQrId, setLabQrId] = useState('')

  const printAreaRef = useRef(null)

  const esTabloideActivo = modoDoc === 'tabloides' && tamanoPapel === 'tabloide'

  // Inyectar regla @page exacta según el papel activo para que Chrome/Edge ajuste la hoja automáticamente
  useEffect(() => {
    const styleId = 'utj-dynamic-print-page'
    let styleEl = document.getElementById(styleId)
    if (!styleEl) {
      styleEl = document.createElement('style')
      styleEl.id = styleId
      document.head.appendChild(styleEl)
    }
    styleEl.textContent = esTabloideActivo
      ? '@page { size: 11in 17in portrait; margin: 0; }'
      : '@page { size: 8.5in 11in portrait; margin: 0; }'

    return () => {
      const existing = document.getElementById(styleId)
      if (existing) existing.remove()
    }
  }, [esTabloideActivo])

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'soporte_laboratorios')),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.codigo || a.nombre || '').localeCompare(b.codigo || b.nombre || ''))
        setLabsQr(list)
      },
      () => {}
    )
    return unsub
  }, [])

  const horariosMixtoBloque = useMemo(
    () => horariosMixto.filter((h) => (Number(h.bloqueMixto) || 1) === bloqueMixtoPrint),
    [horariosMixto, bloqueMixtoPrint]
  )
  const horariosActivos = planPrint === 'mixta' ? horariosMixtoBloque : horariosNormal
  const planLabel = planPrint === 'mixta' ? `Modalidad Mixta · Bloque ${bloqueMixtoPrint}` : 'Plan Normal'

  const salonesDisponibles = useMemo(
    () => [...new Set(horariosActivos.map((h) => h.salon).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [horariosActivos]
  )

  const salonesFiltrados = useMemo(() => {
    const q = busquedaSalon.trim().toLowerCase()
    if (!q) return salonesDisponibles
    return salonesDisponibles.filter((s) => s.toLowerCase().includes(q))
  }, [salonesDisponibles, busquedaSalon])

  const gruposDisponibles = useMemo(() => {
    const set = new Set()
    horariosActivos.forEach((h) => {
      if (h.carrera && h.grupo) set.add(`${h.carrera} ${h.grupo}`)
    })
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [horariosActivos])

  const docentesDisponibles = useMemo(
    () => [...new Set(horariosActivos.map((h) => h.profesor).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [horariosActivos]
  )

  const clasesGrupo = useMemo(() => {
    if (!grupoSeleccionado) return []
    return horariosActivos.filter((h) => `${h.carrera} ${h.grupo}` === grupoSeleccionado)
  }, [horariosActivos, grupoSeleccionado])

  const clasesDocente = useMemo(() => {
    if (!docenteSeleccionado) return []
    return horariosActivos.filter((h) => h.profesor === docenteSeleccionado)
  }, [horariosActivos, docenteSeleccionado])

  const labQrSeleccionado = useMemo(
    () => labsQr.find((l) => l.id === labQrId) || null,
    [labsQr, labQrId]
  )

  const toggleSalon = (salon) => {
    setSalonesSeleccionados((prev) =>
      prev.includes(salon) ? prev.filter((s) => s !== salon) : [...prev, salon]
    )
  }

  const seleccionarLote = (tipo) => {
    if (tipo === 'limpiar') {
      setSalonesSeleccionados([])
      return
    }
    if (tipo === 'labs') {
      setSalonesSeleccionados(salonesDisponibles.filter((s) => esSalonLaboratorio(s)))
      return
    }
    if (tipo === 'todos') {
      setSalonesSeleccionados([...salonesDisponibles])
      return
    }
    setSalonesSeleccionados(salonesDisponibles.filter((s) => getPiso(s) === tipo))
  }

  const hayContenido =
    (modoDoc === 'tabloides' && salonesSeleccionados.length > 0) ||
    (modoDoc === 'grupo' && Boolean(grupoSeleccionado)) ||
    (modoDoc === 'docente' && Boolean(docenteSeleccionado)) ||
    (modoDoc === 'qr' && Boolean(labQrSeleccionado))

  const handleDescargarExcel = () => {
    if (!hayContenido) return
    if (modoDoc === 'tabloides') {
      exportarTabloidesExcel({
        salones: salonesSeleccionados,
        horarios: horariosActivos,
        ciclo: cicloTexto,
        planLabel,
      })
      notificarApp(
        'Excel descargado',
        `Machote generado con ${salonesSeleccionados.length} hoja(s) lista(s) para editar o imprimir.`,
        'success'
      )
      return
    }
    if (modoDoc === 'grupo') {
      exportarHorarioEntidadExcel({
        tipo: 'grupo',
        etiqueta: grupoSeleccionado,
        clases: clasesGrupo,
        ciclo: cicloTexto,
        planLabel,
      })
      notificarApp('Excel descargado', `Horario de ${grupoSeleccionado} exportado al machote.`, 'success')
      return
    }
    if (modoDoc === 'docente') {
      exportarHorarioEntidadExcel({
        tipo: 'docente',
        etiqueta: docenteSeleccionado,
        clases: clasesDocente,
        ciclo: cicloTexto,
        planLabel,
      })
      notificarApp('Excel descargado', `Horario de ${docenteSeleccionado} exportado al machote.`, 'success')
      return
    }
    if (modoDoc === 'qr' && labQrSeleccionado) {
      exportarInventarioQrLabExcel(labQrSeleccionado)
      notificarApp('Excel descargado', `Inventario QR de ${labQrSeleccionado.nombre} exportado.`, 'success')
    }
  }

  const handleDescargarPdf = async () => {
    if (!hayContenido || !printAreaRef.current) return
    setGenerandoPdf(true)
    notificarApp('Generando PDF', 'Renderizando cada hoja a escala real...', 'info')
    try {
      const sufijoTamano = modoDoc === 'tabloides' ? `-${tamanoPapel}` : ''
      const nombreArchivo =
        modoDoc === 'tabloides'
          ? `horario${sufijoTamano}-${salonesSeleccionados.length === 1 ? salonesSeleccionados[0] : `lote-${salonesSeleccionados.length}`}.pdf`
          : modoDoc === 'grupo'
            ? `horario-grupo-${grupoSeleccionado}.pdf`
            : modoDoc === 'docente'
              ? `horario-docente-${docenteSeleccionado}.pdf`
              : `etiquetas-qr-${labQrSeleccionado?.codigo || 'lab'}.pdf`

      await exportarHojasPdf({
        containerEl: printAreaRef.current,
        esTabloide: esTabloideActivo,
        filename: nombreArchivo,
      })

      notificarApp('PDF descargado', `Se guardó ${nombreArchivo}`, 'success')
    } catch (err) {
      console.error('[PrintPage] Error PDF:', err)
      notificarApp('Error al generar PDF', 'Puedes usar el botón Imprimir y elegir "Guardar como PDF".', 'error')
    } finally {
      setGenerandoPdf(false)
    }
  }

  const zoomActual = ZOOM_STEPS[zoomIdx] || 0.55
  const tabloideBox = tamanoPapel === 'carta' ? CARTA_PX : TABLOIDE_PX

  return (
    <div className="print-page">
      {/* ── PANEL DE CONTROL LATERAL ── */}
      <aside className="print-page__actions no-print">
        <button type="button" className="print-page__volver" onClick={onVolver}>
          <ArrowLeft size={16} />
          Volver al dashboard
        </button>

        <div className="print-page__panel">
          <div className="print-page__panel-header">
            <div className="print-page__panel-icon">
              <Printer size={20} />
            </div>
            <div>
              <h2>Centro de Impresión</h2>
              <span>Tabloides, PDF, Excel y QR</span>
            </div>
          </div>

          {/* Selector de tipo de documento */}
          <div className="print-mode-grid" role="tablist">
            {[
              { id: 'tabloides', label: 'Salones / Labs', icon: Building2 },
              { id: 'grupo', label: 'Por Grupo', icon: Users },
              { id: 'docente', label: 'Por Docente', icon: GraduationCap },
              { id: 'qr', label: 'Etiquetas QR', icon: QrCode },
            ].map((m) => {
              const Icon = m.icon
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={modoDoc === m.id}
                  className={`print-mode-btn ${modoDoc === m.id ? 'print-mode-btn--active' : ''}`}
                  onClick={() => {
                    setModoDoc(m.id)
                    setZoomIdx(m.id === 'tabloides' && tamanoPapel === 'tabloide' ? 1 : 2)
                  }}
                >
                  <Icon size={15} />
                  <span>{m.label}</span>
                </button>
              )
            })}
          </div>

          {/* Plan + Ciclo */}
          {modoDoc !== 'qr' && (
            <div className="print-field-group">
              <label className="print-page__label">Plan de estudio</label>
              <div className="print-segmented">
                <button
                  type="button"
                  className={planPrint === 'normal' ? 'active' : ''}
                  onClick={() => setPlanPrint('normal')}
                >
                  Plan Normal
                </button>
                <button
                  type="button"
                  className={planPrint === 'mixta' ? 'active' : ''}
                  onClick={() => setPlanPrint('mixta')}
                >
                  Modalidad Mixta
                </button>
              </div>
              {planPrint === 'mixta' && (
                <div className="print-segmented" style={{ marginTop: '6px' }}>
                  <button
                    type="button"
                    className={bloqueMixtoPrint === 1 ? 'active' : ''}
                    onClick={() => setBloqueMixtoPrint(1)}
                  >
                    Bloque 1
                  </button>
                  <button
                    type="button"
                    className={bloqueMixtoPrint === 2 ? 'active' : ''}
                    onClick={() => setBloqueMixtoPrint(2)}
                  >
                    Bloque 2
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="print-field-group">
            <label className="print-page__label" htmlFor="print-ciclo">Texto del ciclo</label>
            <input
              id="print-ciclo"
              type="text"
              className="print-page__input"
              value={cicloTexto}
              onChange={(e) => setCicloTexto(e.target.value)}
              placeholder="Ej. Mayo - Agosto 2026"
            />
          </div>

          {/* Controles específicos según el tipo de documento */}
          {modoDoc === 'tabloides' && (
            <>
              <div className="print-field-group">
                <label className="print-page__label">Tamaño de papel</label>
                <div className="print-segmented">
                  <button
                    type="button"
                    className={tamanoPapel === 'tabloide' ? 'active' : ''}
                    onClick={() => {
                      setTamanoPapel('tabloide')
                      setZoomIdx(1)
                    }}
                  >
                    Tabloide (11×17&quot;)
                  </button>
                  <button
                    type="button"
                    className={tamanoPapel === 'carta' ? 'active' : ''}
                    onClick={() => {
                      setTamanoPapel('carta')
                      setZoomIdx(2)
                    }}
                  >
                    Carta (8.5×11&quot;)
                  </button>
                </div>
              </div>

              <div className="print-field-group">
                <div className="print-label-row">
                  <label className="print-page__label">Espacios ({salonesSeleccionados.length})</label>
                  {salonesSeleccionados.length > 0 && (
                    <button
                      type="button"
                      className="print-link-btn"
                      onClick={() => seleccionarLote('limpiar')}
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                <div className="print-batch-pills">
                  <button type="button" onClick={() => seleccionarLote('labs')}>Todos los Labs</button>
                  <button type="button" onClick={() => seleccionarLote('Piso 5')}>Piso 5</button>
                  <button type="button" onClick={() => seleccionarLote('Mezzanine')}>Piso M</button>
                  <button type="button" onClick={() => seleccionarLote('Piso 1')}>Piso 1</button>
                  <button type="button" onClick={() => seleccionarLote('Planta Baja')}>PB</button>
                </div>

                <div className="print-search-wrap">
                  <Search size={14} className="print-search-icon" />
                  <input
                    type="text"
                    className="print-page__input"
                    style={{ paddingLeft: '2rem' }}
                    placeholder="Buscar salón o lab..."
                    value={busquedaSalon}
                    onChange={(e) => setBusquedaSalon(e.target.value)}
                  />
                </div>

                <div className="print-checklist">
                  {salonesFiltrados.map((s) => {
                    const checked = salonesSeleccionados.includes(s)
                    return (
                      <button
                        key={s}
                        type="button"
                        className={`print-check-item ${checked ? 'print-check-item--on' : ''}`}
                        onClick={() => toggleSalon(s)}
                      >
                        {checked ? <CheckSquare size={15} /> : <Square size={15} />}
                        <span>{s}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}

          {modoDoc === 'grupo' && (
            <div className="print-field-group">
              <label className="print-page__label">Carrera y Grupo</label>
              <select
                className="print-page__select"
                value={grupoSeleccionado}
                onChange={(e) => setGrupoSeleccionado(e.target.value)}
              >
                <option value="">-- Elige un grupo --</option>
                {gruposDisponibles.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
          )}

          {modoDoc === 'docente' && (
            <div className="print-field-group">
              <label className="print-page__label">Docente</label>
              <select
                className="print-page__select"
                value={docenteSeleccionado}
                onChange={(e) => setDocenteSeleccionado(e.target.value)}
              >
                <option value="">-- Elige un docente --</option>
                {docentesDisponibles.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          )}

          {modoDoc === 'qr' && (
            <div className="print-field-group">
              <label className="print-page__label">Laboratorio registrado ({labsQr.length})</label>
              <select
                className="print-page__select"
                value={labQrId}
                onChange={(e) => setLabQrId(e.target.value)}
              >
                <option value="">-- Elige un laboratorio --</option>
                {labsQr.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.nombre} ({lab.pcs?.length || 0} PCs)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Botones de acción: Imprimir / PDF / Excel */}
          <div className="print-action-stack">
            <button
              type="button"
              className="print-page__btn print-page__btn--primary"
              disabled={!hayContenido}
              onClick={() => window.print()}
            >
              <Printer size={16} />
              {modoDoc === 'tabloides' && salonesSeleccionados.length > 1
                ? `Imprimir lote (${salonesSeleccionados.length} hojas)`
                : 'Imprimir'}
            </button>

            <div className="print-action-row">
              <button
                type="button"
                className="print-page__btn print-page__btn--pdf"
                disabled={!hayContenido || generandoPdf}
                onClick={handleDescargarPdf}
              >
                <FileDown size={15} />
                {generandoPdf ? 'Generando...' : 'PDF'}
              </button>

              <button
                type="button"
                className="print-page__btn print-page__btn--excel"
                disabled={!hayContenido}
                onClick={handleDescargarExcel}
                title="Descarga el machote editable en Excel (.xlsx)"
              >
                <FileSpreadsheet size={15} />
                Excel (.xlsx)
              </button>
            </div>
          </div>

          <div className="print-page__tip">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
              <Info size={14} /> Tip de impresión:
            </span>
            <ul>
              <li>Papel activo: <strong>{esTabloideActivo ? 'Tabloide 11×17"' : 'Carta 8.5×11"'}</strong> con márgenes en <strong>Ninguno</strong>.</li>
              <li>Activa <strong>&quot;Gráficos de fondo&quot;</strong> para conservar encabezados grises y marcas de agua.</li>
              <li>Usa <strong>PDF</strong> para descarga directa hoja por hoja o <strong>Excel (.xlsx)</strong> para editar el machote.</li>
            </ul>
          </div>
        </div>
      </aside>

      {/* ── ÁREA DE VISTA PREVIA ── */}
      <section className="print-page__preview">
        <div className="print-page__preview-bar no-print">
          <div className="print-page__preview-label">
            {modoDoc === 'tabloides'
              ? salonesSeleccionados.length > 0
                ? `Vista previa · ${salonesSeleccionados.length} espacio${salonesSeleccionados.length !== 1 ? 's' : ''} (${tamanoPapel === 'carta' ? 'Carta 8.5×11"' : 'Tabloide 11×17"'})`
                : 'Vista previa de Tabloides'
              : modoDoc === 'grupo'
                ? grupoSeleccionado ? `Horario Grupo · ${grupoSeleccionado} (Carta 8.5×11")` : 'Vista previa por Grupo'
                : modoDoc === 'docente'
                  ? docenteSeleccionado ? `Horario Docente · ${docenteSeleccionado} (Carta 8.5×11")` : 'Vista previa por Docente'
                  : labQrSeleccionado ? `Etiquetas QR · ${labQrSeleccionado.nombre} (Carta 8.5×11")` : 'Vista previa de Etiquetas QR'}
          </div>

          {hayContenido && (
            <div className="print-zoom-controls">
              <button
                type="button"
                disabled={zoomIdx <= 0}
                onClick={() => setZoomIdx((i) => Math.max(0, i - 1))}
                title="Alejar"
              >
                <ZoomOut size={15} />
              </button>
              <span>{Math.round(zoomActual * 100)}%</span>
              <button
                type="button"
                disabled={zoomIdx >= ZOOM_STEPS.length - 1}
                onClick={() => setZoomIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
                title="Acercar"
              >
                <ZoomIn size={15} />
              </button>
            </div>
          )}
        </div>

        {!hayContenido ? (
          <div className="print-page__empty no-print">
            <div className="print-page__empty-icon">
              {modoDoc === 'qr' ? <QrCode size={32} /> : <Printer size={32} />}
            </div>
            <h3>Selecciona qué deseas imprimir o exportar</h3>
            <p>
              {modoDoc === 'tabloides'
                ? 'Marca uno o varios salones/laboratorios (o usa "Todos los Labs") para ver la vista previa en Tabloide o Carta, imprimir en lote o exportar a PDF / Excel.'
                : modoDoc === 'qr'
                  ? 'Elige un laboratorio registrado (M02, M05, 506, M12...) para generar la planilla paginada de etiquetas QR lista para recortar.'
                  : 'Elige una opción del panel izquierdo para generar la hoja Carta lista para imprimir, PDF o machote en Excel.'}
            </p>
          </div>
        ) : (
          <div className="print-page__sheets" ref={printAreaRef}>
            {modoDoc === 'tabloides' &&
              salonesSeleccionados.map((salon) => (
                <div
                  key={salon}
                  className="print-page__sheet-wrap"
                  style={{
                    '--preview-scale': zoomActual,
                    width: `${Math.round(tabloideBox.w * zoomActual)}px`,
                    height: `${Math.round(tabloideBox.h * zoomActual)}px`,
                  }}
                >
                  <TabloideView
                    salon={salon}
                    horarios={horariosActivos}
                    ciclo={cicloTexto}
                    tamano={tamanoPapel}
                  />
                </div>
              ))}

            {modoDoc === 'grupo' && (
              <EntidadScheduleSheet
                tipo="grupo"
                etiqueta={grupoSeleccionado}
                clases={clasesGrupo}
                ciclo={cicloTexto}
                planLabel={planLabel}
                zoom={zoomActual}
              />
            )}

            {modoDoc === 'docente' && (
              <EntidadScheduleSheet
                tipo="docente"
                etiqueta={docenteSeleccionado}
                clases={clasesDocente}
                ciclo={cicloTexto}
                planLabel={planLabel}
                zoom={zoomActual}
              />
            )}

            {modoDoc === 'qr' && (
              <QrStickersSheet lab={labQrSeleccionado} ciclo={cicloTexto} zoom={zoomActual} />
            )}
          </div>
        )}
      </section>
    </div>
  )
}

export default PrintPage
