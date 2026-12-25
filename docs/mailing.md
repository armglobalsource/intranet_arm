# Mailing

Correos masivos a la comunidad ARM desde **Comunidad → Mailing** (`/dashboard/mailing`).

## Quién lo usa
Requiere el permiso `mailing:send`. Los administradores (`*`) ya lo tienen; para otras personas se activa
en Configuración → Roles del Sistema.

## Cómo funciona
1. **El correo:** se pega el HTML o se sube un ZIP con el HTML y sus imágenes (también sirven sueltos). El HTML admite
   90 KB; cada imagen, 5 MB. Las imágenes usadas se guardan en `arm-public/mailing/` y el HTML queda apuntando a ellas.
   «Enlaces y datos del correo» permite cambiar cada enlace y completar marcas como `[PONER HORA]`; con una marca
   pendiente se puede enviar la prueba, no el mailing. `{{nombre}}` y `{{email}}` se
   reemplazan por persona; sin nombre se usa «familia ARM».
2. **A quién:** grupos de Wix y Grupos Pequeños, y países. Se cuenta un correo por persona, sin quienes se dieron de baja.
   «Peticiones de oración» parte sin marcar.
3. **Prueba y envío:** el total confirmado debe coincidir con el de la base; si cambió, no se crea el envío.
   La pantalla pide tandas de 100 a Resend hasta terminar. Se puede detener y retomar desde el historial.

Cada tanda se reserva antes de enviarse y usa una clave de idempotencia por grupo de personas, así un corte o
dos pestañas abiertas no duplican correos. Resend conserva esa clave 24 horas. Si una dirección es inválida solo
esa queda con error.

## Avance y clics
Al pinchar un envío del historial, el panel muestra sus enviados, errores, pendientes y clics, y se actualiza solo. Cada enlace `http(s)` del correo pasa por
`GET /api/v1/mailing-clic`, con el destino firmado: registra persona, enlace, veces y hora en `arm_app.mailing_clics`
y redirige. Si el registro falla o tarda más de 1,5 s, igual redirige. Los correos de prueba no se registran.
«Enviado» significa aceptado por Resend.

Entregas y rebotes llegan por un webhook de Resend a `POST /api/v1/mailing-avisos?t=<firma>` y quedan en
`arm_app.mailing_entregas`. La pantalla muestra la dirección completa para registrarla una vez en Resend → Webhooks con
los eventos `email.delivered, email.delivery_delayed, email.bounced, email.complained, email.failed, email.suppressed`.
La firma sale de `JWT_SECRET`: si cambia, hay que registrar la dirección nueva. Los avisos de otros correos se descartan.

## Bajas
Cada correo lleva un enlace firmado a `/mailing/baja` y las cabeceras de baja con un clic (`POST /api/v1/mailing-baja`).
Las bajas quedan en `arm_app.mailing_bajas`. Las direcciones que rebotaron, que Resend bloqueó o que marcaron spam en cualquier mailing quedan fuera de los siguientes de forma automática (se calcula desde `arm_app.mailing_entregas`; no se borra ningún contacto). El estado de cada correo (vigente, sin_confirmar, no_vigente, baja, sin_envio) se consulta en la vista `arm_app.mailing_contactos_estado`. Los no vigentes se pasan a `arm_app.mailing_contactos_archivo` con `SELECT arm_app.mailing_archivar_no_vigentes();` (se puede repetir cuando lleguen más rebotes). Los correos de cuenta, entradas y pagos no pasan por aquí.
La lista es propia de Ecosistema: el mailing de AR School tiene la suya.

## Puesta en marcha
1. Aplicar `supabase/migrations/20261224120000_mailing.sql` `20261224200000_mailing_clics.sql` y `20261224210000_mailing_entregas.sql`.
2. Cargar los contactos (los archivos tienen datos personales y no van al repositorio):
   `node backend/scripts/mailing-cargar-contactos.cjs "<carpeta con gp_parte_*.sql y wix_parte_*.sql>"` cuenta;
   con `--aplicar` guarda en la base de `DATABASE_URL`. Se puede repetir: actualiza los existentes.
3. Desplegar. Usa las variables que ya existen: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `FRONTEND_URL` y `JWT_SECRET`
   (si `JWT_SECRET` cambia, los enlaces de baja de correos anteriores dejan de servir).

El plan gratuito de Resend permite 100 correos al día y 3.000 al mes: confirmar el plan antes de un envío grande.
