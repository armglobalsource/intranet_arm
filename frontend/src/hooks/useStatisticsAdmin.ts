'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { CampusTeam, Funcion } from '@/lib/campus-access';

/** Nota de contexto de una semana con volumen inusual (p. ej. Navidad). Sin campus, aplica a todos. */
export interface StatisticsNote {
  id: string; campusId: number | null; campus: string | null; semana: string; hasta: string;
  texto: string; inusual: boolean; autor: string | null; actualizado: string;
}
export interface StatisticsNoteInput { campusId: number | null; semana: string; texto: string; inusual: boolean }
export interface TeamMember { id: number; nombre: string; email: string; campus: string | null; estado: string }
export interface TeamCandidate extends TeamMember { rol: string | null; esAdministrador: boolean; enEquipo: boolean; campusId: number | null }

export function useStatisticsNotes(desde: string, hasta: string, enabled = true) {
  return useQuery<StatisticsNote[]>({
    queryKey: ['estadisticas', 'notas', desde, hasta],
    queryFn: () => api.get('/estadisticas/notas', { params: { desde, hasta } }).then((r) => r.data),
    enabled: enabled && !!desde && !!hasta,
    staleTime: 60_000,
  });
}

/** Al guardar o borrar una nota se refrescan los indicadores, que también muestran las notas. */
export function useSaveStatisticsNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StatisticsNoteInput) => api.put('/estadisticas/notas', input).then((r) => r.data as StatisticsNote),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estadisticas'] }),
  });
}
export function useDeleteStatisticsNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/estadisticas/notas/${id}`).then((r) => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['estadisticas'] }),
  });
}

export function useStatisticsTeam(enabled = true) {
  return useQuery<{ rol: string | null; miembros: TeamMember[] }>({
    queryKey: ['estadisticas-equipo'],
    queryFn: () => api.get('/estadisticas/equipo').then((r) => r.data),
    enabled,
  });
}
export function useTeamCandidates(q: string, enabled = true) {
  return useQuery<TeamCandidate[]>({
    queryKey: ['estadisticas-equipo', 'candidatos', q],
    queryFn: () => api.get('/estadisticas/equipo/candidatos', { params: { q } }).then((r) => r.data),
    enabled: enabled && q.trim().length >= 2,
    staleTime: 30_000,
  });
}
export function useTeamMembership() {
  const qc = useQueryClient();
  const refresh = (data: { rol: string | null; miembros: TeamMember[] }) => {
    qc.setQueryData(['estadisticas-equipo'], data);
    void qc.invalidateQueries({ queryKey: ['estadisticas-equipo', 'candidatos'] });
  };
  return {
    add: useMutation({ mutationFn: (userId: number) => api.post('/estadisticas/equipo', { userId }).then((r) => r.data), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (userId: number) => api.delete(`/estadisticas/equipo/${userId}`).then((r) => r.data), onSuccess: refresh }),
  };
}

/** Funciones por campus: quién registra, aprueba o consulta los reportes de cada campus. */
export function useCampusTeam(enabled = true) {
  return useQuery<CampusTeam>({ queryKey: ['estadisticas-equipo-campus'], queryFn: () => api.get('/estadisticas/equipo/campus').then((r) => r.data), enabled });
}
export function useCampusAccess() {
  const qc = useQueryClient();
  const onSuccess = (data: CampusTeam) => {
    qc.setQueryData(['estadisticas-equipo-campus'], data);
    void qc.invalidateQueries({ queryKey: ['estadisticas-equipo', 'candidatos'] });
  };
  return {
    save: useMutation({ mutationFn: ({ userId, ...body }: { userId: number; campusId: number; funciones: Funcion[] }) => api.put(`/estadisticas/equipo/campus/${userId}`, body).then((r) => r.data), onSuccess }),
    remove: useMutation({ mutationFn: (userId: number) => api.delete(`/estadisticas/equipo/campus/${userId}`).then((r) => r.data), onSuccess }),
  };
}
