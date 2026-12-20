# Guía del presentador — Demo de Reclutamiento

Demo guiada de las historias de usuario de [DEMO_HISTORIAS_DE_USUARIO.pdf](../docs/DEMO_HISTORIAS_DE_USUARIO.pdf). Solo
Reclutamiento: la Nómina no se muestra (son negocios separados). Cada paso aparece en un recuadro abajo a la derecha;
con «Continuar ▶» avanza al siguiente. Todos los datos son ficticios.

Duración aproximada: 30 minutos (A 10 · B 5 · C 5 · D 5 · E 5).

## Antes de la demo (15 minutos antes)

1. Abra una terminal en el proyecto y levante el ambiente de la demo:
   ```bash
   npm run demo:env
   ```
2. Si cambió algo del código o es la primera vez, prepare las fotos de cada sección (unos 3 minutos):
   ```bash
   npm run demo:prepare
   ```
   Termina con todo listo para empezar en la sección A.
3. Abra el modo de presentación:
   ```bash
   npm run demo:ui
   ```
   Se abren dos ventanas: la de Playwright (la lista de historias, para usted) y Chrome (la que ve el público). Ponga
   Chrome en la pantalla compartida.
4. En Playwright, pulse ▶ en la historia que quiera correr. Avance cada paso con «Continuar ▶» en Chrome.

**Si algo sale mal**, vuelva al inicio de la sección (unos 5 segundos) y corra de nuevo su primera historia:

```bash
npm run demo:restore -- B
```

(A, B, C, D o E: cada foto es el estado justo **antes** de esa sección.)

**Ventanas.** Chrome principal = el Administrador (usted). Durante la demo se abren otras ventanas: «reclutadora» (Mónica),
«celular» (Juan, tamaño de teléfono), «cliente» (Gabriela de HEB) y «Correo» (la bandeja de entrada de quien recibe el
correo; en la demo los correos no salen a internet). La ventana activa siempre pasa al frente.

**Recuadros naranjas «Preparado para la demo»**: pasos que la historia necesita pero que no se muestran (se hacen por
detrás). Dígalo en voz alta: «esto ya lo dejamos listo».

---

## Sección A · Administrador — primer acceso y configuración (10 min)

> Como dueño de la agencia, quiero dejar listo todo lo necesario el primer día.

**HU-A1 · Entrar por primera vez y proteger la cuenta.** «La entrada dice Workforce Solutions. Entro con mi correo. Si me equivoco de contraseña, el mensaje
está en español. Con la correcta veo mi menú: Reclutamiento y Administración; la Nómina no aparece porque este usuario no
la tiene. Ahora protejo la cuenta: Mi perfil → Verificación en dos pasos → escaneo el código QR con mi teléfono, escribo el
código y me da códigos de recuperación. Al salir y volver a entrar, me pide el código.»
- Contraseña equivocada → mensaje en español.
- Menú con Reclutamiento y Administración, sin Nómina.
- Generar código QR → código → códigos de recuperación.
- Cerrar sesión y entrar otra vez → pide el código.

**HU-A11 · Revisar el Inicio.** «Esto es lo que veo cada mañana: vacantes abiertas, candidatos en proceso y contratados del
mes. Cada tarjeta y cada fila es un enlace: abro una vacante por cubrir directo desde aquí.»

**HU-A2 · Ajustar catálogos.** «Los catálogos son mis propios términos. Agrego la prestación "Bono de asistencia". Si la
agrego otra vez, no me deja duplicarla. Reviso los tipos de documento y la plantilla "Candidato — estándar". Como no tengo
permisos de nómina, no veo catálogos de nómina (días festivos, plantilla de empleados, datos SPEI de los bancos).»

**HU-A3 · Dar de alta un cliente.** «Registro a HEB: nombre corto, razón social, RFC y su contacto principal. No me pregunta
si es de reclutamiento o de nómina. Le agrego el sitio Monterrey Centro. El contacto principal ya aparece en Contactos.»

**HU-A4 · Invitar al contacto del cliente al portal.** «Con un clic, Gabriela tiene acceso al portal para ver el avance de
sus vacantes sin llamarme. Aparece como usuario Cliente ligado a HEB. Le llega su correo "te dio acceso al Portal de
clientes", que no menciona nómina.» (Se abre la ventana «Correo».)

**HU-A5 · Invitar a un reclutador.** «Desde Reclutadores, Invitar reclutador: el rol ya viene fijo. Capturo su celular, que
verán el cliente y el candidato. En Usuarios, la columna Verificación en dos pasos dice en español quién la tiene activa.
Mónica define su contraseña desde su correo (lo vemos en la sección B).»

