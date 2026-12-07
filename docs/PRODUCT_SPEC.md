# Open Vet — definición inicial del producto

**Estado:** borrador 0.2 · **Etapa:** MVP inicial en construcción

## 1. Propósito

Open Vet busca reunir en una aplicación web el trabajo cotidiano de una veterinaria: atender pacientes, mantener sus historiales, organizar citas, indicar tratamientos, cobrar servicios y productos, controlar existencias y dar seguimiento.

Debe servir como base común para clínicas que atienden distintas especies. La ficha clínica tendrá un núcleo compartido y permitirá registrar información particular de cada especie o tipo de práctica sin forzar el mismo formulario para un perro, un caballo, un ave o un grupo de animales de producción.

## 2. Supuestos provisionales

Estos supuestos permiten avanzar con el diseño y siguen sujetos a confirmación:

- Open Vet será una aplicación web en español y usable desde computadora, tableta y teléfono.
- El producto se diseñará para varias clínicas, con los datos de cada organización aislados de los demás clientes.
- El modelo de paciente será multi-especie desde el inicio. Los primeros formularios y flujos clínicos se priorizarán con veterinarios piloto.
- Primer mercado: Costa Rica. La configuración inicial usará español, colones y zona horaria America/Costa_Rica.
- La interfaz inicial permite registrar clientes, pacientes, agenda, consultas, recetas, vacunas, existencias, ventas y cobros.
- Firebase Authentication ofrece acceso por correo/contraseña y Google/Gmail. Antes de autenticarse, la persona elige la ruta de cliente, clínica/administración o invitación. El acceso de cliente es independiente y no obtiene ni consulta permisos clínicos; las rutas de clínica validan membresías en el servidor.
- Las cuentas autenticadas empiezan sin datos de ejemplo; solo el modo demo carga muestras. Los datos se sincronizan en Firestore por clínica. Las operaciones de membresía y perfiles se administran desde funciones de servidor con identidad temporal de Vercel/Google, no con una clave JSON permanente. Hay roles iniciales de propietaria y miembro.
- El chat veterinario para responsables y profesionales y los botones de resumen de reportes/cierre de caja son simulaciones locales; no llaman a OpenAI ni requieren una clave.
- Las facturas del MVP son borradores internos. La configuración de Hacienda permite validar credenciales IDP y certificado `.p12` en el servidor y guardarlos cifrados; no crea, firma ni envía comprobantes fiscales.
- El primer flujo de facturación registra borradores internos desde un catálogo de servicios y productos; guarda precio, IVA configurable, CAByS y honorarios incluidos sin afirmar emisión fiscal.
- Se eligió `DojoCodingLabs/hacienda-cr` como SDK TypeScript para la conexión con Hacienda v4.4. Requiere credenciales IDP y certificado `.p12`/PIN; el token temporal se obtiene en servidor. Las credenciales configuradas se cifran con AES-256-GCM en Firestore y las reglas del cliente bloquean la colección privada.
- La licencia del repositorio es GPL-3.0. La estrategia de distribución del producto debe revisarse antes de publicar o comercializar versiones.

## 3. Personas usuarias y objetivos

| Persona | Necesidad principal |
| --- | --- |
| Recepción | Encontrar clientes y pacientes rápidamente, agendar, confirmar llegadas y cobrar. |
| Veterinario/a | Revisar antecedentes, documentar consultas, emitir recetas y programar controles. |
| Asistente o técnico/a | Registrar peso, signos, vacunas, procedimientos y tareas autorizadas. |
| Administración | Configurar servicios y precios, controlar caja e inventario, revisar reportes y permisos. |
| Responsable del animal | Recibir confirmaciones, indicaciones y recordatorios claros; un portal propio puede evaluarse más adelante. |

Una cuenta puede tener más de una sede, y una persona, finca, organización o cuidador puede estar relacionado con varios animales. El sistema debe poder registrar quién es dueño, responsable, custodio o contacto, según corresponda.

## 4. Recorrido principal

1. Recepción agenda una cita y la vincula con un responsable y uno o varios pacientes.
2. Al llegar, el paciente pasa a la lista de espera y luego a atención.
3. El equipo revisa el historial y registra la consulta, observaciones, medidas, diagnósticos, procedimientos y archivos pertinentes.
4. El veterinario prepara y aprueba las indicaciones o la receta.
5. Se agregan servicios y productos a la cuenta, se registra el pago y se entrega el comprobante correspondiente.
6. Se deja programado el siguiente control o recordatorio.

