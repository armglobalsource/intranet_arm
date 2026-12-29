'use client';

// Manual de uso de Estadísticas, en línea para el equipo y los campus.
// Mismo contenido que docs/manual-estadisticas.md: si cambia el módulo, se actualizan ambos.

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Printer } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { STATS_ROOT } from '@/lib/statistics-navigation';

const SECTIONS = [
  ['quien', 'Quién hace qué'], ['ingreso', 'Primer ingreso'], ['registrar', 'Registrar un reporte'],
  ['pendientes', 'Poblar reportes pendientes'], ['corregir', 'Corregir un dato aprobado'], ['notas', 'Notas de contexto'],
  ['indicadores', 'Leer los indicadores'], ['semanal', 'Reporte semanal'], ['equipo', 'Administrar el equipo'],
  ['rutina', 'Rutina semanal'], ['problemas', 'Problemas frecuentes'],
  ['conexion', 'Reporte de Conexión'],
] as const;

const h2 = 'scroll-mt-24 text-xl font-bold text-slate-900';
const card = 'space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700 sm:p-6';
const ol = 'list-decimal space-y-1.5 pl-5';
const ul = 'list-disc space-y-1.5 pl-5';

function Table({ head, rows }: { head: string[]; rows: (string | JSX.Element)[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="stats-manual-table w-full min-w-[520px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold text-slate-600"><tr>{head.map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} data-label={head[j]} className={`px-3 py-2 align-top ${j === 0 ? 'font-semibold text-slate-900' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Recorrido de un reporte: de líder a indicadores, y dónde actúa el equipo. */
function ReportFlow() {
  const edge = '#a8a29e', ink = 'currentColor', quiet = '#57534e', accent = '#047857';
  const W = 140, H = 48, rowE = 92, rowA = 210, rowB = 320, c1 = 90, c2 = 262, cd = 440, c3 = 640;
  const box = (cx: number, cy: number, w: number, main = false) => <rect x={cx - w / 2} y={cy - H / 2} width={w} height={H} rx="8" fill={main ? accent : 'white'} fillOpacity={main ? 0.1 : 1} stroke={main ? accent : edge} strokeWidth={main ? 2 : 1.25} />;
  return (
    <div className="overflow-x-auto">
      <svg viewBox="0 0 760 370" role="img" aria-label="Un reporte cuenta en los indicadores solo cuando el administrador del campus lo aprueba" className="min-w-[560px] text-slate-900" fontSize="13">
        <defs><marker id="manual-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={edge} /></marker></defs>
        <text x="24" y="34" fontSize="15" fontWeight="600" fill={ink}>Un reporte cuenta solo cuando el administrador del campus lo aprueba</text>
        <g fill="none" stroke={edge} strokeWidth="1.25" markerEnd="url(#manual-arrow)">
          <path d={`M${c2} ${rowE + 28}V${rowA - H / 2}`} /><path d={`M${c3} ${rowE + 28}V${rowA - H / 2}`} />
          <path d={`M${c1 + W / 2} ${rowA}H${c2 - W / 2}`} /><path d={`M${c2 + W / 2} ${rowA}H${cd - 64}`} />
          <path d={`M${cd + 64} ${rowA}H${c3 - W / 2}`} /><path d={`M${cd} ${rowA + 40}V${rowB - H / 2}`} />
          <path d={`M${cd - 78} ${rowB}H${c1}V${rowA + H / 2}`} /><path d={`M${c3} ${rowA + H / 2}V${rowB - H / 2}`} />
        </g>
        <rect x={c2 - W / 2} y={rowE - 28} width={c3 + W / 2 - (c2 - W / 2)} height="56" rx="8" fill="#f5f5f4" stroke={edge} strokeWidth="1.25" />
        <text x={(c2 + c3) / 2} y={rowE - 4} textAnchor="middle" fontWeight="600" fill={ink}>Equipo de Estadísticas</text>
        <text x={(c2 + c3) / 2} y={rowE + 15} textAnchor="middle" fontSize="11.5" fill={quiet}>Rubén, Romina y Camila · escriben notas de contexto · no aprueban</text>
        {box(c1, rowA, W)}<text x={c1} y={rowA + 4} textAnchor="middle" fill={ink}>Líder registra</text>
        {box(c2, rowA, W)}<text x={c2} y={rowA + 4} textAnchor="middle" fill={ink}>Por revisar</text>
        <polygon points={`${cd - 64},${rowA} ${cd},${rowA - 40} ${cd + 64},${rowA} ${cd},${rowA + 40}`} fill="white" stroke={edge} strokeWidth="1.25" />
        <text x={cd} y={rowA - 4} textAnchor="middle" fontSize="11.5" fill={ink}>Admin. campus</text>
        <text x={cd} y={rowA + 12} textAnchor="middle" fill={ink}>¿aprueba?</text>
        {box(c3, rowA, W, true)}<text x={c3} y={rowA + 4} textAnchor="middle" fontWeight="600" fill={ink}>Aprobado</text>
        {box(cd, rowB, 156)}<text x={cd} y={rowB + 4} textAnchor="middle" fill={ink}>Observado</text>
        {box(c3, rowB, 180)}<text x={c3} y={rowB + 4} textAnchor="middle" fill={ink}>Cuenta en indicadores</text>
        <text x={c2 + 8} y={rowE + 64} fontSize="11.5" fill={quiet}>registra pendientes</text>
        <text x={c3 - 8} y={rowE + 64} textAnchor="end" fontSize="11.5" fill={quiet}>corrige, sigue aprobado</text>
        <text x={(cd + 64 + c3 - W / 2) / 2} y={rowA - 8} textAnchor="middle" fontSize="11.5" fill={quiet}>sí</text>
        <text x={cd + 8} y={rowA + 66} fontSize="11.5" fill={quiet}>no, lo devuelve</text>
        <text x={(c1 + cd - 78) / 2} y={rowB - 8} textAnchor="middle" fontSize="11.5" fill={quiet}>el líder corrige y reenvía</text>
      </svg>
    </div>
  );
}

export function ManualEstadisticasClient() {
  const router = useRouter();
  const { isAdmin, can } = usePermissions();
  // Lo leen quienes ven, registran o revisan estadísticas.
  const allowed = isAdmin || can('estadisticas:view') || can('encuentros:create') || can('encuentros:review');
  useEffect(() => { if (!allowed) router.replace('/dashboard'); }, [allowed, router]);
  if (!allowed) return null;
  // Enlace dentro de una frase: sin el alto mínimo táctil que el módulo da a los botones-enlace.
  const go = (slug: string, label: string) => <Link href={`${STATS_ROOT}/${slug}`} style={{ display: 'inline', minHeight: 0, fontSize: 'inherit' }} className="font-semibold text-emerald-700 underline">{label}</Link>;

  return (
    <article className="stats-manual mx-auto max-w-4xl space-y-5 pb-12">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">Estadísticas</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Manual de Estadísticas 2027</h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">Cómo registrar, revisar, corregir y analizar los reportes de los campus. Reemplaza los reportes que hoy llegan por WhatsApp.</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"><Printer size={16} aria-hidden="true" />Imprimir o guardar PDF</button>
          <Link href={STATS_ROOT} className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700">Ver estadísticas</Link>
        </div>
      </header>

      <nav aria-label="Contenido del manual" className="rounded-2xl border border-slate-200 bg-white p-4 text-sm print:hidden">
        <p className="mb-2 font-semibold text-slate-900">Contenido</p>
        <ol className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {SECTIONS.map(([id, label], i) => <li key={id}><a href={`#${id}`} className="text-emerald-700 hover:underline">{i + 1}. {label}</a></li>)}
        </ol>
      </nav>

      <section id="quien" aria-labelledby="quien-t" className={card}>
        <h2 id="quien-t" className={h2}>1. Quién hace qué</h2>
        <p>Solo los reportes <strong>aprobados</strong> (subidos) cuentan en los indicadores. El equipo de Estadísticas administra el módulo, pero no aprueba.</p>
        <Table head={['Rol', 'Personas', 'Qué hace', 'Qué no hace']} rows={[
          ['Estadísticas · Reporte final', 'Rubén Albornoz y Camila Alarcón', 'Revisan, analizan y envían el reporte semanal; leen indicadores y proyecciones de todos los campus', 'Aprobar reportes'],
          ['Estadísticas · Seguimiento de reportes', 'Romina Basil', 'Revisa faltantes y pendientes en Control de reportes, pide los reportes a cada campus y corrige las inconsistencias confirmadas con el campus', 'Aprobar reportes'],
          ['Administrador de campus', 'Uno o más por campus', 'Revisa los reportes de su campus: los sube (aprueba) o los devuelve con una observación', 'Ver otros campus'],
          ['Líder de voluntarios', 'Cada encuentro', 'Registra el reporte del encuentro y corrige lo que le devuelven', 'Modificar un reporte ya aprobado'],
          ['Administrador del sistema', 'TI', 'Da o quita acceso al equipo de Estadísticas', '—'],
        ]} />
        <p>Los tres tienen los mismos permisos en la plataforma; la división es de responsabilidades. Romi deja los datos listos el <strong>lunes</strong> y Rubén y Cami cierran y envían el reporte el <strong>martes</strong>.</p>
        <p>El voluntario que <strong>solo registra</strong> entra directo a <strong>Registrar encuentro</strong> de su campus, con los encuentros que faltan arriba, y no ve el resto del menú. Se asigna en {go('equipo', 'Equipo')} con la función <strong>Registra encuentros</strong>.</p>
        <ReportFlow />
        <p className="text-xs text-slate-500">Un reporte devuelto vuelve al líder; el equipo carga pendientes y corrige lo aprobado sin sacarlo de los indicadores.</p>
      </section>

      <section id="ingreso" aria-labelledby="ingreso-t" className={card}>
        <h2 id="ingreso-t" className={h2}>2. Primer ingreso</h2>
        <p>Entra con tu correo y contraseña en <strong>ecosistema.armglobal.org</strong> y abre <strong>Estadísticas</strong> en el menú de la izquierda.</p>
        <ol className={ol}>
          <li>Revisa que veas estas vistas: Resumen, Control de reportes, Reporte semanal, Campus, Evolución, Proyecciones, Calidad de datos, Registros, <strong>Equipo</strong> y Manual.</li>
          <li>Si no aparece <strong>Equipo</strong> o ves solo tu campus, recarga la página o cierra sesión y vuelve a entrar: los permisos se cargan al iniciar sesión.</li>
          <li>Si sigue igual, envía al grupo un <strong>pantallazo</strong> con tu nombre, tu correo y la página donde estás.</li>
        </ol>
        <p>No compartas tu contraseña por WhatsApp. Para recuperarla, usa <strong>Olvidé mi contraseña</strong> en la página de ingreso.</p>
      </section>

      <section id="registrar" aria-labelledby="registrar-t" className={card}>
        <h2 id="registrar-t" className={h2}>3. Registrar un reporte</h2>
        <p>Un reporte por encuentro, con todas las cifras llenas: si algo no hubo, se escribe <strong>0</strong>.</p>
        <ol className={ol}>
          <li>{go('registrar', 'Registrar encuentro')} (botón arriba a la derecha en Estadísticas).</li>
          <li>Elige <strong>Campus</strong> (el equipo ve todos), <strong>Fecha</strong> y <strong>Encuentro</strong>. Si el horario no aparece, elige <strong>Otro (escribir)</strong> y usa el formato <em>Encuentro Domingo 11:00 hrs</em>.</li>
          <li>Elige la <strong>Modalidad</strong>: Presencial, Presencial + Online u Online. Cambia qué cifras se piden.</li>
          <li>Completa <strong>Predicador</strong> y <strong>Mensaje</strong>.</li>
          <li>Llena <strong>Asistencia</strong> por categoría y <strong>Voluntarios</strong> por área. Cada voluntario va una sola vez, en su área principal; no se suma a la asistencia.</li>
          <li>Llena <strong>Aceptaron a Jesús</strong> y <strong>Personas nuevas (primera vez en el campus)</strong>. Con transmisión, también las decisiones online y los <strong>espectadores online</strong>.</li>
          <li>Revisa los totales de la franja inferior y pulsa <strong>Guardar registro</strong>.</li>
        </ol>
        <p className="font-semibold text-slate-900">Lo que el formulario revisa antes de guardar</p>
        <ul className={ul}>
          <li>Los campos vacíos quedan en rojo con <em>Falta este dato (si no hubo, escribe 0)</em>.</li>
          <li>Solo números enteros; decisiones y personas nuevas no pueden superar a los asistentes.</li>
          <li>Si la asistencia se aleja mucho de lo habitual en ese encuentro, pide confirmar que no sobre ni falte un cero.</li>
          <li>Si ese encuentro ya tiene reporte, avisa y no deja duplicarlo.</li>
        </ul>
        <p>Los encuentros de oración usan un formato corto (auditorio, voluntarios y online); <strong>Mostrar campos adicionales</strong> abre el resto.</p>
        <Table head={['Estado', 'Qué significa', 'Cuenta en los indicadores']} rows={[
          ['Por revisar', 'Enviado, espera al administrador del campus', 'No'],
          ['Observado', 'Devuelto con un comentario para corregir', 'No'],
          ['Subido (aprobado)', 'Aprobado por el administrador del campus', 'Sí'],
          ['Corregido', 'Aprobado y luego corregido por el equipo de Estadísticas', 'Sí'],
        ]} />
      </section>

      <section id="pendientes" aria-labelledby="pendientes-t" className={card}>
        <h2 id="pendientes-t" className={h2}>4. Poblar reportes pendientes</h2>
        <p>{go('operacion', 'Control de reportes')} lista, por campus y semana, los encuentros que según los horarios debieron reportarse y no tienen reporte. Es la lista de trabajo para cargar lo que hoy está en WhatsApp.</p>
        <ol className={ol}>
          <li>Abre <strong>Control de reportes</strong>.</li>
          <li>Filtra por <strong>Campus</strong> y <strong>Semana</strong> (las flechas mueven una semana).</li>
          <li>En <strong>Faltantes</strong>, pulsa <strong>Registrar →</strong> en la fila: el formulario se abre con campus, fecha y encuentro ya elegidos.</li>
          <li>Llena las cifras y guarda. La fila pasa a <strong>Por revisar</strong>.</li>
          <li>Avisa al administrador del campus para que lo apruebe en <strong>Revisar reportes</strong>. Hasta entonces no cuenta en los indicadores.</li>
        </ol>
        <p>Los contadores de arriba (Faltantes, Por revisar, Observados, Aprobados) muestran el avance. Si un campus aparece en <em>Falta configurar horarios</em>, no se pueden calcular sus faltantes: hay que cargar sus días y horas de encuentro.</p>
      </section>

      <section id="corregir" aria-labelledby="corregir-t" className={card}>
        <h2 id="corregir-t" className={h2}>5. Corregir un dato ya aprobado</h2>
        <p>Romi, a cargo del seguimiento, corrige una cifra aprobada directamente, sin que el campus reenvíe el reporte: por ejemplo, Auditorio quedó en 15 y era 20. Rubén y Cami también pueden hacerlo si lo detectan al revisar el reporte final.</p>
        <ol className={ol}>
          <li>Abre {go('registros', 'Registros')} y busca el reporte por campus, encuentro, predicador o fecha.</li>
          <li>Pulsa <strong>Corregir</strong> al final de la fila.</li>
          <li>El formulario muestra <em>Estás corrigiendo un reporte ya aprobado</em> y las últimas correcciones.</li>
          <li>Cambia la cifra y pulsa <strong>Guardar cambios</strong>.</li>
        </ol>
        <ul className={ul}>
          <li>El reporte <strong>sigue aprobado</strong> y los indicadores se actualizan de inmediato.</li>
          <li>Queda registrado quién corrigió, cuándo y el valor anterior y el nuevo (<em>Auditorio 15 → 20</em>).</li>
          <li>El reporte se marca como <strong>Corregido</strong> en Registros y en los registros recientes.</li>
        </ul>
        <p>Antes de corregir, confirma el dato con el campus: la corrección no le avisa a nadie. Los históricos con solo mes conocido no se corrigen desde el formulario.</p>
      </section>

      <section id="notas" aria-labelledby="notas-t" className={card}>
        <h2 id="notas-t" className={h2}>6. Notas de contexto</h2>
        <p>Una nota explica una semana con volumen inusual (Navidad, una campaña, un corte) para que nadie lea el salto como un error. La semana queda <strong className="text-red-700">en rojo</strong> y no entra en la base de las proyecciones.</p>
        <ol className={ol}>
          <li>Abre <strong>Control de reportes</strong> o <strong>Evolución</strong> y baja a <strong>Notas de contexto</strong>.</li>
          <li>Pulsa <strong>Agregar nota</strong>.</li>
          <li>Elige el <strong>Campus</strong>, o <strong>Todos los campus</strong> si la semana fue especial en todos.</li>
          <li>Elige cualquier día de la semana: se guarda de lunes a domingo.</li>
          <li>Escribe qué pasó, en una o dos frases. Ejemplo: <em>Semana de Navidad: encuentro especial con invitados, la asistencia se duplicó.</em></li>
          <li>Deja marcada <strong>Volumen inusual</strong> y pulsa <strong>Guardar nota</strong>.</li>
        </ol>
        <p>Dónde se ve la nota: en el Resumen, en Evolución (barra roja con ⚠), en Proyecciones (semana roja fuera de la base), en Control de reportes y en el reporte semanal por correo.</p>
        <p>Hay una nota por campus y semana; si escribes otra, reemplaza la anterior. El lápiz la edita y la papelera la elimina, previa confirmación. Sin la casilla Volumen inusual la nota se muestra en gris y la semana sí entra en las proyecciones.</p>
      </section>

      <section id="indicadores" aria-labelledby="indicadores-t" className={card}>
        <h2 id="indicadores-t" className={h2}>7. Leer los indicadores</h2>
        <p>Los indicadores usan solo reportes aprobados, y todas las vistas comparten los filtros de arriba: <strong>Período</strong>, <strong>País</strong>, <strong>Campus</strong> y <strong>Registros</strong> (encuentros, eventos o ambos). Las fechas siguen la hora de Chile.</p>
        <Table head={['Vista', 'Para qué sirve', 'Qué mirar']} rows={[
          ['Resumen', 'Las cifras del período frente al período anterior', 'Asistencias, decisiones de fe, voluntarios y personas nuevas (con en cuántos reportes se informó)'],
          ['Control de reportes', 'Lo que falta, lo que espera revisión y lo aprobado', 'Faltantes por campus y semana; notas de contexto'],
          ['Reporte semanal', 'El informe de todos los campus, lunes a domingo', 'Comparación con la semana anterior, personas nuevas frente a P.A.J.'],
          ['Campus', 'Cada campus por país', 'Asistencias, promedio por encuentro, decisiones, personas nuevas'],
          ['Evolución', 'Tendencia por año, mes o semana', 'Barras rojas = semanas con nota de volumen inusual'],
          ['Proyecciones', 'Escenarios de las próximas 4 semanas por campus', 'Base y escenarios ±5 % a ±20 %; semanas rojas fuera de la base'],
          ['Calidad de datos', 'Qué tan completos están los reportes', 'Campos sin informar y meses sin registros'],
          ['Registros', 'El detalle de cada reporte', 'Buscar, revisar personas nuevas y Corregir'],
          ['Equipo', 'Quién administra el módulo', 'Ver o cambiar accesos'],
        ]} />
        <p><strong>Proyecciones</strong> necesita reportes en al menos 6 de las últimas 8 semanas cerradas y en las 2 más recientes. La base es la mediana de la asistencia semanal multiplicada por 4. Son escenarios para planificar, no una predicción: valida campañas y cambios de horario con cada campus.</p>
        <p>Las asistencias son participaciones, no personas únicas: alguien que viene dos domingos cuenta dos veces. Una baja también puede ser un reporte que falta; revisa Control de reportes antes de interpretarla.</p>
      </section>

      <section id="semanal" aria-labelledby="semanal-t" className={card}>
        <h2 id="semanal-t" className={h2}>8. Reporte semanal</h2>
        <p>{go('reporte-semanal', 'Reporte semanal')} arma solo el informe de todos los campus que antes se hacía a mano: encuentros por día, cada campus frente a la semana anterior, personas nuevas frente a P.A.J. y las notas de contexto en rojo.</p>
        <ol className={ol}>
          <li>Abre <strong>Reporte semanal</strong>. Muestra la semana en curso; <strong>Ver semana cerrada</strong> abre la última semana completa.</li>
          <li>Revisa <strong>Pendientes antes de enviar</strong>: los encuentros sin reporte o sin aprobar salen marcados (S/R, P/R, Obs.) y no suman. <strong>Ver en Control de reportes →</strong> lleva a completarlos.</li>
          <li>Si hace falta, marca <strong>Sumar también los reportes por revisar</strong> (el informe lo dice en su encabezado).</li>
          <li><strong>Descargar Excel</strong> o <strong>Imprimir o guardar PDF</strong> para compartirlo.</li>
          <li><strong>Enviar por correo</strong>: la lista de destinatarios queda guardada para la próxima vez.</li>
        </ol>
        <p>Envíalo con la semana cerrada: mientras la semana está en curso, el informe avisa que las cifras pueden cambiar.</p>
      </section>

      <section id="equipo" aria-labelledby="equipo-t" className={card}>
        <h2 id="equipo-t" className={h2}>9. Administrar el equipo</h2>
        <p>{go('equipo', 'Estadísticas → Equipo')} muestra quién registra y aprueba en cada campus, y quién administra todo. Dar o quitar acceso lo hace un administrador del sistema.</p>
        <ol className={ol}>
          <li>En <strong>Dar acceso a una persona</strong>, escribe al menos 2 letras del nombre o del correo.</li>
          <li><strong>Asignar a un campus</strong>: elige el campus y sus funciones. <strong>Lidera</strong>, <strong>Administra</strong>, <strong>Pastorea</strong> y <strong>Equipo de Conexión</strong> marcan las más comunes. Se suman a su rol y solo valen en ese campus.</li>
          <li><strong>Administrar todo</strong>: para el equipo que ve todos los campus. Si tenía otro rol, lo reemplaza y la pantalla lo avisa.</li>
          <li>La persona recarga la página o vuelve a entrar para ver los cambios.</li>
        </ol>
        <p>Al asignar un campus distinto al de su perfil, la persona cambia de campus en toda la intranet. Si después lo cambia por su cuenta, sus funciones quedan <strong>en pausa</strong> hasta volver a asignarla.</p>
        <p>Quitar la administración: <strong>Quitar acceso</strong> junto a la persona y <strong>Sí, quitar</strong>. Vuelve al rol básico de usuario.</p>
        <p>Los administradores del sistema ya tienen acceso total y aparecen como <em>Acceso total (administrador)</em>: no se agregan. Para pedir acceso, manda al grupo tu nombre y el correo con que entras.</p>
      </section>

      <section id="rutina" aria-labelledby="rutina-t" className={card}>
        <h2 id="rutina-t" className={h2}>10. Rutina semanal</h2>
        <p>Romi deja los datos listos el lunes; Rubén y Cami cierran y envían el reporte el martes.</p>
        <Table head={['Cuándo', 'Quién', 'Qué hacer']} rows={[
          ['Lunes', 'Romi', 'En Control de reportes, revisar los faltantes de la semana cerrada y pedirlos a cada campus'],
          ['Lunes', 'Romi', 'Recordar a los administradores de campus que aprueben lo que está Por revisar'],
          ['Lunes', 'Romi', 'Confirmar las inconsistencias con el campus, corregirlas y agregar notas de contexto a las semanas inusuales'],
          ['Martes', 'Rubén y Cami', 'Revisar el Reporte semanal sin pendientes, analizarlo y enviarlo por correo'],
          ['Una vez al mes', 'Rubén y Cami', 'Revisar Calidad de datos y Proyecciones por campus'],
        ]} />
        <p>Una corrección hecha después del envío deja desactualizado el reporte ya enviado: avísenlo en el grupo.</p>
      </section>

      <section id="problemas" aria-labelledby="problemas-t" className={card}>
        <h2 id="problemas-t" className={h2}>11. Problemas frecuentes</h2>
        <Table head={['Problema', 'Qué hacer']} rows={[
          ['No puedo entrar o no veo Estadísticas', 'Recupera tu acceso con Olvidé mi contraseña; si sigue, pantallazo al grupo con tu correo'],
          ['No veo Equipo ni todos los campus', 'Recarga o vuelve a entrar; si sigue, pantallazo al grupo'],
          ['«Este reporte ya se registró»', 'Ese encuentro ya tiene reporte en esa fecha: ábrelo desde Registros o Control de reportes'],
          ['Un reporte no aparece en los indicadores', 'Está Por revisar u Observado: falta que el administrador del campus lo apruebe'],
          ['Un campus no tiene faltantes calculados', 'Faltan sus días y horas de encuentro en la configuración del campus'],
          ['Proyecciones dice «Sin estimación disponible»', 'Faltan reportes en las últimas 8 semanas: complétalos en Control de reportes'],
          ['Una cifra aprobada está mal', 'Registros → Corregir (sección 5)'],
        ]} />
      </section>

      <section id="conexion" aria-labelledby="conexion-t" className={card}>
        <h2 id="conexion-t" className={h2}>12. Reporte de Conexión</h2>
        <p>En {go('conexion', 'Conexión')}, el equipo de cada campus registra una vez por semana a las personas que llegaron por primera vez.</p>
        <ol className={ol}>
          <li>Elige la semana. Aparecen los encuentros del campus, sin los de oración.</li>
          <li>En cada encuentro, <strong>Agregar persona</strong>: quién es y cómo llegó. El nombre es opcional. Si no llegó nadie, marca <strong>Sin nuevos</strong>.</li>
          <li>Completa <strong>Paso 1</strong>, <strong>Paso 2</strong> y los líderes. Los totales se suman solos.</li>
          <li><strong>Guardar avance</strong> permite seguir después. <strong>Enviar reporte</strong> lo pasa al administrador del campus, que lo sube o lo devuelve con una observación.</li>
        </ol>
        <p>Solo lo subido aparece en Resumen y Campus. Las personas nuevas de Conexión y las del reporte general son el mismo dato registrado por dos equipos: se comparan, no se suman.</p>
        <p>Aprueba el administrador del campus o quien tenga el permiso «Aprobar» de Conexión, que no incluye los reportes generales. Los nombres solo los ven el equipo de Conexión y quien aprueba.</p>
      </section>
    </article>
  );
}
