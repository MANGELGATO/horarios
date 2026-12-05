const normalizeToken = (str = '') =>
  String(str)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

/**
 * Busca una PC registrada en `labs` a partir del contenido leído de un código QR
 * (soporta el formato multilínea UTJCCD generado en Laboratorios o un código QR directo como QR-503-04).
 */
export function buscarPcPorQr(rawText, labs = []) {
  const texto = String(rawText || '').trim();
  if (!texto) return null;

  const qrMatch = texto.match(/No\.?\s*QR\s*:\s*([^\r\n]+)/i);
  const equipoMatch = texto.match(/Equipo\s*:\s*([^\r\n]+)/i);
  const labMatch = texto.match(/Laboratorio\s*:\s*([^\r\n]+)/i);

  const qrCandidate = normalizeToken(qrMatch ? qrMatch[1] : texto);
  const equipoCandidate = normalizeToken(equipoMatch ? equipoMatch[1] : '');
  const labTextRaw = labMatch ? labMatch[1].trim() : '';
  const labCodeInParens = labTextRaw.match(/\(([^)]+)\)/)?.[1] || '';

  // 1. Coincidencia exacta por qrNumero o id de PC
  for (const lab of labs) {
    for (const pc of lab.pcs || []) {
      const pcQr = normalizeToken(pc.qrNumero);
      const pcId = normalizeToken(pc.id);
      if (qrCandidate && (pcQr === qrCandidate || pcId === qrCandidate)) {
        return { lab, pc, rawText: texto };
      }
    }
  }

  // 2. Coincidencia por Laboratorio + Etiqueta de equipo (ej. LAB-503 + PC-04)
  if (equipoCandidate && (labTextRaw || labCodeInParens)) {
    const labNorm = normalizeToken(labCodeInParens || labTextRaw);
    for (const lab of labs) {
      const matchLab =
        normalizeToken(lab.codigo) === labNorm ||
        normalizeToken(lab.nombre).includes(labNorm) ||
        labNorm.includes(normalizeToken(lab.codigo));
      if (!matchLab) continue;
      for (const pc of lab.pcs || []) {
        if (normalizeToken(pc.etiqueta) === equipoCandidate) {
          return { lab, pc, rawText: texto };
        }
      }
    }
  }

  // 3. Coincidencia parcial por texto plano si el usuario escribió un fragmento único del QR
  if (!texto.includes('\n') && qrCandidate.length >= 4) {
    for (const lab of labs) {
      for (const pc of lab.pcs || []) {
        const pcQr = normalizeToken(pc.qrNumero);
        if (pcQr && (pcQr.includes(qrCandidate) || qrCandidate.includes(pcQr))) {
          return { lab, pc, rawText: texto };
        }
      }
    }
  }

  return {
    lab: null,
    pc: null,
    rawText: texto,
    parsedQr: qrMatch ? qrMatch[1].trim() : (!texto.includes('\n') ? texto : ''),
    parsedEquipo: equipoMatch ? equipoMatch[1].trim() : '',
    parsedLab: labCodeInParens || labTextRaw,
  };
}
