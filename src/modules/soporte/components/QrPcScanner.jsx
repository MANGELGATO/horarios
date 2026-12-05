import { useEffect, useRef, useState, useCallback } from 'react';
import jsQR from 'jsqr';
import { Camera, ImagePlus, QrCode, Search, X, AlertCircle, RefreshCw } from 'lucide-react';
import { buscarPcPorQr } from '../utils/qrPcMatcher';

export default function QrPcScanner({ labs = [], onDetected, onClose }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const lastScanRef = useRef(0);
  const detectedRef = useRef(false);

  const [cameraState, setCameraState] = useState('starting'); // 'starting' | 'active' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [manualQr, setManualQr] = useState('');
  const [notFoundMsg, setNotFoundMsg] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const procesarTextoQr = useCallback(
    (rawText) => {
      const resultado = buscarPcPorQr(rawText, labs);
      if (!resultado) return;

      if (resultado.pc && resultado.lab) {
        detectedRef.current = true;
        stopCamera();
        onDetected(resultado);
      } else {
        setNotFoundMsg(
          `QR leído (${resultado.parsedQr || resultado.parsedEquipo || 'sin código'}), pero no coincide con ninguna PC registrada en Laboratorios.`
        );
      }
    },
    [labs, onDetected, stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    detectedRef.current = false;
    setErrorMsg('');
    setNotFoundMsg('');
    setCameraState('starting');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setErrorMsg('Tu navegador no permite acceso directo a la cámara. Puedes subir una foto del QR o escribir el código.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }

      video.srcObject = stream;
      await video.play();
      setCameraState('active');

      const scanLoop = (timestamp) => {
        if (detectedRef.current) return;
        const v = videoRef.current;
        const canvas = canvasRef.current;

        if (v && canvas && v.readyState === v.HAVE_ENOUGH_DATA && timestamp - lastScanRef.current > 180) {
          lastScanRef.current = timestamp;
          const w = v.videoWidth;
          const h = v.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(v, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (code && code.data) {
              procesarTextoQr(code.data);
              if (detectedRef.current) return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanLoop);
      };

      rafRef.current = requestAnimationFrame(scanLoop);
    } catch (err) {
      console.error('[QrPcScanner] Error de cámara:', err);
      setCameraState('error');
      setErrorMsg(
        'No se pudo abrir la cámara (verifica permisos en tu celular o navegador). También puedes tomar/subir una foto del QR o escribir el código.'
      );
    }
  }, [procesarTextoQr, stopCamera]);

  useEffect(() => {
    const id = setTimeout(() => {
      startCamera();
    }, 0);
    return () => {
      clearTimeout(id);
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotFoundMsg('');

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });

        if (code && code.data) {
          procesarTextoQr(code.data);
        } else {
          setNotFoundMsg('No se detectó ningún código QR legible en la imagen. Intenta acercar un poco más la cámara.');
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualQr.trim()) return;
    setNotFoundMsg('');
    procesarTextoQr(manualQr.trim());
  };

  return (
    <div className="modal-overlay" onClick={() => { stopCamera(); onClose(); }}>
      <div className="modal-content qr-scanner-modal" onClick={(e) => e.stopPropagation()}>
        <div className="lab-modal-header">
          <div>
            <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
              <QrCode size={20} style={{ color: 'var(--mc-blue)' }} />
              Escanear QR de PC
            </h3>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--sp-text-secondary)' }}>
              Apunta la cámara al código QR pegado en la computadora para llenar el reporte automáticamente.
            </p>
          </div>
          <button
            type="button"
            className="lab-modal-close"
            onClick={() => { stopCamera(); onClose(); }}
            aria-label="Cerrar escáner"
          >
            <X size={20} />
          </button>
        </div>

        {/* Visor de cámara */}
        <div className="qr-viewport">
          <video ref={videoRef} className="qr-video" playsInline muted />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {cameraState === 'active' && (
            <div className="qr-overlay-frame" aria-hidden="true">
              <div className="qr-reticle">
                <span className="qr-corner qr-corner--tl" />
                <span className="qr-corner qr-corner--tr" />
                <span className="qr-corner qr-corner--bl" />
                <span className="qr-corner qr-corner--br" />
                <span className="qr-scan-line" />
              </div>
              <span className="qr-viewport-hint">Centra el código QR dentro del recuadro</span>
            </div>
          )}

          {cameraState === 'starting' && (
            <div className="qr-state-box">
              <Camera size={28} />
              <span>Iniciando cámara...</span>
            </div>
          )}

          {cameraState === 'error' && (
            <div className="qr-state-box qr-state-box--error">
              <AlertCircle size={26} />
              <p>{errorMsg}</p>
              <button type="button" className="btn btn-outline" onClick={startCamera}>
                <RefreshCw size={14} /> Reintentar cámara
              </button>
            </div>
          )}
        </div>

        {notFoundMsg && (
          <div className="qr-feedback-error">
            <AlertCircle size={15} />
            <span>{notFoundMsg}</span>
          </div>
        )}

        {/* Alternativa: foto del QR o búsqueda manual por número QR */}
        <div className="qr-alt-section">
          <label className="btn btn-outline qr-upload-btn">
            <ImagePlus size={16} />
            Tomar / subir foto del QR
            <input
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handleImageUpload}
            />
          </label>

          <form onSubmit={handleManualSubmit} className="qr-manual-form">
            <input
              type="text"
              className="form-input"
              placeholder="O escribe el código (ej. QR-503-04)"
              value={manualQr}
              onChange={(e) => setManualQr(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              <Search size={15} /> Buscar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
