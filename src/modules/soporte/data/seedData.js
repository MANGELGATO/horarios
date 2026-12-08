export const SOPORTE_GENERAL_SKILL = 'General';

export const SOPORTE_CATEGORY_ASSIGNEES = {
  modo: 'equitativo',
  habilidad: SOPORTE_GENERAL_SKILL,
};

export const SOPORTE_TEAM = [
  'Max Murillo',
  'Miguel Garcia',
  'Carlos Dominguez',
  'Ulises',
  'Mario Navarro',
];

/**
 * Todos los integrantes tienen habilidad General (multidisciplinaria).
 * Asigna equitativamente al integrante con menor carga de tickets activos.
 */
export function obtenerSiguienteTecnicoEquitativo(equipo = SOPORTE_TEAM, tickets = [], cargaExtra = {}) {
  const lista = Array.isArray(equipo) && equipo.length > 0 ? equipo : SOPORTE_TEAM;
  const conteo = {};
  lista.forEach((nombre) => {
    conteo[nombre] = Number(cargaExtra[nombre] || 0);
  });

  (tickets || []).forEach((t) => {
    if (t.status !== 'DONE' && t.assignee && Object.prototype.hasOwnProperty.call(conteo, t.assignee)) {
      conteo[t.assignee] += 1;
    }
  });

  let elegido = lista[0];
  let menorCarga = conteo[elegido] ?? 0;

  for (let i = 1; i < lista.length; i++) {
    const nombre = lista[i];
    if (conteo[nombre] < menorCarga) {
      menorCarga = conteo[nombre];
      elegido = nombre;
    }
  }

  return elegido;
}

export const initialEventos = [];

export const initialTasks = [
  {
    folio: 1,
    aula: 'Oficina Admin',
    fecha: '18/09/2026',
    laboratorista: 'Carlos Dominguez',
    correo: 'carlos.dominguez@utj.edu.mx',
    categoria: 'Bitacora de Ingreso',
    descripcion: 'Transcribir ingresos de manera digital para estadistica de laboratorio',
    prioridad: 'Alta',
    entrega: '18/09/2026',
    estatus: 'En proceso',
    observaciones: 'Esta bitacora la compartio Miguel hace unos dias a la doctora del ciclo C',
    queSeRealizo: 'Vaciado de informacion de bitacoras fisicas a archivo digital...',
  },
  {
    folio: 2,
    aula: '109',
    fecha: '18/09/2026',
    laboratorista: 'Miguel Garcia',
    correo: 'miguel.garcia@utj.edu.mx',
    categoria: 'Antivirus',
    descripcion: 'Instalacion de Kaspersky y asignacion de nombre al equipo',
    prioridad: 'Media',
    entrega: '21/09/2026',
    estatus: 'Concluido',
    observaciones: 'Este laboratorio esta empezado, faltaba asignar nombre de equipo',
    queSeRealizo: 'Instalacion de antivirus en maquinas faltantes y cambio de nombre en todo el laboratorio',
  },
  {
    folio: 3,
    aula: 'PB07',
    fecha: '18/09/2026',
    laboratorista: 'Ulises',
    correo: '2125100224@my.utj.edu.mx',
    categoria: 'Antivirus',
    descripcion: 'Instalacion de antivirus, captura de archivo digital y cambio de nombre',
    prioridad: 'Media',
    entrega: '21/09/2026',
    estatus: 'Pendiente',
    observaciones: 'Proceso casi concluido, solo falta el archivo digital',
    queSeRealizo: 'Integracion de dos usuarios en los equipos y cambio de papel tapiz, pendientes 4 equipos',
  },
  {
    folio: 4,
    aula: 'Oficina Admin',
    fecha: '18/09/2026',
    laboratorista: 'Max Murillo',
    correo: 'maximo.murillo@utj.edu.mx',
    categoria: 'Mantenimiento',
    descripcion: 'Seguimiento a mantenimiento de impresoras',
    prioridad: 'Alta',
    entrega: '21/09/2026',
    estatus: 'Pendiente',
    observaciones: 'Hablar con el tecnico para validacion de servicio',
    queSeRealizo: 'Se da seguimiento con el proveedor por correo, en espera de respuesta',
  },
  {
    folio: 5,
    aula: 'M09',
    fecha: '22/09/2026',
    laboratorista: 'Miguel Garcia',
    correo: 'miguel.garcia@utj.edu.mx',
    categoria: 'Mantenimiento',
    descripcion: 'Mantenimiento preventivo de Chromebooks (sopleteo y limpieza fisica)',
    prioridad: 'Media',
    entrega: '22/09/2026',
    estatus: 'Concluido',
    observaciones: 'Generar proceso al termino de clases o en ventanas libres',
    queSeRealizo: 'Limpieza fisica y sopleteo de los Chromebooks correspondientes',
  },
  {
    folio: 6,
    aula: 'Oficina Admin',
    fecha: '22/09/2026',
    laboratorista: 'Mario Navarro',
    correo: 'mario.navarro@utj.edu.mx',
    categoria: 'Compras',
    descripcion: 'Generar el envio de las compras pendientes',
    prioridad: 'Alta',
    entrega: '22/09/2026',
    estatus: 'En proceso',
    observaciones: 'Solo queda pendiente el envio de la cotizacion',
    queSeRealizo: '',
  },
];

