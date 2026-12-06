# Configurar Firebase, Vercel y TRIBU-CR

Esta guía configura el acceso, Firestore para registros clínicos y el almacenamiento cifrado de credenciales de Hacienda. La conexión de credenciales solo verifica el acceso y certificado: **Open Vet todavía no emite ni envía comprobantes fiscales**.

## 1. Firebase web app y acceso

1. Usa el proyecto Firebase existente `openvet-52bbb`; la web app registrada es `1:649573859804:web:e032724691bf0ff9a18f19`.
2. Inicia Firebase CLI con `firebase login`, y verifica el proyecto y app con `firebase projects:list` y `firebase apps:list --project openvet-52bbb`.
3. Obtén la configuración pública de la app con `firebase apps:sdkconfig WEB 1:649573859804:web:e032724691bf0ff9a18f19 --project openvet-52bbb`. Usa `apiKey` para completar `VITE_FIREBASE_API_KEY`; las otras tres variables están prellenadas en `.env.example`.
4. En **Authentication → Sign-in method**, activa **Email/Password** y **Google**. También queda declarada la configuración `auth` de `firebase.json`; después de iniciar sesión en CLI puedes aplicarla con `firebase deploy --only auth --project openvet-52bbb`.
5. En **Authentication → Settings → Authorized domains**, agrega `openvet.store`, `www.openvet.store` y `localhost`.
6. Antes de publicar reglas, lista las bases con `firebase firestore:databases:list --project openvet-52bbb` y confirma el destino y la edición. El SDK de la app actual usa la base `(default)`; no crees otra si ya existe la base que Open Vet usa.
7. Publica las reglas de [firestore.rules](../firestore.rules) con **Firestore → Rules → Publish** o ejecuta `firebase deploy --only firestore:rules --project openvet-52bbb`.

Las reglas permiten a usuarios autenticados leer y escribir las colecciones operativas de una clínica únicamente si tienen una membresía activa. Las membresías, los índices de cuenta, invitaciones y credenciales privadas de Hacienda quedan denegados al navegador. Firebase Admin las gestiona desde las funciones del servidor y no pasa por las reglas del cliente.

## 2. Variables públicas del cliente Firebase

Copia `.env.example` a `.env.local` para desarrollo. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables con los valores de la aplicación web en Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Selecciona **Production**, **Preview** y **Development** según los entornos que vayas a usar. Las variables `VITE_` son públicas dentro del JavaScript del navegador; nunca pongas aquí claves privadas.

## 3. Firebase Admin para las funciones del servidor

Las rutas de Vercel verifican el token de Firebase Authentication y escriben datos cifrados con el Admin SDK.

1. En Google Cloud Console, crea una cuenta de servicio para el mismo proyecto Firebase y asígnale el rol mínimo necesario para Firestore, por ejemplo **Cloud Datastore User**. Usa una cuenta dedicada a Open Vet.
2. Crea una clave JSON para esa cuenta. No la subas al repo, no la pegues en el chat y no la guardes en una variable `VITE_`.
3. Añade estas variables privadas en Vercel:

```dotenv
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=
CREDENTIAL_ENCRYPTION_KEY=
```

Completa `PROJECT_ID`, `client_email` y `private_key` con esos campos del JSON de cuenta de servicio. Para `FIREBASE_ADMIN_PRIVATE_KEY`, pega la clave completa incluyendo `-----BEGIN PRIVATE KEY-----` y `-----END PRIVATE KEY-----`; Vercel admite saltos de línea. La aplicación también normaliza los saltos `\\n` escapados.

Genera `CREDENTIAL_ENCRYPTION_KEY` localmente como una clave hexadecimal aleatoria de 32 bytes:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Pega el resultado como valor secreto de Vercel. Guárdalo también en un gestor seguro: si se pierde o cambia, los datos cifrados con la clave anterior no podrán descifrarse. No compartas ni publiques ninguna de estas cuatro variables.

## 4. Configurar Vercel

