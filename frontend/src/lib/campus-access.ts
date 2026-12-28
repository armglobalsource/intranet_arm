/** Funciones por campus: qué hace cada persona en los reportes de su campus. */
export const FUNCIONES = [
  { key: 'registrar', label: 'Registra encuentros', short: 'Registra', hint: 'Sube el reporte de cada encuentro.' },
  { key: 'aprobar', label: 'Aprueba encuentros', short: 'Aprueba', hint: 'Revisa los reportes y los sube o los devuelve.' },
  { key: 'conexion', label: 'Ingresa Conexión', short: 'Conexión', hint: 'Registra a las personas nuevas. Ve sus nombres.' },
  { key: 'aprobarConexion', label: 'Aprueba Conexión', short: 'Aprueba Conexión', hint: 'Revisa el reporte semanal de Conexión. Ve los nombres.' },
  { key: 'ver', label: 'Ve estadísticas', short: 'Ve cifras', hint: 'Consulta los indicadores de su campus.' },
] as const;
export type Funcion = typeof FUNCIONES[number]['key'];

/** Puntos de partida: marcan las funciones más comunes y después se ajustan. */
export const PERFILES: { label: string; funciones: Funcion[] }[] = [
  { label: 'Lidera', funciones: ['registrar'] },
  { label: 'Administra', funciones: ['registrar', 'aprobar', 'aprobarConexion', 'ver'] },
  { label: 'Pastorea', funciones: ['ver'] },
  { label: 'Equipo de Conexión', funciones: ['conexion'] },
];

export interface PersonaCampus {
  id: number; nombre: string; email: string; campusId: number | null; campus: string | null; rol: string | null;
  funciones: Funcion[]; porRol: Funcion[]; enPausa: boolean;
}
export interface CampusTeam { personas: PersonaCampus[]; campus: { id: number; nombre: string }[] }

export const todas = (p: PersonaCampus): Funcion[] => FUNCIONES.map((f) => f.key).filter((k) => p.porRol.includes(k) || (!p.enPausa && p.funciones.includes(k)));

/** Campus con su gente y lo que les falta para que un reporte llegue a Estadísticas; aparte, los que no tienen a nadie. */
export function porCampus({ personas, campus }: CampusTeam) {
  const grupos = campus.map((c) => {
    const gente = personas.filter((p) => p.campusId === c.id);
    const hay = new Set(gente.flatMap(todas));
    const falta = [
      hay.has('registrar') && !hay.has('aprobar') && 'Falta quién apruebe los encuentros.',
      hay.has('conexion') && !hay.has('aprobarConexion') && 'Falta quién apruebe Conexión.',
    ].filter((t): t is string => !!t);
    return { ...c, gente, falta };
  });
  return { conGente: grupos.filter((g) => g.gente.length), sinGente: grupos.filter((g) => !g.gente.length).map((g) => g.nombre), sinCampus: personas.filter((p) => !campus.some((c) => c.id === p.campusId)) };
}