**HU-A6 · Crear una vacante.** «Capturo la vacante tal como la pide HEB: Auxiliar de limpieza, 2 posiciones, sueldo,
prestaciones (incluido el bono que acabamos de crear), horario, banco de pago (el banco en que HEB paga la nómina: hay
candidatos que no aceptan si tienen adeudo con ese banco), documentos requeridos, sexo y edad. La marco
visible en el portal del cliente. Se llama "HEB – Auxiliar de limpieza", nunca un código, y aparece en la ficha del
cliente.»

**HU-A7 · Asignar la vacante al reclutador.** «Asigno la vacante a Mónica como líder. Aparece en sus vacantes asignadas, la
actividad de la vacante lo registra y Mónica recibe un aviso en su campana.»

## Sección B · Reclutador — el día a día (5 min)

> Como reclutadora, quiero ver solo mis vacantes y mover a mis candidatos por las etapas.

**HU-R1 · Activar mi cuenta.** «Mónica recibe "Tu acceso a Workforce Solutions". El enlace abre "Define tu contraseña",
en español y con su correo: la escribe dos veces y entra directo. Su menú solo tiene Mis vacantes y Mis candidatos: no ve
clientes, reportes, usuarios ni nómina.»

**HU-R2 · Empezar el día con mis vacantes.** «Solo ve sus vacantes, con su rol (Líder o Apoyo), estatus, solicitadas contra
contratadas y días abierta. La campana le avisa que le asignaron la vacante. Puede comentar, pero no crear ni editar vacantes.»

**HU-A8 · Capturar el primer candidato (Administrador).** «Yo también puedo capturar candidatos para no frenar el proceso:
Juan Pérez, referido, con su sueldo ofrecido. Su tarjeta, con su nombre como lo decimos ("Juan Pérez García"), aparece en Nuevo y la vacante pasa a En proceso. A Juan le llega
su correo "Tu postulación". Si alguien captura otra persona con la misma CURP, el sistema avisa del duplicado.»

**HU-R3 · Capturar un candidato nuevo.** «Mónica captura a Ana López, que llegó por Facebook. El cliente, el puesto y la
reclutadora vienen de la vacante. Ana también recibe su correo.»

**HU-R4 · Mover candidatos en el Kanban.** «Mónica arrastra a Juan de Nuevo a Contactado y a Entrevista. Si mueve a alguien
a No apto, le pide el motivo (aquí lo cancela). El historial de Juan guarda cada cambio con fecha y autor. En una pantalla
angosta, el tablero se desplaza de lado con las flechas para llegar a Apto y Contratado.»

**HU-R5 · Programar una entrevista y escribir notas.** «Programa la entrevista de mañana con lugar; los entrevistadores son
solo el equipo de reclutamiento. A Juan le llega un correo con la fecha, la hora y el lugar. Escribe una nota con
subtítulo, lista y negritas. La nota es interna: ni el cliente ni Juan la
ven.»

## Sección C · Candidato en el celular (5 min)

> Como candidato, quiero completar mis datos y subir mis documentos desde el celular.

**HU-C1 · Entrar sin contraseña.** «Juan abre el enlace de su correo en el celular, escribe su correo y le llega un enlace
para entrar, sin contraseña. La primera vez acepta el aviso de privacidad: sus datos se usan solo para el reclutamiento y,
si lo contratan, trabajará para la empresa de la vacante. La app abre en Mi postulación. Un enlace ya usado no sirve otra vez: la app le deja pedir uno
nuevo.»

**HU-C2 · Completar mi perfil.** «Una CURP mal escrita muestra el error en español. Juan captura su CURP, RFC, NSS,
celular y domicilio. No hay cuenta bancaria ni nada de nómina o pago.»

**HU-C3 · Subir mis documentos.** «Ve los documentos que pide la vacante. Sube su INE en PDF y su comprobante de
domicilio en foto. Quedan En revisión hasta que Mónica los valide.»

**HU-C4 · Seguir mi postulación.** «Ve su vacante, su etapa en palabras sencillas ("Estás en la etapa de entrevista"), la
fecha y el lugar de su entrevista y, bajo "Te acompaña", el nombre, celular y correo de Mónica. No ve notas internas ni a otros candidatos. Las tres pestañas caben en el celular.»

## Sección D · Documentos, presentar al candidato y el portal del cliente (5 min)

**HU-R6 · Revisar y validar documentos.** «A Mónica le avisa la campana que Juan subió su identificación. Ve el checklist:
cuántos están entregados y cuántos validados; el porcentaje solo cuenta los validados. Valida la INE: le pide la fecha
"Vigente hasta" de la credencial, y la fila dice quién la validó y cuándo. Rechaza el comprobante con un motivo: el aviso
dice que a Juan le llegó un correo con el motivo. El perfil
ya tiene los datos que capturó Juan, incluido su NSS. En su
celular, Juan ve "Rechazado" con el motivo y lo vuelve a subir.»

**HU-K1 · Entrar al portal.** «Gabriela abre su invitación: la lleva al Portal de clientes, no a la App Administración.
Entra con un enlace a su correo, sin contraseña.»

