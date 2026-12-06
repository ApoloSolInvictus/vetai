# Configurar Firebase y publicar en Vercel

Esta guía activa el acceso por correo/contraseña y Google. El nombre o código de clínica se solicita en el acceso y separa los datos locales de demostración. En esta versión, Firebase autentica usuarios, pero los historiales veterinarios todavía no se guardan en una base de datos compartida.

## 1. Crear la aplicación web de Firebase

1. Entra a [Firebase Console](https://console.firebase.google.com/) y crea un proyecto para Open Vet.
2. En la vista general del proyecto, agrega una aplicación web (`</>`).
3. Copia la configuración web que presenta Firebase. No uses una clave de cuenta de servicio en el navegador.

## 2. Activar los proveedores de acceso

1. En Firebase, abre **Authentication → Sign-in method**.
2. Activa **Email/Password** y guarda.
3. Activa **Google**, elige un correo de soporte y guarda.
4. En **Authentication → Settings → Authorized domains**, agrega `localhost` para desarrollo y el dominio de Vercel cuando se publique. Firebase indica que en proyectos nuevos `localhost` puede no venir autorizado por defecto.

La pantalla ofrece iniciar sesión y crear una cuenta con correo/contraseña, entrar con Google, restablecer contraseña y probar el modo demo.

## 3. Ejecutar localmente

1. Copia `.env.example` a `.env.local` en la raíz del repo.
2. Completa estas cuatro variables con los valores de la configuración web de Firebase:

```dotenv
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

3. Ejecuta `npm install` y `npm run dev`.

Las variables con prefijo `VITE_` se incorporan al JavaScript del navegador. La configuración web de Firebase está diseñada para estar en el cliente; no pongas aquí claves privadas, cuentas de servicio ni `OPENAI_API_KEY`.

## 4. Importar desde GitHub a Vercel

1. En Vercel, selecciona **Add New → Project** e importa `ApoloSolInvictus/vetai` desde GitHub.
2. Usa el preset Vite, comando de instalación `npm install`, comando de build `npm run build` y directorio de salida `dist`.
3. Antes de desplegar, en **Project → Settings → Environment Variables**, crea las mismas cuatro variables `VITE_FIREBASE_*` con los valores de Firebase. Selecciona Production y Preview (y Development si usarás `vercel dev`).
4. Despliega el proyecto. Copia el dominio asignado por Vercel y agrégalo en Firebase, en **Authentication → Settings → Authorized domains**. Si luego agregas un dominio propio, también se autoriza ahí.
5. Si cambias una variable en Vercel, vuelve a desplegar para que el nuevo build la incorpore.

## 5. Qué significa “clínica” en el MVP

El campo de clínica/código es una etiqueta que se conserva en el navegador y se utiliza para separar los datos demo por clínica y usuario. Todavía no confirma que una cuenta pertenezca a esa clínica ni configura permisos multiusuario. Para datos clínicos compartidos, el siguiente paso es conectar Firestore con membresías y reglas de seguridad por organización; hasta entonces, usa solo datos de ejemplo.

## 6. OpenAI en modo de prueba

El chat veterinario, los reportes y el cierre de caja son demostraciones locales y no hacen llamadas a OpenAI. El chat permite probar los perfiles de responsable y médico veterinario con distintas especies, pero sus respuestas son guiones de ejemplo.

La configuración prevista para una futura integración de servidor es:

```dotenv
OPENAI_API_KEY=
OPENAI_MODEL=gpt-6.2-astra
```

El ID `gpt-6.2-astra` corresponde a [GPT-6.2 Astra](https://developers.openai.com/api/docs/models/gpt-6.2-astra). Crea una API key de proyecto desde [OpenAI Platform](https://platform.openai.com/api-keys) y guarda `OPENAI_API_KEY` como secreto en Vercel, sin prefijo `VITE_`, nunca en GitHub ni en el navegador. Estas variables no hacen nada mientras no se implemente una función de servidor que las consuma; el chat sigue en modo demo. Revisa los [precios oficiales de la API](https://developers.openai.com/api/docs/pricing) antes de activarla.

## Referencias oficiales

- [Añadir Firebase a un proyecto JavaScript](https://firebase.google.com/docs/web/setup)
- [Autenticación web con Firebase](https://firebase.google.com/docs/auth/web/start)
- [Acceso con Google para JavaScript](https://firebase.google.com/docs/auth/web/google-signin)
- [Autorización de dominios y resolución de errores de Firebase Auth](https://firebase.google.com/docs/auth/faq-and-troubleshooting)
- [Vite en Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Variables de entorno en Vercel](https://vercel.com/docs/environment-variables)
