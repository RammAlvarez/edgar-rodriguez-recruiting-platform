# Guía del presentador — Demo de Reclutamiento

Demo guiada de las historias de usuario de [DEMO_HISTORIAS_DE_USUARIO.pdf](../docs/DEMO_HISTORIAS_DE_USUARIO.pdf). Solo
Reclutamiento: la Nómina no se muestra (son negocios separados). Cada paso aparece en un recuadro abajo a la derecha;
con «Continuar ▶» avanza al siguiente. Todos los datos son ficticios.

Duración aproximada: 35 minutos (A 9 · B 6 · C 4 · D 8 · E 8).

## Antes de la demo (15 minutos antes)

1. Abra una terminal en el proyecto y levante el ambiente de la demo:
   ```bash
   npm run demo:env
   ```
2. Si cambió algo del código o es la primera vez, prepare las fotos de cada sección (alrededor de un minuto):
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

## Sección A · Administrador — primer acceso y configuración (9 min)

> Como dueño de la agencia, quiero dejar listo todo lo necesario el primer día.

**HU-A1 · Entrar por primera vez y proteger la cuenta.** «La entrada dice Workforce Solutions. Entro con mi correo. Si me
equivoco de contraseña, el mensaje está en español. Con la correcta veo mi menú: Reclutamiento y Administración; la Nómina
no aparece porque este usuario no la tiene. Ahora protejo la cuenta: Mi perfil → Verificación en dos pasos → escaneo el
código QR con mi teléfono, escribo el código y me da códigos de recuperación. Al salir y volver a entrar, me pide el código.»
- Contraseña equivocada → mensaje en español.
- Menú con Reclutamiento y Administración, sin Nómina.
- Generar código QR → código → códigos de recuperación.
- Cerrar sesión y entrar otra vez → pide el código.

**HU-A11 · Revisar el Inicio.** «Esto es lo que veo cada mañana: vacantes abiertas, candidatos en proceso y contratados del
mes. Cada tarjeta y cada fila es un enlace: abro una vacante por cubrir directo desde aquí.»

**HU-A2 · Ajustar catálogos.** «Los catálogos son mis propios términos. Agrego la prestación "Bono de asistencia". Si la
agrego otra vez, no me deja duplicarla. Reviso los tipos de documento y la plantilla "Candidato — estándar". Los motivos
también son catálogos: los de No apto, Descartado, rechazo de documento y los que usa el cliente para decir "No me
interesa"; los reclutadores los eligen de una lista. Las fuentes de reclutamiento (Facebook, Referido, Volanteo…) también son un catálogo. Aquí mismo está el aviso de privacidad (lo publicamos al final). Como
no tengo permisos de nómina, no veo catálogos de nómina.»

**HU-A3 · Dar de alta un cliente.** «Registro a HEB: nombre corto, razón social, RFC y su contacto principal. No me pregunta
si es de reclutamiento o de nómina. Le agrego el sitio Monterrey Centro: será el lugar de las entrevistas. El contacto
principal ya aparece en Contactos.»

**HU-A4 · Invitar al contacto del cliente al portal.** «Con un clic, Gabriela tiene acceso al portal para ver el avance de
sus vacantes sin llamarme. Aparece como usuario Cliente ligado a HEB. Le llega su correo "te dio acceso al Portal de
clientes", con el aviso de privacidad resumido al final, y no menciona nómina.» (Se abre la ventana «Correo».)

**HU-A5 · Invitar a un reclutador.** «Desde Reclutadores, Invitar reclutador: el rol ya viene fijo. Capturo su celular, que
verán el cliente y el candidato. En Usuarios, la columna Verificación en dos pasos dice en español quién la tiene activa.
Mónica define su contraseña desde su correo (lo vemos en la sección B).»

**HU-A6 · Crear una vacante.** «Capturo la vacante tal como la pide HEB: Auxiliar de limpieza, 2 posiciones, sueldo,
prestaciones (incluido el bono que acabamos de crear), horario, banco de pago (el banco en que HEB paga la nómina: hay
candidatos que no aceptan si tienen adeudo con ese banco), documentos requeridos, sexo y edad. Queda visible en el portal
del cliente, y el encabezado lo dice: "Visible para el cliente", con cuántos usuarios tiene en el portal. Se llama
"HEB – Auxiliar de limpieza", nunca un código, y aparece en la ficha del cliente.»

**HU-A7 · Asignar la vacante al reclutador.** «Asigno la vacante a Mónica como líder. Aparece en sus vacantes asignadas (las acciones de
cada fila van en su menú ⋮), la actividad de la vacante lo registra y Mónica recibe un aviso en su campana.»

## Sección B · Reclutador — el día a día (6 min)

