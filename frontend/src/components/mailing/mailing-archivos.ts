// Archivos del mailing: lee el HTML (suelto o en ZIP), publica sus imágenes y permite completar enlaces y datos.
import { api } from '@/lib/api';
import { directUpload } from '@/lib/direct-upload';

const TIPOS: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
const MAX_IMAGEN = 5 * 1024 * 1024;
const MAX_ZIP = 40 * 1024 * 1024;
const extension = (nombre: string) => /\.([a-z0-9]+)$/i.exec(nombre)?.[1].toLowerCase() ?? '';
const base = (ruta: string) => ruta.split('/').pop()!;
const esImagen = (nombre: string) => extension(nombre) in TIPOS;
const esHtml = (nombre: string) => /^html?$/.test(extension(nombre));

export type Archivo = { ruta: string; file: File };

/** Abre un ZIP en el navegador (sin comprimir o deflate, que es lo que generan Windows, Mac y Claude). */
export async function leerZip(zip: Blob): Promise<Archivo[]> {
  const ilegible = () => new Error('No pudimos leer el ZIP. Descomprímelo y sube el HTML junto con las imágenes.');
  if (zip.size > MAX_ZIP) throw new Error('El ZIP pesa más de 40 MB.');
  const buffer = await zip.arrayBuffer(), v = new DataView(buffer), bytes = new Uint8Array(buffer);
  let fin = buffer.byteLength - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw ilegible();
  const salida: Archivo[] = [];
  let p = v.getUint32(fin + 16, true);
  try {
    for (let i = 0; i < v.getUint16(fin + 10, true); i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw ilegible();
      const metodo = v.getUint16(p + 10, true), comprimido = v.getUint32(p + 20, true), tamano = v.getUint32(p + 24, true);
      const largo = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
      const ruta = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + largo)).replace(/\\/g, '/');
      p += 46 + largo + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (/(^|\/)(__MACOSX\/|\.)/.test(ruta) || !(esImagen(ruta) || esHtml(ruta))) continue;
      if (tamano > MAX_ZIP) throw ilegible();
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const datos = new Blob([bytes.subarray(inicio, inicio + comprimido)]);
      if (metodo !== 0 && metodo !== 8) throw ilegible();
      const contenido = metodo === 0 ? await datos.arrayBuffer() : await new Response(datos.stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat))).arrayBuffer();
      if (contenido.byteLength !== tamano) throw ilegible();
      salida.push({ ruta, file: new File([contenido], base(ruta), { type: TIPOS[extension(ruta)] ?? 'text/html' }) });
    }
  } catch { throw ilegible(); }
  return salida;
}

/** Separa lo elegido en el HTML principal y las imágenes que lo acompañan. */
export async function leerSeleccion(files: File[]): Promise<{ html: string | null; imagenes: Archivo[] }> {
  const todos: Archivo[] = [];
  for (const file of files) {
    if (extension(file.name) === 'zip') todos.push(...await leerZip(file));
    else todos.push({ ruta: file.name, file });
  }
  const paginas = todos.filter((a) => esHtml(a.ruta)).sort((a, b) => a.ruta.split('/').length - b.ruta.split('/').length || Number(/index\.html?$/i.test(b.ruta)) - Number(/index\.html?$/i.test(a.ruta)));
  const imagenes = todos.filter((a) => esImagen(a.ruta));
  if (!paginas.length && !imagenes.length) throw new Error('No encontramos un HTML ni imágenes JPG, PNG, GIF o WebP en lo que subiste.');
  const html = paginas.length ? await paginas[0].file.text() : null;
  if (html && html.includes('__bundler/')) throw new Error('Este archivo es la página web del diseño, no el correo. Sube el ZIP que trae index.html y la carpeta de imágenes.');
  return { html, imagenes };
}

