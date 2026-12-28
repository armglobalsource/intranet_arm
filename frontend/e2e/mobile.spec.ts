import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER });

const ROOT = '/dashboard/produccion-general/estadisticas';
async function session(page: Page, permissions: string[]) {
  await page.addInitScript((permissions) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 1, firstName: 'Demo', lastName: 'ARM', campusId: 1, campus: { id: 1, name: 'Santiago' }, permissions, status: 'active' }, accessToken: 'fixture', isAuthenticated: true } })), permissions);
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    if (path === '/encuentros/revision') return route.fulfill({ json: { campusIds: [], items: [] } });
    if (path === '/encuentros/pendientes') return route.fulfill({ json: { progreso: [], pendientes: [], reportes: [], revisar: [] } });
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

test('el líder solo ve los accesos que su permiso permite', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await session(page, ['encuentros:create']);
  await page.goto('/dashboard');
  const bar = page.getByRole('navigation', { name: 'Accesos rápidos' });
  await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Reportar', 'Estadísticas']);
  // Sin permiso para los indicadores, Estadísticas lo lleva a su control de reportes.
  await expect(bar.getByRole('link', { name: 'Estadísticas' })).toHaveAttribute('href', `${ROOT}/operacion`);
});

test('en escritorio se mantiene el menú lateral y no aparece la barra', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await session(page, ['*']);
  await page.goto(`${ROOT}/operacion`);
  await expect(page.locator('#main-navigation').getByRole('link', { name: 'Organigrama' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Accesos rápidos' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Secciones de Estadísticas' })).toBeHidden();
});