> Como reclutadora, quiero ver solo mis vacantes y mover a mis candidatos por las etapas.

**HU-R1 · Activar mi cuenta.** «Mónica recibe "Tu acceso a Workforce Solutions". El enlace abre "Define tu contraseña",
en español y con su correo: la escribe dos veces y entra directo a "Mi día", su pantalla de inicio. Su menú solo tiene Mi
día, Mis vacantes y Mis candidatos: no ve clientes, reportes, usuarios ni nómina.»

**HU-A8 · Capturar el primer candidato (Administrador).** «Yo también puedo capturar candidatos para no frenar el proceso:
Juan Pérez, referido, con su sueldo ofrecido. Su tarjeta, con su nombre como lo decimos ("Juan Pérez García"), aparece en
Nuevo y la vacante pasa a En proceso. A Juan le llega su correo "Tu postulación". Si alguien captura otra persona con la
misma CURP, el sistema avisa del duplicado.»

**HU-R3 · Capturar un candidato nuevo.** «Mónica escribe "Ana López" en el buscador: no existe, y la misma lista le
ofrece crearla con el nombre ya escrito. Llegó por Facebook; la fuente se elige de una lista que el administrador mantiene.
El cliente, el puesto y la reclutadora vienen de la vacante. Ana también recibe su correo. Con "Guardar y capturar otro"
el panel queda listo para el siguiente, con la misma vacante y fuente.»

**HU-R4 · Mover candidatos en el Kanban.** «Mónica arrastra a Juan de Nuevo a Contactado. El tablero cabe completo en la
pantalla: No apto y Descartado van juntos en "Cerrados". Si suelta a Ana en No apto, le pide el motivo de una lista (lo
cancela: Ana sigue en proceso). Sin arrastrar, cada tarjeta tiene "Mover a…": así pasa a Ana a Contactado.»

**HU-R5 · Programar una entrevista y escribir notas.** «Mónica arrastra a Juan a Entrevista y en ese momento se abre
"Programar entrevista", con ella como entrevistadora y el sitio de HEB como lugar. Pone la fecha de mañana y elige la hora de una lista. El entrevistador
puede ser alguien del equipo o "Con el cliente": esta vez entrevista Gabriela, la gerente de HEB. A Juan le llega un correo
con la fecha, la hora y el lugar. En su perfil, Mónica escribe una nota con subtítulo, lista y negritas; es interna: ni el
cliente ni Juan la ven. El historial guarda cada cambio de etapa con fecha y autor, y los correos que se le enviaron.»

**HU-R2 · Empezar el día con «Mi día».** «Esta es la pantalla con la que Mónica empieza el día: las entrevistas de hoy y
mañana (la de Juan), los documentos por revisar, los comentarios y respuestas del cliente, los candidatos detenidos y los
que faltan de autorizar sus datos. Mis vacantes abre en "Activas", con su rol y cuántos lleva contratados ("0 de 2"). Cuando una entrevista ya pasó, la fila
trae "Asistió" / "No se presentó" para marcarlo ahí mismo. La campana le avisa
que le asignaron la vacante, y el aviso la abre. Puede comentar, pero no crear ni editar vacantes.»

## Sección C · Candidato en el celular (4 min)

> Como candidato, quiero completar mis datos y subir mis documentos desde el celular.

**HU-C1 · Entrar sin contraseña.** «Juan abre el enlace de su correo en el celular, escribe su correo y le llega un enlace
para entrar, sin contraseña. La primera vez lee el aviso de privacidad: "Continuar" se activa solo cuando acepta el uso de
sus datos. Hay dos autorizaciones opcionales: que la empresa vea su nombre y sus datos cuando lo seleccionen (Juan la
marca) y la bolsa de talento (no la marca). La app abre en Mi avance. Un enlace ya usado no sirve otra vez: la app le deja
pedir uno nuevo.»

**HU-C2 · Completar mi perfil.** «Una CURP mal escrita muestra el error en español. Juan captura su CURP, RFC, NSS,
celular y domicilio. Más abajo, "Mis autorizaciones": puede cambiar lo que autorizó cuando quiera. No hay cuenta bancaria
ni nada de nómina o pago.»

**HU-C3 · Subir mis documentos.** «Ve los documentos que pide la vacante. Sube su INE en PDF y su comprobante de
domicilio en foto. Quedan En revisión hasta que Mónica los valide.»

**HU-C4 · Seguir mi postulación.** «Ve su vacante, su etapa en palabras sencillas ("Estás en la etapa de entrevista"), la
fecha y el lugar de su entrevista y, bajo "Te acompaña", el nombre, celular y correo de Mónica. No ve notas internas ni a
otros candidatos. Las tres pestañas caben en el celular.»

