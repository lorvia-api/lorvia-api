# Preparación de staging — Viaja con Lorvia

**Estado:** propuesta documentada; entorno no aprovisionado. **Fecha:** 14-12-2026.
**Rama de trabajo:** `launch-readiness/public-brand-planner`.

Este documento no contiene credenciales ni datos de usuarios. No se han creado servicios, proyectos, secretos ni bases de datos; tampoco se ejecutaron migraciones o despliegues.

## Hallazgos previos

- El proyecto de Render revisado solo tiene el entorno de producción y un servicio web, conectado a `main`. No existe un servicio de staging.
- La rama de preparación está separada de `main` (8 commits por delante en la revisión inicial). La configuración propuesta debe mantenerse fuera del servicio de producción.
- El repositorio no contiene una carpeta de migraciones ni archivos SQL de esquema. Por tanto, no se puede afirmar desde el código que las políticas RLS de producción estén activas ni reproducir con seguridad el esquema en staging.
- El servidor usa una sesión de aplicación firmada con `BRUJULA_ACCESS_TOKEN`, consulta Supabase mediante `SUPABASE_URL` y `SUPABASE_SECRET_KEY`, y valida roles/rutas en el backend. No se observa una sesión de Supabase Auth en el flujo descrito.
- El callback OAuth y el enlace de invitación se construyen con la URL del servicio de producción. Antes de probar inicio de sesión e invitaciones en staging, el servidor debe permitir una URL base/callback por entorno y la consola OAuth debe autorizar una URI de staging. El cliente OAuth debe ser distinto al de producción.
- El servicio usa Gemini y Groq desde el backend. La prueba de ambos proveedores necesita claves de staging autorizadas, nunca copiar valores desde producción.

## Arquitectura propuesta

1. Mantener intacto el servicio de Render de producción y su conexión a `main`.
2. Crear, solo después de aprobarlo, un servicio web Render independiente llamado `viaja-con-lorvia-staging`, conectado exclusivamente a `launch-readiness/public-brand-planner`, con URL y configuración propias. No adjuntar el grupo de variables de producción ni activar sincronización de Blueprint con producción.
3. Usar un proyecto Supabase independiente para staging. No importar respaldos, perfiles, historiales, fichas comerciales privadas ni secretos de producción. Cargar solo fixtures sintéticos y contenido patrimonial/turístico público revisado.
4. Usar un cliente OAuth Google separado y limitado a cuentas de prueba designadas. Autorizar únicamente el callback del servicio de staging.
5. Desactivar correo de salida, notificaciones y cualquier flujo de pago/apoyo por defecto. Si se prueban, usar cuenta y destinatario exclusivos de staging.
6. Mantener API keys solo en el almacén de secretos de Render staging; nunca en el bundle del navegador, HTML, repositorio o respuestas HTTP.

**¿Hace falta un Supabase separado? Sí.** Es la forma segura de evitar que sesiones sintéticas, pruebas de aislamiento, datos de negocios o migraciones afecten producción. Un esquema distinto dentro del proyecto productivo no ofrece aislamiento suficiente para esta fase.

## Servicios y variables por configurar

### Render

Un servicio web Node independiente. El comando de instalación/inicio debe copiarse del manifiesto de esta rama cuando se aprovisione; no se debe conectar al servicio existente. Render aporta normalmente las variables de ejecución `PORT` y `RENDER`; `HOST` ya usa un valor compatible con Render por defecto. No definir valores de producción manualmente.

### Variables que el código reconoce

Configurar los siguientes **nombres** solo en staging y obtener cada valor por el canal seguro del proveedor correspondiente:

| Variable | Uso y condición |
| --- | --- |
| `SUPABASE_URL` | URL del proyecto Supabase de staging. |
| `SUPABASE_SECRET_KEY` | Clave secreta recién emitida para el proyecto de staging; solo backend. Nunca usar la clave productiva ni exponerla al navegador. |
| `BRUJULA_ACCESS_TOKEN` | Secreto aleatorio nuevo para firmar sesiones de staging; distinto del de producción. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Cliente OAuth de staging. No reutilizar credenciales productivas. |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Claves autorizadas para staging; ambas necesarias para probar principal y respaldo reales. Si solo se aprueba una, la prueba del otro proveedor queda pendiente. |
| `GEMINI_MODEL` | Opcional; el servidor dispone de un modelo predeterminado. |
| `LORVIA_ADMIN_EMAIL` | Cuenta administradora exclusiva para las pruebas de staging. |
| `LORVIA_ADULT_EMAILS` | Opcional; lista de cuentas de prueba que deban quedar previamente aprobadas. Preferir invitaciones sintéticas para validar el flujo de registro. |
| `WEATHER_API_KEY` | Opcional, solo si se valida una función que la requiera; usar credencial propia de staging. |
| `RESEND_API_KEY`, `LORVIA_NOTIFY_EMAIL`, `LORVIA_NOTIFY_FROM` | Opcionales. Omitir por defecto; si se prueba correo, usar una cuenta aislada y un buzón interno de prueba. |
| `LORVIA_SUPPORT_ENABLED`, `LORVIA_SUPPORT_URL` | Opcionales. Mantener desactivados o apuntando a un destino de prueba; no iniciar pagos/donaciones. |
| `HOST`, `PORT`, `RENDER` | Entorno de ejecución; dejar que Render los provea salvo que su configuración requiera lo contrario. |

