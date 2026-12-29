import { usePermissions } from '@/hooks/usePermissions';
import { useRevision } from '@/hooks/useRegistrosEncuentros';
import { useVoluntariosInicio } from '@/hooks/useVoluntarios';
import { onlyReports, reporterLinks } from '@/lib/reporter-mode';

/** Vista simple del voluntario que solo reporta. El alcance por campus lo aplica el servidor. */
export function useReporterMode() {
  const { permissions } = usePermissions();
  const candidate = onlyReports(permissions);
  // El administrador puesto en la ficha del campus revisa sin tener el permiso en su rol: conserva el menú completo.
  const revision = useRevision(candidate);
  const servicio = useVoluntariosInicio(candidate);
  const simple = candidate && !revision.data?.campusIds?.length;
  const sirve = !!(servicio.data?.equipos?.length || servicio.data?.porResponder || servicio.data?.campuses?.length);
  return { simple, ready: !candidate || !revision.isLoading, links: simple ? reporterLinks(permissions, sirve) : [] };
}
