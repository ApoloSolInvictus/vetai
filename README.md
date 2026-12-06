# Open Vet

Open Vet es una aplicación web inicial para gestionar el trabajo de una veterinaria en Costa Rica: clientes, pacientes de distintas especies, agenda, consultas, vacunas, inventario y cobros.

## Iniciar

Requiere Node.js 22.12 o superior y npm.

```bash
npm install
npm run dev
```

El botón de modo demo carga información de ejemplo en el navegador. Las cuentas autenticadas con Firebase empiezan con fichas vacías; el acceso Firebase y el flujo de Vercel se configuran siguiendo [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md). Los registros siguen guardándose solo en el navegador, así que no uses datos clínicos reales aún. No emite comprobantes electrónicos válidos ante Hacienda. El chat veterinario y las funciones de reportes/cierre de caja son simulaciones locales: no consultan OpenAI ni requieren API key.

## Variables para Firebase en Vercel

En Vercel, abre **Project → Settings → Environment Variables** y crea estas variables. Copia el nombre y pega como valor el dato correspondiente de la configuración de la aplicación web en Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Selecciona **Production** y **Preview** (y **Development** si también usarás `vercel dev`). Después de guardarlas, redeploya para que se apliquen.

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
