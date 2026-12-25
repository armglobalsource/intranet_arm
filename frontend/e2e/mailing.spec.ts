import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

type Call = { method: string; path: string; body: any; query: URLSearchParams };
const HTML = '<html><head><title>Te esperamos el domingo</title></head><body><h1>Hola {{nombre}}</h1><p>Este domingo nos vemos en tu campus.</p></body></html>';
const conteo = { total: 210, wix: 120, gp: 130, bajas: 2, rebotes: 7, cargados: true, paises: [{ pais: 'Chile', total: 210 }, { pais: 'Uruguay', total: 80 }, { pais: 'Sin país', total: 9 }] };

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
    await expect(page.getByText(/7 excluidos porque su correo rebotó/)).toBeVisible();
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

for (const width of [393, 1280]) {
  test(`mailing ${width}px: avance en vivo y quién hizo clic`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, ['mailing:send']);
    const persona = (i: number) => ({ id: String(i), email: `p${i}@example.invalid`, nombre: `Persona ${i}`, estado: 'enviado', enviadoAt: '2026-12-24T23:10:00Z', error: null, veces: 2, ultimoClic: '2026-12-24T23:30:00Z', enlaces: ['https://youtu.be/abc123'] });
    let clics = 90;
    const calls = await api(page, ({ path, query }) => {
      if (path === '/mailing/audiencia') return conteo;
      if (path === '/mailing/campanas') return [{ id: 'c1', asunto: 'Feliz Navidad', remitente: 'ARM Global', audiencia: {}, total: 1000, enviados: 600, fallidos: 10, omitidos: 5, clics, estado: 'enviando', createdAt: '2026-12-24T23:00:00Z', creadoPor: null }];
      if (path === '/mailing/rebotes') return { url: 'https://example.com/api/v1/mailing-avisos?t=firma', ultimoAviso: '2026-12-24T23:00:00Z' };
      if (path === '/mailing/campanas/c1/avance') return { entregados: 500, rebotados: 40, spam: 1, bloqueados: 2, id: 'c1', asunto: 'Feliz Navidad', estado: 'enviando', total: 1000, enviados: 600, fallidos: 10, omitidos: 5, pendientes: 385, clics, enlaces: [{ url: 'https://youtu.be/abc123', personas: 85, veces: 120 }, { url: 'https://www.instagram.com/armglobal_', personas: 9, veces: 9 }] };
      if (path === '/mailing/campanas/c1/personas') {
        if (query.get('q')) return { personas: [persona(77)], hayMas: false };
        if (query.get('ver') === 'rebotado') return { personas: [{ ...persona(3), veces: null, ultimoClic: null, enlaces: [], entrega: 'rebotado', error: 'La dirección no existe' }], hayMas: false };
        if (query.get('ver') !== 'clic') return { personas: [], hayMas: false };
        const desde = Number(query.get('desde'));
        return { personas: Array.from({ length: desde ? 40 : 50 }, (_, i) => persona(desde + i + 1)), hayMas: !desde };
      }
      return [];
    });
    await page.goto('/dashboard/mailing');
    await expect(page.getByText('90 hicieron clic')).toBeVisible();
    const panel = page.getByRole('region', { name: 'Avance: Feliz Navidad' });
    await expect(panel).toContainText('615 de 1.000 correos procesados');
    await expect(panel.getByRole('img')).toHaveAccessibleName('600 enviados, 10 con error, 5 de baja y 385 por enviar');
    await expect(panel).toContainText('90 15%');
    await expect(page.getByText('Rebotes conectados con Resend.')).toBeVisible();
    await expect(panel.getByRole('alert')).toContainText('Rebota el 7,4%');
    await expect(panel).toContainText('85 personas');
    const personas = panel.getByRole('list', { name: 'Personas' }).getByRole('listitem');
    await expect(personas).toHaveCount(50);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await panel.screenshot({ path: `test-results/mailing-avance-${width}.png` });
    clics = 120;
    await panel.getByRole('button', { name: 'Actualizar' }).click();
    await expect(panel).toContainText('120 20%', { timeout: 4000 });
    await expect(page.getByText('120 hicieron clic')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
    await expect(panel).toContainText(/Datos de las \d/);
    await panel.getByRole('button', { name: 'Ver más' }).click();
    await expect(personas).toHaveCount(90);
    await panel.getByLabel('Buscar por nombre o correo').fill('77');
    await expect(personas).toHaveCount(1);
    await panel.getByLabel('Buscar por nombre o correo').fill('');
    await panel.getByRole('button', { name: /No llegaron/ }).click();
    await expect(personas).toContainText('La dirección no existe');
    await panel.getByRole('button', { name: /Con error/ }).click();
    await expect(panel).toContainText('No hay personas en este grupo.');
    expect(calls.some((c) => c.path.endsWith('/personas') && c.query.get('ver') === 'fallido')).toBe(true);
  });
}

