# VetAI

Aplicación web inicial para gestionar el trabajo de una veterinaria en Costa Rica: clientes, pacientes de distintas especies, agenda, consultas, vacunas, inventario y cobros.

## Iniciar

Requiere Node.js 22.12 o superior y npm.

```bash
npm install
npm run dev
```

La primera versión guarda los datos de demostración en el navegador actual. No usarla aún con datos reales de clientes o pacientes. El acceso Firebase y el flujo de Vercel se configuran siguiendo [docs/FIREBASE_VERCEL_SETUP.md](docs/FIREBASE_VERCEL_SETUP.md). No emite comprobantes electrónicos válidos ante Hacienda. Las funciones de OpenAI son simulaciones locales y no requieren API key.

## Alcance

El alcance del MVP, su modelo multi-especie y las decisiones de producto están en [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md).
