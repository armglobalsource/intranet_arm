import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

const base = { desde: '2020-01-01', actualizado: '2026-12-06T15:00:00Z', campus: [
  { id: 1, nombre: 'Santiago', slug: 'santiago', total: 12917 },
  { id: 2, nombre: 'Puente Alto', slug: 'puente-alto', total: 1733 },
  { id: 3, nombre: 'Montevideo', slug: 'montevideo', total: 1748 },
] };
const total = (c: typeof base.campus) => c.reduce((n, x) => n + x.total, 0);

async function tv(page: Page) {
  const state = { approved: false, calls: 0 };
  await page.clock.install({ time: new Date('2026-12-06T15:00:00Z') });
  await page.route('**/api/v1/public/contador-almas', (route) => {
    state.calls++;
    const campus = base.campus.map((c) => (state.approved && c.id === 2 ? { ...c, total: c.total + 12 } : c));
    return route.fulfill({ json: { ...base, campus, total: total(campus) } });
  });
  return state;
}

test('TV 1920px: muestra el total y su campus, y celebra cuando se aprueba un reporte', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const state = await tv(page);
  await page.goto('/contador?campus=puente-alto');
  await page.clock.runFor(3000);
  await expect(page.getByRole('heading', { name: 'Personas que han recibido a Jesús' })).toBeVisible();
  await expect(page.getByLabel('16.398 personas')).toHaveText('16.398');
  await expect(page.getByText('Campus Puente Alto:')).toContainText('1.733');
  await page.screenshot({ path: 'test-results/contador-1920.png' });

  // Puente Alto sube un reporte aprobado con 12 decisiones: en la siguiente consulta aparece Jesús.
  state.approved = true;
  await page.clock.runFor(20_000);
  const party = page.getByRole('status');
  await expect(party).toContainText('+12');
  await expect(party).toContainText('¡12 personas más recibieron a Jesús!');
  await expect(party).toContainText('Puente Alto');
  await expect(page.getByRole('img', { name: 'Jesús con los brazos abiertos' })).toBeVisible();
  await page.clock.runFor(2500);
  await page.screenshot({ path: 'test-results/contador-celebracion-1920.png' });

  // Luego el número cuenta hasta la cifra nueva y la celebración se va.
  await page.clock.runFor(9000);
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByLabel('16.410 personas')).toHaveText('16.410');
  await expect(page.getByText('Campus Puente Alto:')).toContainText('1.745');
  expect(state.calls).toBeGreaterThanOrEqual(2);
});

test('una corrección a la baja cambia el número sin celebrar; sin campus muestra solo el total', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const state = await tv(page);
  state.approved = true;
  await page.goto('/contador');
  await page.clock.runFor(3000);
  await expect(page.getByLabel('16.410 personas')).toHaveText('16.410');
  await expect(page.getByText(/^Campus /)).toHaveCount(0);
  state.approved = false;
  await page.clock.runFor(20_000);
  await expect(page.getByLabel('16.398 personas')).toHaveText('16.398');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('modo prueba y celular: la celebración se ve sin desbordes', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await tv(page);
  await page.goto('/contador?campus=santiago&prueba=1');
  await page.clock.runFor(5000);
  await expect(page.getByRole('status')).toContainText('+3');
  await page.clock.runFor(2000);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/contador-prueba-393.png' });
  await page.clock.runFor(10_000);
  await expect(page.getByText('Campus Santiago:')).toContainText('12.917');
});
