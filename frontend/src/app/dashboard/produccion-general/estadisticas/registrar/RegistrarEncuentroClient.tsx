'use client';

// Registro de encuentros y eventos desde la intranet: asistencia por categoría,
// voluntarios por área y decisiones. Reemplaza el reporte por tareas de Asana.
// Los nombres siguen el formato del historial («Encuentro Domingo 09:00 hrs»)
// para que el panel de Estadísticas compare encuentros nuevos y antiguos.

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api';
import { useAuthStore } from '@/lib/store/auth.store';
import { usePermissions } from '@/hooks/usePermissions';
import { useReporterMode } from '@/hooks/useReporterMode';
import { useAllCampuses, type Campus } from '@/hooks/useCampus';
import { useActiveArmCatalogos } from '@/hooks/useArmCatalogos';
import { isPrayerReport, PRAYER_VOLUNTEERS, mergeReportFields, validateReport, atypicalAttendance, asksNewPeople } from '@/lib/encuentro-report';
import {
  useEliminarRegistro, useGuardarRegistro, usePendientesReporte, useRegistrosRecientes, useRevision, useReporteExistente,
  type EncuentroPendiente, type RegistroEncuentro, type RegistroInput, type ReporteExistente,
} from '@/hooks/useRegistrosEncuentros';
import { ReporteDialog } from './ReporteDialog';
import { PorRegistrar } from './PorRegistrar';

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MODALIDADES = ['Presencial', 'Presencial+Online', 'Online'] as const;
const OTRO = '__otro__';

const inputCls = 'w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 focus:outline-emerald-500';
const labelCls = 'grid gap-1.5 text-xs font-semibold text-slate-600';