## 5. Módulos propuestos

### Agenda y recepción

- Vistas diaria, semanal y por profesional o recurso.
- Estados configurables: solicitada, confirmada, llegada, en atención, completada, cancelada y ausencia.
- Motivo de consulta, duración, ubicación, profesional, notas internas y recursos necesarios.
- Lista de espera y registro de cancelaciones o ausencias.
- Recordatorios por canales que se integrarán después de confirmar proveedores y consentimiento.

### Clientes y pacientes

- Búsqueda rápida por nombre, teléfono, correo, identificador y microchip u otra identificación.
- Historial del cliente con todos sus pacientes, citas, saldos y comunicaciones.
- Ficha común del paciente: especie, nombre o código, sexo, fecha de nacimiento o edad estimada, identificación, peso, responsable, contactos y alertas.
- Campos adicionales configurables por especie y práctica; varias unidades de medida.
- Relaciones para copropietarios, cuidadores, criadores, refugios, fincas y grupos o lotes de animales.
- Historial de cambios para datos clínicos y administrativos relevantes.

### Historia clínica y consulta

- Cronología de consultas, alergias y alertas, diagnósticos, tratamientos, vacunas, procedimientos y documentos.
- Registro de examen y signos con formularios base y secciones configurables.
- Evolución de peso y otras mediciones con fecha y unidad.
- Adjuntos para imágenes, resultados de laboratorio y documentos.
- Recetas con medicamento o producto, concentración, dosis indicada por el profesional, vía, frecuencia, duración, instrucciones y responsable que la aprueba.
- Plan de tratamiento, notas de alta y seguimiento.
- Plantillas editables por la clínica; la aplicación no debe sustituir el juicio profesional ni prescribir automáticamente.

### Asistente veterinario

- Chat de orientación general con perfiles de responsable del animal y médico veterinario, con selección de especie.
- Respuestas clínicas generadas por OpenAI requieren una integración de servidor pendiente. La versión demo utiliza guiones locales, no genera diagnósticos ni prescribe dosis.
- El chat debe desaconsejar compartir datos personales, mostrar orientación de urgencia y mantener las decisiones clínicas bajo responsabilidad del profesional.

### Inventario, servicios y ventas

- Catálogo de servicios, medicamentos y productos, precios, impuestos configurables y proveedores.
- Importación inicial de catálogo desde CSV y Excel con vista previa, validación y omisión de SKU duplicados; incluye campos de marca, presentación, especie, unidad, costo, precio, stock, IVA, CAByS, lote y vencimiento.
- Entradas, salidas, ajustes, devoluciones y transferencias con historial.
- Existencias por ubicación y alertas de reposición.
- Lotes, vencimientos y costo de compra cuando aplique.
- Venta vinculada a cliente, paciente y consulta cuando corresponda.
- Descuento, pago parcial, saldo, devolución y cierre de caja según permisos.

### Facturación y administración

- Cuenta detallada con servicios, productos, descuentos, impuestos, pagos y saldo.
- Catálogo de servicios/productos y borradores internos con subtotal, IVA configurable, honorarios incluidos y total.
- Validación y almacenamiento cifrado de credenciales de Hacienda en servidor; la conexión no activa la emisión fiscal.
- La emisión oficial queda bloqueada hasta completar perfil del emisor/receptor, actividad económica, sucursal/terminal, consecutivos seguros, CAByS, unidad, tarifa, XML firmado, envío, consulta, rechazos y pruebas sandbox.
- Numeración, moneda, impuestos, comprobantes y requisitos fiscales configurables según país.
- Reportes básicos de citas, ventas, servicios, productos y saldos.
- Integración con facturación electrónica local queda pendiente de definir para el país piloto.

### Usuarios y seguridad

- Organización y sedes, usuarios, roles y permisos por función.
- Perfiles iniciales: administración, veterinario, asistente y recepción, configurables por clínica.
- Registro de accesos y cambios sensibles.
- Separación de información entre clínicas, respaldo, exportación de datos y recuperación ante incidentes como requisitos del diseño técnico.

## 6. Alcance sugerido de la primera versión