**Bloqueo previo a OAuth:** el código debe aceptar callback y URL pública de invitación configurables por entorno (por ejemplo, una variable `PUBLIC_BASE_URL` y callback derivado), con el valor productivo actual como fallback para no alterar producción. Este ajuste aún no se hizo en esta preparación documental. La consola Google debe usar un cliente separado y la URI exacta de staging.

No se preparó un archivo `.env`: reduce el riesgo de que se agreguen valores sensibles al repositorio.

## Supabase, RLS y datos

### Revisión y límites

En el flujo de aplicación inspeccionado, las llamadas a tablas las realiza el backend usando una clave secreta. Esa clave privilegiada puede omitir RLS; por eso RLS por sí sola no contiene un error de autorización en el servidor. La protección efectiva hoy depende también de validaciones de sesión, rol y filtros por propietario en cada ruta. La app identifica usuarios con el identificador de Google y una sesión propia, no necesariamente con `auth.uid()`; no se deben aplicar políticas basadas en `auth.uid()` sin diseñar primero esa integración.

Se observaron comprobaciones de sesión/perfil y autorización administrativa del lado del servidor. Las rutas de historial filtran por el identificador del usuario; las operaciones de negocio filtran por propietario y el acceso administrativo está condicionado al rol. La descarga de tarifarios usa el identificador del archivo y añade filtro de propietario para usuarios no administradores. Hay que probar estas barreras con dos cuentas sintéticas, incluyendo intentos de cambiar IDs y campos `owner_id` enviados por el cliente.

Las tablas que el servidor referencia incluyen `lorvia_users`, `lorvia_history`, `lorvia_businesses`, `lorvia_feedback` y tablas de estado/eventos de seguridad; el RAG requiere además `lorvia_knowledge` y `lorvia_knowledge_search`. El código disponible no entrega el DDL completo ni el inventario exacto de RPC, índices, extensiones y grants. La exposición pública de campos comerciales y la búsqueda RAG también debe validarse contra el esquema real antes de abrir el staging a usuarios externos.

### Migraciones que hacen falta (propuesta, no ejecutada)

1. Crear una migración base versionada que declare tablas, columnas, tipos, constraints, índices, extensiones y funciones RPC requeridas por esta rama. Reconstruirla desde el código y la fuente de esquema autorizada; no copiar filas ni exportar secretos de producción.
2. Añadir grants mínimos y políticas RLS a las tablas de usuario, historial, feedback, negocios y seguridad. Para el modelo actual de backend privilegiado, denegar acceso directo a anon/authenticated donde corresponda y documentar que las rutas del servidor son el punto de autorización. Si se quiere acceso RLS por fila con identidad de Supabase, diseñar una migración de auth/JWT separada antes de depender de `auth.uid()`.
3. Revisar funciones RPC, en especial búsqueda patrimonial: fijar `search_path`, validar parámetros, limitar columnas/resultados, revocar ejecución pública innecesaria y conceder solo el rol requerido. Nunca devolver datos privados de negocios o usuarios desde búsqueda pública.
4. Cargar datos ficticios claramente marcados: dos usuarios, un admin de staging, historiales de prueba, fichas comerciales inventadas para tests y conjunto de RAG público/licenciado. Nada de datos personales o contenido privado de producción.
5. Ensayar migraciones desde una base staging vacía, comprobar repetibilidad y rollback y verificar que cada migración se dirige al project ref de staging antes de ejecutarla.

### Validación de seguridad

