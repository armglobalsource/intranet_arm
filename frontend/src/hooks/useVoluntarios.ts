'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store/auth.store';
import type { CampusVoluntarios, Inicio, MiServicio, PersonaRegistrada, Planilla, RolEquipo, SemanaCampus } from '@/lib/voluntarios';

const KEY = ['voluntarios'] as const;
/** Cada cuenta tiene su propia caché: lo que se ve depende de quién mira. */
function useScope() {
  const user = useAuthStore((s) => s.user);
  return user ? JSON.stringify([user.id, user.campusId, user.permissions]) : null;
}
function useVol<T>(key: unknown[], url: string, params?: Record<string, unknown>, enabled = true) {
  const scope = useScope();
  return useQuery<T>({ queryKey: [...KEY, scope, ...key], queryFn: () => api.get(url, { params }).then((r) => r.data), enabled: !!scope && enabled, retry: 1 });
}

export const useVoluntariosInicio = (enabled = true) => useVol<Inicio>(['inicio'], '/voluntarios/inicio', undefined, enabled);
export const useMiServicio = () => useVol<MiServicio>(['mio'], '/voluntarios/mio');
export const useCampusVoluntarios = (campusId: number) => useVol<CampusVoluntarios>(['campus', campusId], `/voluntarios/campus/${campusId}`);
export const usePersonasCampus = (campusId: number, sinCampus: boolean) => useVol<PersonaRegistrada[]>(['personas', campusId, sinCampus], `/voluntarios/campus/${campusId}/personas`, sinCampus ? { sinCampus: true } : undefined);
export const useSemanaCampus = (campusId: number, semana: string, enabled: boolean) => useVol<SemanaCampus>(['semana', campusId, semana], `/voluntarios/campus/${campusId}/semana`, { semana }, enabled);
export const usePlanilla = (equipoId: string, semana: string) => useVol<Planilla>(['planilla', equipoId, semana], `/voluntarios/equipos/${equipoId}/semana`, { semana });
export const useBuscarResponsable = (q: string) => useVol<{ id: number; nombre: string; email: string; campus: string | null }[]>(['buscar', q], '/voluntarios/buscar', { q }, q.trim().length >= 2);

function useCambio<T, R>(mutationFn: (input: T) => Promise<{ data: R }>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: T) => mutationFn(input).then((r) => r.data), onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}
export const useGuardarDisponibilidad = () => useCambio((respuestas: { fecha: string; clave: string; disponible: boolean }[]) => api.put<MiServicio>('/voluntarios/mio/disponibilidad', { respuestas }));
export const useResponderConvocatoria = () => useCambio((dto: { ids: string[]; confirma: boolean; motivo?: string }) => api.patch<MiServicio>('/voluntarios/mio/convocatorias', dto));

export const useNombrarResponsable = (campusId: number) => useCambio((dto: { personaId: number; tipo: 'admin' | 'pastor'; activo: boolean }) => api.put<CampusVoluntarios>(`/voluntarios/campus/${campusId}/responsables`, dto));
export const useGuardarEquipo = (campusId: number) => useCambio(({ id, ...dto }: { id?: string; nombre?: string; area?: string | null; activo?: boolean }) =>
  id ? api.patch<CampusVoluntarios>(`/voluntarios/equipos/${id}`, dto) : api.post<CampusVoluntarios>('/voluntarios/equipos', { campusId, ...dto }));
/** rol null: sale del equipo. */
export const useMiembro = () => useCambio(({ equipoId, personaId, rol }: { equipoId: string; personaId: number; rol: RolEquipo | null }) => {
  const url = `/voluntarios/equipos/${equipoId}/personas/${personaId}`;
  return rol ? api.put<CampusVoluntarios>(url, { rol }) : api.delete<CampusVoluntarios>(url);
});

export const usePedirDisponibilidad = (equipoId: string) => useCambio((semana: string) => api.post<Planilla & { avisados: number }>(`/voluntarios/equipos/${equipoId}/semana/disponibilidad`, { semana }));
export const useGuardarConvocatoria = (equipoId: string) => useCambio((dto: { semana: string; mensaje: string; asignaciones: { personaId: number; fecha: string; clave: string }[]; publicar: boolean; version: number | null }) =>
  api.put<Planilla>(`/voluntarios/equipos/${equipoId}/semana`, dto));
