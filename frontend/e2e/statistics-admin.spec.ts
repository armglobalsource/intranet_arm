import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

const STATS_TEAM = ['estadisticas:view', 'estadisticas:viewAll', 'estadisticas:manage', 'encuentros:view', 'encuentros:create'];
type Call = { method: string; path: string; body: any; query: URLSearchParams };

async function login(page: Page, permissions: string[], id = 316) {
  await page.addInitScript(({ permissions, id }) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id, firstName: 'Camila', lastName: 'Alarcón', campusId: 2, permissions, status: 'active' }, accessToken: 'test-only', isAuthenticated: true } })), { permissions, id });
}

async function api(page: Page, handler: (c: Call) => unknown) {
  const calls: Call[] = [];
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    const call = { method: req.method(), path: url.pathname.replace('/api/v1', ''), body: req.postDataJSON(), query: url.searchParams };
    calls.push(call);
    const out = handler(call);
    if (out && typeof out === 'object' && 'status' in (out as any)) return route.fulfill(out as any);
    return route.fulfill({ json: out ?? [] });
  });
  return calls;
}

for (const width of [393, 1280]) {
  test(`equipo ${width}px: dar acceso buscando a la persona y quitarlo`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, ['*'], 1);
    let members = [{ id: 316, nombre: 'Camila Alarcón', email: 'camila@example.test', campus: 'Puente Alto', estado: 'active' }];
    const calls = await api(page, ({ method, path, body, query }) => {
      if (path === '/estadisticas/equipo' && method === 'GET') return { rol: 'Estadísticas', miembros: members };
      if (path === '/estadisticas/equipo/campus') return { campus: [], personas: [] };
      if (path === '/estadisticas/equipo/candidatos') return query.get('q') === 'ro' ? [
        { id: 75, nombre: 'Ruben Albornoz', email: 'ruben@example.test', campus: 'Santiago', estado: 'active', rol: 'user', esAdministrador: false, enEquipo: false },
        { id: 311, nombre: 'Romina Basil', email: 'romina@example.test', campus: 'Santiago', estado: 'active', rol: 'Líder de voluntarios', esAdministrador: false, enEquipo: false },
        { id: 1, nombre: 'Admin ARM', email: 'admin@example.test', campus: null, estado: 'active', rol: 'admin', esAdministrador: true, enEquipo: false },
      ] : [];
      if (path === '/estadisticas/equipo' && method === 'POST') {
        members = [...members, { id: body.userId, nombre: body.userId === 75 ? 'Ruben Albornoz' : 'Romina Basil', email: 'x@example.test', campus: 'Santiago', estado: 'active' }];
        return { rol: 'Estadísticas', miembros: members };
      }
      if (path.startsWith('/estadisticas/equipo/') && method === 'DELETE') {
        members = members.filter((m) => m.id !== Number(path.split('/').pop()));
        return { rol: 'Estadísticas', miembros: members };
      }
      return [];
    });
    await page.goto('/dashboard/produccion-general/estadisticas/equipo');
    await expect(page.getByRole('heading', { name: 'Equipo de Estadísticas' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Administradores del módulo' })).toContainText('Camila Alarcón');
    await page.getByRole('textbox', { name: 'Buscar persona' }).fill('ro');
    const results = page.getByRole('list', { name: 'Resultados' });
    await expect(results).toContainText('Ruben Albornoz');
    await expect(results).toContainText('su rol «Líder de voluntarios» se reemplaza por «Estadísticas».');
    await expect(results.getByText('Acceso total (administrador)')).toBeVisible();
    await results.getByRole('button', { name: 'Administrar todo' }).first().click();
    await expect(page.getByRole('status')).toContainText('Ruben Albornoz ya es administrador de Estadísticas');
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ userId: 75 });
    await expect(page.getByRole('region', { name: 'Administradores del módulo' })).toContainText('Ruben Albornoz');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/stats-equipo-${width}.png`, fullPage: true });
    // Quitar pide confirmación en la misma fila.
    await page.getByRole('button', { name: 'Quitar acceso' }).first().click();
    await page.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.getByRole('status')).toContainText('Camila Alarcón ya no administra Estadísticas');
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/estadisticas/equipo/316')).toBe(true);
  });
}

for (const width of [320, 375, 1280]) {
  test(`equipo ${width}px: asignar a una persona a su campus con sus funciones`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 667 });
    await login(page, ['*'], 1);
    const campus = [{ id: 1, nombre: 'Santiago' }, { id: 2, nombre: 'Puente Alto' }, { id: 3, nombre: 'Punta Arenas' }];
    let personas: any[] = [{ id: 312, nombre: 'Persona Conexión', email: 'cx@example.test', campusId: 2, campus: 'Puente Alto', rol: 'Conexión', funciones: [], porRol: ['conexion', 'aprobarConexion'], enPausa: false },
      { id: 313, nombre: 'Persona Trasladada', email: 't@example.test', campusId: 2, campus: 'Puente Alto', rol: 'user', funciones: ['registrar'], porRol: [], enPausa: true }];
    const calls = await api(page, ({ method, path, body, query }) => {
      if (path === '/estadisticas/equipo') return { rol: 'Estadísticas', miembros: [] };
      if (path === '/estadisticas/equipo/candidatos') return query.get('q') ? [{ id: 75, nombre: 'Persona Líder', email: 'lider@example.test', campus: 'Santiago', campusId: 1, estado: 'active', rol: 'user', esAdministrador: false, enEquipo: false }] : [];
      if (path === '/estadisticas/equipo/campus/75' && method === 'PUT') personas = [...personas.filter((p) => p.id !== 75), { id: 75, nombre: 'Persona Líder', email: 'lider@example.test', campusId: body.campusId, campus: 'Punta Arenas', rol: 'user', funciones: body.funciones, porRol: [], enPausa: false }];
      if (path === '/estadisticas/equipo/campus/75' && method === 'DELETE') personas = personas.filter((p) => p.id !== 75);
      if (path.startsWith('/estadisticas/equipo/campus')) return { campus, personas };
      return [];
    });
    await page.goto('/dashboard/produccion-general/estadisticas/equipo');
    const lista = page.getByRole('region', { name: 'Personas por campus' });
    await expect(lista).toContainText('Sin nadie asignado: Santiago, Punta Arenas.');
    await expect(lista).toContainText('En pausa: cambió de campus en su perfil');
    await page.getByRole('textbox', { name: 'Buscar persona' }).fill('per');
    await page.getByRole('button', { name: 'Asignar a un campus' }).click();
    const sheet = page.getByRole('dialog', { name: 'Persona Líder' });
    await expect(sheet.getByRole('combobox', { name: /^Campus/ })).toHaveValue('1');
    await sheet.getByRole('button', { name: 'Guardar' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Elige al menos una función');
    await sheet.getByRole('combobox', { name: /^Campus/ }).selectOption('3');
    await expect(sheet).toContainText('Su campus cambia de Santiago a Punta Arenas en toda la intranet');
    await sheet.getByRole('button', { name: 'Administra', exact: true }).click();
    await expect(sheet).toContainText('Podrá aprobar los reportes que registre');
    await sheet.getByRole('button', { name: 'Lidera', exact: true }).click();
    await expect(sheet.getByRole('checkbox', { name: /Registra encuentros/ })).toBeChecked();
    await expect(sheet.getByRole('checkbox', { name: /Aprueba encuentros/ })).not.toBeChecked();
    await sheet.getByText('Ve estadísticas').click();
    await page.screenshot({ path: `test-results/equipo-campus-${width}-ventana.png` });
    await sheet.getByRole('button', { name: 'Guardar' }).click();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ campusId: 3, funciones: ['registrar', 'ver'] });
    await expect(page.getByRole('status')).toContainText('Persona Líder quedó en Punta Arenas');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(lista).toContainText('Falta quién apruebe los encuentros.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/equipo-campus-${width}.png`, fullPage: true });
    // Lo que trae el rol no se puede desmarcar aquí.
    await page.getByRole('button', { name: 'Cambiar funciones de Persona Conexión' }).click();
    await expect(page.getByRole('checkbox', { name: /Ingresa Conexión/ })).toBeDisabled();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Cambiar funciones de Persona Líder' }).click();
    await page.getByRole('button', { name: 'Quitar', exact: true }).click();
    await page.getByRole('button', { name: 'Sí, quitar todo' }).click();
    await expect(page.getByRole('status')).toContainText('Conserva su rol y su campus');
  });
}

