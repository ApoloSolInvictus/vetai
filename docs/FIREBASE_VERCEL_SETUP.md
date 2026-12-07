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

Las reglas permiten a usuarios autenticados leer y escribir las colecciones operativas de una clínica únicamente si tienen una membresía activa. Cada usuario puede leer su propio perfil básico y su propio índice de membresías para que el login reconozca el espacio sin llamar a Firebase Admin. Solo el servidor puede crear o modificar perfiles de clínica/tienda, índices de membresía, invitaciones y credenciales privadas de Hacienda.

## 2. Variables públicas del cliente Firebase

Copia `.env.example` a `.env.local` para desarrollo. En Vercel, abre **Project → Settings → Environment Variables** y añade estas variables con los valores de la aplicación web en Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Selecciona **Production**, **Preview** y **Development** según los entornos que vayas a usar. Las variables `VITE_` son públicas dentro del JavaScript del navegador; nunca pongas aquí claves privadas.

## 3. Identidad segura de Vercel a Google (sin JSON)

Las rutas autenticadas de Vercel usan Firebase Admin solo en el servidor para verificar sesiones y administrar clínicas, membresías y credenciales privadas. En producción se recomienda Vercel OIDC con Google Workload Identity Federation: el servidor recibe credenciales temporales, así que no se descarga ni almacena una clave JSON permanente. Esta configuración no cambia las reglas de Firestore.

1. Sigue [la guía oficial de Vercel para Google Cloud](https://vercel.com/docs/oidc/gcp) y crea un Workload Identity Pool y un proveedor OIDC para tu cuenta/proyecto de Vercel. Usa el emisor del equipo o el emisor global que indique esa guía.
2. Mapea `google.subject` a `assertion.sub`. Configura la audiencia predeterminada y restringe la identidad autorizada al proyecto y entorno de producción de Open Vet; no permitas cualquier proyecto de Vercel.
3. Crea una cuenta de servicio dedicada para Open Vet. Dale acceso de Firestore con el rol **Cloud Datastore User**. En esa cuenta de servicio, permite que el principal federado exacto de Open Vet use **Workload Identity User**. No crees ni descargues una clave privada.
4. En Vercel → **Project → Settings → Environment Variables**, agrega estas variables para Production. `GCP_AUDIENCE` debe ser la audiencia predeterminada que muestra el proveedor; su formato es el que aparece como ejemplo:

```dotenv
GCP_PROJECT_ID=openvet-52bbb
GCP_PROJECT_NUMBER=649573859804
GCP_SERVICE_ACCOUNT_EMAIL=
GCP_WORKLOAD_IDENTITY_POOL_ID=
GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID=
GCP_AUDIENCE=https://iam.googleapis.com/projects/649573859804/locations/global/workloadIdentityPools/POOL_ID/providers/PROVIDER_ID
CREDENTIAL_ENCRYPTION_KEY=
```

Completa el correo de la cuenta de servicio y los IDs de pool/proveedor con los valores de Google Cloud. Sustituye `POOL_ID` y `PROVIDER_ID` en `GCP_AUDIENCE`; conserva el formato URL `https://iam.googleapis.com/...` que muestra el proveedor para el token OIDC de Vercel. El servidor construye por separado el nombre de recurso `//iam.googleapis.com/...` que Google STS exige al intercambiar ese token. `GCP_PROJECT_NUMBER` coincide con el número incluido en el App ID web registrado para este proyecto.

Genera `CREDENTIAL_ENCRYPTION_KEY` localmente como una clave hexadecimal aleatoria de 32 bytes:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Pega el resultado como valor secreto de Vercel. Guárdalo también en un gestor seguro: si se pierde o cambia, los datos cifrados con la clave anterior no podrán descifrarse. No publiques esta clave.

Las variables heredadas `FIREBASE_ADMIN_CLIENT_EMAIL` y `FIREBASE_ADMIN_PRIVATE_KEY` solo se mantienen como alternativa para desarrollo local o instalaciones antiguas. No son necesarias en Vercel cuando Workload Identity está completo. No pongas credenciales del servidor en nombres que empiecen con `VITE_`.

## 4. Configurar Vercel

1. Importa `ApoloSolInvictus/vetai` desde GitHub.
2. Usa **Vite**, `npm install`, `npm run build` y `dist` como directorio de salida. El proyecto fija Node.js `22.x` por los requisitos del SDK de Hacienda.
3. Carga las cuatro variables públicas de Firebase y las variables privadas de Workload Identity y cifrado descritas arriba.
4. Selecciona los entornos correspondientes y despliega o haz **Redeploy** después de cambiar variables.

La carpeta `api/` contiene funciones Node de Vercel. Las funciones de clínicas y Hacienda autentican con Firebase; las credenciales de Hacienda se cifran en el servidor. `npm run dev` inicia solo Vite; para probar funciones Vercel localmente se requiere Vercel CLI y `vercel dev` con su identidad/credenciales disponibles.

## 5. Clínicas compartidas y datos

Con Firebase Authentication puedes registrarte o iniciar sesión con correo/contraseña o Google (incluidas cuentas Gmail). La pantalla de inicio no pregunta el tipo de cuenta: el cliente lee su perfil básico y el índice propio de membresías para reconocer automáticamente si entra al portal de cliente, una clínica o una tienda. En **Crear cuenta** se elige Cliente, Clínica/administrador, Tienda/proveedor o Unirme con invitación. El código de invitación solo aparece durante el registro; tras unirse, el usuario entra directamente al dashboard de esa organización. Las invitaciones son para el equipo autorizado; la persona propietaria puede renovarlas y retirar miembros desde **Configuración → Acceso compartido**.

Los registros se sincronizan bajo `clinics/{clinicId}/{colección}/{registro}`. El usuario autenticado puede leer únicamente su propio perfil básico y los resúmenes de sus organizaciones en `users/{uid}/clinics/{clinicId}`; no puede leer otras cuentas. Las membresías internas, invitaciones y credenciales privadas se gestionan desde el servidor. La tienda guarda una proyección pública limitada en `storefronts/{storeId}/products`; no incluye costos, lotes, vencimientos ni existencias exactas. Las solicitudes se guardan en `storeOrders` y quedan disponibles solo para el cliente que las creó y los miembros activos de la tienda. Al desplegar esta versión, debes volver a publicar el archivo actualizado [firestore.rules](../firestore.rules) desde Firestore → Rules → Publish; no se requiere redeploy de Vercel solo para reglas.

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