export const initialTickets = [
  {
    folio: 1,
    aula: '503',
    title: 'Falla de proyector',
    description: 'El proyector en Lab 503 no enciende. Hace un ruido extraño.',
    status: 'TODO',
    assignee: '',
    category: 'Hardware',
  },
  {
    folio: 2,
    aula: 'Oficina Admin',
    title: 'Sin internet',
    description: 'No hay conexión en la oficina de admin. Se reinició el router pero no funcionó.',
    status: 'IN_PROGRESS',
    assignee: 'Carlos Dominguez',
    category: 'Redes',
  },
  {
    folio: 3,
    aula: 'M09',
    title: 'Actualización Windows',
    description: 'Equipos en M09 requieren actualización a la última versión.',
    status: 'DONE',
    assignee: 'Miguel Garcia',
    category: 'Software',
  },
];

export const initialQuejas = [
  {
    fecha: '20/09/2026',
    queja: 'Falta de papel en baños PB07',
    lugar: 'Baños PB07',
    reporta: 'Estudiante',
    fechaRevision: '21/09/2026',
    concluyo: 'Sí',
    observaciones: 'Se notificó a intendencia',
  },
];

export const initialMantenimiento = [
  {
    fecha: '19/09/2026',
    reporte: 'Falla de aire acondicionado',
    aula: 'M09',
    reporta: 'Miguel Garcia',
    estatus: 'Enviado a Mantenimiento',
    fechaAtencion: 'Pendiente',
    observaciones: 'Hace ruido extraño y no enfría',
  },
];

const createLabPcs = ({
  labCode,
  qrPrefix,
  filas,
  columnas,
  subnet,
  marcaModelo,
  procesador,
  ram,
  almacenamiento,
  sistemaOperativo,
  antivirus,
  ultimoMantenimiento,
  overrides = {},
}) => {
  const pcs = [];
  let num = 1;
  for (let r = 1; r <= filas; r++) {
    for (let c = 1; c <= columnas; c++) {
      const padded = String(num).padStart(2, '0');
      const custom = overrides[num] || {};
      pcs.push({
        id: `${labCode}-PC${padded}`,
        numero: num,
        etiqueta: `PC-${padded}`,
        qrNumero: custom.qrNumero || `${qrPrefix}-${padded}`,
        fila: r,
        columna: c,
        estado: custom.estado || 'Operativa',
        marcaModelo: custom.marcaModelo || marcaModelo,
        procesador: custom.procesador || procesador,
        ram: custom.ram || ram,
        almacenamiento: custom.almacenamiento || almacenamiento,
        sistemaOperativo: custom.sistemaOperativo || sistemaOperativo,
        ip: `${subnet}.${100 + num}`,
        antivirus: custom.antivirus || antivirus,
        ultimoMantenimiento: custom.ultimoMantenimiento || ultimoMantenimiento,
        observaciones: custom.observaciones || 'Equipo funcionando correctamente.',
      });
      num++;
    }
  }
  return pcs;
};