test('equipo: un administrador del módulo ve el equipo pero no cambia accesos; sin permiso no entra', async ({ page }) => {
  await login(page, STATS_TEAM);
  await api(page, ({ path }) => path === '/estadisticas/equipo/campus' ? { campus: [{ id: 2, nombre: 'Puente Alto' }], personas: [{ id: 5, nombre: 'Persona Líder', email: 'l@x', campusId: 2, campus: 'Puente Alto', rol: 'user', funciones: ['registrar'], porRol: [], enPausa: false }] } : path === '/estadisticas/equipo' ? { rol: 'Estadísticas', miembros: [{ id: 316, nombre: 'Camila Alarcón', email: 'c@x', campus: null, estado: 'active' }] } : []);
  await page.goto('/dashboard/produccion-general/estadisticas/equipo');
  await expect(page.getByText('pídeselo a un administrador del sistema')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Buscar persona' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quitar acceso' })).toHaveCount(0);
  await expect(page.getByText('Persona Líder')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cambiar funciones/ })).toHaveCount(0);
});

test('control: el equipo agrega una nota de contexto y se ve en rojo', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T15:00:00Z'));
  await page.setViewportSize({ width: 393, height: 900 });
  await login(page, STATS_TEAM);
  let notes: any[] = [];
  const calls = await api(page, ({ method, path, body }) => {
    if (path === '/encuentros/pendientes') return { meta: { desde: '2026-12-01', hasta: '2026-12-29', hora: '12:00' }, pendientes: [], revisar: [], reportes: [],
      progreso: [{ campusId: 1, campus: 'Santiago', seguimiento: 'horarios', puedeRegistrar: true, puedeRevisar: false }, { campusId: 2, campus: 'Puente Alto', seguimiento: 'horarios', puedeRegistrar: true, puedeRevisar: false }] };
    if (path === '/estadisticas/notas' && method === 'GET') return notes;
    if (path === '/estadisticas/notas' && method === 'PUT') {
      notes = [{ id: '0b3c1b7e-6a63-4c1f-8f0e-111111111111', campusId: body.campusId, campus: 'Santiago', semana: '2026-12-21', hasta: '2026-12-27', texto: body.texto, inusual: body.inusual, autor: 'Camila Alarcón', actualizado: '2026-12-29T15:00:00Z' }];
      return notes[0];
    }
    return [];
  });
  await page.goto('/dashboard/produccion-general/estadisticas/operacion');
  const panel = page.getByRole('region', { name: 'Notas de contexto' });
  await panel.getByRole('button', { name: 'Agregar nota' }).click();
  await panel.getByLabel('Campus').selectOption('1');
  await panel.getByLabel('Semana (elige cualquier día)').fill('2026-12-25');
  await expect(panel.getByText('Semana del 21 dic al 27 dic')).toBeVisible();
  await panel.getByLabel('Nota', { exact: true }).fill('Semana de Navidad: la asistencia se duplicó');
  await panel.getByRole('button', { name: 'Guardar nota' }).click();
  await expect(panel.getByText('Semana de Navidad: la asistencia se duplicó')).toBeVisible();
  expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ campusId: 1, semana: '2026-12-21', texto: 'Semana de Navidad: la asistencia se duplicó', inusual: true });
  await expect(panel.locator('li.bg-red-50')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/stats-notas-393.png', fullPage: true });
});

