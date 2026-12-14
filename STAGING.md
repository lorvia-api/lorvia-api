# Estado del staging — Viaja con Lorvia

**Fecha:** 14-12-2026  
**Rama:** `launch-readiness/public-brand-planner`  
**Estado:** entorno web independiente desplegado; autenticación, base de datos y proveedores de IA pendientes de credenciales de staging.

## Recursos creados

- **Render:** servicio `viaja-con-lorvia-staging-xhm9` en el workspace autorizado, plan `free`: https://viaja-con-lorvia-staging-xhm9.onrender.com/
- **Blueprint:** `lorvia-staging` (`exs-dcg3mijl550s73e6i2bg`), rama `launch-readiness/public-brand-planner`, sincronización automática desactivada. El servicio también tiene auto-deploy desactivado.
- **Versión desplegada:** `65f2816c756378f9a1149b0e20bdb316529c39f7` (`fix: isolate OAuth and health checks for staging`). Build y deploy terminaron con estado `live`.
- **Health check:** `/health` devolvió `200` y `{'ok':true}`. La página principal cargó y mostró la marca Lorvia, el aviso público de actualizaciones y el aviso de que Google OAuth y la base de datos requieren configuración.
- Los logs revisados muestran checkout de esta rama, Node 26.15.0, `npm install` correcto (0 vulnerabilidades en npm audit), build exitoso y arranque normal. La aplicación registró que Gemini y Groq no están configurados; no se observaron errores de inicio. El primer intento de consulta de logs devolvió 503, pero la lectura posterior sí funcionó.

## Aislamiento

- Se creó un servicio nuevo con `create_new`; no se adoptó ni vinculó el servicio productivo.
- El Blueprint apunta únicamente a `launch-readiness/public-brand-planner`; plan gratis, sin previews y sin despliegue automático.
- No se copiaron claves, datos, usuarios, historial, configuración ni variables de producción. No se ejecutaron migraciones ni consultas a la base de producción.
- El servicio desplegado está aislado, pero aún no es un entorno funcional de usuario: las variables de integración requeridas están vacías. `BRUJULA_ACCESS_TOKEN` se genera en Render; su valor no debe copiarse a este documento.

## Pendiente de configurar

### Supabase

Aún no se creó un proyecto. El formulario del proyecto independiente requiere que la titular establezca y envíe una contraseña de base de datos; no se ingresó ninguna contraseña. Crear el proyecto solo en el plan gratuito, sin importar datos de producción. Guardar URL y clave secreta de staging en el entorno de Render, nunca en GitHub.

No hay migraciones SQL versionadas ni DDL completo en la rama para reproducir con seguridad todas las tablas, RPC, grants e índices. El servidor hace consultas con una clave secreta de backend que puede omitir RLS; por ello, las políticas RLS no sustituyen las pruebas de autorización de rutas. Antes de habilitar usuarios se necesita reconstruir y revisar el esquema, aplicar políticas mínimas en el proyecto vacío de staging, e intentar lecturas cruzadas entre dos cuentas sintéticas.

Tablas y funciones referenciadas por el backend incluyen `lorvia_users`, `lorvia_history`, `lorvia_businesses`, `lorvia_feedback`, tablas de seguridad, `lorvia_knowledge` y `lorvia_knowledge_search`. No se aplicó ni se inventó un DDL parcial.

### Google OAuth

No se creó el cliente. Google Cloud está detenido en el inicio de sesión institucional; la titular debe completar autenticación y MFA. Crear un OAuth client exclusivo de staging y autorizar el callback `https://viaja-con-lorvia-staging-xhm9.onrender.com/auth/google/callback`. No reutilizar el cliente productivo.

### Proveedores y cuentas de prueba

No se configuraron Gemini, Groq, correo ni clima. Añadir solo claves nuevas autorizadas en Render Environment, nunca en el repositorio o el navegador. El formulario Blueprint declara `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `LORVIA_ADMIN_EMAIL`, `LORVIA_ADULT_EMAILS`, `RESEND_API_KEY` y `WEATHER_API_KEY`. Omitir lo opcional; mantener correo de salida y flujos de pago desactivados.

No se crearon usuarios ficticios porque el login requiere Supabase y OAuth. Tras configurar un proyecto aislado, crear visitante, dos usuarios estándar y administrador con identidades sintéticas y probar separación de historiales, rutas privadas, permisos y revocación de invitaciones.

## Código y validación disponible

- En `server.mjs`, callback OAuth, verificación de origen y enlaces de invitación usan el origen público del servicio (Render staging) con `PUBLIC_BASE_URL` validada; sin configuración, producción conserva el dominio actual. Se añadió `/health` para Render.
- `render.yaml` fija rama, plan gratuito, comandos `npm install` / `npm start`, health check `/health`, claves manuales y despliegue automático desactivado.
- Health check y página raíz se verificaron en navegador. No se ejecutaron pruebas funcionales de login, RAG, historial, itinerarios ni llamadas reales a Gemini/Groq; faltan dependencias aisladas.
- La página raíz está pública, pero muestra el acceso de inicio de sesión y la configuración pendiente; no se habilitó acceso a funciones privadas.

## Pruebas por ejecutar luego de configurar

1. Confirmar por el dashboard que las variables apuntan al proyecto Supabase y OAuth de staging, y que no contienen valores productivos.
2. Probar alta e inicio de sesión con cuatro identidades ficticias; validar permisos de visitante, usuario A, usuario B y administrador.
3. Probar lectura/modificación cruzada de historial y negocios, endpoints administrativos, RLS, RPC patrimonial y búsqueda `lorvia_knowledge_search`.
4. Hacer consultas sintéticas con Gemini y Groq, confirmar respuesta completa, respaldo, registro de uso y errores en logs.
5. Probar el botón `Planifica tu viaje`, navegación `#trip`, validación, presupuesto, accesibilidad, fuentes, PDF y tarjetas en móvil.
6. Después de añadir credenciales nuevas, revisar los logs del flujo de autenticación, ambos proveedores de IA y las consultas sintéticas.

## Reversión y límites

Se puede detener y eliminar solo `srv-dcg3mntg1s2s73d5efc0` y el Blueprint `exs-dcg3mijl550s73e6i2bg`. Verificar esos identificadores antes de operar. No borrar ni suspender recursos productivos. No se contrataron upgrades ni servicios pagos. Supabase, Google OAuth y las claves de IA requieren intervención de la titular; las pruebas de usuario real permanecen bloqueadas.