export const initialLaboratorios = [
  {
    id: 'lab-109',
    codigo: 'LAB-109',
    nombre: 'Laboratorio 109',
    especialidad: 'Desarrollo de Software',
    ubicacion: 'Edificio A · Piso 1',
    responsable: 'Miguel Garcia',
    filas: 4,
    columnas: 4,
    descripcion: 'Laboratorio principal para desarrollo web, bases de datos y programación orientada a objetos.',
    pcs: createLabPcs({
      labCode: 'LAB-109',
      qrPrefix: 'QR-109',
      filas: 4,
      columnas: 4,
      subnet: '10.20.109',
      marcaModelo: 'Dell OptiPlex 7090',
      procesador: 'Intel Core i7-11700 @ 2.50GHz',
      ram: '16 GB DDR4',
      almacenamiento: '512 GB NVMe SSD',
      sistemaOperativo: 'Windows 11 Pro',
      antivirus: 'Kaspersky Endpoint Security',
      ultimoMantenimiento: '18/09/2026',
      overrides: {
        4: { estado: 'Mantenimiento', observaciones: 'Actualización de Kaspersky y renombrado de equipo en proceso.' },
        11: { estado: 'Con falla', observaciones: 'No da señal de video en monitor secundario; cable HDMI por reemplazar.' },
      },
    }),
  },
  {
    id: 'lab-pb07',
    codigo: 'LAB-PB07',
    nombre: 'Laboratorio PB07',
    especialidad: 'Redes y Ciberseguridad',
    ubicacion: 'Edificio A · Planta Baja',
    responsable: 'Ulises',
    filas: 3,
    columnas: 5,
    descripcion: 'Estaciones configuradas con herramientas de virtualización, redes Cisco y análisis de tráfico.',
    pcs: createLabPcs({
      labCode: 'LAB-PB07',
      qrPrefix: 'QR-PB07',
      filas: 3,
      columnas: 5,
      subnet: '10.20.7',
      marcaModelo: 'HP ProDesk 600 G6',
      procesador: 'Intel Core i5-10500 @ 3.10GHz',
      ram: '16 GB DDR4',
      almacenamiento: '512 GB SSD',
      sistemaOperativo: 'Windows 11 Pro / Ubuntu Dual',
      antivirus: 'Kaspersky Endpoint Security',
      ultimoMantenimiento: '18/09/2026',
      overrides: {
        3: { estado: 'Mantenimiento', observaciones: 'Pendiente captura de inventario digital y cambio de fondo institucional.' },
        8: { estado: 'Con falla', observaciones: 'Puerto Ethernet intermitente; revisar patch cord.' },
        14: { estado: 'Fuera de servicio', observaciones: 'Fuente de poder dañada, en espera de refacción.' },
      },
    }),
  },
  {
    id: 'lab-m09',
    codigo: 'LAB-M09',
    nombre: 'Laboratorio M09',
    especialidad: 'Diseño Digital y Multimedia',
    ubicacion: 'Edificio M · Planta Baja',
    responsable: 'Carlos Dominguez',
    filas: 4,
    columnas: 4,
    descripcion: 'Equipos con gráficos dedicados para modelado 3D, edición de video y diseño UX/UI.',
    pcs: createLabPcs({
      labCode: 'LAB-M09',
      qrPrefix: 'QR-M09',
      filas: 4,
      columnas: 4,
      subnet: '10.20.9',
      marcaModelo: 'Lenovo ThinkStation P340',
      procesador: 'Intel Core i7-10700 / RTX 3060',
      ram: '32 GB DDR4',
      almacenamiento: '1 TB NVMe SSD',
      sistemaOperativo: 'Windows 11 Pro',
      antivirus: 'Kaspersky Endpoint Security',
      ultimoMantenimiento: '22/09/2026',
      overrides: {
        6: { estado: 'Mantenimiento', observaciones: 'Limpieza física preventiva y sopleteo programado.' },
      },
    }),
  },
  {
    id: 'lab-503',
    codigo: 'LAB-503',
    nombre: 'Laboratorio 503',
    especialidad: 'Ciencia de Datos e IA',
    ubicacion: 'Edificio C · Piso 5',
    responsable: 'Max Murillo',
    filas: 3,
    columnas: 4,
    descripcion: 'Laboratorio equipado para análisis de datos, Python, Jupyter y aprendizaje automático.',
    pcs: createLabPcs({
      labCode: 'LAB-503',
      qrPrefix: 'QR-503',
      filas: 3,
      columnas: 4,
      subnet: '10.20.53',
      marcaModelo: 'Dell Precision 3660',
      procesador: 'Intel Core i9-12900 / RTX A2000',
      ram: '32 GB DDR5',
      almacenamiento: '1 TB NVMe SSD',
      sistemaOperativo: 'Windows 11 Pro',
      antivirus: 'Windows Defender / Kaspersky',
      ultimoMantenimiento: '15/09/2026',
      overrides: {
        2: { estado: 'Con falla', observaciones: 'Reinicio inesperado bajo carga pesada; verificar temperatura CPU.' },
      },
    }),
  },
];