test('corrección: el equipo cambia 15 por 20 en un reporte aprobado sin reenviarlo', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 900 });
  await login(page, STATS_TEAM);
  const report = { id: 'aprobado-1', campusId: 1, campus: 'Santiago', tipo: 'encuentro', fecha: '2026-11-22', encuentro: 'Encuentro Domingo 11:00 hrs', modalidad: 'Presencial', estado: 'subido', predicador: 'Pastor', asistencia: { auditorio: 15 }, voluntarios: { servicio: 4 }, presencial: { acepto: 1 }, nuevos: 2, totalAsistencia: 15, registradoPor: { uid: 7, email: 'lider@example.test' },
    correcciones: [{ por: { uid: 75, email: 'ruben@example.test' }, fecha: '2026-11-25T12:00:00Z', cambios: [{ campo: 'nuevos', antes: null, despues: 2 }] }] };
  const calls = await api(page, ({ method, path, body, query }) => {
    if (path === '/campus') return [{ id: 1, name: 'Santiago', isActive: true, schedules: [{ dia: 'Domingo', hora: '11:00' }] }];
    if (path === '/arm-catalogos/active') return query.get('tipo') === 'asistencia' ? [{ key: 'auditorio', label: 'Auditorio' }] : [{ key: 'servicio', label: 'Equipo de servicio' }];
    if (path === '/encuentros/revision') return { campusIds: [], items: [] };
    if (path === '/encuentros/pendientes') return { pendientes: [], revisar: [] };
    if (path === '/encuentros/aprobado-1' && method === 'GET') return report;
    if (path === '/encuentros/aprobado-1' && method === 'PATCH') return { ...report, ...body };
    if (path === '/encuentros/existente') return { existente: null };
    return [];
  });
  await page.goto('/dashboard/produccion-general/estadisticas/registrar?editar=aprobado-1');
  await expect(page.getByText('Estás corrigiendo un reporte ya aprobado.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Correcciones anteriores' })).toContainText('ruben@example.test: Personas nuevas — → 2');
  await page.getByRole('spinbutton', { name: 'Auditorio', exact: true }).fill('20');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Corrección guardada' })).toContainText('El reporte sigue aprobado');
  const patch = calls.find((c) => c.method === 'PATCH');
  expect(patch?.body.asistencia).toEqual({ auditorio: 20 });
  expect(patch?.body.nuevos).toBe(2);
});