- Probar visitante, usuario A, usuario B y admin con sesiones sintéticas; comprobar acceso permitido y denegado en páginas y API.
- Intentar leer/eliminar historial ajeno; leer/modificar/descargar fichas comerciales ajenas; enviar un `owner_id` falsificado; consultar endpoint admin como usuario normal.
- Probar acceso directo con clave pública/anon a cada tabla y RPC; verificar denegación o campos estrictamente públicos. Confirmar que la clave secreta no aparece en assets, HTML, logs del cliente o respuestas.
- Revisar expiración/revocación de invitaciones, rotación de sesión, controles de origen/CSRF, límites y logs sin correos, tokens, historial ni datos sensibles.
- Comprobar borrado de cuenta, historiales y retención conforme a las reglas del producto, sin hacer estas pruebas en producción.

## Plan de pruebas funcionales

1. Sembrar únicamente datos sintéticos y usar cuatro identidades de prueba separadas: visitante, dos usuarios registrados y administrador.
2. Validar acceso público y navegación; visitante no debe alcanzar historial, Conecta privado ni herramientas administrativas.
3. Completar OAuth Google, registro con invitación y revocación con el cliente de staging. Confirmar que callback e invitaciones vuelven al dominio de staging.
4. En chat, probar Gemini y luego Groq como respaldo; comprobar respuesta completa, historial de staging y logs diferenciados. Generar solo consultas sintéticas y limitar uso/costo.
5. Probar “Planifica tu viaje”, navegación a `#trip`, contexto, campos y errores de validación; generar itinerarios sintéticos desde la rama y confirmar presupuesto, geografía, accesibilidad, fuentes, tarjetas y exportación PDF.
6. Validar Lorvia Conecta con ficha ficticia de propiedad del usuario; enviar, editar/revisar y descargar tarifario ficticio. Verificar que un usuario distinto y un no-admin no obtengan acceso administrativo.
7. Revisar biblioteca patrimonial y búsqueda `lorvia_knowledge_search` con contenido público de prueba.
8. Probar en vista móvil equivalente a iPhone y Android: navegación, formulario, tarjetas, chat, mensajes de error y enlaces; revisar consola/red para fallos.
9. Guardar evidencia sin PII, resultados por perfil, versión/commit, pruebas aprobadas/fallidas y limitaciones antes de pedir autorización para desplegar.

Las pruebas en Render y con Gemini/Groq reales **no son posibles hasta aprovisionar staging y recibir/configurar credenciales nuevas**. No se ha hecho ninguna solicitud de prueba a producción.

## Costos potenciales

No se contrataron servicios ni se estimaron importes. Un segundo servicio web de Render puede generar costo según el plan y tiempo activo. Un proyecto Supabase adicional puede requerir pago según plan, cómputo, almacenamiento, egress y retención. Llamadas Gemini/Groq pueden consumir cuotas o facturación; correo y clima también pueden tener cargos. Google OAuth normalmente no implica infraestructura de pago por sí solo, pero depende del uso/producto. Antes de crear recursos, comprobar precios y límites vigentes en las cuentas, definir presupuesto y límites de uso. No aprobar servicios de pago como parte automática de este plan.

## Riesgos, puertas y reversión

- **Crítico:** no hay migraciones SQL versionadas; el esquema/RLS real no queda verificado con el repositorio. No ejecutar migraciones hasta tener DDL revisado y pruebas sobre un Supabase vacío.
- **Alto:** clave secreta de Supabase en backend omite RLS; cada ruta y consulta administrativa requiere pruebas negativas de autorización.
- **Alto:** OAuth y enlace de invitaciones codifican el dominio productivo; implementar base/callback configurables y validar los redirects antes del login staging.
- **Alto:** reutilizar proveedor, Google, correo o Supabase productivos puede mezclar datos y generar actividad/costos reales. Usar credenciales nuevas o dejar esa integración pendiente.
- **Medio:** las invitaciones son enlaces portadores con vencimiento; generar solo para cuentas de prueba, compartir en privado y comprobar revocación.
- **Medio:** algunos componentes de negocio, RAG y notificaciones dependen de esquema/fuentes externas que no se pueden validar sin los entornos aislados.

**Retirada segura:** parar el servicio staging y desactivar auto-deploy; verificar dos veces nombre, URL y project ref para asegurar que sean los de staging; borrar primero fixtures sintéticos y revocar sus sesiones/invitaciones; retirar solo el servicio Render, grupo/secretos de staging, proyecto Supabase staging, cliente/redirect OAuth de staging y claves de prueba. No eliminar recursos por una variable o script compartido; producción debe permanecer intacta. Cualquier eliminación real se hará tras autorización expresa y comprobación del identificador del recurso.

## Decisión requerida antes de desplegar

Aprobar por separado la creación del servicio Render, proyecto Supabase, cliente OAuth, claves de proveedor/correo/clima que se requieran y cualquier gasto. Esta guía no constituye autorización para aprovisionar, migrar, ejecutar pruebas contra producción o desplegar.