for (const width of [393, 1280]) {
  test(`mailing ${width}px: al elegir un envío el panel muestra sus resultados`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, ['mailing:send']);
    const base = { asunto: 'Feliz Navidad ARM Global', remitente: 'ARM Global', fallidos: 0, omitidos: 0, estado: 'enviada', creadoPor: 'Equipo Comunicaciones' };
    const envios = [
      { ...base, id: 'c2', audiencia: { etiqueta: 'Staff @armglobal.org' }, total: 50, enviados: 50, entregados: 30, rebotados: 20, clics: 3, createdAt: '2026-12-24T23:49:00Z' },
      { ...base, id: 'c1', audiencia: { wix: ['contactos'], gp: ['lider'], paises: ['Chile', 'Perú', 'Uruguay', 'España'] }, total: 1000, enviados: 1000, entregados: 900, rebotados: 1, clics: 62, createdAt: '2026-12-24T23:31:00Z' },
      ...Array.from({ length: 6 }, (_, i) => ({ ...base, id: `v${i}`, asunto: `Antiguo ${i}`, audiencia: {}, total: 10, enviados: 10, createdAt: '2026-11-01T12:00:00Z' })),
    ];
    await api(page, ({ path }) => {
      if (path === '/mailing/audiencia') return conteo;
      if (path === '/mailing/rebotes') return { url: 'https://example.com/x', ultimoAviso: '2026-12-24T23:00:00Z' };
      if (path === '/mailing/campanas') return envios;
      const e = envios.find((x) => path === `/mailing/campanas/${x.id}/avance`);
      if (e) return { ...e, pendientes: 0, bloqueados: 0, spam: 0, enlaces: [] };
      return path.endsWith('/personas') ? { personas: [], hayMas: false } : [];
    });
    await page.goto('/dashboard/mailing');
    const lista = page.getByRole('region', { name: 'Historial' }), panel = page.getByRole('region', { name: /^Avance/ });
    const staff = lista.getByRole('button', { name: /Staff @armglobal\.org/ }), masivo = lista.getByRole('button', { name: /Wix y Grupos Pequeños · 4 países/ });
    // Parte mostrando el último.
    await expect(staff).toHaveAttribute('aria-pressed', 'true');
    await expect(staff).toContainText('30 entregados · 20 rebotes · 3 hicieron clic');
    await expect(panel).toContainText('Staff @armglobal.org');
    await expect(panel).toContainText('50 de 50 correos procesados');
    await masivo.click();
    await expect(masivo).toHaveAttribute('aria-pressed', 'true');
    await expect(staff).toHaveAttribute('aria-pressed', 'false');
    await expect(masivo).toContainText('900 entregados · 1 rebote · 62 hicieron clic');
    await expect(panel).toContainText('1.000 de 1.000 correos procesados');
    await expect(panel).toContainText('Wix y Grupos Pequeños · 4 países');
    await expect(panel).not.toContainText('Staff');
    await expect(panel.getByRole('heading', { name: /^Avance/ })).toBeInViewport();
    // En el celular el panel sube hasta quedar bajo la barra superior.
    if (width < 1100) await expect.poll(async () => (await panel.boundingBox())!.y).toBeLessThan(120);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/mailing-historial-${width}.png` });
    await expect(lista.getByRole('listitem')).toHaveCount(6);
    await lista.getByRole('button', { name: 'Ver los 8 envíos' }).click();
    await expect(lista.getByRole('listitem')).toHaveCount(8);
  });
}

test('mailing: explica cómo conectar los rebotes y confirma cuando funciona', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 900 });
  await login(page, ['mailing:send']);
  let conectado = false;
  await api(page, ({ path }) => (path === '/mailing/audiencia' ? conteo : path === '/mailing/rebotes' ? { url: 'https://example.com/api/v1/mailing-avisos?t=firma', ultimoAviso: conectado ? '2026-12-24T23:00:00Z' : null } : []));
  await page.goto('/dashboard/mailing');
  const caja = page.getByRole('region', { name: 'Conecta los rebotes (una sola vez)' });
  await expect(caja.getByLabel('Dirección para Resend')).toHaveValue('https://example.com/api/v1/mailing-avisos?t=firma');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await caja.screenshot({ path: 'test-results/mailing-rebotes.png' });
  conectado = true;
  await expect(page.getByText('Rebotes conectados con Resend.')).toBeVisible({ timeout: 12000 });
  await expect(caja).toHaveCount(0);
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
