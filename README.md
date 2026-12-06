# Open Vet

Open Vet es una aplicación web inicial para gestionar el trabajo de una veterinaria en Costa Rica: clientes, pacientes de distintas especies, agenda, consultas, vacunas, inventario y facturación.

## Iniciar

Requiere Node.js 22.12 o superior y npm.

```bash
npm install
npm run dev
```

El botón de modo demo carga información de ejemplo en el navegador. Las cuentas autenticadas con Firebase empiezan vacías. Una cuenta puede crear una clínica y generar un código privado de invitación; los registros se comparten solo con cuentas activas en esa clínica. Configura Firebase y Vercel siguiendo [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md). El chat veterinario y las funciones de reportes/cierre de caja son simulaciones locales: no consultan OpenAI ni requieren API key.

## Facturación para Costa Rica

La app permite preparar facturas internas usando servicios y productos del catálogo, con precio, IVA configurable, CAByS, honorarios incluidos en el precio y cálculo de subtotal/impuesto/total. Las credenciales de Hacienda se pueden validar y guardar cifradas desde Configuración; esa conexión no emite facturas. Open Vet todavía no genera la clave/consecutivo oficial, firma XML, envía a Hacienda ni consulta aceptación o rechazo. No presentes los borradores como comprobantes fiscales.

El SDK elegido es [`DojoCodingLabs/hacienda-cr`](https://github.com/DojoCodingLabs/hacienda-cr), compatible con Node.js 22+. La función de Vercel valida las credenciales del IdP de Hacienda y el certificado `.p12`/PIN, y guarda esos datos cifrados en Firestore privado. El SDK obtiene el token temporal en el servidor. La emisión todavía queda pendiente de completar y verificar el perfil fiscal, el XML, la firma, consecutivos, envío y consulta de estado.

La Tico Factura gratuita oficial es una herramienta dentro de TRIBU-CR; su guía pública describe el uso del portal, no un SDK de frontend para importar en Open Vet. No confundirla con servicios privados que usan nombres parecidos y ofrecen su propia API y sus propios tokens.

## Variables para Firebase en Vercel

El repo está enlazado al proyecto Firebase existente `openvet-52bbb` y a su web app `1:649573859804:web:e032724691bf0ff9a18f19`. `.firebaserc` selecciona ese proyecto; `firebase.json` declara las reglas de Firestore y los proveedores Email/Password y Google. Para completar la API key pública, inicia Firebase CLI y ejecuta el comando indicado en [la guía de Firebase/Vercel](docs/FIREBASE_VERCEL_SETUP.md).

En Vercel, abre **Project → Settings → Environment Variables** y crea estas variables. Copia el nombre y pega como valor el dato correspondiente de la configuración de la aplicación web en Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Selecciona **Production** y **Preview** (y **Development** si también usarás `vercel dev`). Después de guardarlas, redeploya para que se apliquen.

## Variables privadas para servidor y Hacienda

Añade también estas variables en Vercel. Las tres variables `FIREBASE_ADMIN_*` se toman de una cuenta de servicio dedicada del proyecto; `CREDENTIAL_ENCRYPTION_KEY` es una clave aleatoria de 32 bytes en hexadecimal. Los pasos y el comando para generarla están en [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md).

```dotenv
FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=
CREDENTIAL_ENCRYPTION_KEY=
```

No agregues usuario, contraseña, PIN, certificado o token de Hacienda como variables del navegador. La pantalla segura de Configuración solicita credenciales IDP y certificado `.p12`, valida ambos con Hacienda/sandbox y solo muestra datos enmascarados. No guarda secretos en `localStorage`.

Configura las reglas de Firestore con [firestore.rules](firestore.rules): las colecciones privadas, membresías e invitaciones quedan bloqueadas al cliente; los miembros activos solo pueden acceder a las colecciones clínicas permitidas. Una invitación es una clave de acceso: compártela en privado y renuévala para revocarla. La persona propietaria puede quitar miembros desde Configuración.

## Variables opcionales para OpenAI

Si más adelante se activa la integración de servidor, crea una API key de proyecto en [OpenAI Platform](https://platform.openai.com/api-keys) y agrega estas variables en **Project → Settings → Environment Variables**:

```dotenv
OPENAI_API_KEY=
OPENAI_MODEL=gpt-6.2-astra
```

En Vercel, usa `OPENAI_API_KEY` como **Name** y pega la clave privada como **Value**; para `OPENAI_MODEL`, usa `gpt-6.2-astra`. Selecciona los entornos que vayas a usar y redeploya después de guardar. OpenAI muestra la clave secreta al crearla; guárdala en Vercel y no la escribas en este README, GitHub, el navegador ni en una variable que empiece con `VITE_`. Consulta la [documentación del modelo GPT-6.2 Astra](https://developers.openai.com/api/docs/models/gpt-6.2-astra) y los [precios vigentes de la API](https://developers.openai.com/api/docs/pricing).

**Estas variables aún no activan el chat:** el repo no tiene una función de servidor conectada a OpenAI y el asistente sigue en modo demo. Agregar la clave solo tendrá efecto cuando se implemente esa integración. OpenAI factura el uso de API según el modelo y el consumo; revisa los [precios vigentes](https://developers.openai.com/api/docs/pricing) antes de habilitarla.

## Alcance

El alcance del MVP, su modelo multi-especie y las decisiones de producto están en [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md).