1. Importa `ApoloSolInvictus/vetai` desde GitHub.
2. Usa **Vite**, `npm install`, `npm run build` y `dist` como directorio de salida. El proyecto fija Node.js `22.x` por los requisitos del SDK de Hacienda.
3. Carga las cuatro variables públicas de Firebase y las cuatro variables privadas del servidor de las secciones anteriores.
4. Selecciona los entornos correspondientes y despliega o haz **Redeploy** después de cambiar variables.

La carpeta `api/` contiene funciones Node de Vercel; la ruta de Configuración de Open Vet las usa para validar y guardar la conexión tributaria. `npm run dev` inicia solo Vite; para probar funciones Vercel en local se requiere Vercel CLI y `vercel dev` con sus variables privadas configuradas localmente.

## 5. Clínicas compartidas y datos

Al iniciar sesión, si la cuenta no tiene clínica, puede crear una o unirse con un código de invitación que genera la persona propietaria. El código se puede usar por varias cuentas hasta que se renueve; al renovarlo, el anterior se revoca. Compártelo solo con el equipo autorizado. La persona propietaria puede ver la lista de miembros, renovar la invitación y retirar accesos desde **Configuración → Acceso compartido**. Los demás miembros pueden trabajar con los datos clínicos compartidos, pero no administrar miembros ni credenciales de Hacienda.

Los registros se sincronizan bajo `clinics/{clinicId}/{colección}/{registro}`. Las membresías se guardan en Firestore y solo las funciones autenticadas del servidor pueden crearlas o modificarlas. Las reglas que acabas de desplegar en Firebase deben sustituirse por la versión actual de [firestore.rules](../firestore.rules) y publicarse para activar el aislamiento por membresía; publicar reglas no requiere redeploy de Vercel. Los cambios de la app sí requieren un nuevo despliegue de Vercel.

Las cuentas que ya tenían datos mantienen su espacio anterior: para compartirlo, la cuenta propietaria crea la clínica con el mismo UID interno y conserva los registros en esa ruta. Si otra cuenta ya tenía un espacio propio antes de unirse a otra clínica, esos datos antiguos no se fusionan automáticamente; consérvalos o expórtalos antes de cambiar de espacio. Cuentas nuevas empiezan vacías y las muestras siguen exclusivas del modo demo.

## 6. Guardar las credenciales de Hacienda

Después de iniciar sesión como propietaria de la clínica, ve a **Configuración → Hacienda / TRIBU-CR**. Selecciona **Pruebas (sandbox)** y completa el tipo/número de identificación, usuario y contraseña IDP de Hacienda, el archivo criptográfico `.p12` y su PIN. El formulario manda los valores por HTTPS a una función autenticada; el servidor valida el acceso con Hacienda y abre el certificado antes de cifrarlos con AES-256-GCM y guardarlos en un documento privado de Firestore por clínica. La pantalla muestra solo identificación y usuario enmascarados, y permite borrar el registro. Los miembros no propietarios no pueden administrarlo.

El token temporal no se solicita para pegar en la pantalla: el SDK lo obtiene desde el servidor usando las credenciales IDP. No compartas aquí usuario, contraseña, PIN, certificado, clave privada ni token. Primero prueba con credenciales y certificado de sandbox.

La conexión validada **no emite facturas**. Para emitirlas falta configurar y verificar el perfil del emisor, actividades económicas, sucursal/terminal, consecutivos con control de reintentos, identificación/dirección del receptor, unidades y códigos CAByS/tarifa correctos, además de implementar XML, firma, envío, consulta de estado, almacenamiento y manejo de rechazos. Hasta cerrar esos requisitos, las facturas siguen siendo borradores internos.

## Referencias

- [Firebase web setup](https://firebase.google.com/docs/web/setup)
- [Firebase Authentication web](https://firebase.google.com/docs/auth/web/start)
- [Firebase Admin SDK](https://firebase.google.com/docs/admin/setup)
- [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started)
- [Vercel: variables de entorno](https://vercel.com/docs/environment-variables)
- [Vercel: runtime Node.js](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [SDK Hacienda TypeScript](https://github.com/DojoCodingLabs/hacienda-cr)