## Sección D · Documentos, presentar al candidato y el portal del cliente (8 min)

**HU-R6 · Revisar y validar documentos.** «A Mónica le avisa la campana que Juan subió su identificación, y el aviso abre
su perfil directo en Documentos. Ve cuántos están entregados y cuántos validados; el porcentaje solo cuenta los validados.
Valida la INE viendo el documento en el mismo diálogo: la credencial solo trae el año, así que escribe 2031 y queda
"Vigente hasta 31/12/2031"; la fila dice quién la validó y cuándo. Rechaza el comprobante eligiendo el motivo de una lista
("Ilegible") y agrega un comentario ("la foto salió borrosa"): a Juan le llega un correo con los dos. El perfil ya tiene los
datos que capturó Juan. En su celular, Juan ve "Rechazado" con el motivo y lo vuelve a subir.»

**HU-K1 · Entrar al portal.** «Gabriela abre su invitación: la lleva al Portal de clientes, no a la App Administración.
Entra con un enlace a su correo, sin contraseña, y la primera vez acepta el aviso de privacidad y la confidencialidad sobre
los candidatos.»

**HU-K2 · Ver mis vacantes.** «Por detrás, HEB tiene otra vacante, "Cajero", que no marcamos visible: no aparece.
Gabriela ve su vacante con estatus, 0 de 2 contratados, días abierta, la Responsable (Mónica) con su celular y cuántos
candidatos hay en cada etapa. Al abrirla, "Datos de la vacante" le recuerda lo que pidió: puesto, plazas, horario, zona,
sueldo y prestaciones. No ve el sexo ni la edad que se pidieron.»

**HU-K3 · Ver candidatos con privacidad (antes de Apto).** «Antes de que el candidato sea Apto, el cliente solo ve sus
iniciales, la etapa y la fecha de captura; la fuente es interna.»

**HU-R8 · Presentar al candidato: Apto.** «Mónica escribe en el perfil de Juan el "Resumen para el cliente": dos años
como auxiliar de limpieza, disponible en la mañana. Luego lo mueve a Apto. Por detrás también presentó a Ana, que no autorizó
compartir sus datos, y a Pedro Sánchez, que sí. En su celular, Juan ve "Te seleccionamos para presentarte con la empresa".»

**HU-K3 · Ver candidatos con privacidad (desde Apto).** «Juan autorizó compartir sus datos, así que ahora el cliente ve su
nombre completo, el resumen de Mónica, el sueldo ofrecido, la fecha de su entrevista y el porcentaje de documentos validados. Ana también es Apto,
pero no lo autorizó: Gabriela sigue viendo sus iniciales, con "Pendiente de autorización del candidato". Nunca ve los
documentos, las notas internas ni exportaciones.»

**HU-K6 · Responder sobre un candidato.** «En cada candidato que ve por nombre, Gabriela responde sin llamar: "Me interesa",
"Agendar entrevista" o "No me interesa". Juan le interesa. Pedro no: elige el motivo ("Le falta experiencia") y deja una
nota. A Mónica le llega a la campana "Al cliente le interesa Juan…", y en Mi día, "Respuestas del cliente" las guarda con
el motivo hasta que actúe. Abajo, Ana aparece en "Pendientes de autorización".»

**HU-K4 · Comentar con el reclutador.** «Gabriela pregunta si Juan puede presentarse el lunes a la inducción.»

**HU-R7 · Responder al cliente.** «La campana le avisa a Mónica que el cliente comentó; el aviso abre la vacante. Responde en
Comentarios del cliente eligiendo "Respuesta visible para el cliente" (la otra opción es una nota interna).
Gabriela ve la respuesta en su portal, sin llamar.»

## Sección E · Cierre (8 min)

**HU-R8 · Contratar.** «Mónica contrata a Juan. El diálogo nombra los documentos obligatorios que faltan y los que nadie
ha revisado (el comprobante que Juan volvió a subir), pero deja contratar: la empresa recibe a la persona y los documentos
pueden llegar después. La fecha de ingreso es obligatoria: sin ella no la deja. Con la fecha, "1 de 2 cubiertas". El
contratado no tiene botón para pasarlo a Nómina: su proceso termina aquí, es empleado del cliente. En su celular Juan ve
"¡Felicidades! La empresa te contrató", su fecha de ingreso y todos los pasos completos; también le llega un correo. Ana
también estaba en proceso en otra vacante, con Laura: su perfil lo dice en "Otras postulaciones". Al contratarla, el
diálogo ofrece cerrar esa otra postulación; Laura recibe un aviso. La vacante queda Cubierta.»

