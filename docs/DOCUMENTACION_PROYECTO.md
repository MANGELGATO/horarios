# Documentación del Proyecto — Sistema Integral UTJ-CCD

> **Plataforma web progresiva (PWA) de gestión de horarios académicos, préstamos de equipo, bitácoras de laboratorios, impresión institucional y soporte técnico para la Universidad Tecnológica de Jalisco — Campus Ciudad Creativa Digital (UTJ-CCD).**

- **URL de producción:** https://horarios-ccd.web.app
- **Repositorio Git:** `https://github.com/MANGELGATO/horarios.git`
- **Proyecto Firebase:** `horarios-ccd`
- **Versión de caché PWA actual:** `firestore-cache-v5`

---

## 1. Propósito y Alcance

El **Sistema Integral UTJ-CCD** centraliza en una sola aplicación web (instalable en PC y móvil como PWA) la operación diaria académica y técnica del campus:

1. **Consulta inteligente de horarios** por día, semana, salón, carrera, grupo, docente, turno (Matutino / Vespertino) y modalidad (**Plan Normal** / **Modalidad Mixta**).
2. **Portal personalizado para docentes** con agenda de clases, exportación a calendario (`.ics`), gestión de préstamos de proyectores/equipo, solicitudes directas a soporte y buzón de quejas/sugerencias.
3. **Suite completa de Soporte Técnico y KPIs** con tablero de métricas en vivo, sincronización bidireccional entre Asignaciones y Tickets (Kanban), mapa interactivo de laboratorios con escáner QR, bitácoras automatizadas de laboratorios con exportación estadística en Excel, checklist diario de tareas recurrentes con evidencia fotográfica, eventos del mes y reportes a mantenimiento institucional.
4. **Centro de Impresión Institucional** para generar tabloides `11×17"`, hojas Carta `8.5×11"`, horarios por grupo/docente, planillas recortables de etiquetas QR y exportación directa a **Imprimir**, **PDF hoja por hoja** y **Excel (`.xlsx`) con el machote oficial UTJ**.
5. **Panel de Administración** con control granular de accesos por rol, mantenimiento de horarios y configuración global del sistema.

---

## 2. Arquitectura y Stack Tecnológico

| Capa | Tecnología | Versión | Uso principal |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | React + React Router | `19.2.5` / `7.18.0` | SPA modular con carga diferida (`React.lazy`) para Soporte e Impresión |
| **Build & Dev** | Vite + `vite-plugin-pwa` | `8.0.10` / `1.3.0` | Compilación rápida, code-splitting y Service Worker (`injectManifest`) |
| **Backend / BaaS** | Firebase (Auth, Firestore, Hosting) | `12.12.1` | Autenticación Google institucional, sincronización en tiempo real y persistencia offline |
| **Visualización** | Recharts + Lucide React | `3.11.3` / `1.87.0` | Gráficas de KPIs/estadísticas e iconografía limpia (cero emojis en UI) |
| **Exportación PDF** | `jsPDF` + `html2canvas` | vía `html2pdf.js 0.14.0` | Exportación hoja por hoja a escala real (`11×17"` y `8.5×11"`) |
| **Exportación Excel** | SheetJS (`xlsx`) | `0.18.5` | Machote oficial de horarios, estadísticas de bitácoras y cumplimiento de rutinas |
| **Códigos QR** | `qrcode` + `jsqr` | `1.5.4` / `1.4.0` | Generación de etiquetas QR recortables y escaneo por cámara/foto en fallas |
| **Estilos** | CSS Variables (ModernCSS) | Nativo | Modo claro y modo oscuro con elevación controlada y diseño responsivo |

### Diagrama de Arquitectura General

```mermaid
flowchart LR
  U["Usuarios UTJ-CCD\n(PC / Móvil PWA)"] --> AUTH["Firebase Auth\n(Google Institucional)"]
  U --> APP["React 19 + Vite 8\n(PWA + Service Worker)"]
  APP --> FS["Cloud Firestore\n(Tiempo real + Offline IndexedDB)"]
  APP --> PDF["Motor PDF\n(html2canvas + jsPDF)"]
  APP --> XLSX["Motor Excel\n(SheetJS .xlsx)"]
  APP --> QR["Motor QR\n(qrcode + jsQR)"]
  AUTH --> RULES["firestore.rules\n(Control por Rol)"]
  FS --> RULES
```

---

## 3. Autenticación, Roles y Control de Accesos

El acceso está restringido a cuentas institucionales mediante **Google Sign-In** y una lista blanca administrable (`correos_autorizados`):

