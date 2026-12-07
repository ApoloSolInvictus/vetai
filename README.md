# Open Vet

Open Vet es una aplicación web inicial para gestionar el trabajo de una veterinaria en Costa Rica: clientes, pacientes de distintas especies, agenda, consultas, vacunas, inventario y facturación.

## Iniciar

Requiere Node.js 22.12 o superior y npm.

```bash
npm install
npm run dev
```

El botón de modo demo carga información de ejemplo en el navegador. La pantalla de inicio solo pide Google/Gmail o correo y contraseña; Open Vet reconoce el espacio de las cuentas existentes a partir del perfil y las membresías. Al crear una cuenta se elige Cliente, Clínica/administrador, Tienda/proveedor o Unirme con invitación; la invitación solo se solicita durante el registro. El cliente ve un portal de tiendas y clínicas con catálogo, carrito y solicitudes de pedido. El Colono y cada clínica administran catálogos separados; cada organización decide qué productos publicar. Los pedidos requieren confirmación de precio, existencias y entrega, y no procesan pagos. El inventario acepta cargas CSV, `.xlsx` y `.xls` con vista previa, validación de filas y control de SKU duplicados. Configura Firebase y Vercel siguiendo [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md). El chat veterinario y las funciones de reportes/cierre de caja son simulaciones locales: no consultan OpenAI ni requieren API key.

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

## Variables privadas de Vercel para Firebase y Hacienda

La conexión recomendada no necesita descargar ni copiar el JSON de una cuenta de servicio. Configura Vercel OIDC con Google Workload Identity Federation siguiendo [la guía paso a paso](docs/FIREBASE_VERCEL_SETUP.md), y agrega estas variables a Vercel. `GCP_AUDIENCE` se copia de la configuración del proveedor de identidad en Google Cloud.

```dotenv
GCP_PROJECT_ID=openvet-52bbb
GCP_PROJECT_NUMBER=649573859804
GCP_SERVICE_ACCOUNT_EMAIL=
GCP_WORKLOAD_IDENTITY_POOL_ID=
GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID=
GCP_AUDIENCE=
CREDENTIAL_ENCRYPTION_KEY=
```

`CREDENTIAL_ENCRYPTION_KEY` es una clave aleatoria de 32 bytes en hexadecimal, necesaria solo para guardar credenciales cifradas de Hacienda. Las variables heredadas `FIREBASE_ADMIN_CLIENT_EMAIL` y `FIREBASE_ADMIN_PRIVATE_KEY` son opcionales para desarrollo o instalaciones antiguas; no se requieren con Workload Identity.

No agregues usuario, contraseña, PIN, certificado o token de Hacienda como variables del navegador. La pantalla segura de Configuración solicita credenciales IDP y certificado `.p12`, valida ambos con Hacienda/sandbox y solo muestra datos enmascarados. No guarda secretos en `localStorage`.

Configura las reglas de Firestore con [firestore.rules](firestore.rules): el usuario puede leer su perfil básico y su propio índice de membresías para que el login reconozca su espacio; las clínicas, invitaciones y credenciales privadas siguen protegidas. Los miembros activos acceden a las colecciones clínicas permitidas. Los clientes autenticados solo pueden leer tiendas activas y fichas de productos publicadas. Cada pedido se registra como solicitud sin precio confiable ni pago; el cliente solo ve sus pedidos y la tienda los de su propia organización. **Después de publicar esta versión, vuelve a copiar el archivo `firestore.rules` actualizado en Firebase Console → Firestore Database → Rules → Publish.** Una invitación es una clave de acceso: compártela en privado y renuévala para revocarla. La persona propietaria puede quitar miembros desde Configuración.

## Importar inventario

En **Inventario → Importar CSV / Excel** puedes subir `.csv`, `.xlsx` y `.xls` de hasta 10 MB y 5,000 filas. Descarga la plantilla desde el mismo diálogo. Se requieren los encabezados `Nombre`, `SKU` y `Precio`; están disponibles también categoría, marca, presentación, especie, unidad, costo, stock, mínimo, IVA, CAByS, proveedor, lote, vencimiento, requiere receta, refrigeración y `Publicar en tienda` (Sí/No). Los productos importados en una cuenta de tienda se publican por defecto, a menos que el archivo tenga esa columna y especifique No. En una clínica, los productos permanecen privados hasta que la clínica los publique desde **Tienda en línea**. La vista previa omite filas con errores y SKUs duplicados; al confirmar, las existencias iniciales se registran como entradas de inventario.

## Tienda y pedidos

Elige **Tienda / proveedor** antes de registrarte para crear el espacio propio de El Colono; el nombre se puede cambiar en el registro. Cada clínica puede publicar su propio catálogo desde **Tienda en línea**. En ese menú se activa u oculta la tienda y se decide qué productos mostrar. Los clientes eligen una organización en su portal; el carrito y el pedido pertenecen a una sola tienda cada vez.

Los pedidos solo incluyen productos, cantidades y datos de contacto. Se crean como solicitudes pendientes; quien atiende la tienda debe confirmar precio final, IVA aplicable, existencias y entrega. No se cobra, reserva producto ni descuenta inventario automáticamente. La tienda gestiona estas solicitudes desde **Pedidos**. El catálogo público omite costo, existencias exactas, lotes, vencimientos y proveedor.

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
