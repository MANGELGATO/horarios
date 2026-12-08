import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

/**
 * Espera a que todas las imágenes dentro de un nodo terminen de cargar.
 */
async function esperarImagenes(root) {
  const imgs = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve()
      return new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true })
        img.addEventListener('error', resolve, { once: true })
        setTimeout(resolve, 2500)
      })
    })
  )
}

/**
 * Exporta cada hoja marcada con [data-print-sheet="true"] como una página PDF
 * exacta (11×17" Tabloide o 8.5×11" Carta) sin escalados rotos, sin cortar textos
 * y sin generar páginas en blanco extra.
 */
export async function exportarHojasPdf({
  containerEl,
  esTabloide = false,
  filename = 'documento-utj.pdf',
}) {
  if (!containerEl) throw new Error('Contenedor de impresión no disponible')

  const sheetNodes = Array.from(containerEl.querySelectorAll('[data-print-sheet="true"]'))
  if (sheetNodes.length === 0) throw new Error('No hay hojas para exportar')

  // Dimensiones físicas en pulgadas y píxeles CSS (96 DPI estándar)
  const pageInW = esTabloide ? 11 : 8.5
  const pageInH = esTabloide ? 17 : 11
  const pagePxW = Math.round(pageInW * 96) // 1056px Tabloide | 816px Carta
  const pagePxH = Math.round(pageInH * 96) // 1632px Tabloide | 1056px Carta

  // Escenario limpio fuera de pantalla sin transformaciones ni scroll del viewport
  const stage = document.createElement('div')
  stage.className = 'pdf-render-stage'
  Object.assign(stage.style, {
    position: 'fixed',
    left: '-20000px',
    top: '0px',
    width: `${pagePxW}px`,
    background: '#ffffff',
    zIndex: '-1',
    pointerEvents: 'none',
    margin: '0',
    padding: '0',
  })
  document.body.appendChild(stage)

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready
    }

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'in',
      format: [pageInW, pageInH],
      compress: true,
    })

    for (let i = 0; i < sheetNodes.length; i++) {
      const original = sheetNodes[i]
      const clone = original.cloneNode(true)

      // Garantizar tamaño real 1:1 sin transformaciones de zoom de vista previa
      clone.style.transform = 'none'
      clone.style.margin = '0'
      clone.style.boxShadow = 'none'
      clone.style.borderRadius = '0'
      clone.style.width = `${pagePxW}px`
      clone.style.minHeight = `${pagePxH}px`
      clone.style.height = 'auto'
      clone.style.overflow = 'visible'

      stage.innerHTML = ''
      stage.appendChild(clone)

      await esperarImagenes(clone)
      // Permitir un frame de layout antes de rasterizar
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

      const captureW = Math.max(pagePxW, clone.scrollWidth)
      const captureH = Math.max(pagePxH, clone.scrollHeight)

      const canvas = await html2canvas(clone, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: captureW,
        height: captureH,
        windowWidth: captureW,
        windowHeight: captureH,
        scrollX: 0,
        scrollY: 0,
        logging: false,
      })

      const imgData = canvas.toDataURL('image/jpeg', 0.96)

      if (i > 0) {
        pdf.addPage([pageInW, pageInH], 'portrait')
      }

      // Ajuste proporcional exacto dentro de la hoja (nunca recorta ni deforma)
      const scaleRatio = Math.min(pageInW / canvas.width, pageInH / canvas.height)
      const drawW = canvas.width * scaleRatio
      const drawH = canvas.height * scaleRatio
      const offsetX = (pageInW - drawW) / 2
      const offsetY = (pageInH - drawH) / 2

      pdf.addImage(imgData, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST')
    }

    const cleanName = filename
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .toLowerCase()

    pdf.save(cleanName.endsWith('.pdf') ? cleanName : `${cleanName}.pdf`)
  } finally {
    if (stage.parentNode) {
      stage.parentNode.removeChild(stage)
    }
  }
}
