import { describe, expect, it, vi } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { camposDe, completar, enlaceValido, imagenesPendientes, leerSeleccion, leerZip, publicarImagenes } from './mailing-archivos';

/** ZIP mínimo, como el que genera el sistema (deflate o sin comprimir). */
function zip(entradas: [string, string, 0 | 8][]) {
  const partes: Buffer[] = [], central: Buffer[] = []; let pos = 0;
  for (const [nombre, texto, metodo] of entradas) {
    const n = Buffer.from(nombre), crudo = Buffer.from(texto), d = metodo ? deflateRawSync(crudo) : crudo;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(metodo, 8); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(metodo, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(crudo.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(pos, 42);
    partes.push(l, n, d); central.push(c, n); pos += 30 + n.length + d.length;
  }
  const cd = Buffer.concat(central), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(entradas.length, 10); f.writeUInt32LE(cd.length, 12); f.writeUInt32LE(pos, 16);
  return new File([Buffer.concat([...partes, cd, f])], 'correo.zip');
}
const HTML = `<table background="imagenes/fondo.jpg" style="background-image:url('imagenes/fondo.jpg')"><img src="imagenes/Portada%20uno.jpg"><img src="https://x.cl/a.png"></table>`;

describe('archivos del mailing', () => {
  it('lee el ZIP, publica cada imagen una vez y reemplaza todas sus apariciones', async () => {
    const { html, imagenes } = await leerSeleccion([zip([['correo/index.html', HTML, 8], ['correo/imagenes/fondo.jpg', 'fondo', 0], ['correo/imagenes/Portada uno.jpg', 'portada'.repeat(50), 8], ['__MACOSX/correo/imagenes/._fondo.jpg', 'x', 0], ['correo/notas.txt', 'x', 0]])]);
    expect(html).toBe(HTML);
    expect(imagenes.map((i) => i.ruta)).toEqual(['correo/imagenes/fondo.jpg', 'correo/imagenes/Portada uno.jpg']);
    expect(await imagenes[1].file.text()).toBe('portada'.repeat(50));
    const subir = vi.fn(async (f: File) => `https://cdn.cl/${f.name.replace(' ', '-')}`);
    const r = await publicarImagenes(html!, imagenes, subir);
    expect(subir).toHaveBeenCalledTimes(2);
    expect(r.html).toBe(`<table background="https://cdn.cl/fondo.jpg" style="background-image:url('https://cdn.cl/fondo.jpg')"><img src="https://cdn.cl/Portada-uno.jpg"><img src="https://x.cl/a.png"></table>`);
    expect(imagenesPendientes(r.html)).toEqual([]);
  });
  it('acepta imágenes sueltas por nombre e incrustadas, y deja pendientes las que faltan', async () => {
    const subir = async (f: File) => `https://cdn.cl/${f.name}`;
    const suelta = await leerSeleccion([new File(['x'], 'fondo.jpg')]);
    const r = await publicarImagenes(HTML + '<img src="data:image/png;base64,iVBORw0K">', suelta.imagenes, subir);
    expect(r.subidas).toBe(2);
    expect(imagenesPendientes(r.html)).toEqual(['imagenes/Portada%20uno.jpg']);
  });
  it('no toma fuentes como imágenes y rechaza lo que no es un correo', async () => {
    expect(imagenesPendientes(`<style>@font-face{src:url("letra.woff2")}</style><td style="background:url()">`)).toEqual([]);
    await expect(leerZip(new File(['no es zip'], 'a.zip'))).rejects.toThrow(/No pudimos leer el ZIP/);
    await expect(leerSeleccion([new File(['<script type="__bundler/manifest">'], 'a.html')])).rejects.toThrow(/Sube el ZIP/);
    await expect(leerSeleccion([new File(['x'], 'a.pdf')])).rejects.toThrow(/No encontramos/);
  });
  it('cambia el enlace en todas partes, su texto visible y los datos pendientes', () => {
    const c = `<a class="b" href="https://www.youtube.com/@armglobal"><img alt="v"></a><a href='https://www.youtube.com/@armglobal' style="x">youtube.com/@armglobal</a><a href="https://armglobal.org">Sitio</a><b>[PONER HORA]</b>`;
    expect(camposDe(c)).toEqual({ marcas: ['[PONER HORA]'], enlaces: [{ url: 'https://www.youtube.com/@armglobal', veces: 2 }, { url: 'https://armglobal.org', veces: 1 }] });
    const r = completar(c, { 'https://www.youtube.com/@armglobal': 'youtu.be/abc?t=1&x=2', '[PONER HORA]': '21:00 <hrs> $&' });
    expect(r).toBe(`<a class="b" href="https://youtu.be/abc?t=1&amp;x=2"><img alt="v"></a><a href='https://youtu.be/abc?t=1&amp;x=2' style="x">youtu.be/abc?t=1&amp;x=2</a><a href="https://armglobal.org">Sitio</a><b>21:00 &lt;hrs&gt; $&amp;</b>`);
    expect(completar(c, { 'https://armglobal.org': 'javascript:alert(1)', '[PONER HORA]': ' ' })).toBe(c);
    expect([enlaceValido('youtu.be/a'), enlaceValido('hola'), enlaceValido('')]).toEqual(['https://youtu.be/a', null, null]);
  });
});
