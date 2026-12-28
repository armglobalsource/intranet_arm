import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

const ROOT = '/dashboard/produccion-general/estadisticas';
const JUE = { fecha: '2026-12-24', encuentro: 'Encuentro Jueves 20:00 hrs' }, AM = { fecha: '2026-12-27', encuentro: 'Encuentro Domingo 11:00 hrs' }, PM = { fecha: '2026-12-27', encuentro: 'Encuentro Domingo 19:00 hrs' };
const vacio = { grupos: { hombre: 0, mujer: 0, joven: 0, nino: 0 }, vias: { amigos_familia: 0, redes_sociales: 0, grupo_pequeno: 0, regalo_mil_sonrisas: 0, otro: 0 } };

/** API simulada con memoria: guarda, envía y revisa como el servidor. */
async function api(page: Page, { permissions = ['conexion:report'], puede = { editar: true, revisar: false, nombres: true }, reporte = null as any, campuses = [{ id: 1, nombre: 'Santiago' }], falla = '' } = {}) {
  const state = { reporte, puts: [] as any[], patches: [] as any[] };
  await page.clock.setFixedTime(new Date('2026-12-28T15:00:00Z'));
  await page.addInitScript((permissions) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 1, firstName: 'Demo', lastName: 'ARM', campusId: 1, campus: { id: 1, name: 'Santiago' }, permissions, status: 'active' }, accessToken: 'fixture', isAuthenticated: true } })), permissions);
  const semana = (desde: string) => ({ campus: campuses[0], campuses, semana: { desde, hasta: '2026-12-27' }, hoy: '2026-12-28', reporte: desde === '2026-12-21' ? state.reporte : null,
    encuentros: [JUE, AM, PM], lideresAnteriores: 'Líder A y Líder B', general: [{ ...JUE, nuevos: null, estado: null }, { ...AM, nuevos: 5, estado: 'subido' }, { ...PM, nuevos: null, estado: null }],
    puede: { ...puede, editar: puede.editar && (state.reporte?.estado !== 'subido' || puede.revisar) } });
  await page.route('**/api/v1/**', (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname.replace('/api/v1', '');
    if (path === '/conexion/semana' && req.method() === 'PUT') {
      if (falla) return route.fulfill({ status: 409, json: { message: falla } });
      const body = req.postDataJSON(); state.puts.push(body);
      const personas = body.encuentros.flatMap((e: any) => e.nuevos);
      state.reporte = { ...body, id: 'r1', estado: body.enviar ? 'enviado' : 'borrador', observacion: null, version: (state.reporte?.version ?? 0) + 1, actualizado: '2026-12-28T15:00:00Z', totales: { ...vacio, nuevos: personas.length, paso1: 0, paso2: 0 } };
      return route.fulfill({ json: semana(body.semana) });
    }
    if (path === '/conexion/semana') return route.fulfill({ json: semana(url.searchParams.get('semana')!) });
    if (path === '/conexion') return route.fulfill({ json: [{ id: 'r0', campusId: 1, campus: 'Santiago', semana: '2026-12-14', hasta: '2026-12-20', estado: 'subido', nuevos: 4, paso1: 2, paso2: 1, porRevisar: false }] });
    if (path.startsWith('/conexion/r1/')) {
      const accion = path.split('/').pop(), body = req.postDataJSON(); state.patches.push({ accion, ...body });
      state.reporte = { ...state.reporte, estado: accion === 'subir' ? 'subido' : 'observado', observacion: body.observacion ?? null, version: state.reporte.version + 1 };
      return route.fulfill({ json: semana('2026-12-21') });
    }
    if (path === '/encuentros/revision') return route.fulfill({ json: { campusIds: [], items: [] } });
    if (path === '/encuentros/pendientes') return route.fulfill({ json: { progreso: [], pendientes: [], reportes: [], revisar: [] } });
    return route.fulfill({ json: [] });
  });
  return state;
}
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('main')!.scrollWidth <= document.querySelector('main')!.clientWidth);
const card = (page: Page, name: string) => page.getByRole('region', { name });
async function agregar(page: Page, encuentro: string, [quien, como, nombre = '', detalle = '']: string[]) {
  await card(page, encuentro).getByRole('button', { name: 'Agregar persona' }).click();
  const dialog = page.getByRole('dialog', { name: 'Persona nueva' });
  await dialog.getByRole('button', { name: quien, exact: true }).click();
  await dialog.getByRole('button', { name: como, exact: true }).click();
  if (nombre) await dialog.getByLabel('Nombre').fill(nombre);
  if (detalle) await dialog.getByLabel('Detalle').fill(detalle);
  await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(dialog).toBeHidden();
}