- **Dominio `@soy.utj.edu.mx`:** asigna automáticamente rol `estudiante`.
- **Dominio `@utj.edu.mx`:** detecta y vincula automáticamente el perfil del docente (`docente`) mediante cruce con el padrón de profesores.
- **Lista blanca (`correos_autorizados`):** permite autorizar cuentas externas o asignar roles específicos (`administrativo`, `servicio`, `soporte`, `admin`, `superadmin`).

### Matriz de Permisos por Rol

| Módulo / Ruta | Estudiante | Docente | Administrativo | Servicio Social | Soporte | Admin / Superadmin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Horarios (`/tabla`, `/salones`) | Sí | Sí | Sí | Sí | Sí | Sí |
| Mis Clases (`/mis-clases`) | — | Sí | — | — | — | — |
| Mis Préstamos (`/mis-prestamos`) | — | Sí | — | — | — | — |
| Pedir Equipo / Solicitudes / Quejas | — | Sí | Sí | — | Sí | Sí |
| Ocupación en Vivo (`/ocupacion`) | — | — | — | Sí | Sí | Sí |
| Préstamos Proyectores (`/prestamos`) | — | — | — | Sí | Sí | Sí |
| Conflictos (`/conflictos`) | — | — | — | Sí | Sí | Sí |
| Centro de Impresión (`/print`) | — | — | — | Sí | Sí | Sí |
| Soporte KPIs (`/soporte/*`) | — | — | — | Sí | Sí | Sí |
| Panel Admin (`/admin/*`) | — | — | — | — | — | Sí |

---

## 4. Estructura de Módulos y Funcionalidades

### 4.1 Consulta de Horarios y Operación Académica
- **Horario Diario y Semanal (`DailySchedule`, `WeeklyTable`):** filtros encadenados por carrera, turno, grupo, día y búsqueda libre; resaltado de clases en curso, próximas y por concluir (`CurrentClassPanel`).
- **Selector de Modalidad (`ModalidadSwitch`):** alternancia instantánea entre **Plan Normal** y **Modalidad Mixta** con distintivo visual de sesiones virtuales.
- **Ocupación en Tiempo Real (`OcupacionView`):** mapa de salones ocupados y libres en el bloque horario actual.
- **Detector de Conflictos (`ConflictosView`):** identifica empalmes de salón, profesor o grupo y permite levantar un ticket de soporte con un clic.

### 4.2 Portal Docente
- **Mis Clases (`MisClases`):** vista semanal y por día con fusión de bloques consecutivos, distintivo de tutoría, paleta por carrera y descarga de calendario `.ics`.
- **Mis Préstamos (`MisPrestamos`, `PrestamoModal`):** historial y seguimiento de solicitudes de proyectores/equipo; al editar un préstamo se restablece el estado a `pendiente` para revalidación de soporte.
- **Vínculo Directo a Soporte (`DocenteSoporteModals`):** botones dedicados junto a *Pedir Equipo* para enviar **Solicitudes a Soporte** (crea ticket directo en `soporte_tickets`) y **Quejas y Sugerencias** (registra en `soporte_quejas`).

### 4.3 Módulo de Soporte Técnico y KPIs (`/soporte/*`)
Configurado al **90% de ancho de pantalla** para operar tablas y tableros sin desplazamiento lateral incómodo:

1. **Dashboard KPIs (`/soporte`):** pulso operativo en vivo (tickets abiertos, PCs con incidencia, salones ocupados, préstamos activos), avance de rutinas diarias, contador de eventos del mes, gráficas por categoría y por técnico (Recharts) y descarga de reporte PDF.
2. **Eventos del Mes (`/soporte/eventos`):** agenda mensual de eventos institucionales (conferencias, exámenes, mantenimiento especial) con ubicación, horario, responsable y estado.
3. **Asignaciones (`/soporte/asignaciones`) ↔ Fallas / Tickets Kanban (`/soporte/fallas`):**
   - **Sincronización bidireccional:** crear, actualizar estatus, reasignar o eliminar una asignación refleja automáticamente su ticket espejo en el tablero Kanban y viceversa.
   - **Auto-asignación equitativa:** el equipo de soporte opera con habilidad `General`, repartiendo tickets nuevos de manera balanceada según carga activa.
   - **Escáner QR de PCs (`QrPcScanner`):** permite escanear el código QR físico de un equipo (cámara en vivo, foto o captura manual), identificar laboratorio y estación, elegir fallas rápidas y marcar automáticamente la PC como `"Con falla"` en el inventario.
4. **Tareas Recurrentes (`/soporte/recurrentes`):**
   - Checklist diario organizado por turno (**Apertura**, **Mediodía**, **Cierre**, **Todo el día**) para rutinas como encender/apagar impresoras, abrir/cerrar ventanas de archivo y recorridos de laboratorios.
   - **Evidencia fotográfica:** captura directa desde cámara móvil o subida desde PC con compresión automática JPEG (~70–130 KB), visor ampliado (lightbox) y descarga.
   - Matriz de cumplimiento de últimos 7 días, catálogo editable con días de repetición y exportación a Excel.
