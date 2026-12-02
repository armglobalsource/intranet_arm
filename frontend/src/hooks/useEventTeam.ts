'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type EventTeamLevel = 'admin' | 'campus' | 'organizador' | 'puerta';

/** Niveles del equipo de eventos, de mayor a menor (mismos permisos que el backend). */
export const EVENT_TEAM_LEVELS: Record<EventTeamLevel, { label: string; description: string }> = {
  admin: { label: 'Administración general', description: 'Todos los eventos y categorías de todos los campus, y devoluciones de Mercado Pago.' },
  campus: { label: 'Administra su campus', description: 'Crea y edita los eventos de su campus y controla el ingreso.' },
  organizador: { label: 'Organizador', description: 'Edita los eventos donde figura como responsable y controla su ingreso.' },
  puerta: { label: 'Control de acceso', description: 'Solo registra ingresos en la puerta (eventos de su campus).' },
};

export interface EventTeamMember {
  id: number; nombre: string; email: string; campus: string | null; campusId: number | null;
  /** Nivel dado desde el equipo de eventos (se puede cambiar o quitar). */
  nivel: EventTeamLevel | null;
  /** Nivel que ya trae su rol. */
  nivelPorRol: EventTeamLevel | null;
  rol: string | null;
  esAdministrador: boolean;
}
export interface EventTeam { miembros: EventTeamMember[]; niveles: EventTeamLevel[]; ambito: 'todos' | 'campus' }

const KEY = ['eventos-equipo'];

export function useEventTeam(enabled = true) {
  return useQuery<EventTeam>({ queryKey: KEY, queryFn: () => api.get('/event-team').then((r) => r.data), enabled });
}

export function useEventTeamCandidates(q: string, enabled = true) {
  return useQuery<EventTeamMember[]>({
    queryKey: [...KEY, 'candidatos', q],
    queryFn: () => api.get('/event-team/candidatos', { params: { q } }).then((r) => r.data),
    enabled: enabled && q.trim().length >= 2,
  });
}

export function useEventTeamMembership() {
  const qc = useQueryClient();
  const refresh = (data: EventTeam) => {
    qc.setQueryData(KEY, data);
    void qc.invalidateQueries({ queryKey: [...KEY, 'candidatos'] });
  };
  return {
    setLevel: useMutation({ mutationFn: ({ userId, nivel }: { userId: number; nivel: EventTeamLevel }) => api.put(`/event-team/${userId}`, { nivel }).then((r) => r.data as EventTeam), onSuccess: refresh }),
    remove: useMutation({ mutationFn: (userId: number) => api.delete(`/event-team/${userId}`).then((r) => r.data as EventTeam), onSuccess: refresh }),
  };
}