function todayInSantiago() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}
function nowTimeInSantiago() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
}
const ESTADO_LABEL = { enviado: 'Por revisar', observado: 'Devuelto con observación', subido: 'Subido a Estadísticas' } as const;
function weekday(fecha: string) {
  const d = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(d.getTime()) ? '' : DAYS[d.getDay()];
}
function mondayOf(fecha: string) {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
function hhmm(hora: string) {
  const m = /(\d{1,2})[:.](\d{2})/.exec(hora ?? '');
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : hora;
}
function shortDate(fecha: string) {
  const d = new Date(`${String(fecha).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString('es-CL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}
function newKey() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}
const toNum = (v: string) => (v.trim() === '' ? undefined : Math.max(0, Math.round(Number(v))));
const sum = (r: Record<string, string>) => Object.values(r).reduce((n, v) => n + (toNum(v) ?? 0), 0);

/** Encuentros del campus para ese día, según sus horarios, con el nombre del historial. */
function encuentrosDelDia(campus: Campus | undefined, fecha: string) {
  const dia = weekday(fecha);
  return (campus?.schedules ?? [])
    .filter((s) => s.dia === dia)
    .sort((a, b) => hhmm(a.hora).localeCompare(hhmm(b.hora)))
    .map((s) => ({
      hora: hhmm(s.hora),
      label: s.fichaType === 'oracion' ? `Encuentro Oración ${dia} ${hhmm(s.hora)} hrs` : `Encuentro ${dia} ${hhmm(s.hora)} hrs`,
    }));
}

interface FormState {
  id?: string;
  key: string;
  tipo: 'encuentro' | 'evento';
  fecha: string;
  encuentroSel: string;
  encuentroOtro: string;
  modalidad: string;
  predicador: string;
  mensaje: string;
  lideres: string;
  adm: string;
  extra: boolean;
  eventoNombre: string;
  eventoHora: string;
  eventoDesc: string;
  aceptoPresencial: string;
  aceptoOnline: string;
  espectadores: string;
  asistencia: Record<string, string>;
  voluntarios: Record<string, string>;
  nuevos: string;
  /** Estado y correcciones del reporte que se está editando. */
  estado?: RegistroEncuentro['estado'];
  correcciones?: RegistroEncuentro['correcciones'];
}

const emptyForm = (fecha = todayInSantiago()): FormState => ({
  key: newKey(), tipo: 'encuentro', fecha, encuentroSel: '', encuentroOtro: '', modalidad: 'Presencial',
  predicador: '', mensaje: '', lideres: '', adm: '', extra: false, eventoNombre: '', eventoHora: '', eventoDesc: '',
  aceptoPresencial: '', aceptoOnline: '', espectadores: '', asistencia: {}, voluntarios: {}, nuevos: '',
});

const shortDateTime = (iso: string) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });

const asText = (r?: Record<string, number>) => Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => [k, String(v ?? '')]));

/** Predicador según la ficha técnica publicada de ese encuentro, si existe. */
function usePredicadorDeFicha(campusId: number | undefined, fecha: string, hora: string | undefined) {
  const week = useQuery<any[]>({
    queryKey: ['fichas', 'public-week', mondayOf(fecha)],
    queryFn: () => api.get('/fichas/public/week', { params: { start: mondayOf(fecha) } }).then((r) => r.data),
    enabled: !!campusId && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && !!hora,
    staleTime: 5 * 60 * 1000,
  });
  const match = (week.data ?? []).find((f) =>
    String(f.campusId) === String(campusId)
    && new Date(f.date).toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }) === fecha
    && (f.encuentros ?? []).some((e: any) => hhmm(e.time) === hora));
  const ficha = useQuery<any>({
    queryKey: ['fichas', 'public', match?.fichaId ?? match?.document_id],
    queryFn: () => api.get(`/fichas/public/${match.fichaId ?? match.document_id}`).then((r) => r.data),
    enabled: !!match,
    staleTime: 5 * 60 * 1000,
  });
  if (!ficha.data) return null;
  const enc = (ficha.data.encuentros ?? []).find((e: any) => hhmm(e.time) === hora);
  const row = (ficha.data.sections?.pastoral?.rows ?? []).find((r: any) => /predicaci/i.test(r.label ?? ''));
  const value = row ? String((row.shared ? row.values?.shared : row.values?.[enc?.id]) ?? '').trim() : '';
  return value ? { predicador: value, ficha: ficha.data.title as string } : null;
}

export function RegistrarEncuentroClient() {
  const { isAdmin, can } = usePermissions();
  const { simple } = useReporterMode();
  const formRef = useRef<HTMLFormElement>(null);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  // Entran los líderes que registran y los administradores de campus que revisan.
  const canCreate = isAdmin || can('encuentros:create');
  // El equipo de Estadísticas corrige reportes de cualquier campus, también los ya aprobados.
  const canManage = isAdmin || can('estadisticas:manage');
  const revision = useRevision();
  const reviewCampuses = revision.data?.campusIds ?? [];
  const allowed = canCreate || canManage || reviewCampuses.length > 0;
  useEffect(() => {
    if (!canCreate && !canManage && revision.isSuccess && !reviewCampuses.length) router.replace('/dashboard');
  }, [canCreate, canManage, revision.isSuccess, reviewCampuses.length, router]);
  const allCampus = isAdmin || can('estadisticas:viewAll');
  const canEdit = isAdmin || can('encuentros:edit');
  const canDelete = isAdmin || can('encuentros:delete');
  const isReviewer = (r: RegistroEncuentro) => r.campusId != null && reviewCampuses.includes(Number(r.campusId));
  const isOwn = (r: RegistroEncuentro) => r.registradoPor?.uid != null && String(r.registradoPor.uid) === String(user?.id);
  /** Lo subido solo lo toca el administrador; antes, quien edita en el campus o quien lo envió. */
  const puedeEditar = (r: RegistroEncuentro) => canManage || isReviewer(r) || (r.estado !== 'subido' && (canEdit || isOwn(r)));
  const puedeEliminar = (r: RegistroEncuentro) => isReviewer(r) || (r.estado !== 'subido' && canDelete);

  const { data: campuses = [] } = useAllCampuses();
  const activeCampuses = campuses.filter((c) => c.isActive);
  const [campusId, setCampusId] = useState<number | undefined>(undefined);
  useEffect(() => { if (campusId == null && user?.campusId) setCampusId(Number(user.campusId)); }, [user?.campusId, campusId]);
  const campus = campuses.find((c) => c.id === campusId);

  const { data: asistenciaCat = [] } = useActiveArmCatalogos('asistencia');
  const { data: voluntariosCat = [] } = useActiveArmCatalogos('voluntarios');
  const asistenciaKeys = asistenciaCat.filter((c) => !campus?.asistenciaCategoriaKeys?.length || campus.asistenciaCategoriaKeys.includes(c.key));
  const voluntariosKeys = voluntariosCat.filter((c) => !campus?.voluntarioCategoriaKeys?.length || campus.voluntarioCategoriaKeys.includes(c.key));

  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (notice) {
      noticeRef.current?.scrollIntoView({ block: 'center' });
      noticeRef.current?.focus({ preventScroll: true });
    }
  }, [notice]);
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const opciones = useMemo(() => encuentrosDelDia(campus, form.fecha), [campus, form.fecha]);
  const horaSel = opciones.find((o) => o.label === form.encuentroSel)?.hora;
  const encuentroLabel = form.encuentroSel === OTRO ? form.encuentroOtro.trim() : form.encuentroSel;
  const prayer = isPrayerReport(form.tipo, encuentroLabel);
  const savedExtras = !!(form.predicador || form.mensaje || Number(form.aceptoPresencial) || Number(form.aceptoOnline)
    || Object.entries(form.asistencia).some(([k,v]) => k !== 'auditorio' && Number(v) > 0)
    || Object.entries(form.voluntarios).some(([k,v]) => !PRAYER_VOLUNTEERS.some(c => c.key === k) && Number(v) > 0));
  const fullReport = !prayer || form.extra || savedExtras;
  const displayedAsistencia = prayer ? (fullReport ? mergeReportFields([{key: 'auditorio', label: 'Auditorio'}], asistenciaKeys) : [{key: 'auditorio', label: 'Auditorio'}]) : asistenciaKeys;
  const displayedVoluntarios = prayer ? (fullReport ? mergeReportFields(voluntariosKeys, PRAYER_VOLUNTEERS) : PRAYER_VOLUNTEERS) : voluntariosKeys;
  const showNuevos = asksNewPeople({ modalidad: form.modalidad, fullReport });
  const sugerido = usePredicadorDeFicha(form.tipo === 'encuentro' && !prayer ? campus?.id : undefined, form.fecha, horaSel);
  useEffect(() => {
    if (sugerido && !form.predicador && !prayer) set({ predicador: sugerido.predicador });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sugerido?.predicador]);

  const registros = useRegistrosRecientes(allCampus ? campus?.name : undefined);
  const pendientesQ = usePendientesReporte(canCreate);
  const pendientes = (pendientesQ.data?.pendientes ?? []).filter((p) => !allCampus || !campus || p.campusId === campus.id);
  const revisar = (pendientesQ.data?.revisar ?? []).filter((r) => !allCampus || !campus || r.campusId === campus.id);

  /** Abre el formulario con un encuentro pendiente ya elegido. */
  function reportar(p: Pick<EncuentroPendiente, 'campusId' | 'fecha' | 'encuentro'>) {
    const target = allCampus ? campuses.find((c) => c.id === p.campusId) ?? campus : campus;
    if (allCampus && target) setCampusId(target.id);
    // Si el nombre no está entre los horarios de ese día, queda escrito en «Otro».
    const known = encuentrosDelDia(target, p.fecha).some((o) => o.label === p.encuentro);
    setForm({ ...emptyForm(p.fecha), encuentroSel: known ? p.encuentro : OTRO, encuentroOtro: known ? '' : p.encuentro });
    setErrors({});
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Enlaces desde el Inicio: ?fecha=AAAA-MM-DD&encuentro=…&campus=ID
  const params = useSearchParams();
  const appliedParams = useRef(false);
  useEffect(() => {
    if (appliedParams.current || !campuses.length) return;
    const fecha = params?.get('fecha'), encuentro = params?.get('encuentro'), campusParam = Number(params?.get('campus'));
    const editarId = params?.get('editar');
    if (editarId) void editarPorId(editarId);
    else if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && encuentro) {
      reportar({ fecha, encuentro, campusId: Number.isFinite(campusParam) && campusParam > 0 ? campusParam : Number(user?.campusId) });
    }
    appliedParams.current = true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campuses.length]);

  async function editarPorId(id?: string) {
    if (!id) return;
    try {
      const record = (registros.data ?? []).find((r) => r.id === id) ?? (await api.get(`/encuentros/${id}`)).data;
      editar(record);
    } catch (err) {
      setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo abrir el registro') });
    }
  }
  const guardar = useGuardarRegistro();
  const eliminar = useEliminarRegistro();

  const online = /online|virtual/i.test(form.modalidad);
  const eventoLabel = form.eventoNombre.trim() ? `${form.eventoNombre.trim()}${form.eventoHora ? ` ${form.eventoHora} hrs` : ''}` : '';
  const existente = useReporteExistente({campus: campus?.name, fecha: form.fecha, encuentro: form.tipo === 'evento' ? eventoLabel : encuentroLabel, tipo: form.tipo}, canCreate && !form.id);
  const yaRegistrado = !!existente.data?.existente;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const clearError = (...keys: string[]) => setErrors((e) => {
    if (!keys.some((k) => k in e)) return e;
    const next = { ...e };
    keys.forEach((k) => delete next[k]);
    return next;
  });
  // Ventana «este reporte ya se registró»: aparece al elegir un encuentro que ya
  // tiene reporte (lo responde la base) o si la API rechaza el envío por duplicado.
  const [duplicado, setDuplicado] = useState<ReporteExistente | null>(null);
  const avisado = useRef<string | null>(null);
  useEffect(() => {
    const r = existente.data?.existente;
    if (!r || avisado.current === r.id) return;
    avisado.current = r.id;
    setDuplicado(r);
  }, [existente.data?.existente]);
  const [atipico, setAtipico] = useState<{ asistentes: number; tipico: number } | null>(null);
  const registroDuplicado = duplicado ? (registros.data ?? []).find((r) => r.id === duplicado.id) : undefined;
  function cerrarDuplicado() {
    setDuplicado(null);
    if (form.tipo === 'encuentro') {
      avisado.current = null;
      set({ encuentroSel: '', encuentroOtro: '' });
    }
  }


  function editar(r: RegistroEncuentro) {
    if (r.fechaPrecision === 'mes') {
      setNotice({ ok: false, text: 'Este reporte histórico solo tiene mes conocido. No se edita como un encuentro con día exacto.' });
      return;
    }
    const recordCampus = campuses.find((c) => c.id === Number(r.campusId));
    if (recordCampus) setCampusId(recordCampus.id);
    const fecha = String(r.fecha).slice(0, 10);
    const known = encuentrosDelDia(recordCampus ?? campus, fecha).some((o) => o.label === r.encuentro);
    const horaEvento = /(\d{2}:\d{2}) hrs$/.exec(r.eventoNombre ?? '')?.[1] ?? '';
    setForm({
      ...emptyForm(fecha), id: r.id, tipo: r.tipo, fecha,
      encuentroSel: r.tipo === 'encuentro' ? (known ? r.encuentro : OTRO) : '',
      encuentroOtro: r.tipo === 'encuentro' && !known ? r.encuentro : '',
      modalidad: r.modalidad || 'Presencial', predicador: r.predicador ?? '', mensaje: r.mensaje ?? '',
      lideres: r.lideres ?? '', adm: r.adm ?? '',
      eventoNombre: (r.eventoNombre ?? '').replace(/\s*\d{2}:\d{2} hrs$/, ''), eventoHora: horaEvento, eventoDesc: r.eventoDesc ?? '',
      aceptoPresencial: String(r.presencial?.acepto ?? ''), aceptoOnline: String(r.online?.acepto ?? ''), espectadores: String(r.online?.espectadores ?? ''),
      asistencia: asText(r.asistencia), voluntarios: asText(r.voluntarios),
      nuevos: r.nuevos == null ? '' : String(r.nuevos), estado: r.estado, correcciones: r.correcciones,
    });
    setErrors({});
    setDuplicado(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function borrar(r: RegistroEncuentro) {
    if (!window.confirm(`¿Eliminar el registro «${r.encuentro}» del ${shortDate(r.fecha)}? No se puede deshacer.`)) return;
    try {
      await eliminar.mutateAsync(r.id);
      setNotice({ ok: true, text: 'Registro eliminado.' });
      if (form.id === r.id) setForm(emptyForm(form.fecha));
    } catch (err) {
      setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo eliminar el registro') });
    }
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (yaRegistrado && existente.data?.existente) return setDuplicado(existente.data.existente);
    const found = validateReport({
      tipo: form.tipo, isNew: !form.id, fecha: form.fecha, today: todayInSantiago(), nowTime: nowTimeInSantiago(),
      encuentro: encuentroLabel, hora: horaSel, eventoNombre: form.eventoNombre, eventoHora: form.eventoHora,
      modalidad: form.modalidad, fullReport, prayer, predicador: form.predicador,
      aceptoPresencial: form.aceptoPresencial, aceptoOnline: form.aceptoOnline, espectadores: form.espectadores,
      asistencia: form.asistencia, voluntarios: form.voluntarios, nuevos: form.nuevos,
      fields: { asistencia: displayedAsistencia.map((c) => c.key), voluntarios: displayedVoluntarios.map((c) => c.key) },
    });
    if (!campus) found.campus = 'Elige el campus';
    setErrors(found);
    const keys = Object.keys(found);
    if (keys.length) {
      setNotice({ ok: false, text: keys.length === 1 ? 'Revisa el campo marcado en rojo.' : `Revisa los ${keys.length} campos marcados en rojo.` });
      // Lleva al primer campo con error, en el orden del formulario.
      requestAnimationFrame(() => {
        const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        first?.scrollIntoView({ block: 'center' });
        first?.focus({ preventScroll: true });
      });
      return;
    }
    // Un cero de más o de menos al digitar: se pide confirmar antes de enviar.
    const asistentes = sum(form.asistencia);
    const historial = (registros.data ?? []).filter((r) => r.id !== form.id && r.encuentro === encuentroLabel && Number(r.campusId) === campus?.id).map((r) => r.totalAsistencia ?? 0);
    const raro = form.tipo === 'encuentro' ? atypicalAttendance(asistentes, historial) : null;
    if (raro) return setAtipico({ asistentes, tipico: raro.tipico });
    void guardarReporte();
  }

  async function guardarReporte() {
    setAtipico(null);
    if (!campus) return;
    const nums = (r: Record<string, string>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, toNum(v)]).filter(([, v]) => v !== undefined)) as Record<string, number>;
    const payload: RegistroInput = {
      tipo: form.tipo, campus: campus.name, fecha: form.fecha,
      modalidad: form.modalidad, predicador: form.predicador.trim(), mensaje: form.mensaje.trim(),
      lideres: form.lideres.trim(), adm: form.adm.trim(),
      ...(form.tipo === 'encuentro'
        ? { encuentro: encuentroLabel }
        : { encuentro: eventoLabel, eventoNombre: eventoLabel, eventoHorario: eventoLabel, eventoDesc: form.eventoDesc.trim() }),
      presencial: { acepto: toNum(form.aceptoPresencial) ?? 0 },
      online: online ? { acepto: toNum(form.aceptoOnline) ?? 0, espectadores: toNum(form.espectadores) ?? 0 } : { acepto: 0, espectadores: 0 },
      asistencia: nums(form.asistencia),
      voluntarios: nums(form.voluntarios),
      ...(showNuevos && toNum(form.nuevos) !== undefined ? { nuevos: toNum(form.nuevos) } : {}),
      idempotencyKey: form.key,
    };
    try {
      await guardar.mutateAsync({ ...payload, id: form.id });
      const nombre = `${form.tipo === 'encuentro' ? encuentroLabel : eventoLabel} · ${shortDate(form.fecha)}`;
      setNotice({ ok: true, text: form.id ? (form.estado === 'subido' ? `Corrección guardada: ${nombre}. El reporte sigue aprobado y el cambio quedó registrado.` : `Cambios guardados: ${nombre}.`) : `Reporte enviado: ${nombre}. Queda por revisar hasta que el administrador del campus lo suba.` });
      setForm(emptyForm(form.fecha));
      setErrors({});
    } catch (err) {
      const dup = (err as any)?.response?.status === 409 ? (err as any)?.response?.data?.details?.existente as ReporteExistente | undefined : undefined;
      if (dup) {
        avisado.current = dup.id;
        setDuplicado(dup);
        return;
      }
      setNotice({ ok: false, text: apiErrorMessage(err, 'No se pudo guardar el registro') });
    }
  }

  if (!allowed) return revision.isError ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">No se pudieron verificar los permisos. <button onClick={() => void revision.refetch()} className="underline">Reintentar</button></p> : null;

  // El error queda fuera del nombre del campo (aria-hidden) y se lee como descripción.
  const fieldError = (field: string) => errors[field] ? <span id={`err-${field}`} aria-hidden="true" className="stats-field-error">{errors[field]}</span> : null;
  const invalid = (field: string, group?: string) => {
    const key = errors[field] ? field : group && errors[group] ? group : null;
    return key ? { 'aria-invalid': true as const, 'aria-describedby': `err-${key}` } : {};
  };
  // Cada cifra es una fila: nombre a la izquierda y casilla a la derecha, en una lista compacta.
  const numberInput = (value: string, onChange: (v: string) => void, label: string, field: string, group?: string) => (
    <label key={field} className={`stats-row-field ${errors[field] || (group && errors[group]) ? 'stats-field-invalid' : ''}`}>
      <span>{label}</span>
      <input type="number" inputMode="numeric" min={0} step={1} value={value} placeholder="—" className={inputCls} {...invalid(field, group)}
        onChange={(e) => { onChange(e.target.value); clearError(field, ...(group ? [group] : [])); }} />
      {fieldError(field)}
    </label>
  );
  const figuresTitle = fullReport ? (online ? (showNuevos ? 'Decisiones, personas nuevas y online' : 'Decisiones y online') : 'Decisiones y personas nuevas') : 'Participación online';
  // Nombre legible de cada campo corregido.
  const fieldName = (campo: string) => {
    const [group, k] = campo.split('.');
    if (group === 'asistencia') return `Asistencia · ${asistenciaCat.find((c) => c.key === k)?.label ?? k}`;
    if (group === 'voluntarios') return `Voluntarios · ${voluntariosCat.find((c) => c.key === k)?.label ?? k}`;
    return ({ 'presencial.acepto': 'Aceptaron a Jesús (presencial)', 'online.acepto': 'Aceptaron a Jesús (online)', 'online.espectadores': 'Espectadores online', nuevos: 'Personas nuevas' } as Record<string, string>)[campo] ?? campo.charAt(0).toUpperCase() + campo.slice(1);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10">
      <header className="stats-register-header">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700">Estadísticas · {campus?.name ?? 'Tu campus'}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{form.id ? 'Editar registro' : 'Registrar encuentro'}</h1>
        </div>
        {!simple && <nav aria-label="Accesos de estadísticas" className="stats-register-links">
          {!form.id && <Link href="/dashboard/produccion-general/estadisticas/operacion">Control semanal{!pendientesQ.isError && pendientes.length ? ` · ${pendientes.length} faltantes` : ''}</Link>}
          <Link href="/dashboard/produccion-general/estadisticas">Ver estadísticas</Link>
        </nav>}
      </header>

      {notice && (
        <div ref={noticeRef} tabIndex={-1} role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
          {notice.text}
        </div>
      )}

      {simple && !form.id && <PorRegistrar pendientes={pendientes} cargando={pendientesQ.isLoading} error={pendientesQ.isError}
        elegido={`${form.fecha}|${encuentroLabel}`} onRetry={() => void pendientesQ.refetch()}
        onElegir={(p) => { reportar(p); requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })); }} />}

      {!canCreate && !form.id ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Para registrar encuentros necesitas el permiso «Registrar nuevos encuentros». Revisa los reportes del campus en <Link href="/dashboard/produccion-general/estadisticas/revisar" className="font-semibold text-emerald-700 underline">Revisar reportes</Link>.</p>
      ) : (
      <form ref={formRef} onSubmit={enviar} noValidate className="stats-register-form space-y-4">
        <section className="stats-register-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">Datos del encuentro</h2>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Tipo de registro">
              {(['encuentro', 'evento'] as const).map((t) => (
                <button key={t} type="button" role="radio" aria-checked={form.tipo === t} disabled={!!form.id}
                  onClick={() => set({ tipo: t })}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${form.tipo === t ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'} disabled:opacity-60`}>
                  {t === 'encuentro' ? 'Encuentro' : 'Evento'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {allCampus && (
              <label className={`${labelCls} col-span-2 lg:col-span-1`}>Campus
                <select className={inputCls} value={campusId ?? ''} disabled={!!form.id} {...invalid('campus')} onChange={(e) => { setCampusId(Number(e.target.value)); set({ encuentroSel: '' }); clearError('campus'); }}>
                  <option value="" disabled>Elige un campus</option>
                  {activeCampuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {fieldError('campus')}
              </label>
            )}
            <label className={labelCls}>Fecha
              <input type="date" required className={inputCls} value={form.fecha} max={todayInSantiago()} {...invalid('fecha')}
                onChange={(e) => { set({ fecha: e.target.value, encuentroSel: '' }); clearError('fecha', 'encuentro'); }} />
              {fieldError('fecha')}
            </label>
            <label className={`${labelCls} lg:order-1`}>Modalidad
              <select className={inputCls} value={form.modalidad} onChange={(e) => set({ modalidad: e.target.value })}>
                {MODALIDADES.map((m) => <option key={m} value={m}>{m === 'Presencial+Online' ? 'Presencial + Online' : m}</option>)}
              </select>
            </label>
            {form.tipo === 'encuentro' ? (
              <label className={`${labelCls} col-span-2 lg:col-span-1`}>Encuentro
                <select className={inputCls} value={form.encuentroSel} {...invalid('encuentro')} onChange={(e) => { set({ encuentroSel: e.target.value }); clearError('encuentro'); }}>
                  <option value="">{opciones.length ? 'Elige el encuentro' : `Sin horarios el ${weekday(form.fecha).toLowerCase()}`}</option>
                  {opciones.map((o) => <option key={o.label} value={o.label}>{o.label}</option>)}
                  <option value={OTRO}>Otro (escribir)</option>
                </select>
                {form.encuentroSel !== OTRO && fieldError('encuentro')}
              </label>
            ) : (
              <>
                <label className={`${labelCls} col-span-2 lg:col-span-1`}>Nombre del evento
                  <input className={inputCls} value={form.eventoNombre} {...invalid('eventoNombre')} onChange={(e) => { set({ eventoNombre: e.target.value }); clearError('eventoNombre'); }} placeholder="Ej: Fiestas Patrias" />
                  {fieldError('eventoNombre')}
                </label>
                <label className={labelCls}>Hora
                  <input type="time" className={inputCls} value={form.eventoHora} {...invalid('eventoHora')} onChange={(e) => { set({ eventoHora: e.target.value }); clearError('eventoHora'); }} />
                  {fieldError('eventoHora')}
                </label>
              </>
            )}
            {form.tipo === 'encuentro' && form.encuentroSel === OTRO && (
              <label className={`${labelCls} col-span-2 lg:col-span-1`}>Nombre del encuentro
                <input className={inputCls} value={form.encuentroOtro} {...invalid('encuentro')} onChange={(e) => { set({ encuentroOtro: e.target.value }); clearError('encuentro'); }} placeholder={`Ej: Encuentro ${weekday(form.fecha)} 16:30 hrs`} />
                {fieldError('encuentro')}
              </label>
            )}
            {fullReport && <><label className={`${labelCls} lg:order-2`}>Predicador
              <input className={inputCls} value={form.predicador} {...invalid('predicador')} onChange={(e) => { set({ predicador: e.target.value }); clearError('predicador'); }} />
              {fieldError('predicador')}
              {sugerido && <span className="text-[11px] font-normal text-slate-500">Según la ficha «{sugerido.ficha}»</span>}
            </label>
            <label className={`${labelCls} lg:order-2`}>Mensaje
              <input className={inputCls} value={form.mensaje} onChange={(e) => set({ mensaje: e.target.value })} placeholder="Título" />
            </label></>}
            {form.tipo === 'evento' && (
              <label className={`${labelCls} col-span-2 lg:col-span-3 lg:order-3`}>Descripción
                <input className={inputCls} value={form.eventoDesc} onChange={(e) => set({ eventoDesc: e.target.value })} />
              </label>
            )}
          </div>
          {form.id && (registros.data ?? []).find((r) => r.id === form.id)?.estado === 'observado' && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800"><strong>Observación:</strong> {(registros.data ?? []).find((r) => r.id === form.id)?.observacion}. Al guardar, el reporte vuelve a quedar por revisar.</p>
          )}
          {form.id && form.estado === 'subido' && (
            <div className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-900">
              <p><strong>Estás corrigiendo un reporte ya aprobado.</strong> Seguirá aprobado y el cambio quedará registrado con tu nombre.</p>
              {(form.correcciones?.length ?? 0) > 0 && (
                <ul className="mt-1.5 space-y-0.5" aria-label="Correcciones anteriores">
                  {form.correcciones!.slice(-3).reverse().map((c, i) => (
                    <li key={i}>{shortDateTime(c.fecha)} · {c.por.email}: {c.cambios.map((x) => `${fieldName(x.campo)} ${x.antes ?? '—'} → ${x.despues ?? '—'}`).join(' · ')}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {yaRegistrado && (
            <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Este reporte ya se registró. Revísalo con tu administrador de campus. <button type="button" onClick={() => setDuplicado(existente.data?.existente ?? null)} className="underline">Ver detalle</button></p>
          )}
        </section>

        {prayer && <section aria-label="Formato de oración" className="stats-register-card stats-register-note">
          <p className="text-sm text-slate-700"><strong>Reporte de oración:</strong> auditorio, voluntarios, participación online y responsables.</p>
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={fullReport} disabled={savedExtras} onChange={e => set({extra: e.target.checked})} />Mostrar campos adicionales</label>
          {savedExtras && <p className="text-xs text-slate-500">Hay datos adicionales ingresados; se mantienen visibles para que puedas revisarlos.</p>}
        </section>}

        <section aria-label="Cifras del encuentro" className="stats-register-card stats-figures">
          <div className="stats-figure-group">
            <div className="stats-figure-head"><h2>Asistencia</h2><span>Total {sum(form.asistencia)}</span></div>
            <div className="stats-row-list">
              {displayedAsistencia.map((c) => numberInput(form.asistencia[c.key] ?? '', (v) => set({ asistencia: { ...form.asistencia, [c.key]: v } }), c.label, `asistencia.${c.key}`))}
            </div>
            <p className="stats-figure-hint">Solo asistentes: los voluntarios van aparte.</p>
          </div>
          <div className="stats-figure-group stats-figure-tall">
            <div className="stats-figure-head"><h2>Voluntarios</h2><span>Total {sum(form.voluntarios)}</span></div>
            {errors.voluntarios && <p id="err-voluntarios" className="stats-field-error">{errors.voluntarios}</p>}
            <div className="stats-row-list">
              {displayedVoluntarios.map((c) => numberInput(form.voluntarios[c.key] ?? '', (v) => set({ voluntarios: { ...form.voluntarios, [c.key]: v } }), c.label, `voluntarios.${c.key}`, 'voluntarios'))}
            </div>
            <p className="stats-figure-hint">Cada voluntario una sola vez, en su área principal.</p>
          </div>
          {(fullReport || online) && <div className="stats-figure-group">
            <div className="stats-figure-head"><h2>{figuresTitle}</h2></div>
            <div className="stats-row-list">
              {fullReport && numberInput(form.aceptoPresencial, (v) => set({ aceptoPresencial: v }), 'Aceptaron a Jesús (presencial)', 'aceptoPresencial')}
              {showNuevos && numberInput(form.nuevos, (v) => set({ nuevos: v }), 'Personas nuevas (primera vez en el campus)', 'nuevos')}
              {fullReport && online && numberInput(form.aceptoOnline, (v) => set({ aceptoOnline: v }), 'Aceptaron a Jesús (online)', 'aceptoOnline')}
              {online && numberInput(form.espectadores, v => set({espectadores: v}), prayer ? 'Total online (espectadores)' : 'Espectadores online', 'espectadores')}
            </div>
          </div>}
        </section>

        <section className="stats-register-card space-y-3">
          <h2 className="font-bold text-slate-900">Responsables del campus</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelCls}>Líderes de voluntarios<input className={inputCls} value={form.lideres} onChange={e => set({lideres: e.target.value})} placeholder="Nombres de los líderes" /></label>
            <label className={labelCls}>Administradores de campus<input className={inputCls} value={form.adm} onChange={e => set({adm: e.target.value})} placeholder="Nombres de los administradores" /></label>
          </div>
        </section>

        <section aria-label="Resumen del reporte" className="stats-summary-strip">
          <dl>
            {[
              ['Asistentes', sum(form.asistencia)], ['Voluntarios', sum(form.voluntarios)],
              ['Total presencial', sum(form.asistencia) + sum(form.voluntarios)],
              ...(online ? [['Total online', toNum(form.espectadores) ?? 0]] : []),
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
          <p>Total presencial = asistentes + voluntarios.</p>
        </section>

        <div className="stats-form-actions flex flex-wrap justify-end gap-2">
          <p className="stats-actions-hint">Todos los campos son obligatorios: si no hubo, escribe 0. El administrador del campus revisará el reporte para incorporarlo a Estadísticas.</p>
          <p className="stats-actions-totals" aria-hidden="true">
            <span><strong>{sum(form.asistencia)}</strong> asistentes</span>
            <span><strong>{sum(form.voluntarios)}</strong> voluntarios</span>
            <span><strong>{sum(form.asistencia) + sum(form.voluntarios)}</strong> presencial</span>
          </p>
          {form.id && (
            <button type="button" onClick={() => setForm(emptyForm(form.fecha))} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600">Cancelar edición</button>
          )}
          <button type="submit" disabled={yaRegistrado || guardar.isPending} className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {guardar.isPending ? 'Guardando…' : form.id ? 'Guardar cambios' : 'Guardar registro'}
          </button>
        </div>
      </form>
      )}

      {duplicado && (
        <ReporteDialog title="Este reporte ya se registró" onClose={cerrarDuplicado}
          actions={<>
            {registroDuplicado && puedeEditar(registroDuplicado) && (
              <button type="button" onClick={() => editar(registroDuplicado)} className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-800">
                {registroDuplicado.estado === 'observado' ? 'Corregir ese reporte' : 'Abrir ese reporte'}
              </button>
            )}
            <button type="button" data-autofocus onClick={cerrarDuplicado} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white">Entendido, elegir otro</button>
          </>}>
          <p><strong>Revísalo con tu administrador de campus</strong> antes de ingresarlo de nuevo, para no duplicar las cifras.</p>
          <dl className="stats-dialog-facts">
            <div><dt>Campus</dt><dd>{duplicado.campus}</dd></div>
            <div><dt>Fecha</dt><dd className="capitalize">{shortDate(duplicado.fecha)}</dd></div>
            <div><dt>Encuentro</dt><dd>{duplicado.encuentro}</dd></div>
            <div><dt>Estado</dt><dd>{ESTADO_LABEL[duplicado.estado] ?? duplicado.estado}</dd></div>
            <div><dt>Asistentes</dt><dd>{duplicado.totalAsistencia}</dd></div>
            {duplicado.registradoPor && <div><dt>Registrado por</dt><dd>{duplicado.registradoPor}</dd></div>}
          </dl>
        </ReporteDialog>
      )}

      {atipico && (
        <ReporteDialog title="¿La asistencia está bien digitada?" onClose={() => setAtipico(null)}
          actions={<>
            <button type="button" data-autofocus onClick={() => setAtipico(null)} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white">Revisar las cifras</button>
            <button type="button" onClick={() => void guardarReporte()} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700">Sí, está correcta. Enviar</button>
          </>}>
          <p>Registraste <strong>{atipico.asistentes}</strong> asistentes. En este encuentro lo habitual es cerca de <strong>{atipico.tipico}</strong>.</p>
          <p className="text-xs text-slate-500">Revisa que no sobre ni falte un cero antes de enviar.</p>
        </ReporteDialog>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Registros recientes">
        <h2 className="font-bold text-slate-900">Registros recientes{campus ? ` · ${campus.name}` : ''}</h2>
        <p className="mb-3 text-xs text-slate-500">Últimos tres meses.</p>
        {registros.isError ? <p role="alert" className="text-sm text-red-700">No se pudieron cargar los registros. <button onClick={() => void registros.refetch()} className="underline">Reintentar</button></p>
          : registros.isLoading ? <p className="text-sm text-slate-500">Cargando…</p>
          : !(registros.data ?? []).length ? <p className="text-sm text-slate-500">Todavía no hay registros en este período.</p>
          : (
            <ul className="divide-y divide-slate-100">
              {(registros.data ?? []).slice(0, 40).map((r) => (
                <li key={r.id} className="stats-recent-row flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                  <span className="w-36 shrink-0 text-xs font-semibold capitalize text-slate-500">{shortDate(r.fecha)}</span>
                  <span className="min-w-0 flex-1 font-semibold text-slate-800">
                    {r.encuentro}
                    {r.tipo === 'evento' && <span className="ml-2 rounded-full bg-amber-50 px-2 text-[10px] font-bold uppercase text-amber-700">Evento</span>}
                    {(r.correcciones?.length ?? 0) > 0 && <span className="ml-2 rounded-full bg-sky-50 px-2 text-[10px] font-bold uppercase text-sky-700" title={`Última corrección: ${r.correcciones!.at(-1)!.por.email}`}>Corregido</span>}
                  </span>
                  <span className="text-xs text-slate-600">{r.totalAsistencia ?? 0} asistentes · {r.totalVoluntarios ?? 0} voluntarios · {(r.presencial?.acepto ?? 0) + (r.online?.acepto ?? 0)} aceptaron</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.estado === 'subido' ? 'bg-emerald-50 text-emerald-700' : r.estado === 'observado' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
                    {r.estado === 'subido' ? 'Subido' : r.estado === 'observado' ? 'Observado' : 'Por revisar'}
                  </span>
                  <span className="flex gap-1">
                    {puedeEditar(r) && <button type="button" onClick={() => editar(r)} className="rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">{r.estado === 'observado' && !isReviewer(r) ? 'Corregir' : 'Editar'}</button>}
                    {puedeEliminar(r) && <button type="button" onClick={() => borrar(r)} className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">Eliminar</button>}
                  </span>
                  {r.estado === 'observado' && r.observacion && (
                    <p className="w-full rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-800"><strong>Observación del administrador:</strong> {r.observacion}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