**HU-K2 · Ver mis vacantes.** «Por detrás, HEB tiene otra vacante, "Cajero", que no marcamos visible: no aparece.
Gabriela ve su vacante con estatus, 0 de 2 contratados, días abierta, la Responsable (Mónica) con su celular y cuántos
candidatos hay en cada etapa. No ve el sexo ni la edad que se pidieron.»

**HU-K3 · Ver candidatos con privacidad (antes de Apto).** «Antes de que el candidato sea Apto, el cliente solo ve sus
iniciales, la fuente, la etapa y la fecha de captura.»

**HU-R8 · Presentar al candidato: Apto.** «Mónica mueve a Juan a Apto. En su celular, Juan ve "Te seleccionamos para
presentarte con la empresa".»

**HU-K3 · Ver candidatos con privacidad (desde Apto).** «Ahora el cliente ve el nombre completo de Juan, el sueldo ofrecido,
la fecha de su entrevista y el porcentaje de documentos validados. Nunca ve los documentos, las notas internas ni exportaciones.»

**HU-K4 · Comentar con el reclutador.** «Gabriela pregunta si Juan puede presentarse el lunes a la inducción.»

**HU-R7 · Responder al cliente.** «La campana le avisa a Mónica que el cliente comentó; el aviso abre la vacante. Responde en
Comentarios del cliente eligiendo "Respuesta visible para el cliente" (la otra opción es una nota interna).
Gabriela ve la respuesta en su portal, sin llamar.»

## Sección E · Cierre (7 min)

**HU-R8 · Contratar.** «Mónica contrata a Juan. El diálogo nombra los documentos obligatorios que faltan y los que nadie
ha revisado (el comprobante que Juan volvió a subir), pero deja
contratar: "1 de 2 cubiertas". El contratado no tiene botón para pasarlo a Nómina: su proceso termina aquí, es empleado
del cliente. En su celular Juan ve "¡Felicidades! La empresa te contrató", su fecha de ingreso y todos los pasos completos;
también le llega un correo. Faltan documentos a propósito: la empresa recibe a la persona y los documentos pueden llegar
después. Por detrás, Ana avanzó
hasta Apto; Mónica la contrata y la vacante queda Cubierta.»

**HU-K5 · Ver la vacante cubierta.** «Gabriela ve la vacante Cubierta, 2 de 2. En la vacante, cada contratado muestra su
fecha de ingreso, ya sin la entrevista pasada ni el porcentaje de documentos.»

**HU-A10 · Cerrar la vacante y medir resultados.** «La vacante quedó Cubierta, con su fecha. En Reportes veo el rendimiento
de cada reclutador (presentados, aptos, contratados) y el resumen de reclutamiento, que exporto a Excel. Un administrador
sin el permiso de reportes (Carla, preparada por detrás) no ve la sección.»

**HU-R9 · Reutilizar a una persona ya capturada.** «HEB abrió también Cajero. Carlos Rangel ya está en el registro porque
postuló a Distribuidora Norte: lo busco por nombre, CURP o celular y lo agrego sin capturar sus datos otra vez; conserva
sus documentos.»

**HU-A12 · Corregir una contratación por error.** «Ana se contrató con una fecha equivocada. Como Administrador la saco de
Contratado con un motivo, que queda en el historial; la vacante vuelve a En proceso. Un Reclutador no puede hacerlo. La
recontrato con la fecha correcta y la vacante vuelve a quedar Cubierta.»

**HU-A9 · Cubrir a un reclutador (extra).** «Si Mónica falta, entro a "Ver como reclutador": un aviso me recuerda que lo
que haga queda a mi nombre, aun si recargo la página. Solo veo sus vacantes y candidatos. Una nota que escriba dice
"(cubriendo a Mónica Soto)". Con Salir regreso a mi vista completa.»

**Qué sigue (30 segundos, sin pantalla).** «Lo que vieron ya incluye los correos al candidato en cada paso (también si se
reprograma o se cancela su entrevista, y un recordatorio el día anterior), el celular de la reclutadora para el cliente y el
candidato, y los reportes. Lo siguiente que proponemos: que el candidato confirme su asistencia, recordatorios por WhatsApp,
motivos de rechazo estructurados y el periodo de garantía de cada contratación.»

---

## Notas

- **El tablero no impone orden**: se puede pasar de Nuevo a Apto directamente (decisión del dueño). En la demo seguimos el
  orden natural.
- **Correos**: en la demo no salen a internet; la ventana «Correo» muestra lo que recibiría cada persona.
- **Verificación en dos pasos**: en la demo, el código lo genera la propia demo con la clave del QR (en la vida real, la app
  del teléfono).
- **Al terminar**: `npm run demo:stop` (los datos se conservan para la próxima vez).
