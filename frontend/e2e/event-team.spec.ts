import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

type Call = { method: string; path: string; body: any; query: URLSearchParams };
const ALL = ['admin', 'campus', 'organizador', 'puerta'];

async function login(page: Page, permissions: string[], campusId = 1) {
  await page.addInitScript(({ permissions, campusId }) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 5, firstName: 'Equipo', lastName: 'Eventos', campusId, permissions, status: 'active' }, accessToken: 'test-only', isAuthenticated: true } })), { permissions, campusId });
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

const productor = { id: 40, nombre: 'Pedro Productor', email: 'pedro@example.test', campus: 'Santiago', campusId: 1, nivel: null, nivelPorRol: 'admin', rol: 'Productor general + Eventos', esAdministrador: false };
const ana = { id: 9, nombre: 'Ana Pérez', email: 'ana@example.test', campus: 'Santiago', campusId: 1, nivel: null, nivelPorRol: null, rol: 'Líder', esAdministrador: false };
const sinCampus = { id: 10, nombre: 'Andrés Soto', email: 'andres@example.test', campus: null, campusId: null, nivel: null, nivelPorRol: null, rol: 'user', esAdministrador: false };

for (const width of [393, 1280]) {
  test(`equipo de eventos ${width}px: suma el acceso sin cambiar el rol y lo quita`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, ['*']);
    let miembros: any[] = [productor];
    const team = () => ({ miembros, niveles: ALL, ambito: 'todos' });
    const calls = await api(page, ({ method, path, body, query }) => {
      if (path === '/event-team' && method === 'GET') return team();
      if (path === '/event-team/candidatos') return query.get('q') === 'an' ? [ana, sinCampus] : [];
      if (path === '/event-team/9' && method === 'PUT') { miembros = [{ ...ana, nivel: body.nivel }, productor]; return team(); }
      if (path === '/event-team/9' && method === 'DELETE') { miembros = [productor]; return team(); }
      return [];
    });
    await page.goto('/dashboard/eventos/equipo');
    await expect(page.getByRole('heading', { name: 'Equipo de eventos' })).toBeVisible();
    const current = page.getByRole('region', { name: 'Equipo actual' });
    await expect(current).toContainText('Pedro Productor');
    await expect(current).toContainText('Por su rol: Administración general');
    await expect(current.getByRole('button', { name: /Quitar acceso/ })).toHaveCount(0);

    // Nivel «Administra su campus»: quien no tiene campus no se puede sumar.
    await page.getByRole('radio', { name: /Administra su campus/ }).check();
    await page.getByRole('textbox', { name: 'Buscar persona' }).fill('an');
    const results = page.getByRole('list', { name: 'Resultados' });
    await expect(results).toContainText('Rol: Líder');
    await expect(results).toContainText('Asígnale un campus en Personas');
    await expect(results.getByRole('button', { name: 'Dar acceso' })).toHaveCount(1);
    await results.getByRole('button', { name: 'Dar acceso' }).click();
    await expect(page.getByRole('status')).toContainText('Ana Pérez ahora tiene «Administra su campus» en Eventos. Conserva su rol');
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/event-team/9', body: { nivel: 'campus' } });
    await expect(current).toContainText('Ana Pérez');

    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/eventos-equipo-${width}.png`, fullPage: true });

    await current.getByRole('button', { name: 'Quitar acceso a Ana Pérez' }).click();
    await current.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.getByRole('status')).toContainText('Ana Pérez ya no tiene el acceso');
    await expect(current).not.toContainText('Ana Pérez');
  });
}

test('administrador de campus: solo organizador y puerta, y ve el menú', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, ['eventos:manageCampus'], 1);
  const calls = await api(page, ({ method, path }) => {
    if (path === '/event-team' && method === 'GET') return { miembros: [{ ...ana, nivel: 'puerta' }], niveles: ['organizador', 'puerta'], ambito: 'campus' };
    if (path === '/event-team/candidatos') return [{ ...ana, nivel: 'puerta' }];
    if (path === '/event-team/9' && method === 'PUT') return { miembros: [{ ...ana, nivel: 'organizador' }], niveles: ['organizador', 'puerta'], ambito: 'campus' };
    return [];
  });
  await page.goto('/dashboard/eventos/equipo');
  await expect(page.getByText('puedes sumar organizadores y personal de puerta de tu campus')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio', { name: /Control de acceso/ })).toBeChecked();
  await expect(page.getByRole('link', { name: 'Equipo de eventos' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Buscar persona' }).fill('an');
  await expect(page.getByRole('list', { name: 'Resultados' })).toContainText('Ya tiene este nivel');
  await page.getByRole('radio', { name: /Organizador/ }).check();
  await page.getByRole('button', { name: 'Cambiar a Organizador' }).click();
  expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ nivel: 'organizador' });
});

test('sin permisos de eventos no entra a la pantalla', async ({ page }) => {
  await login(page, ['eventos:checkin']);
  await api(page, () => []);
  await page.goto('/dashboard/eventos/equipo');
  await expect(page).toHaveURL(/\/dashboard$/);
});
