import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER });

const ROOT = '/dashboard/produccion-general/estadisticas';
async function session(page: Page, permissions: string[]) {
  await page.addInitScript((permissions) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 1, firstName: 'Demo', lastName: 'ARM', campusId: 1, campus: { id: 1, name: 'Santiago' }, permissions, status: 'active' }, accessToken: 'fixture', isAuthenticated: true } })), permissions);
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/encuentros/revision') return route.fulfill({ json: { campusIds: [], items: [] } });
    if (path === '/encuentros/pendientes') return route.fulfill({ json: { progreso: [], pendientes: [], reportes: [], revisar: [] } });
    if (path === '/voluntarios/inicio') return route.fulfill({ json: { hoy: '2026-12-29', semana: '2026-12-28', porResponder: 0, equipos: [], campuses: [] } });
    return route.fulfill({ json: [] });
  });
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const [width, height] of [[320, 568], [375, 667], [430, 932]]) {
  test(`login ${width}px: cabe completo sin desplazar`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/auth/login');
    await expect(page.getByRole('button', { name: 'Ingresar' })).toBeInViewport();
    await expect(page.getByRole('link', { name: 'Privacidad y condiciones' })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    expect(await fits(page)).toBe(true);
  });

  test(`navegación ${width}px: barra inferior, menú completo y comentarios`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await session(page, ['*']);
    await page.goto('/dashboard');
    const bar = page.getByRole('navigation', { name: 'Accesos rápidos' });
    await expect(bar.getByRole('link', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    for (const cell of await bar.locator('a, button').all()) expect((await cell.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await bar.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.locator('#main-navigation');
    await expect(menu.getByRole('link', { name: 'Organigrama' })).toBeVisible();
    await menu.getByRole('button', { name: 'Reportar un problema' }).click();
    await expect(page.getByText('Ayuda y sugerencias')).toBeVisible();
    await expect(menu).toBeHidden();
    expect(await fits(page)).toBe(true);
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await bar.getByRole('link', { name: 'Reportar' }).click();
    await expect(page).toHaveURL(new RegExp(`${ROOT}/registrar`));
    await expect(bar.getByRole('link', { name: 'Reportar' })).toHaveAttribute('aria-current', 'page');
    await expect(bar.getByRole('link', { name: 'Estadísticas' })).not.toHaveAttribute('aria-current', 'page');
    const sections = page.getByRole('navigation', { name: 'Secciones de Estadísticas' });
    await expect(sections.getByRole('link', { name: 'Registrar' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Guardar registro' })).toBeInViewport({ ratio: 1 });
  });
}

test('quien registra y aprueba conserva Inicio y Estadísticas', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await session(page, ['encuentros:create', 'encuentros:review']);
  await page.goto('/dashboard');
  const bar = page.getByRole('navigation', { name: 'Accesos rápidos' });
  await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Reportar', 'Estadísticas', 'Voluntarios']);
  // Sin permiso para los indicadores, Estadísticas lo lleva a su control de reportes.
  await expect(bar.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute('href', `${ROOT}/operacion`);
});

const VOLUNTARIO = ['content:view', 'orgchart:view', 'directory:view', 'encuentros:create', 'encuentros:view'];
const falta = (fecha: string, hora: string) => ({ campusId: 1, campus: 'Santiago', fecha, hora, encuentro: `Encuentro Domingo ${hora} hrs` });

for (const [width, height] of [[320, 568], [375, 667], [430, 932]]) {
  test(`voluntario ${width}px: entra directo a registrar y no ve el resto del menú`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await session(page, VOLUNTARIO);
    await page.route('**/api/v1/encuentros/pendientes', (route) => route.fulfill({ json: { progreso: [], reportes: [], revisar: [],
      pendientes: [falta('2026-12-13', '11:00'), falta('2026-12-20', '09:00'), falta('2026-12-20', '11:00'), falta('2026-12-27', '19:00')] } }));
    await page.goto('/dashboard');
    await expect(page).toHaveURL(new RegExp(`${ROOT}/registrar`));
    const bar = page.getByRole('navigation', { name: 'Accesos rápidos' });
    await expect(bar.getByRole('link')).toHaveText(['Reportar']);
    await expect(page.getByRole('navigation', { name: 'Secciones de Estadísticas' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ver estadísticas' })).toHaveCount(0);
    await expect(page.getByLabel('Campus', { exact: true })).toHaveCount(0);

    // Lo más reciente primero; al tocarlo, el formulario queda con esa fecha y encuentro.
    const faltan = page.getByRole('region', { name: 'Faltan 4 encuentros' });
    await expect(faltan.getByRole('listitem')).toHaveCount(3);
    await faltan.getByRole('button', { name: /19:00/ }).click();
    await expect(page.getByLabel('Fecha')).toHaveValue('2026-12-27');
    await expect(faltan.getByRole('button', { name: /19:00/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await fits(page)).toBe(true);

    await bar.getByRole('button', { name: 'Abrir menú' }).click();
    const menu = page.locator('#main-navigation');
    await expect(menu.getByRole('navigation').getByRole('link')).toHaveText(['Registrar encuentro']);
    await menu.getByRole('button', { name: /Demo ARM/ }).click();
    await expect(menu.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  });
}

test('el administrador puesto en la ficha del campus conserva su Inicio aunque su rol solo registre', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await session(page, VOLUNTARIO);
  await page.route('**/api/v1/encuentros/revision', (route) => route.fulfill({ json: { campusIds: [1], items: [] } }));
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Mis pendientes' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('el voluntario de un equipo puede responder sus convocatorias', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await session(page, [...VOLUNTARIO, 'conexion:report']);
  await page.route('**/api/v1/voluntarios/inicio', (route) => route.fulfill({ json: { hoy: '2026-12-29', semana: '2026-12-28', porResponder: 1, equipos: [{ id: 'e', nombre: 'Conexión', campusId: 1, campus: 'Santiago', rol: 'voluntario' }], campuses: [] } }));
  await page.goto('/dashboard');
  await expect(page.getByRole('navigation', { name: 'Accesos rápidos' }).getByRole('link')).toHaveText(['Reportar', 'Conexión', 'Voluntarios']);
});

test('en escritorio se mantiene el menú lateral y no aparece la barra', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await session(page, ['*']);
  await page.goto(`${ROOT}/operacion`);
  await expect(page.locator('#main-navigation').getByRole('link', { name: 'Organigrama' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Accesos rápidos' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Secciones de Estadísticas' })).toBeHidden();
});