test('indicadores: personas nuevas junto a decisiones y semana inusual en rojo en evolución y proyecciones', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T15:00:00Z'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, STATS_TEAM);
  const metrics = { auditorio: 100, encuentros: 8, eventos: 0, asistencia: 1200, voluntarios: 30, manitosPresencial: 20, manitosOnline: 5, manitosTotal: 25, espectadoresOnline: 0, kiloAmorCajas: 0, kiloAmorRegistros: 0, promedioAsistencia: 150, promedioVoluntarios: 4, nuevos: 64, nuevosReportes: 6 };
  const quality = { total: 8, complete: 8, incomplete: 0, completeness: 100, missing: {} };
  const note = { id: 'n1', campusId: 1, campus: 'Santiago', semana: '2026-12-21', hasta: '2026-12-27', texto: 'Semana de Navidad', inusual: true, autor: 'Camila Alarcón', actualizado: '2026-12-28T00:00:00Z' };
  await api(page, ({ path, query }) => {
    if (path === '/estadisticas/notas') return [note];
    if (path !== '/estadisticas') return [];
    const from = query.get('from') ?? '2026-11-02';
    const weeks = Array.from({ length: 8 }, (_, i) => new Date(Date.parse(`${from}T12:00:00Z`) + i * 7 * 86400000).toISOString().slice(0, 10));
    return {
      notes: [note],
      meta: { year: 2026, from, to: query.get('to') ?? '2026-12-27', days: 56, legacyReports: 0, excludedReports: 0, canViewAll: true, generatedAt: '2026-12-29T15:00:00Z', monthOnly: { reports: 0, metrics } },
      countries: ['Chile'], campuses: [{ id: 1, name: 'Santiago', country: 'Chile', isActive: true }], totals: metrics, quality, comparison: null,
      periods: weeks.map((w) => ({ key: w, label: w.slice(5), start: w, end: new Date(Date.parse(`${w}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10), metrics: { ...metrics, asistencia: w === '2026-12-21' ? 900 : 150 }, quality })),
      byCampus: [{ campusId: 1, campusName: 'Santiago', country: 'Chile', isActive: true, metrics, quality }],
      attendanceBreakdown: [], volunteerBreakdown: [], virtual: null,
      records: weeks.map((w, i) => ({ id: `r${i}`, fecha: new Date(Date.parse(`${w}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10), fechaPrecision: 'dia', campusId: 1, campusName: 'Santiago', tipo: 'encuentro', encuentro: 'Encuentro Domingo 11:00 hrs', predicador: 'P', mensaje: '', asistencia: w === '2026-12-21' ? 900 : 150, voluntarios: 4, manitosPresencial: 2, manitosOnline: 0, espectadoresOnline: 0, nuevos: i === 7 ? null : 8, correcciones: i === 6 ? 1 : 0, completeness: 100 })),
    };
  });
  await page.goto('/dashboard/produccion-general/estadisticas');
  const summary = page.getByRole('region', { name: 'Resumen de estadísticas' });
  await expect(summary.getByText('Personas nuevas', { exact: true })).toBeVisible();
  await expect(summary).toContainText('25 decisiones de fe en el período · informado en 6 de 8 reportes');
  await expect(summary.getByRole('list', { name: 'Notas de contexto' })).toContainText('Semana de Navidad');

  await page.getByRole('button', { name: 'Evolución', exact: true }).click();
  await page.getByRole('button', { name: 'Semana', exact: true }).click();
  await expect(page.locator('div.bg-red-600')).toHaveCount(1);

  await page.getByRole('button', { name: 'Proyecciones', exact: true }).click();
  await expect(page.getByText('1 semana marcada con volumen inusual (en rojo)')).toBeVisible();
  await expect(page.getByText('Base registrada').locator('..')).toContainText('600');
  await page.screenshot({ path: 'test-results/stats-proyeccion-inusual-1280.png', fullPage: true });

  await page.getByRole('button', { name: 'Registros', exact: true }).click();
  await expect(page.getByText('Corregido', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Corregir' }).first()).toHaveAttribute('href', /registrar\?editar=r/);
});

for (const width of [393, 1280]) {
  test(`manual ${width}px: se lee en línea con índice y sin desbordes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, STATS_TEAM);
    await api(page, () => []);
    await page.goto('/dashboard/produccion-general/estadisticas/manual');
    await expect(page.getByRole('heading', { name: 'Manual de Estadísticas 2027' })).toBeVisible();
    const toc = page.getByRole('navigation', { name: 'Contenido del manual' });
    await expect(toc.getByRole('link')).toHaveCount(12);
    await toc.getByRole('link', { name: '5. Corregir un dato aprobado' }).click();
    await expect(page.getByRole('heading', { name: '5. Corregir un dato ya aprobado' })).toBeInViewport();
    await expect(page.getByRole('img', { name: /solo cuando el administrador del campus lo aprueba/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/stats-manual-${width}.png` });
  });
}

test('manual: sin permisos de estadísticas no se muestra', async ({ page }) => {
  await login(page, []);
  await api(page, () => []);
  await page.goto('/dashboard/produccion-general/estadisticas/manual');
  await expect(page).toHaveURL(/\/dashboard$/);
});
