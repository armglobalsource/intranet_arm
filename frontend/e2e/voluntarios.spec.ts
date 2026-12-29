import { test, expect, type Page } from '@playwright/test';

test.use({ baseURL: process.env.FICHA_UI_BASE_URL ?? 'http://localhost:3005', channel: process.env.FICHA_UI_BROWSER, timezoneId: 'America/Santiago' });

const ROOT = '/dashboard/voluntarios', K = '11111111-1111-4111-8111-111111111111', T = '22222222-2222-4222-8222-222222222222';
const enc = (fecha: string, clave: string, etiqueta: string, horas: string) => ({ id: `${fecha}|${clave}`, fecha, clave, etiqueta, horas });
const semanaDe = (mie: string, dom: string) => [enc(mie, 'Miércoles_20:00', 'Miércoles 20:00', '20:00'), enc(dom, 'Domingo_AM', 'Domingo AM', '09:00 · 11:00 · 13:00'), enc(dom, 'Domingo_PM', 'Domingo PM', '17:00 · 19:00')];
const ESTA = semanaDe('2026-12-30', '2027-01-03'), PROX = semanaDe('2027-01-06', '2027-01-10');
const p = (id: number, nombre: string, extra = {}) => ({ id, nombre, vigente: true, email: `${id}@arm.test`, telefono: null, ...extra });