**HU-R10 · Confirmar el ingreso (¿Se presentó?).** «Juan entra hoy, así que su perfil ya pregunta "¿Se presentó a su
ingreso?". Mónica confirma el ingreso. Si no se hubiera presentado, la plaza vuelve a quedar en proceso y el cliente lo
sabe. Desde el día siguiente, la pregunta aparece primero en Mi día y en la campana, hasta que alguien la conteste.»

**HU-K5 · Ver la vacante cubierta.** «Gabriela ve la vacante Cubierta, 2 de 2. Juan muestra su fecha de ingreso, ya sin la
entrevista ni el porcentaje de documentos; Ana, que no autorizó compartir sus datos, solo con sus iniciales y su fecha de
ingreso.»

**HU-A10 · Cerrar la vacante y medir resultados.** «La vacante quedó Cubierta, con su fecha. Pedro sigue en proceso: con
"Cerrar a los demás" pasa a Descartado y le llega un correo "Gracias por tu interés", sin el motivo; como aceptó la bolsa de
talento, se lo dice. En Reportes veo el rendimiento de cada reclutador: capturados, presentados (los que llegaron a Apto),
contratados y conversión, que se mide sobre los presentados. Exporto el resumen a Excel. Un administrador sin el permiso de
reportes (Carla, preparada por detrás) no ve la sección.»

**HU-A13 · Publicar el aviso de privacidad.** «El aviso de privacidad vive en Catálogos, uno para candidatos y otro para
clientes. La versión 1 es provisional y lo dice ("Faltan datos por completar"). Pego el texto que revisó el abogado, lo veo
en Vista previa y publico la versión 2: no se edita una versión publicada, se publica otra, y todos los clientes la aceptan
de nuevo. Gabriela, al volver a su portal, ve "Cambiamos el aviso" y lo acepta para seguir.»

**HU-R9 · Reutilizar a una persona ya capturada.** «HEB abrió también Cajero. Carlos Rangel ya está en el registro porque
postuló a Distribuidora Norte: lo busco por nombre, CURP o celular; el sistema avisa que ya está en proceso en otra vacante,
y lo agrego sin capturar sus datos otra vez; conserva sus documentos.»

**HU-A12 · Corregir una contratación por error.** «Ana se contrató con una fecha equivocada. Como Administrador la saco de
Contratado con un motivo, que queda en el historial; la vacante vuelve a En proceso. Un Reclutador no puede hacerlo. La
recontrato con la fecha correcta y la vacante vuelve a quedar Cubierta.»

**HU-A9 · Cubrir a un reclutador (extra).** «Si Mónica falta, entro a "Ver como reclutador": llego a su Mi día, y un aviso me
recuerda que lo que haga queda a mi nombre, aun si recargo la página. Solo veo sus vacantes y candidatos; las listas abren
en "Activas", y con "Todos" veo también la vacante ya cubierta. Una nota que escriba dice "(cubriendo a Mónica Soto)". Con
Salir regreso a mi vista completa.»

**HU-A14 · Desactivar a un reclutador y pasar su trabajo (extra).** «Laura deja la agencia. Al apagar "Activo", como tiene
trabajo en curso, me dice cuánto ("Lidera 2 vacantes…") y me pide quién lo recibe. Elijo a Mónica: queda como líder de sus
vacantes y reclutadora de sus candidatos, y recibe un aviso. Lo ya cerrado sigue a nombre de Laura, como historial.»

**Qué sigue (30 segundos, sin pantalla).** «Lo que vieron ya incluye los correos al candidato en cada paso, la respuesta
del cliente sobre cada candidato, su resumen diario por correo, los motivos estructurados y el aviso de privacidad con las
autorizaciones del candidato. Lo siguiente que proponemos: que el candidato confirme su asistencia a la entrevista desde
su app.»

---

## Notas

- **El tablero no impone orden**: se puede pasar de Nuevo a Apto directamente (decisión del dueño). En la demo seguimos el
  orden natural.
- **Correos**: en la demo no salen a internet; la ventana «Correo» muestra lo que recibiría cada persona. El resumen diario
  del cliente sale una vez al día por la mañana: se menciona, no se espera.
- **Autorización del candidato**: Juan autoriza compartir sus datos (lo ve el cliente por nombre), Ana no (solo
  iniciales), Pedro sí. Si cambia ese paso de HU-C1, cambia lo que ve el cliente en D y E.
- **Si el tiempo aprieta**: HU-A12, HU-A9 y HU-A14 son extras (2–3 minutos en total).
- **Verificación en dos pasos**: en la demo, el código lo genera la propia demo con la clave del QR (en la vida real, la app
  del teléfono).
- **Al terminar**: `npm run demo:stop` (los datos se conservan para la próxima vez).