for (const [width, height] of [[320, 568], [375, 667], [430, 932], [1280, 800]]) {
  test(`Conexión ${width}px: el equipo llena la semana completa y la envía`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const state = await api(page);
    await page.goto(`${ROOT}/conexion`);
    await expect(page.getByText('Semana pasada')).toBeVisible();
    await expect(page.getByText('0 de 3 encuentros listos')).toBeVisible();
    expect(await fits(page)).toBe(true);
    await expect(page.getByRole('button', { name: 'Enviar reporte' })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/conexion-${width}-inicio.png` });

    // Enviar incompleto marca lo que falta y no llama a la API.
    await page.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(page.locator('.cx-notice')).toContainText('Falta completar');
    await expect(card(page, 'Jueves 20:00, 24 de diciembre')).toContainText('marca «Sin nuevos»');
    expect(state.puts).toHaveLength(0);

    await card(page, 'Jueves 20:00, 24 de diciembre').getByRole('button', { name: 'Sin nuevos' }).click();
    const am = 'Domingo 11:00, 27 de diciembre', pm = 'Domingo 19:00, 27 de diciembre';
    await agregar(page, am, ['Hombre', 'Amigos o familia', 'Persona Uno', 'Una amiga']);
    await agregar(page, am, ['Mujer', 'Redes sociales', 'Persona Dos']);
    await agregar(page, am, ['Mujer', 'Un Regalo Mil Sonrisas', 'Persona Tres']);
    await agregar(page, am, ['Niño o niña', 'Un Regalo Mil Sonrisas', '', 'Vino con Persona Tres']);
    await expect(card(page, am)).toContainText('no coincide');

    // Dos seguidas sin cerrar la ventana.
    await card(page, pm).getByRole('button', { name: 'Agregar persona' }).click();
    const dialog = page.getByRole('dialog', { name: 'Persona nueva' });
    await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Elige si es');
    for (const b of await dialog.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await dialog.getByRole('button', { name: 'Hombre', exact: true }).click();
    await dialog.getByRole('button', { name: 'Grupo pequeño' }).click();
    await page.screenshot({ path: `test-results/conexion-${width}-persona.png` });
    await dialog.getByRole('button', { name: 'Agregar y seguir' }).click();
    await expect(dialog.getByRole('status')).toContainText('Agregada');
    await dialog.getByRole('button', { name: 'Hombre', exact: true }).click();
    await dialog.getByRole('button', { name: 'Amigos o familia' }).click();
    await dialog.getByRole('button', { name: 'Agregar', exact: true }).click();

    await page.getByRole('button', { name: 'Sumar en Paso 1' }).click();
    await page.getByLabel('Paso 1', { exact: true }).fill('5');
    await page.getByLabel('Paso 2', { exact: true }).fill('0');
    await expect(page.getByLabel('Líderes de la semana')).toHaveValue('Líder A y Líder B');

    const resumen = card(page, 'Resumen de la semana');
    await expect(resumen.locator('.cx-count')).toHaveText('6');
    await expect(resumen.locator('dd')).toHaveText(['3', '2', '0', '1']);
    await expect(resumen.locator('.cx-vias li')).toHaveText(['Amigos o familia2', 'Un Regalo Mil Sonrisas2', 'Redes sociales1', 'Grupo pequeño1']);
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: `test-results/conexion-${width}-lleno.png` });

    await page.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(page.locator('.cx-notice')).toContainText('quedó enviado');
    await expect(page.locator('.cx-status')).toContainText('Por revisar');
    expect(state.puts).toHaveLength(1);
    expect(state.puts[0]).toMatchObject({ campusId: 1, semana: '2026-12-21', paso1: 5, paso2: 0, enviar: true, version: null, lideres: 'Líder A y Líder B' });
    expect(state.puts[0].encuentros.map((e: any) => [e.sinNuevos, e.nuevos.length])).toEqual([[true, 0], [false, 4], [false, 2]]);
    expect(state.puts[0].encuentros[1].nuevos[3]).toEqual({ grupo: 'nino', via: 'regalo_mil_sonrisas', detalle: 'Vino con Persona Tres' });
    await page.locator('main').evaluate((m) => m.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/conexion-${width}-enviado.png` });
  });
}

