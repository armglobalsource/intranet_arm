#!/usr/bin/env node
/**
 * Carga los contactos del mailing (Wix y Grupos Pequeños) en arm_app.mailing_contactos.
 * Lee los archivos ya preparados «gp_parte_*.sql» y «wix_parte_*.sql». No ejecuta ese SQL: extrae
 * las filas y las inserta con parámetros. Los archivos tienen datos personales: no se copian al repositorio.
 *
 *   node scripts/mailing-cargar-contactos.cjs "<carpeta>"             solo cuenta
 *   node scripts/mailing-cargar-contactos.cjs "<carpeta>" --aplicar   guarda (se puede repetir: actualiza)
 */
const fs = require('node:fs');
const path = require('node:path');

const TEXTO = `'((?:[^']|'')*)'`;
const FILA = new RegExp(`^\\(${TEXTO},'(wix|gp)',(?:NULL|${TEXTO}),(?:NULL|${TEXTO}),ARRAY\\[([^\\]]*)\\]::text\\[\\]\\),?$`);
const ORIGENES = { wix: ['contactos', 'eventos', 'formularios', 'oracion'], gp: ['participante', 'lider', 'coordinador'] };
const sinComillas = (t) => (t === undefined ? null : t.replace(/''/g, "'"));

/** Filas de un archivo preparado. Se detiene ante cualquier línea que no reconozca. */
function leerFilas(texto, archivo = 'archivo') {
  const lineas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
  const filas = [];
  lineas.forEach((linea, i) => {
    if (/^(INSERT INTO|ON CONFLICT|--)/.test(linea)) return;
    const m = FILA.exec(linea);
    if (!m) throw new Error(`${archivo}: la línea ${i + 1} no tiene el formato esperado`);
    const origen = m[5].split(',').map((o) => o.trim().replace(/^'|'$/g, '')).filter(Boolean);
    if (!origen.length || origen.some((o) => !ORIGENES[m[2]].includes(o))) throw new Error(`${archivo}: origen desconocido en la línea ${i + 1}`);
    filas.push({ email: sinComillas(m[1]).trim().toLowerCase(), fuente: m[2], nombre: sinComillas(m[3]), pais: sinComillas(m[4]), origen });
  });
  return filas;
}

const UPSERT = `INSERT INTO arm_app.mailing_contactos (email, fuente, nombre, pais, origen)
  SELECT email, fuente, nombre, pais, origen FROM jsonb_to_recordset($1::jsonb) AS x(email text, fuente text, nombre text, pais text, origen text[])
  ON CONFLICT (email, fuente) DO UPDATE SET nombre = EXCLUDED.nombre, pais = EXCLUDED.pais, origen = EXCLUDED.origen, importado_at = now()`;

async function main() {
  const [carpeta, ...opciones] = process.argv.slice(2);
  if (!carpeta) throw new Error('Indica la carpeta con los archivos gp_parte_*.sql y wix_parte_*.sql');
  const archivos = fs.readdirSync(carpeta).filter((f) => /^(gp|wix)_parte_.*\.sql$/.test(f)).sort();
  if (!archivos.length) throw new Error('No hay archivos gp_parte_*.sql ni wix_parte_*.sql en esa carpeta');
  const unicas = new Map();
  for (const f of archivos) for (const fila of leerFilas(fs.readFileSync(path.join(carpeta, f), 'utf8'), f)) unicas.set(`${fila.fuente}:${fila.email}`, fila);
  const filas = [...unicas.values()];
  const cuenta = (fuente) => filas.filter((f) => f.fuente === fuente).length;
  console.log(`Leídos: gp ${cuenta('gp')} · wix ${cuenta('wix')}`);
  if (!opciones.includes('--aplicar')) return console.log('Solo se contó. Agrega --aplicar para guardar.');

  require('dotenv').config({ path: [path.join(__dirname, '../.env.supabase'), path.join(__dirname, '../.env')], quiet: true });
  process.env.TS_NODE_PROJECT = path.join(__dirname, '../tsconfig.json'); // funciona desde cualquier carpeta
  require('ts-node/register/transpile-only');
  const { Pool } = require('pg');
  const { buildPostgresOptions } = require('../src/common/database/postgres-options');
  const pool = new Pool(buildPostgresOptions(process.env.DATABASE_URL, process.env.DATABASE_CA_CERT));
  pool.on('error', () => {});
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < filas.length; i += 2000) await client.query(UPSERT, [JSON.stringify(filas.slice(i, i + 2000))]);
    const { rows } = await client.query('SELECT fuente, count(*)::int AS total FROM arm_app.mailing_contactos GROUP BY 1 ORDER BY 1');
    await client.query('COMMIT');
    console.log('En la base:', rows.map((r) => `${r.fuente} ${r.total}`).join(' · '));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw new Error(error.code === '42P01' ? 'Falta aplicar la migración 20261224120000_mailing.sql' : `No se pudo guardar (${error.code || 'error'})`);
  } finally { client.release(); await pool.end(); }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { leerFilas, UPSERT };
