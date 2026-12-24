import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

type Call = { method: string; path: string; body: any; query: URLSearchParams };
const HTML = '<html><head><title>Te esperamos el domingo</title></head><body><h1>Hola {{nombre}}</h1><p>Este domingo nos vemos en tu campus.</p></body></html>';
const conteo = { total: 210, wix: 120, gp: 130, bajas: 2, cargados: true, paises: [{ pais: 'Chile', total: 210 }, { pais: 'Uruguay', total: 80 }, { pais: 'Sin país', total: 9 }] };

async function login(page: Page, permissions: string[]) {
  await page.addInitScript((permissions) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 5, email: 'equipo@example.test', firstName: 'Equipo', lastName: 'Comunicaciones', campusId: 1, permissions, status: 'active' }, accessToken: 'test-only', isAuthenticated: true } })), permissions);
}
async function api(page: Page, handler: (c: Call) => unknown) {
  const calls: Call[] = [];
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request(), url = new URL(req.url());
    const call = { method: req.method(), path: url.pathname.replace('/api/v1', ''), body: req.postData() ? req.postDataJSON() : null, query: url.searchParams };
    calls.push(call);
    const out = handler(call);
    if (out && typeof out === 'object' && 'status' in (out as any)) return route.fulfill(out as any);
    return route.fulfill({ json: out ?? [] });
  });
  return calls;
}

for (const width of [393, 1280]) {
  test(`mailing ${width}px: prueba, confirma y envía por tandas`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, ['mailing:send']);
    let tanda = 0;
    const calls = await api(page, ({ method, path }) => {
      if (path === '/mailing/audiencia') return conteo;
      if (path === '/mailing/prueba') return { message: 'Prueba enviada a equipo@example.test. Revisa tu bandeja y también el spam.' };
      if (path === '/mailing/campanas' && method === 'POST') return { id: 'c1', total: 210 };
      if (path === '/mailing/campanas/c1/tanda') { tanda++; return { estado: tanda === 3 ? 'enviada' : 'enviando', enviados: [100, 200, 209][tanda - 1], fallidos: tanda === 3 ? 1 : 0, omitidos: 0, total: 210, pausa: null }; }
      if (path === '/mailing/campanas') return tanda ? [{ id: 'c1', asunto: 'Te esperamos el domingo', remitente: 'ARM Global', audiencia: {}, total: 210, enviados: 209, fallidos: 1, omitidos: 0, estado: 'enviada', createdAt: '2026-12-24T18:00:00Z', creadoPor: 'Equipo Comunicaciones' }] : [];
      return [];
    });
    await page.goto('/dashboard/mailing');
    await expect(page.getByRole('heading', { name: 'Mailing', exact: true })).toBeVisible();
    await expect(page.getByText('210 correos', { exact: true })).toBeVisible();
    // Peticiones de oración no viene marcada; Chile sí.
    await expect(page.getByRole('checkbox', { name: 'Peticiones de oración' })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Chile/ })).toBeChecked();
    await expect(page.getByRole('button', { name: 'Revisar y enviar' })).toBeDisabled();

    await page.locator('input[type=file]').setInputFiles({ name: 'correo.html', mimeType: 'text/html', buffer: Buffer.from(HTML) });
    await expect(page.getByRole('textbox', { name: 'Asunto' })).toHaveValue('Te esperamos el domingo');
    await expect(page.frameLocator('iframe[title="Vista previa del correo"]').getByRole('heading')).toHaveText('Hola María González');
    await page.getByRole('button', { name: 'Enviar prueba' }).click();
    await expect(page.getByText('Prueba enviada a equipo@example.test')).toBeVisible();

    await page.getByRole('button', { name: 'Revisar y enviar' }).click();
    const confirmar = page.getByRole('group', { name: 'Confirmar envío' });
    await expect(confirmar).toContainText('a 210 correos (Chile)');
    expect(calls.some((c) => c.path === '/mailing/campanas' && c.method === 'POST')).toBe(false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('main').evaluate((el) => { el.style.overflow = 'visible'; el.style.height = 'auto'; for (let p = el.parentElement; p; p = p.parentElement) { p.style.height = 'auto'; p.style.overflow = 'visible'; } });
    await page.screenshot({ path: `test-results/mailing-${width}.png`, fullPage: true });
    await confirmar.getByRole('button', { name: 'Sí, enviar ahora' }).click();
    await expect(page.getByText('Mailing enviado a 209 correos; 1 con error')).toBeVisible();
    expect(tanda).toBe(3);
    expect(calls.find((c) => c.path === '/mailing/campanas' && c.method === 'POST')!.body).toMatchObject({ asunto: 'Te esperamos el domingo', remitente: 'ARM Global', totalEsperado: 210, audiencia: { wix: ['contactos', 'eventos', 'formularios'], paises: ['Chile'] } });
    await expect(page.getByRole('region', { name: 'Historial' })).toContainText('209 de 210 enviados');
  });
}