/** API simulada con memoria: recuerda lo que se guarda y registra cada cambio. */
async function api(page: Page, nivel: 'total' | 'admin' | 'pastor' | 'lider' | null, { porResponder = 0 } = {}) {
  const calls: { method: string; path: string; body: any }[] = [];
  const administra = nivel === 'total' || nivel === 'admin';
  const state = {
    equipos: [{ id: K, nombre: 'Kids', area: 'kids', lidero: nivel === 'lider', lideres: [p(4, 'Laura Líder', { telefono: '+56 9 1111 1111' })], voluntarios: [p(5, 'Vicente Uno'), p(6, 'Violeta Dos', { vigente: false })] }, { id: T, nombre: 'Técnica', area: 'tecnica', lidero: false, lideres: [], voluntarios: [] }] as any[],
    responsables: { admins: [p(2, 'Ada Administradora')], pastores: [] as any[] },
    planilla: {
      equipo: { id: K, nombre: 'Kids' }, campus: { id: 1, nombre: 'Santiago' }, semana: { desde: '2026-12-28', hasta: '2027-01-03' }, hoy: '2026-12-29', encuentros: ESTA, puede: { editar: nivel !== 'pastor' }, convocatoria: null as any,
      personas: [
        { id: 4, nombre: 'Laura Líder', rol: 'lider', telefono: null, disponibilidad: {}, asignaciones: {} as any, otros: {} },
        { id: 5, nombre: 'Vicente Uno', rol: 'voluntario', telefono: null, disponibilidad: { [ESTA[1].id]: true, [ESTA[0].id]: false }, asignaciones: {} as any, otros: {} },
        { id: 6, nombre: 'Violeta Dos de Apellido Compuesto', rol: 'voluntario', telefono: null, disponibilidad: { [ESTA[1].id]: true }, asignaciones: {} as any, otros: { [ESTA[1].id]: 'Técnica' } },
      ],
    },
    mio: {
      hoy: '2026-12-29', campus: { id: 1, nombre: 'Santiago' }, equipos: [{ id: K, nombre: 'Kids', rol: 'voluntario' }], disponibilidad: {} as Record<string, boolean>,
      convocatorias: [{ id: 'a1', encuentroId: ESTA[1].id, fecha: ESTA[1].fecha, etiqueta: 'Domingo AM', horas: ESTA[1].horas, equipo: 'Kids', mensaje: 'Llegar a las 8:15', estado: 'pendiente', motivo: null as string | null }],
      semanas: [{ desde: '2026-12-28', hasta: '2027-01-03', encuentros: ESTA }, { desde: '2027-01-04', hasta: '2027-01-10', encuentros: PROX }],
    },
  };
  await page.clock.setFixedTime(new Date('2026-12-29T15:00:00Z'));
  await page.addInitScript((permissions) => localStorage.setItem('auth-storage', JSON.stringify({ version: 0, state: { user: { id: 9, firstName: 'Demo', lastName: 'ARM', campusId: 1, campus: { id: 1, name: 'Santiago' }, permissions, status: 'active' }, accessToken: 'fixture', isAuthenticated: true } })), nivel === 'total' ? ['*'] : []);
  const campus = () => ({
    campus: { id: 1, nombre: 'Santiago', conHorarios: true }, nivel, puede: { administrar: administra, nombrarResponsables: nivel === 'total' }, responsables: state.responsables,
    areas: [{ key: 'kids', label: 'Kids' }, { key: 'tecnica', label: 'Técnica' }, { key: 'cocina', label: 'Cocina' }], sinEquipo: administra ? { total: 12, interesados: 3 } : null, equipos: nivel === 'lider' ? state.equipos.slice(0, 1) : state.equipos,
  });
  await page.route('**/api/v1/**', (route) => {
    const req = route.request(), path = new URL(req.url()).pathname.replace('/api/v1', ''), method = req.method();
    const body = method === 'GET' || method === 'DELETE' ? null : req.postDataJSON();
    if (method !== 'GET' && path.startsWith('/voluntarios')) calls.push({ method, path, body });
    const json = (v: unknown) => route.fulfill({ json: v });
    if (path === '/voluntarios/inicio') return json({ hoy: '2026-12-29', semana: '2026-12-28', porResponder, equipos: nivel ? [] : [{ id: K, nombre: 'Kids', campusId: 1, campus: 'Santiago', rol: 'voluntario' }], campuses: nivel ? [{ id: 1, nombre: 'Santiago', nivel }, ...(nivel === 'total' ? [{ id: 2, nombre: 'Puente Alto', nivel }] : [])] : [] });
    if (path === '/voluntarios/campus/1') return json(campus());
    if (path === '/voluntarios/campus/1/semana') return json({ campus: { id: 1, nombre: 'Santiago', conHorarios: true }, semana: state.planilla.semana, nivel, equipos: [{ id: K, nombre: 'Kids', area: 'kids', estado: 'publicada', personas: 8, sirven: 5, confirmados: 3, pendientes: 2, rechazados: 1 }, { id: T, nombre: 'Técnica', area: 'tecnica', estado: null, personas: 1, sirven: 0, confirmados: 0, pendientes: 0, rechazados: 0 }] });
    if (path === '/voluntarios/campus/1/personas') return json([
      { id: 7, nombre: 'Carla Sin Datos', email: 'c@x', sirve: null, areas: [], equipos: [] }, { id: 8, nombre: 'Diego Técnico', email: 'd@x', sirve: 'yes', areas: ['Técnica', 'Sonido en vivo'], equipos: [] },
      { id: 5, nombre: 'Vicente Uno', email: 'v@x', sirve: 'yes', areas: ['Kids'], equipos: state.equipos.filter((e) => e.voluntarios.some((v: any) => v.id === 5)).map((e) => ({ id: e.id, nombre: e.nombre, rol: 'voluntario' })) },
    ]);
    if (path === '/voluntarios/buscar') return json([{ id: 3, nombre: 'Pablo Pastor', email: 'p@x', campus: 'Santiago' }]);
    if (path === '/voluntarios/campus/1/responsables') { state.responsables.pastores = body.activo ? [p(3, 'Pablo Pastor')] : []; return json(campus()); }
    if (path === '/voluntarios/equipos') { state.equipos.push({ id: 'n', nombre: body.nombre, area: body.area, lidero: false, lideres: [], voluntarios: [] }); return json(campus()); }
    const miembro = path.match(/equipos\/([^/]+)\/personas\/(\d+)$/);
    if (miembro) {
      const e = state.equipos.find((x) => x.id === miembro[1]), id = Number(miembro[2]);
      e.lideres = e.lideres.filter((x: any) => x.id !== id); e.voluntarios = e.voluntarios.filter((x: any) => x.id !== id);
      if (body) e[body.rol === 'lider' ? 'lideres' : 'voluntarios'].push(p(id, id === 8 ? 'Diego Técnico' : 'Vicente Uno'));
      return json(campus());
    }
    if (path.endsWith('/semana/disponibilidad')) { state.planilla.convocatoria = { estado: 'borrador', mensaje: '', version: 0, pedida: '2026-12-29T15:00:00Z', publicada: null }; return json({ ...state.planilla, avisados: 3 }); }
    if (path === `/voluntarios/equipos/${K}/semana`) {
      if (method === 'PUT') {
        state.planilla.convocatoria = { estado: body.publicar ? 'publicada' : 'borrador', mensaje: body.mensaje, version: (body.version ?? 0) + 1, pedida: null, publicada: null };
        for (const x of state.planilla.personas) x.asignaciones = Object.fromEntries(body.asignaciones.filter((a: any) => a.personaId === x.id).map((a: any) => [`${a.fecha}|${a.clave}`, { estado: 'pendiente', motivo: null }]));
      }
      return json(state.planilla);
    }
    if (path === '/voluntarios/mio/disponibilidad') { for (const r of body.respuestas) state.mio.disponibilidad[`${r.fecha}|${r.clave}`] = r.disponible; return json(state.mio); }
    if (path === '/voluntarios/mio/convocatorias') { Object.assign(state.mio.convocatorias[0], { estado: body.confirma ? 'confirmado' : 'rechazado', motivo: body.motivo ?? null }); return json(state.mio); }
    if (path === '/voluntarios/mio') return json(state.mio);
    if (path === '/encuentros/revision') return json({ campusIds: [], items: [] });
    if (path === '/encuentros/pendientes') return json({ progreso: [], pendientes: [], reportes: [], revisar: [] });
    return json([]);
  });
  return calls;
}
const fits = (page: Page) => page.evaluate(() => { const m = document.querySelector('main')!; return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth; });
const foto = (page: Page, nombre: string) => page.screenshot({ path: `test-results/voluntarios-${nombre}.png` });

