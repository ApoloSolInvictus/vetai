# Configurar Firebase, Vercel y TRIBU-CR

Esta guía configura el acceso, Firestore para registros clínicos y el almacenamiento cifrado de credenciales de Hacienda. La conexión de credenciales solo verifica el acceso y certificado: **Open Vet todavía no emite ni envía comprobantes fiscales**.

## 1. Firebase web app y acceso

1. Entra a [Firebase Console](https://console.firebase.google.com/) y crea o abre el proyecto de Open Vet.
2. En **Project settings → General**, agrega una aplicación web (`</>`) y copia su configuración.
3. En **Authentication → Sign-in method**, activa **Email/Password** y **Google**.
4. En **Authentication → Settings → Authorized domains**, agrega el dominio asignado por Vercel y el dominio propio si lo usas.
5. En **Build → Firestore Database**, crea una base de datos en modo **Native**.
6. Publica las reglas de [firestore.rules](../firestore.rules): puedes copiarlas en **Firestore → Rules** y pulsar **Publish**, o usar Firebase CLI con `firebase deploy --only firestore:rules`.

Las reglas permiten al usuario autenticado leer y escribir solo las colecciones operativas dentro de su propio UID. La ruta privada usada para secretos de Hacienda no está en la lista permitida y queda denegada desde el navegador. Las credenciales de servidor usan Firebase Admin, que no pasa por las reglas del cliente.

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

## 5. Datos y separación por cuenta

Al iniciar sesión, los registros se cargan y sincronizan en Firestore bajo `clinics/{Firebase UID}/{colección}/{registro}`. Las cuentas nuevas empiezan vacías. Si una cuenta tenía registros manuales locales y Firestore está vacío, la app migra esos registros una vez al iniciar sesión y luego retira la copia local. Los registros de ejemplo se filtran y permanecen solo en el modo demo.

El campo de clínica sigue siendo una etiqueta: hoy cada UID tiene su propio espacio. Invitar a varias personas al mismo espacio requiere membresías y roles, que aún no están implementados.

## 6. Guardar las credenciales de Hacienda

Después de iniciar sesión en la aplicación publicada, ve a **Configuración → Hacienda / TRIBU-CR**. Selecciona **Pruebas (sandbox)** y completa el tipo/número de identificación, usuario y contraseña IDP de Hacienda, el archivo criptográfico `.p12` y su PIN. El formulario manda los valores por HTTPS a una función autenticada; el servidor valida el acceso con Hacienda y abre el certificado antes de cifrarlos con AES-256-GCM y guardarlos en un documento privado de Firestore. La pantalla muestra solo identificación y usuario enmascarados, y permite borrar el registro.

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
