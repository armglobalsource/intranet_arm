export const PERMISSION_CATALOG = {
  mailing: { label: 'Mailing', description: 'Correos masivos a los contactos de Wix y Grupos Pequeños', actions: { send: 'Preparar y enviar mailings' } },
  eventos: { label: 'Eventos', description: 'Eventos, publicación y configuración', actions: { manageAll: 'Administrar todos los eventos y categorías', manageCampus: 'Administrar eventos del propio campus', organize: 'Editar eventos asignados como organizador', checkin: 'Registrar ingresos en la puerta (eventos de su campus)', refund: 'Devolver pagos con Mercado Pago' } },
  'institutional-mail': {
    label: 'Correos y accesos', description: 'Solicitudes institucionales y control de cuentas',
    actions: { approve: 'Habilitar al aprobador designado', manage: 'Gestionar solicitudes e inventario como TI' },
  },
  orgchart: {
    label: 'Organigrama',
    description: 'Estructura de áreas y equipos de la empresa',
    actions: {
      view:   'Ver el organigrama',
      edit:   'Agregar y modificar áreas, equipos y personas',
      delete: 'Eliminar áreas y equipos',
    },
  },
  users: {
    label: 'Personas',
    description: 'Cuentas de acceso de los colaboradores',
    actions: {
      view:   'Ver la lista de personas',
      create: 'Crear nuevas personas',
      edit:   'Modificar datos de una persona',
      delete: 'Dar de baja una persona',
    },
  },
  roles: {
    label: 'Roles y permisos',
    description: 'Qué puede hacer cada tipo de usuario',
    actions: {
      view:   'Ver los roles existentes',
      manage: 'Crear, modificar y eliminar roles',
    },
  },
  content: {
    label: 'Noticias',
    description: 'Noticias globales y por campus (texto, imágenes, video e Instagram)',
    actions: {
      view:    'Leer las noticias publicadas',
      create:  'Redactar nuevas noticias',
      publish: 'Publicar y despublicar noticias',
      delete:  'Eliminar noticias',
    },
  },
  documents: {
    label: 'Documentos',
    description: 'Archivos y recursos compartidos',
    actions: {
      view:   'Descargar y ver documentos',
      upload: 'Subir nuevos documentos',
      delete: 'Eliminar documentos',
    },
  },
  areas: {
    label: 'Áreas',
    description: 'Ministerios y departamentos del organigrama',
    actions: {
      view:   'Ver las áreas',
      create: 'Crear nuevas áreas',
      edit:   'Modificar áreas existentes',
      delete: 'Eliminar áreas',
    },
  },
  equipos: {
    label: 'Equipos',
    description: 'Grupos de trabajo dentro de cada área',
    actions: {
      view:   'Ver los equipos',
      create: 'Crear nuevos equipos',
      edit:   'Modificar equipos existentes',
      delete: 'Eliminar equipos',
    },
  },
  campus: {
    label: 'Campus',
    description: 'Sedes y campus de la iglesia',
    actions: {
      view:   'Ver los campus',
      create: 'Crear nuevos campus',
      edit:   'Modificar campus existentes',
      delete: 'Eliminar campus',
    },
  },
  cargos: {
    label: 'Cargos',
    description: 'Catálogo de puestos del ministerio',
    actions: {
      view:   'Ver los cargos',
      create: 'Crear nuevos cargos',
      edit:   'Modificar cargos existentes',
      delete: 'Eliminar cargos',
    },
  },
  fichas: {
    label: 'Fichas Técnicas',
    description: 'Fichas técnicas de producción musical',
    actions: {
      view:    'Ver fichas propias',
      viewAll: 'Ver fichas de todos los usuarios',
      create:  'Crear nuevas fichas',
      edit:    'Editar fichas existentes',
      delete:  'Eliminar fichas',
      admin:   'Administrar configuración de fichas',
      publish: 'Publicar y despublicar fichas del propio campus',
      layout:  'Editar el Layout Visual de todos los campus (responsable global de visuales)',
    },
  },
  tecnicos: {
    label: 'Disponibilidad de Técnicos',
    description: 'Registro de disponibilidad de técnicos para producción',
    actions: {
      submit: 'Registrar la propia disponibilidad',
      view:   'Ver la matriz de disponibilidad de todos los técnicos (coordinador)',
    },
  },
  onboarding: {
    label: 'Mis Onboardings',
    description: 'Guías de bienvenida e inducción por equipo, dentro de Mi Perfil',
    actions: {
      view: 'Ver la sección de Mis Onboardings en el perfil',
    },
  },
  encuentros: {
    label: 'Encuentros',
    description: 'Registro de servicios: asistencia, voluntarios y decisiones',
    actions: {
      view:   'Ver los registros de encuentros',
      create: 'Registrar nuevos encuentros',
      edit:   'Editar encuentros existentes',
      delete: 'Eliminar encuentros',
      review: 'Revisar y subir los reportes de su campus (administrador de campus)',
    },
  },
  conexion: {
    label: 'Conexión',
    description: 'Reporte semanal de personas nuevas del equipo de Conexión',
    actions: {
      report: 'Ingresar el reporte semanal de Conexión de su campus (ve los nombres de las personas nuevas)',
      review: 'Aprobar o devolver los reportes de Conexión de su campus (no incluye los reportes generales de encuentros)',
    },
  },
  finanzas: {
    label: 'Finanzas',
    description: 'Dashboard consolidado de siembras de todos los campus',
    actions: {
      view: 'Ver el dashboard de finanzas de todos los campus',
    },
  },
  siembra: {
    label: 'Siembra',
    description: 'Registro de ofrendas y diezmos por campus',
    actions: {
      view:   'Ver los registros de siembra',
      create: 'Registrar nueva siembra',
      edit:   'Editar registros de siembra',
      delete: 'Eliminar registros de siembra',
    },
  },
  kiloamor: {
    label: 'Kilo de Amor',
    description: 'Registro de cajas de donación de alimentos',
    actions: {
      view:   'Ver los registros de Kilo de Amor',
      create: 'Registrar nuevas cajas',
      edit:   'Editar registros',
      delete: 'Eliminar registros',
    },
  },
  anuncios: {
    label: 'Anuncios',
    description: 'Anuncios a miembros por campus (con notificación push)',
    actions: {
      view:   'Ver los anuncios',
      create: 'Publicar anuncios',
      edit:   'Editar y desactivar anuncios',
      delete: 'Eliminar anuncios',
    },
  },
  'arm-dashboard': {
    label: 'Dashboard ARM',
    description: 'Analítica y reportes de operaciones de campus',
    actions: {
      view: 'Ver el dashboard de ARM',
    },
  },
  estadisticas: {
    label: 'Estadísticas',
    description: 'Panel de estadísticas operativas de campus',
    actions: {
      view:    'Ver estadísticas del campus asignado',
      viewAll: 'Ver estadísticas y comparaciones de todos los campus',
      manage:  'Administrar el módulo: corregir reportes ya subidos, notas de contexto y equipo de Estadísticas',
    },
  },
  'arm-catalogos': {
    label: 'Configuración APP Web',
    description: 'Categorías de asistencia, voluntarios y monedas usadas en encuentros y siembra',
    actions: {
      view:   'Ver los catálogos de ARM',
      manage: 'Crear, modificar y eliminar entradas de catálogo',
    },
  },
  'visual-references': {
    label: 'Referencias visuales',
    description: 'Catálogo de imágenes usadas en el layout visual de fichas técnicas',
    actions: {
      view:   'Ver el catálogo de referencias visuales',
      manage: 'Subir, editar y eliminar referencias visuales',
    },
  },
} as const;

export type PermissionResource = keyof typeof PERMISSION_CATALOG;
export type Permission = `${PermissionResource}:${string}`;

/** Comprueba si un array de permisos cubre el permiso requerido. */
export function hasPermission(userPermissions: string[], required: string): boolean {
  if (userPermissions.includes('*')) return true;
  if (userPermissions.includes(required)) return true;

  // Wildcard por recurso: 'orgchart:*'
  const [resource] = required.split(':');
  return userPermissions.includes(`${resource}:*`);
}

/** Suma a los permisos del rol los accesos dados por persona (Equipo de eventos), sin duplicar. */
export function withGrants(rolePermissions: string[], grants: string[]): string[] {
  return grants.length ? [...new Set([...rolePermissions, ...grants])] : rolePermissions;
}
