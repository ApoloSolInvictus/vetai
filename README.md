# VetAI

Aplicación web inicial para gestionar el trabajo de una veterinaria en Costa Rica: clientes, pacientes de distintas especies, agenda, consultas, vacunas, inventario y cobros.

## Iniciar

Requiere Node.js 22.12 o superior y npm.

```bash
npm install
npm run dev
```

La primera versión guarda los datos de demostración en el navegador actual. No usarla aún con datos reales de clientes o pacientes. El acceso Firebase y el flujo de Vercel se configuran siguiendo [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md). No emite comprobantes electrónicos válidos ante Hacienda. El chat veterinario y las funciones de reportes/cierre de caja son simulaciones locales: no consultan OpenAI ni requieren API key.

## Variables para Firebase en Vercel

En Vercel, abre **Project → Settings → Environment Variables** y crea estas variables. Copia el nombre y pega como valor el dato correspondiente de la configuración de la aplicación web en Firebase Console:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

Selecciona **Production** y **Preview** (y **Development** si también usarás `vercel dev`). Después de guardarlas, redeploya para que se apliquen. El modo demo del chat no requiere `OPENAI_API_KEY`.

## Alcance

El alcance del MVP, su modelo multi-especie y las decisiones de producto están en [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md).