La primera versión debe completar el recorrido principal de una clínica piloto:

- Acceso con correo/contraseña o Google, creación de clínica e invitación de cuentas autorizadas.
- Configuración de clínica, usuarios, roles, horarios, servicios y precios.
- Agenda y estados de atención.
- Registro y búsqueda de responsables y pacientes, con campos comunes y configuración multi-especie.
- Historia clínica básica, consultas, mediciones, tratamientos, recetas aprobadas por el veterinario y archivos.
- Cuenta, registro de pagos y comprobante según el alcance legal que se confirme.
- Inventario con existencias, movimientos, vencimientos y carga de productos desde CSV/Excel.
- Recordatorios registrados dentro del sistema; envío automático sujeto a escoger canal y proveedor.
- Reportes operativos iniciales y bitácora de cambios.

La estructura debe permitir crecer a hospitalización, cirugía, laboratorio, imágenes, múltiples sedes, gestión por lotes o rebaños, portal para responsables, tienda en línea e integraciones externas. La prioridad de cada módulo se validará con clínicas piloto antes de implementarlo.

## 7. Requisitos transversales

- Interfaz clara y rápida durante recepción y consulta; las acciones frecuentes deben requerir pocos pasos.
- Diseño adaptable y accesible, en español inicialmente.
- Zona horaria, moneda, unidades, impuestos y formatos de fecha configurables por clínica.
- Búsqueda rápida, validación de datos y mensajes que ayuden a corregir errores.
- Permisos por organización y función, auditoría de cambios clínicos y financieros, copias de seguridad y exportación.
- Manejo explícito de fechas aproximadas, datos desconocidos y unidades para no inventar precisión clínica.
- No calcular ni sugerir tratamientos de forma autónoma en la primera versión.

## 8. Entidades principales para el diseño de datos

Organización, sede, usuario, rol, responsable, contacto, paciente, especie, raza o variedad, relación responsable-paciente, grupo o lote, cita, consulta, medición, diagnóstico, procedimiento, receta, línea de receta, servicio, producto, proveedor, lote de inventario, movimiento de inventario, cuenta, factura o comprobante, pago, recordatorio, archivo y evento de auditoría.

Las entidades clínicas y financieras deberán conservar quién hizo el cambio y cuándo. El modelo debe permitir que una consulta se asocie a un paciente individual o, cuando el flujo de producción lo requiera, a un grupo de animales.

## 9. Criterios de aceptación del recorrido principal

- Recepción puede encontrar un responsable y seleccionar uno de sus pacientes sin duplicar registros por una diferencia menor de escritura.
- La cita muestra estado, profesional, hora, motivo y paciente, y puede avanzar por el flujo de atención.
- El veterinario puede documentar una consulta y guardar medidas con sus unidades y fecha.
- La receta queda asociada al paciente y a la consulta, e identifica al profesional que la aprobó.
- La cuenta conserva el detalle de servicios, productos y pagos y puede consultarse desde el historial.
- El sistema puede programar un control y mostrarlo en la agenda.
- Un usuario de una clínica no puede consultar los datos de otra clínica.
- Cada cambio relevante conserva usuario y hora para auditoría.

## 10. Decisiones abiertas antes de cerrar el MVP

1. Confirmar el entorno de Hacienda y preparar credenciales de prueba y certificado criptográfico; evaluar la integración del SDK TypeScript candidato en el backend.
2. Perfil de la primera clínica: general, hospital, equinos, producción u otra.
3. Especies y formularios clínicos que se validarán con los primeros usuarios.
4. Canales de recordatorio y requisitos de consentimiento.
5. Modelo de distribución y licencia del producto.
6. Necesidad de operar cuando no hay conexión y cómo sincronizar cambios.
7. Definir roles detallados por tarea y permisos de equipo; el MVP inicial usa propietaria y miembro.
8. Completar y validar la emisión electrónica en sandbox, incluyendo perfiles tributarios, códigos, secuencias y recuperación ante envíos con resultado incierto.

## 11. Siguiente paso

Validar estos requisitos con una clínica piloto y convertir el recorrido principal en historias de usuario y bocetos de pantalla. Después se podrá cerrar el modelo de datos y seleccionar la arquitectura técnica con base en país, modo de distribución y requisitos de operación.