/** Aplica `fn` a cada dirección de imagen: src, background y url(...) de los estilos. */
function mapearImagenes(html: string, fn: (ref: string) => string) {
  return html
    .replace(/(\s(?:src|background)\s*=\s*)(["'])([\s\S]*?)\2/gi, (_t, antes, q, ref) => `${antes}${q}${fn(ref)}${q}`)
    .replace(/url\(\s*(["']|&quot;|&#39;)?([^)]*?)\1\s*\)/gi, (_t, q = '', ref) => `url(${q}${fn(ref)}${q})`);
}
const publicada = (ref: string) => !ref.trim() || /^\s*(https?:|\/\/|cid:|about:|#|\{\{)/i.test(ref) || /\.(woff2?|ttf|otf|eot|css|js)([?#]|$)/i.test(ref);

/** Imágenes que apuntan a un archivo del computador o van incrustadas: nadie más las vería. */
export function imagenesPendientes(html: string): string[] {
  const refs = new Set<string>();
  mapearImagenes(html, (ref) => { if (!publicada(ref)) refs.add(ref); return ref; });
  return Array.from(refs);
}
export const nombreImagen = (ref: string) => (/^\s*data:/i.test(ref) ? 'imagen incrustada' : base(ref));

function normalizar(ruta: string) {
  let r = ruta.trim().replace(/\\/g, '/').replace(/[?#].*$/, '');
  try { r = decodeURIComponent(r); } catch { /* se usa tal cual */ }
  return r.replace(/^(\.{1,2}\/|\/)+/, '').normalize('NFC').toLowerCase();
}
function buscar(ref: string, imagenes: Archivo[]): File | null {
  if (/^\s*data:/i.test(ref)) {
    const d = /^\s*data:(image\/(?:jpeg|png|gif|webp));base64,([\s\S]+)$/i.exec(ref);
    if (!d) return null;
    try { return new File([Uint8Array.from(atob(d[2].replace(/\s/g, '')), (c) => c.charCodeAt(0))], 'incrustada', { type: d[1].toLowerCase() }); } catch { return null; }
  }
  const ruta = normalizar(ref);
  const exacta = imagenes.find((a) => { const r = normalizar(a.ruta); return r === ruta || r.endsWith(`/${ruta}`); });
  if (exacta) return exacta.file;
  // Subidas sueltas, sin carpeta: vale el nombre si no hay dos iguales.
  const iguales = imagenes.filter((a) => base(normalizar(a.ruta)) === base(ruta));
  return iguales.length === 1 ? iguales[0].file : null;
}

export async function subirImagen(file: File): Promise<string> {
  const tipo = TIPOS[extension(file.name)] ?? file.type;
  const ticket = await directUpload(new File([file], file.name, { type: tipo }), 'mailing-image');
  return (await api.post<{ url: string }>('/uploads/mailing-image/complete', { ticket })).data.url;
}

/** Publica las imágenes que el HTML usa y cambia sus direcciones por las públicas. Las que no estén quedan pendientes. */
export async function publicarImagenes(html: string, imagenes: Archivo[], subir = subirImagen) {
  const usadas = imagenesPendientes(html).map((ref) => ({ ref, file: buscar(ref, imagenes) })).filter((x): x is { ref: string; file: File } => !!x.file);
  const pesada = usadas.find((x) => x.file.size > MAX_IMAGEN);
  if (pesada) throw new Error(`La imagen «${nombreImagen(pesada.ref)}» pesa más de 5 MB. Redúcela y vuelve a subirla.`);
  const urls = new Map(await Promise.all(usadas.map(async ({ ref, file }) => [ref, await subir(file)] as const)));
  return { html: mapearImagenes(html, (ref) => urls.get(ref) ?? ref), subidas: urls.size };
}

// ── Enlaces y datos por completar ─────────────────────────────

const MARCA = /\[(?:PONER|COMPLETAR|PENDIENTE)\b[^\]<>\n]{0,60}\]/gi;
const ENLACE = /(<a\b[^>]*?\shref\s*=\s*)(["'])([\s\S]*?)\2([^>]*>)([\s\S]*?)(<\/a>)/gi;
const escapar = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const leer = (s: string) => s.trim().replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const corta = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

export function camposDe(html: string) {
  const enlaces = new Map<string, number>();
  for (const e of Array.from(html.matchAll(ENLACE))) { const url = leer(e[3]); if (!/^(mailto:|tel:|\{\{)/i.test(url)) enlaces.set(url, (enlaces.get(url) ?? 0) + 1); }
  return { marcas: Array.from(new Set(html.match(MARCA) ?? [])), enlaces: Array.from(enlaces).map(([url, veces]) => ({ url, veces })) };
}
/** Dirección completa (agrega https:// si falta), o null si no es un enlace web. */
export function enlaceValido(texto: string): string | null {
  const t = texto.trim(), url = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  if (!t || /\s/.test(t)) return null;
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? url : null; } catch { return null; }
}
/** El HTML con los enlaces y datos escritos en pantalla. Lo vacío o inválido queda como venía. */
export function completar(html: string, valores: Record<string, string>) {
  return html
    .replace(ENLACE, (todo, antes, q, href, resto, texto, cierre) => {
      const original = leer(href), nuevo = valores[original] === undefined ? null : enlaceValido(valores[original]);
      if (!nuevo) return todo;
      // Si el texto visible era la misma dirección, también cambia.
      const visible = corta(leer(texto)) === corta(original) ? escapar(corta(nuevo)) : texto;
      return `${antes}${q}${escapar(nuevo)}${q}${resto}${visible}${cierre}`;
    })
    .replace(MARCA, (marca) => (valores[marca]?.trim() ? escapar(valores[marca].trim()) : marca));
}