5. **Laboratorios e Inventario de PCs (`/soporte/laboratorios`):** mapa visual por filas/columnas de cada laboratorio con especificaciones reales (modelo, procesador, RAM, SSD, SO, número de serie/QR) y estado individual de cada estación (M02, M05, 506, M12, etc.).
6. **Bitácoras de Laboratorios (`/soporte/bitacoras`):**
   - Exclusivo para los **11 laboratorios oficiales** (`106, 109, 503, 506, M02, M05, M11, M12, M13, M14, PB07`).
   - **Captura asistida tipo Excel:** precarga automática desde los horarios del día donde solo se valida si se impartió la clase, total de usuarios y observaciones.
   - **Estadísticas y Exportación `.xlsx`:** genera automáticamente el libro de estadísticas de bitácoras con desglose por laboratorio, carrera, turno y mes.
7. **Mantenimiento Institucional (`/soporte/mantenimiento`):** seguimiento de reportes escalados a mantenimiento externo/planta física.
8. **Quejas y Sugerencias (`/soporte/quejas`):** bandeja unificada de retroalimentación recibida desde docentes y personal.

### 4.4 Centro de Impresión Institucional (`/print`)
Cargado bajo demanda (`React.lazy`) para mantener ligero el bundle inicial:
- **4 modos de documento:** `Salones / Labs` (individual o lote por piso / Todos los Labs), `Por Grupo`, `Por Docente` y `Etiquetas QR` (planillas paginadas de 21 etiquetas recortables por hoja Carta conectadas al inventario en vivo).
- **Tamaños nativos sin recortes:** distribución real 100% para **Tabloide (`11×17"`)** y **Carta (`8.5×11"`)** con regla `@page` inyectada dinámicamente.
- **3 salidas funcionales:**
  - **Imprimir:** multipágina limpio sin encimados.
  - **Descargar PDF:** motor hoja por hoja (`printPdfExport.js`) con renderizado 1:1 en escenario aislado (`html2canvas` + `jsPDF`).
  - **Descargar Excel (`.xlsx`):** genera el machote oficial UTJ con una pestaña por cada espacio seleccionado, celdas combinadas, bloques Matutino/Vespertino y fila `RECESO`.

### 4.5 Panel de Administración (`/admin/*`)
- **Accesos y Roles (`/admin/accesos`):** gestión visual mediante 5 tarjetas independientes (`Administrativos UTJ`, `Soporte Técnico`, `Servicio Social`, `Docentes`, `Estudiantes`) con vistas detalladas por rol.
- **Gestión de Horarios y Configuración Global:** edición de ciclo escolar (`systemConfig.ciclo`), padrón de técnicos de soporte y reglas de auto-asignación.

---

## 5. Modelo de Datos en Cloud Firestore

| Colección | Propósito | Acceso (`firestore.rules`) |
| :--- | :--- | :--- |
| `usuarios` | Perfiles, rol asignado y preferencias | Propietario o `admin`/`superadmin` |
| `correos_autorizados` | Whitelist de accesos especiales y roles | Lectura autenticados; escritura `admin`/`superadmin` |
| `config` | Configuración global (`systemConfig`) | Lectura autenticados; escritura `admin`/`superadmin` |
| `horarios` / catálogos | Horarios, salones, materias, profesores, grupos | Lectura autenticados; escritura `admin`/`superadmin` |
| `proyectores` | Catálogo de proyectores y equipo | Lectura autenticados; escritura `admin`/`superadmin` |
| `prestamos_proyectores` | Préstamos activos, pendientes e historial | Creación propia; gestión soporte/admin |
| `solicitudes_equipo` / `bitacora_lab` | Solicitudes y bitácoras legadas docentes | Creación docente/admin; borrado dueño/admin |
| `soporte_tareas` | Asignaciones de tareas de soporte | Soporte / Servicio / Admin |
| `soporte_tickets` | Pizarra Kanban de fallas y solicitudes | Creación docente/admin/soporte; gestión soporte/admin |
| `soporte_laboratorios` | Inventario físico y estado de PCs con QR | Soporte / Servicio / Admin |
| `soporte_bitacoras` | Captura diaria y estadística de 11 labs | Soporte / Servicio / Admin |
| `soporte_recurrentes` | Catálogo de rutinas diarias recurrentes | Soporte / Servicio / Admin |
| `soporte_recurrentes_checks` | Checks diarios con responsable, hora y foto | Soporte / Servicio / Admin |
| `soporte_eventos` | Agenda mensual de eventos del campus | Soporte / Servicio / Admin |
| `soporte_mantenimiento` | Reportes a mantenimiento institucional | Soporte / Servicio / Admin |
| `soporte_quejas` | Buzón de quejas y sugerencias | Creación docente/admin/soporte; gestión soporte/admin |

