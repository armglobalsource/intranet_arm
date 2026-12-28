'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store/auth.store';
import type { EncuentroConexion, EstadoConexion, TotalesConexion } from '@/lib/conexion-report';

export interface SemanaConexion {
  campus: { id: number; nombre: string };
  campuses: { id: number; nombre: string }[];
  semana: { desde: string; hasta: string };
  hoy: string;
  reporte: {
    id: string; estado: EstadoConexion; lideres: string; encuentros: EncuentroConexion[]; paso1: number | null; paso2: number | null;
    observacion: string | null; version: number; actualizado: string; totales: TotalesConexion;
  } | null;
  encuentros: { fecha: string; encuentro: string }[];
  lideresAnteriores: string | null;
  /** Personas nuevas que informó el reporte general del mismo encuentro (se compara, no se suma). */
  general: { fecha: string; encuentro: string; nuevos: number | null; estado: 'enviado' | 'observado' | 'subido' | null }[];
  puede: { editar: boolean; revisar: boolean; nombres: boolean };
}
export interface ReporteReciente { id: string; campusId: number; campus: string; semana: string; hasta: string; estado: EstadoConexion; nuevos: number; paso1: number; paso2: number; porRevisar: boolean }
export interface ResumenConexion { habilitado: boolean; totales: TotalesConexion; campus: { campusId: number; reportes: number; totales: TotalesConexion }[] }
export interface GuardarConexion { campusId: number; semana: string; lideres: string; encuentros: EncuentroConexion[]; paso1: number | null; paso2: number | null; enviar: boolean; version: number | null }

const KEY = ['conexion'] as const;
function useScope() {
  const user = useAuthStore((s) => s.user);
  return user ? JSON.stringify([user.id, user.campusId, user.permissions]) : null;
}

export function useSemanaConexion(semana: string, campusId?: number) {
  const scope = useScope();
  return useQuery<SemanaConexion>({
    queryKey: [...KEY, 'semana', scope, semana, campusId ?? null],
    queryFn: () => api.get('/conexion/semana', { params: { semana, campusId } }).then((r) => r.data),
    enabled: !!scope,
    // Mientras se llena el formulario, nada lo reemplaza por detrás.
    refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 1, gcTime: 0,
  });
}

export function useConexionRecientes() {
  const scope = useScope();
  return useQuery<ReporteReciente[]>({ queryKey: [...KEY, 'recientes', scope], queryFn: () => api.get('/conexion').then((r) => r.data), enabled: !!scope, retry: 1 });
}

export function useResumenConexion(desde: string | undefined, hasta: string | undefined, campusId?: number) {
  const scope = useScope();
  return useQuery<ResumenConexion>({
    queryKey: [...KEY, 'resumen', scope, desde, hasta, campusId ?? null],
    queryFn: () => api.get('/conexion/resumen', { params: { desde, hasta, campusId } }).then((r) => r.data),
    enabled: !!scope && !!desde && !!hasta, retry: 1,
  });
}

function useCambio<T>(mutationFn: (input: T) => Promise<SemanaConexion>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}
export const useGuardarConexion = () => useCambio((dto: GuardarConexion) => api.put('/conexion/semana', dto).then((r) => r.data));
export const useRevisarConexion = () => useCambio(({ id, version, observacion }: { id: string; version: number; observacion?: string }) =>
  api.patch(`/conexion/${id}/${observacion === undefined ? 'subir' : 'observar'}`, observacion === undefined ? { version } : { version, observacion }).then((r) => r.data));