export const initialRecurrentes = [
  {
    id: 'rec-impresoras-encender',
    titulo: 'Encender impresoras de oficina y coordinación',
    descripcion: 'Verificar encendido correcto, nivel de papel y conectividad en red.',
    turno: 'Apertura (Mañana)',
    horaSugerida: '07:00',
    categoria: 'Impresoras',
    requiereFoto: false,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 1,
  },
  {
    id: 'rec-archivo-abrir',
    titulo: 'Abrir ventanas del cuarto de archivo',
    descripcion: 'Ventilar el área de archivo y revisar que no exista humedad o filtraciones.',
    turno: 'Apertura (Mañana)',
    horaSugerida: '07:10',
    categoria: 'Instalaciones',
    requiereFoto: false,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 2,
  },
  {
    id: 'rec-labs-apertura',
    titulo: 'Revisión de apertura de laboratorios y proyectores',
    descripcion: 'Confirmar acceso, energía eléctrica y disponibilidad de proyectores en turno matutino.',
    turno: 'Apertura (Mañana)',
    horaSugerida: '07:15',
    categoria: 'Laboratorios',
    requiereFoto: false,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 3,
  },
  {
    id: 'rec-insumos-cambio',
    titulo: 'Revisión de insumos y préstamos en cambio de turno',
    descripcion: 'Validar cables HDMI, controles, pilas, tóner y devoluciones pendientes antes del turno vespertino.',
    turno: 'Mediodía / Cambio de turno',
    horaSugerida: '14:00',
    categoria: 'General',
    requiereFoto: false,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 4,
  },
  {
    id: 'rec-archivo-cerrar',
    titulo: 'Cerrar ventanas del cuarto de archivo',
    descripcion: 'Asegurar que todas las ventanas queden cerradas con seguro al finalizar la jornada.',
    turno: 'Cierre (Tarde/Noche)',
    horaSugerida: '20:30',
    categoria: 'Instalaciones',
    requiereFoto: true,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 5,
  },
  {
    id: 'rec-impresoras-apagar',
    titulo: 'Apagar impresoras y reguladores',
    descripcion: 'Apagar correctamente impresoras multifuncionales y desconectar regletas no esenciales.',
    turno: 'Cierre (Tarde/Noche)',
    horaSugerida: '20:45',
    categoria: 'Impresoras',
    requiereFoto: true,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 6,
  },
  {
    id: 'rec-labs-cierre',
    titulo: 'Verificar apagado de PCs, aires y luces en laboratorios',
    descripcion: 'Recorrido de cierre en laboratorios asegurando equipos apagados y puertas cerradas.',
    turno: 'Cierre (Tarde/Noche)',
    horaSugerida: '21:00',
    categoria: 'Seguridad',
    requiereFoto: true,
    diasSemana: [1, 2, 3, 4, 5],
    activa: true,
    orden: 7,
  },
];