---

## 6. PWA, Notificaciones y Experiencia de Usuario

- **Service Worker personalizado (`src/sw.js`):** estrategia `injectManifest` de Workbox con `cleanupOutdatedCaches()`, `skipWaiting()`, `clients.claim()` y rotación de caché versionada (`firestore-cache-v5`).
- **Actualización automática sin caché atorada (`firebase.json` + `src/main.jsx`):** cabeceras `no-cache, no-store, must-revalidate` en `index.html`, `sw.js`, `registerSW.js` y `manifest.webmanifest`, más recarga automática al detectar un nuevo Service Worker.
- **Notificaciones ModernCSS (`NotificationCenter` + `notifications.js`):** avisos unificados en pantalla y notificaciones nativas de escritorio/móvil PWA con navegación directa al módulo correspondiente.
- **Diálogos propios (`AppDialog` + `dialog.js`):** reemplaza el 100% de `alert`, `confirm` y `prompt` nativos del navegador por modales accesibles acordes al tema claro y oscuro.

---

## 7. Estructura de Carpetas Principal

```text
horarios/
├── docs/                           # Documentación y guías del proyecto
├── public/                         # Assets estáticos (logos oficiales tabloide, iconos PWA)
├── scripts/                        # Scripts utilitarios de carga/seed (excluyendo credenciales)
├── src/
│   ├── App.jsx / App.css           # Enrutador principal, guardias de rol y tema claro/oscuro
│   ├── firebase.js                 # Inicialización Firebase Auth + Firestore offline
│   ├── sw.js                       # Service Worker PWA y gestión de notificaciones
│   ├── services/                   # configService y servicios compartidos
│   ├── utils/                      # dialog.js, notifications.js, calendar.js, conflictos.js
│   ├── components/
│   │   ├── AdminPanelComponent/    # Panel admin y gestión de accesos por rol
│   │   ├── AppDialogComponent/     # Modales globales de confirmación/alerta/prompt
│   │   ├── DocenteSoporteModals/   # Solicitudes y quejas directas desde vista docente
│   │   ├── MisClasesComponent/     # Agenda docente + .ics
│   │   ├── MisPrestamosComponent/  # Préstamos de equipo para docentes
│   │   ├── NotificationCenterComponent/
│   │   ├── PrintPageComponent/     # Centro de Impresión, PDF hoja por hoja y Excel machote
│   │   ├── TabloideViewComponent/  # Plantilla oficial Tabloide 11×17" y Carta 8.5×11"
│   │   └── ...                     # Horarios diarios/semanales, ocupación, conflictos, navbar
│   └── modules/soporte/
│       ├── SoporteModule.jsx       # Rutas internas de Soporte KPIs
│       ├── SoporteContext.jsx      # Estado en tiempo real, fallback local y CRUD sincronizado
│       ├── components/             # SoporteLayout, QrPcScanner, Toast
│       ├── pages/                  # Dashboard, Eventos, Asignaciones, TareasRecurrentes,
│       │                           # Tickets, Laboratorios, Bitacoras, Mantenimiento, Quejas
│       ├── services/               # soporteFirestore.js
│       ├── styles/                 # soporte.css (tema claro y oscuro)
│       └── utils/                  # bitacorasExcel.js, qrPcMatcher.js, horariosSync.js
├── firebase.json                   # Hosting SPA rewrites y cabeceras no-cache
├── firestore.rules                 # Reglas de seguridad por rol
└── vite.config.js                  # Configuración Vite + VitePWA
```

---

## 8. Operación, Desarrollo y Despliegue

### Comandos principales
```powershell
# Instalar dependencias
npm install

# Ejecutar entorno de desarrollo local
npm run dev

# Verificar lint
npm run lint

# Compilar versión de producción + Service Worker PWA
npm run build
```

### Despliegue a Producción (Firebase)
1. Incrementar versión de caché en `src/sw.js` (ej. `firestore-cache-v5` → `firestore-cache-v6`) para purgar clientes PWA antiguos.
2. Compilar con `npm run build`.
3. Desplegar Hosting y reglas de Firestore:
   ```powershell
   npx firebase deploy --only hosting,firestore:rules
   ```
4. Confirmar que **nunca** se incluyan llaves privadas (`*firebase-adminsdk*.json`) ni `.firebase/*.cache` antes de hacer `git commit` y `git push origin main`.