for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) {
  test(`${width}px: el voluntario responde su convocatoria y marca cuándo puede`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const calls = await api(page, null);
    await page.goto(ROOT);
    await expect(page.getByRole('heading', { name: 'Mis convocatorias' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Secciones de Voluntarios' })).toHaveCount(0);
    await expect(page.getByText('Llegar a las 8:15')).toBeVisible();
    expect(await fits(page)).toBe(true);
    await foto(page, `${width}-servicio`);

    await page.getByRole('group', { name: 'Miércoles 20:00, 30' }).getByRole('button', { name: 'No puedo' }).click();
    await expect(page.getByRole('group', { name: 'Miércoles 20:00, 30' }).getByRole('button', { name: 'No puedo' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('region', { name: /Próxima semana/ }).getByRole('button', { name: 'Puedo en todos' }).click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[0].body.respuestas).toEqual([{ fecha: '2026-12-30', clave: 'Miércoles_20:00', disponible: false }]);
    expect(calls[1].body.respuestas).toHaveLength(3);

    const turnos = page.getByRole('region', { name: 'Mis convocatorias' });
    await turnos.getByRole('button', { name: 'No puedo' }).click();
    await turnos.getByLabel('Motivo (opcional)').fill('Viaje');
    await turnos.getByRole('button', { name: 'Avisar que no puedo' }).click();
    await expect(turnos.getByText('No puedes')).toBeVisible();
    await turnos.getByRole('button', { name: /Cambiar respuesta/ }).click();
    await turnos.getByRole('button', { name: 'Confirmo' }).click();
    await expect(turnos.getByText('Confirmaste')).toBeVisible();
    expect(calls.slice(2).map((c) => c.body)).toEqual([{ ids: ['a1'], confirma: false, motivo: 'Viaje' }, { ids: ['a1'], confirma: true }]);
  });

  test(`${width}px: el líder pide disponibilidad, elige quién sirve y publica`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const calls = await api(page, 'lider');
    await page.goto(ROOT);
    await expect(page.getByText('Sirven 5 de 8 personas')).toBeVisible();
    expect(await fits(page)).toBe(true);
    await foto(page, `${width}-semana`);
    await page.getByRole('button', { name: /^Kids/ }).click();

    const am = page.getByRole('region', { name: /Domingo AM/ });
    await am.getByRole('checkbox', { name: /Vicente Uno/ }).check({ force: true });
    // Pedir disponibilidad no borra lo que ya se marcó.
    await page.getByRole('button', { name: 'Pedir disponibilidad' }).click();
    await expect(page.getByText('Avisamos a 3 personas')).toBeVisible();
    await expect(am.getByRole('checkbox', { name: /Vicente Uno/ })).toBeChecked();
    await expect(page.getByRole('region', { name: /Miércoles 20:00/ }).getByRole('checkbox', { name: /Vicente Uno/ })).toBeDisabled();
    await expect(am.getByText('También sirve en Técnica')).toBeVisible();
    expect(await fits(page)).toBe(true);
    await expect(page.getByRole('button', { name: 'Publicar y avisar' })).toBeInViewport({ ratio: 1 });
    await foto(page, `${width}-planilla`);

    await page.getByLabel('Mensaje para los convocados').fill('Llegar 8:15');
    await page.getByRole('button', { name: 'Publicar y avisar' }).click();
    await expect(page.getByText('Convocatoria publicada')).toBeVisible();
    await expect(am.getByText('Por responder')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Guardar y avisar' })).toBeDisabled();
    expect(calls.at(-1)!.body).toEqual({ semana: '2026-12-28', mensaje: 'Llegar 8:15', asignaciones: [{ personaId: 5, fecha: '2027-01-03', clave: 'Domingo_AM' }], publicar: true, version: 0 });
  });

  test(`${width}px: el administrador arma equipos con las personas registradas`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const calls = await api(page, 'total');
    await page.goto(`${ROOT}?vista=equipos`);
    await expect(page.getByText('12 personas registradas sin equipo')).toBeVisible();
    expect(await fits(page)).toBe(true);
    await foto(page, `${width}-equipos`);

    await page.getByRole('button', { name: 'Nombrar', exact: true }).click();
    const nombrar = page.getByRole('dialog', { name: 'Nombrar en Santiago' });
    await nombrar.getByLabel('Buscar persona').fill('pablo');
    await nombrar.getByRole('button', { name: 'Nombrar a Pablo Pastor como pastor' }).click();
    await nombrar.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByRole('region', { name: 'Responsables del campus' }).getByText('Pablo Pastor')).toBeVisible();

    await page.getByRole('region', { name: 'Técnica' }).getByRole('button', { name: 'Agregar personas' }).click();
    const agregar = page.getByRole('dialog', { name: 'Agregar personas' });
    await expect(agregar.getByRole('listitem').first()).toContainText('Diego Técnico');
    await foto(page, `${width}-agregar`);
    await agregar.getByRole('button', { name: 'Agregar a Diego Técnico como líder' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Técnica' })).toContainText('Diego Técnico');

    await page.getByRole('button', { name: 'Nuevo equipo' }).click();
    const nuevo = page.getByRole('dialog', { name: 'Nuevo equipo' });
    await nuevo.getByLabel('Área').selectOption('cocina');
    await expect(nuevo.getByLabel('Nombre')).toHaveValue('Cocina');
    await nuevo.getByRole('button', { name: 'Crear equipo' }).click();
    await expect(page.getByRole('region', { name: 'Cocina' })).toBeVisible();

    await page.getByRole('button', { name: 'Cambiar a Vicente Uno en Kids' }).click();
    await page.getByRole('button', { name: 'Quitar del equipo' }).click();
    await page.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(page.getByRole('region', { name: 'Kids' })).not.toContainText('Vicente Uno');
    expect(calls.map((c) => [c.method, c.path, c.body])).toEqual([
      ['PUT', '/voluntarios/campus/1/responsables', { personaId: 3, tipo: 'pastor', activo: true }], ['PUT', `/voluntarios/equipos/${T}/personas/8`, { rol: 'lider' }],
      ['POST', '/voluntarios/equipos', { campusId: 1, nombre: 'Cocina', area: 'cocina' }], ['DELETE', `/voluntarios/equipos/${K}/personas/5`, null],
    ]);
  });
}

test('el pastor consulta sin poder modificar', async ({ page }) => {
  await api(page, 'pastor');
  await page.goto(`${ROOT}?vista=equipos`);
  await expect(page.getByRole('region', { name: 'Kids' })).toBeVisible();
  for (const name of ['Nuevo equipo', 'Agregar personas', 'Nombrar']) await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.goto(`${ROOT}?vista=convocatoria&equipo=${K}`);
  await expect(page.getByRole('region', { name: /Domingo AM/ }).getByRole('checkbox', { name: /Vicente Uno/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Publicar|Pedir/ })).toHaveCount(0);
});

test('avisa antes de perder cambios y muestra lo pendiente en el inicio', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await api(page, 'lider', { porResponder: 2 });
  await page.goto(`${ROOT}?vista=convocatoria&equipo=${K}`);
  await page.getByRole('region', { name: /Domingo AM/ }).getByRole('checkbox', { name: /Vicente Uno/ }).check({ force: true });
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(page.getByText('Esta semana')).toBeVisible();
  await page.goto('/dashboard');
  await expect(page.getByText('2 convocatorias esperan tu respuesta.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Accesos rápidos' }).getByRole('link', { name: 'Voluntarios' })).toBeVisible();
});