test('guarda el avance, lo retoma, edita y quita personas', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const state = await api(page);
  await page.goto(`${ROOT}/conexion`);
  await agregar(page, 'Domingo 11:00, 27 de diciembre', ['Joven', 'Redes sociales', 'Persona Uno']);
  await page.getByRole('button', { name: 'Guardar avance' }).click();
  await expect(page.locator('.cx-notice')).toContainText('Avance guardado');
  await expect(page.getByText('1 de 3 encuentros listos')).toBeVisible();
  await page.getByRole('button', { name: 'Editar Persona Uno' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar persona' });
  await expect(dialog.getByRole('button', { name: 'Joven' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Quitar' }).click();
  await expect(page.getByText('0 de 3 encuentros listos')).toBeVisible();

  // Con cambios pendientes, cambiar de semana pide confirmación.
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await page.getByRole('button', { name: 'Volver y guardar' }).click();
  await expect(page.getByText('Semana pasada')).toBeVisible();
  await page.getByRole('button', { name: 'Guardar avance' }).click();
  await expect(page.locator('.cx-notice')).toContainText('Avance guardado');
  expect(state.puts.map((p) => [p.version, p.enviar])).toEqual([[null, false], [1, false]]);
  await page.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(page).toHaveURL(/semana=2026-12-14/);
});

test('agrega un encuentro especial y muestra el rechazo del servidor sin perder lo escrito', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await api(page, { falla: 'Otra persona guardó cambios en este reporte. Recarga para verlos antes de continuar' });
  await page.goto(`${ROOT}/conexion`);
  await page.getByRole('button', { name: 'Agregar otro encuentro' }).click();
  await page.getByLabel('Nombre').fill('Noche de Navidad');
  await page.getByLabel('Fecha').fill('2026-12-24');
  await card(page, 'Otro encuentro').getByRole('button', { name: 'Agregar', exact: true }).click();
  await agregar(page, 'Noche de Navidad, 24 de diciembre', ['Mujer', 'Otro', 'Persona Uno', 'Pasaba por la calle']);
  await page.getByRole('button', { name: 'Guardar avance' }).click();
  await expect(page.getByText('Otra persona guardó cambios')).toBeVisible();
  await expect(page.getByText('Persona Uno')).toBeVisible();
});

const enviado = { id: 'r1', estado: 'enviado', lideres: 'Líder A', encuentros: [{ ...JUE, sinNuevos: true, nuevos: [] }, { ...AM, sinNuevos: false, nuevos: [{ grupo: 'mujer', via: 'redes_sociales', nombre: 'Persona Dos' }] }, { ...PM, sinNuevos: true, nuevos: [] }], paso1: 1, paso2: 0, observacion: null, version: 2, actualizado: '2026-12-28T10:00:00Z', totales: { ...vacio, nuevos: 1, paso1: 1, paso2: 0 } };

test('el administrador del campus devuelve con una observación o sube el reporte', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const state = await api(page, { permissions: ['encuentros:review'], puede: { editar: true, revisar: true, nombres: true }, reporte: enviado });
  await page.goto(`${ROOT}/conexion?semana=2026-12-21&campus=1`);
  await expect(page.getByText('Persona Dos')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Subir reporte' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Devolver' }).click();
  await expect(page.getByRole('button', { name: 'Devolver al equipo' })).toBeDisabled();
  await page.getByLabel('¿Qué hay que corregir?').fill('Falta el jueves');
  await page.screenshot({ path: 'test-results/conexion-375-revision.png' });
  await page.getByRole('button', { name: 'Devolver al equipo' }).click();
  await expect(page.getByText('Para corregir:')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(page.locator('.cx-status')).toContainText('Por revisar');
  await page.getByRole('button', { name: 'Subir reporte' }).click();
  await expect(page.locator('.cx-notice')).toContainText('ya cuenta en Estadísticas');
  expect(state.patches).toEqual([{ accion: 'observar', version: 2, observacion: 'Falta el jueves' }, { accion: 'subir', version: 4 }]);
});

test('quien solo ve Estadísticas consulta cifras sin poder editar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const sinNombres = { ...enviado, estado: 'subido', encuentros: enviado.encuentros.map((e) => ({ ...e, nuevos: e.nuevos.map(({ grupo, via }) => ({ grupo, via })) })) };
  await api(page, { permissions: ['estadisticas:view'], puede: { editar: false, revisar: false, nombres: false }, reporte: sinNombres });
  await page.goto(`${ROOT}/conexion`);
  await expect(page.getByText('Los nombres solo los ven')).toBeVisible();
  await expect(page.getByRole('button', { name: /Agregar|Enviar|Guardar|Corregir|Subir/ })).toHaveCount(0);
});

test('el equipo de Conexión llega desde el menú y no ve otras secciones', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await api(page);
  await page.goto('/dashboard');
  const bar = page.getByRole('navigation', { name: 'Accesos rápidos' });
  await expect(bar.getByRole('link')).toHaveText(['Inicio', 'Estadísticas']);
  await bar.getByRole('link', { name: 'Estadísticas' }).click();
  await expect(page).toHaveURL(new RegExp(`${ROOT}/conexion`));
  await expect(page.getByRole('heading', { name: 'Personas nuevas' })).toBeVisible();
});

test('quien ingresa y aprueba Conexión envía, sube y no ve la revisión de reportes generales', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const state = await api(page, { permissions: ['conexion:report', 'conexion:review'], puede: { editar: true, revisar: true, nombres: true }, reporte: { ...enviado, estado: 'observado', observacion: 'Falta el jueves' } });
  await page.goto(`${ROOT}/conexion?semana=2026-12-21&campus=1`);
  await page.getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(page.locator('.cx-notice')).toContainText('toca «Subir reporte»');
  await page.getByRole('button', { name: 'Subir reporte' }).click();
  await expect(page.locator('.cx-notice')).toContainText('ya cuenta en Estadísticas');
  expect(state.patches).toEqual([{ accion: 'subir', version: 3 }]);
  await expect(page.getByRole('link', { name: /^Revisar/ })).toHaveCount(0);
});