test('mailing: sin cuota se corta y se retoma desde el historial', async ({ page }) => {
  await login(page, ['*']);
  let retomado = false;
  const fila = () => ({ id: 'c1', asunto: 'Navidad', remitente: 'ARM Global', audiencia: {}, total: 300, enviados: retomado ? 300 : 100, fallidos: 0, omitidos: 0, estado: retomado ? 'enviada' : 'detenida', createdAt: '2026-12-24T18:00:00Z', creadoPor: null });
  await api(page, ({ path }) => {
    if (path === '/mailing/audiencia') return conteo;
    if (path === '/mailing/campanas') return [fila()];
    if (path === '/mailing/campanas/c1/retomar') return { estado: 'enviando' };
    if (path === '/mailing/campanas/c1/tanda') { const r = retomado; retomado = true; return r ? { estado: 'enviada', enviados: 300, fallidos: 0, omitidos: 0, total: 300, pausa: null } : { estado: 'enviando', enviados: 100, fallidos: 0, omitidos: 0, total: 300, pausa: 'cuota' }; }
    return [];
  });
  await page.goto('/dashboard/mailing');
  await page.getByRole('button', { name: 'Retomar envío' }).click();
  await expect(page.getByRole('region', { name: '3. Probar y enviar' }).getByRole('alert')).toContainText('límite de envíos del plan de correo');
});

test('mailing: sin permiso no se ve el menú ni la página', async ({ page }) => {
  await login(page, ['content:view']);
  await api(page, () => []);
  await page.goto('/dashboard/mailing');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('link', { name: 'Mailing' })).toHaveCount(0);
});

test('baja pública: pide un clic, sin sesión', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 800 });
  const calls = await api(page, () => ({ ok: true }));
  await page.goto('/mailing/baja?d=7&t=firma');
  await expect(page.getByRole('heading', { name: '¿Dejar de recibir estos correos?' })).toBeVisible();
  expect(calls.filter((c) => c.path === '/mailing-baja')).toHaveLength(0);
  await page.screenshot({ path: 'test-results/mailing-baja.png' });
  await page.getByRole('button', { name: 'Sí, dejar de recibirlos' }).click();
  await expect(page.getByRole('status')).toContainText('no te enviaremos más mailings');
  const c = calls.find((x) => x.path === '/mailing-baja')!;
  expect([c.method, c.query.get('d'), c.query.get('t')]).toEqual(['POST', '7', 'firma']);
});

test('mailing: publica las imágenes del correo, cambia el enlace y exige completar la hora', async ({ page }) => {
  await login(page, ['mailing:send']);
  let subidas = 0;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route('https://almacen.example.test/**', (route) => route.fulfill(route.request().method() === 'GET' ? { contentType: 'image/png', body: png } : { status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: '{}' }));
  const calls = await api(page, ({ method, path }) => {
    if (path === '/mailing/audiencia') return conteo;
    if (path === '/uploads/ticket') return { signedUrl: 'https://almacen.example.test/carga', ticket: 't' };
    if (path === '/uploads/mailing-image/complete') return { url: `https://almacen.example.test/${++subidas}.png` };
    if (path === '/mailing/prueba') return { message: 'Prueba enviada.' };
    if (path === '/mailing/campanas' && method === 'POST') return { id: 'c1', total: 210 };
    if (path === '/mailing/campanas/c1/tanda') return { estado: 'enviada', enviados: 210, fallidos: 0, omitidos: 0, total: 210, pausa: null };
    return [];
  });
  await page.goto('/dashboard/mailing');
  await expect(page.getByText('210 correos', { exact: true })).toBeVisible();
  const correo = '<html><head><title>Feliz Navidad</title></head><body><img src="imagenes/portada.png" alt="Portada"><p>A las [PONER HORA]</p><a href="https://www.youtube.com/@armglobal">Ver el especial</a></body></html>';
  const archivo = page.locator('input[type=file]');
  await archivo.setInputFiles({ name: 'index.html', mimeType: 'text/html', buffer: Buffer.from(correo) });
  await expect(page.getByText('Faltan imágenes:')).toContainText('portada.png');
  await expect(page.getByRole('button', { name: 'Enviar prueba' })).toBeDisabled();
  await archivo.setInputFiles({ name: 'portada.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('Correo cargado con 1 imagen.')).toBeVisible();
  await expect(page.getByText('Faltan imágenes:')).toHaveCount(0);
  expect(calls.find((c) => c.path === '/uploads/ticket')!.body).toMatchObject({ purpose: 'mailing-image', contentType: 'image/png' });

  await expect(page.getByRole('button', { name: 'Enviar prueba' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Revisar y enviar' })).toBeDisabled();
  await page.getByLabel('Enlace de YouTube').fill('no es un link');
  await expect(page.getByRole('button', { name: 'Enviar prueba' })).toBeDisabled();
  await page.getByLabel('Enlace de YouTube').fill('https://youtu.be/abc123');
  await page.getByLabel('Hora', { exact: true }).fill('21:00 horas');
  const vista = page.frameLocator('iframe[title="Vista previa del correo"]');
  await expect(vista.getByText('A las 21:00 horas')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar y enviar' }).click();
  await page.getByRole('button', { name: 'Sí, enviar ahora' }).click();
  await expect(page.getByText('Mailing enviado a 210 correos')).toBeVisible();
  const { html } = calls.find((c) => c.path === '/mailing/campanas' && c.method === 'POST')!.body;
  expect(html).toContain('src="https://almacen.example.test/1.png"');
  expect(html).toContain('A las 21:00 horas');
  expect(html).toContain('href="https://youtu.be/abc123"');
});
