# Historias de usuario — Demo de Reclutamiento

Guion de la presentación de **Workforce Solutions**: qué hace cada persona en la plataforma y qué debe pasar en cada
paso. **Solo Reclutamiento**: la Nómina no se muestra (son negocios separados). Cada historia trae sus criterios de
aceptación como casillas ☐, para revisarlos en el ensayo antes de la demo.

---

## 0. Preparación del ensayo

- ☐ Cuatro correos que lleguen a su buzón: `…+reclutador@`, `…+cliente1@`, `…+candidato1@`, `…+candidato2@`.
- ☐ Una ventana normal (Administrador), una de incógnito (Reclutador) y, si es posible, otro navegador o perfil
  (Cliente / Candidato). Cada sesión ocupa su propia ventana.
- ☐ Un PDF y un JPG de prueba para los documentos del candidato (sin datos reales).
- ☐ **Presente con un Administrador «Demo» (recomendado):** invítelo con los permisos *Reclutamiento*, *Reportes de
  reclutamiento* y *Usuarios* (sin *Usuarios* no puede invitar al contacto del cliente ni al reclutador: HU-A4 y
  HU-A5 dicen «No tienes permiso de «Usuarios»»). Su menú no muestra Nómina y su *Inicio* no tiene los indicadores de
  nómina (empleados, asistencia, prenómina); la cuenta del dueño sí los muestra.
- ☐ Los nombres y datos de esta guía son de ejemplo: use datos ficticios, no de personas reales.

**Datos de ejemplo** (ajústelos a su gusto): cliente **HEB** · sitio *Monterrey Centro* · vacante
*HEB – Auxiliar de limpieza*, 2 posiciones · reclutadora **Mónica Soto** · otra reclutadora **Laura Treviño** ·
candidatos **Juan Pérez**, **Ana López** y **Pedro Sánchez** (todos ficticios).

---

## 1. Administrador — primer acceso y configuración

> **Como** dueño de la agencia, **quiero** entrar por primera vez y dejar listo todo lo necesario (clientes,
> reclutadores, vacantes y candidatos), **para que** mi equipo empiece a trabajar el mismo día.

### HU-A1 · Entrar por primera vez y proteger la cuenta
**Como** Administrador, **quiero** entrar con mi correo y contraseña y activar la verificación en dos pasos, **para**
proteger los datos personales de los candidatos.

- ☐ Una contraseña equivocada muestra un mensaje de error en español.
- ☐ Con la contraseña correcta veo el menú lateral (Reclutamiento y Administración; Nómina solo si mi usuario la tiene).
- ☐ *Mi perfil → Verificación en dos pasos → Generar código QR*: lo escaneo, escribo el código de 6 dígitos y recibo
  códigos de recuperación.
- ☐ Al cerrar sesión y volver a entrar, me pide el código.
- ☐ La pantalla de entrada y la pestaña del navegador dicen «Workforce Solutions»; nunca «Prenómina».
- ☐ Si pierdo el celular, otro Administrador usa *Usuarios → Restablecer verificación en dos pasos*; también puedo
  entrar con un código de recuperación.
- ☐ *Mi perfil → Cambiar contraseña* me envía un correo con el enlace para definir una nueva.

### HU-A11 · Revisar el Inicio
**Como** dueño, **quiero** ver de un vistazo cómo va el reclutamiento, **para** saber dónde actuar hoy.

- ☐ *Inicio* muestra *Vacantes abiertas* («Abiertas y en proceso»), *Candidatos en proceso* («de N capturados») y
  *Contratados del mes*.
- ☐ Cada tarjeta y cada fila de *Vacantes por cubrir* / *Documentos por vencer* es un enlace a su lista o a su detalle.
- ☐ Un usuario sin nómina no ve indicadores de nómina.

### HU-A2 · Ajustar catálogos
**Como** Administrador, **quiero** revisar y completar los catálogos, **para que** las vacantes usen mis propios
términos.

- ☐ *Administración → Catálogos*: agrego una prestación («Bono de asistencia») y aparece en la lista.
- ☐ Agregarla otra vez muestra «Ya existe una prestación con ese nombre.»
- ☐ Reviso Tipos de documento (columna «Se pide a»: Ambos, Candidatos o Empleados) y la plantilla «Candidato —
  estándar» (INE, CURP, comprobante de domicilio, …).
- ☐ Los **motivos** también son catálogos: *Motivos de No apto*, *de Descartado*, *de rechazo de documento* y *de «No
  me interesa» (cliente)*, cada lista con «Otro». Los que usa la plataforma («Contratado en otra vacante», «Vacante
  cubierta», «No se presentó a su ingreso») no se renombran ni se apagan.
- ☐ **Fuentes de reclutamiento** es un catálogo: Facebook, LinkedIn, WhatsApp, Referido, Bolsa de trabajo, Indeed / OCC,
  Volanteo, Feria de empleo, Llegó a la oficina y «Otro» (pide «¿Cuál?»). Puedo agregar o apagar fuentes; *Referido* y
  *Otro* son de la plataforma.
- ☐ Un Administrador sin permisos de nómina no ve catálogos de nómina: ni *Días festivos*, ni la plantilla de
  empleados, ni la cuenta bancaria como tipo de documento, ni las columnas SPEI de *Bancos*. Los bancos sí aparecen
  porque la vacante los usa en *Banco de pago*.
- ☐ La plantilla marcada de entrada dice «Predeterminada».

### HU-A13 · Publicar el aviso de privacidad
**Como** Administrador, **quiero** publicar el aviso de privacidad que revisó el abogado, **para** cumplir la ley de
datos personales y que cada candidato y cliente lo acepte.

- ☐ *Catálogos → Avisos de privacidad*: elijo *Candidatos* o *Clientes*; veo la *Versión vigente*, quién y cuándo la
  publicó, y la etiqueta «Faltan datos por completar» mientras el texto tenga datos entre corchetes (razón social,
  domicilio, correo de privacidad…).
- ☐ Pego el texto revisado; *Vista previa* lo muestra como lo leerá el candidato o el cliente.
- ☐ *Publicar nueva versión* pregunta «¿Publicar la versión 2?» y avisa «Todos los clientes tendrán que aceptarlo de
  nuevo al entrar.» → «Versión 2 publicada». Una versión publicada no se edita: un cambio es otra versión.
- ☐ El *Historial* guarda todas las versiones, con fecha y autor.
- ☐ En su siguiente visita, el cliente (o el candidato) ve «Cambiamos el aviso; léelo y acéptalo de nuevo para
  continuar.» y no entra al portal hasta aceptarlo. Las autorizaciones opcionales del candidato que ya había dado
  aparecen marcadas.
- ☐ El aviso es público: cualquiera lo lee en *Aviso de privacidad* del portal, y viaja (en su versión simplificada) en
  los correos de invitación del candidato y del cliente.

### HU-A3 · Dar de alta un cliente
**Como** Administrador, **quiero** registrar a un cliente con sus sitios y contactos, **para** abrirle vacantes.

- ☐ *Reclutamiento → Clientes → Nuevo cliente*: nombre corto, razón social, RFC, contacto principal y celular →
  «Cliente creado». No me pregunta si es de reclutamiento o nómina.
- ☐ Pestaña *Sitios → Nuevo sitio* con zona y código postal → «Sitio guardado».
- ☐ El contacto principal se crea junto con el cliente: la pestaña *Contactos* ya lo muestra. «Nuevo contacto» es
  solo para un segundo contacto.
- ☐ Los sitios son las sucursales del cliente: se ofrecen como *Lugar* al programar una entrevista (HU-R5).
- ☐ Al desactivar un cliente (*Editar cliente → Activo*), el diálogo dice qué vacantes tiene abiertas y qué usuarios en
  el portal, y ofrece pausar esas vacantes y desactivar a sus usuarios (las dos opciones, apagadas de entrada).

### HU-A4 · Invitar al contacto del cliente al portal
**Como** Administrador, **quiero** dar acceso al portal a un contacto del cliente, **para que** vea el avance de sus
vacantes sin llamarme.

- ☐ En el contacto, **Invitar al portal** → queda «Con acceso al portal».
- ☐ El contacto aparece como usuario **Cliente** en *Administración → Usuarios*, ligado a HEB.
- ☐ Llega el correo «Tu acceso al Portal de clientes» a `+cliente1` (revise Spam/Promociones). Dice «te dio acceso al
  Portal de clientes», termina con el aviso de privacidad simplificado y no menciona nómina.
- ☐ Para quitarle el acceso, *Administración → Usuarios →* el contacto *→ Desactivar usuario*.

### HU-A5 · Invitar a un reclutador
**Como** Administrador, **quiero** invitar a una reclutadora, **para** asignarle vacantes.

- ☐ *Reclutamiento → Reclutadores → Invitar reclutador* (el rol ya es Reclutador) con correo `+reclutador` y
  **celular** → «Invitación enviada a …». También se puede desde *Usuarios → Invitar usuario*.
- ☐ Al invitar un Administrador, *Permisos* muestra solo los permisos que yo tengo.
- ☐ La persona aparece en *Reclutamiento → Reclutadores*.
- ☐ El correo «Tu acceso a Workforce Solutions» lleva a la página «Define tu contraseña», en español (ver HU-R1).
- ☐ *Usuarios*: la columna *Verificación en dos pasos* dice *Activa*, *Requerida, sin activar* o *No activada*; el
  estatus de quien no ha entrado dice «Invitación pendiente».

### HU-A6 · Crear una vacante
**Como** Administrador, **quiero** capturar la vacante tal como la pide el cliente, **para** empezar a buscar candidatos.

- ☐ *Reclutamiento → Vacantes → Nueva vacante*: cliente HEB, puesto, zona, 2 vacantes solicitadas, sueldo,
  prestaciones (incluida «Bono de asistencia»; las «Predeterminadas» vienen marcadas), horario, banco de pago (el banco
  en que el cliente paga la nómina: hay candidatos que no aceptan si tienen adeudo con él), documentos requeridos, sexo
  y edad.
- ☐ «Visible en el portal del cliente» viene marcado → «Vacante creada», estatus *Abierta*.
- ☐ El encabezado de la vacante dice **«Visible para el cliente · N usuarios»** (u «Oculta al cliente»); las tablas
  muestran «Visible» / «Oculta» junto al puesto.
- ☐ Se muestra como «HEB – Auxiliar de limpieza» (nunca un código) y también aparece en la pestaña *Vacantes* del
  cliente. La segunda vacante del mismo cliente y puesto se distingue con « · #2» (solo para el equipo).
- ☐ Alternativa: desde el cliente, *Vacantes → Nueva vacante* abre el mismo formulario con el cliente ya fijo.
- ☐ *Más → Duplicar vacante* abre «Nueva vacante (copia)» con todo lleno y **oculta** al cliente; nada se guarda hasta
  *Guardar*. *Más → Pausar* / *Cancelar* la detienen con un motivo que el cliente ve («En pausa · Motivo: …»). El
  diálogo dice qué pasa con los candidatos en proceso y las entrevistas pendientes: en pausa el candidato lee «La
  vacante está en pausa por ahora…», sin correo; al cancelar se cancelan sus entrevistas y cada candidato en proceso
  recibe un correo breve. *Reabrir* pide confirmación. La líder y el apoyo reciben un aviso en la campana. Una vacante
  *Cubierta* no se pausa ni se cancela.

### HU-A7 · Asignar la vacante al reclutador
**Como** Administrador, **quiero** asignar la vacante a una reclutadora como líder, **para que** sea responsable de
cubrirla.

- ☐ *Reclutadores → Mónica → Asignar vacante*: elijo la vacante como **Líder**.
- ☐ La vacante aparece en *Vacantes asignadas*; el menú **⋮** de la fila tiene *Hacer líder* / *Quitar de la vacante*.
- ☐ La reclutadora recibe en la campana «Te asignaron … como líder».
- ☐ Si la vacante ya tenía líder, el diálogo avisa a quién reemplaza.
- ☐ La actividad de la vacante registra la asignación.

### HU-A8 · Capturar el primer candidato
**Como** Administrador, **quiero** capturar candidatos yo mismo cuando haga falta, **para** no frenar el proceso.

- ☐ *Vacante → Pipeline → Nuevo candidato*: persona nueva con correo `+candidato1`, fuente (lista del catálogo *Fuentes de reclutamiento*), sueldo ofrecido.
- ☐ La tarjeta aparece en **Nuevo** y la vacante pasa a *En proceso*. El aviso dice a qué correo se le escribió.
- ☐ Llega al candidato el correo «Tu postulación: …», con el aviso de privacidad simplificado.
- ☐ Si capturo otra persona con la misma CURP o RFC, aparece el aviso de duplicado (y bloquea); con el mismo celular o
  correo, solo avisa («Usar esa persona»).
- ☐ La tarjeta y el encabezado del candidato dicen «Juan Pérez García»; las tablas y el Excel conservan
  «PÉREZ GARCÍA JUAN».

### HU-A10 · Cerrar la vacante y medir resultados
**Como** dueño, **quiero** cerrar la vacante cubierta y ver los reportes de reclutamiento, **para** medir a mis
reclutadores y clientes.

- ☐ Al contratar las 2 posiciones, la vacante queda *Cubierta*; *Datos de la vacante* muestra la *Fecha cubierta* y los
  días abierta (menos de un día se muestra «Menos de 1 día»).
- ☐ Si quedan candidatos en proceso, *Más → Cerrar a los demás (N)* los pasa a *Descartado* con el motivo «Vacante
  cubierta», cancela sus entrevistas pendientes y les envía un correo breve **sin el motivo** → «Se cerró 1
  postulación. Se envió 1 correo de cierre.»
- ☐ *Reclutamiento → Reportes → Rendimiento por reclutador*: Mónica con **Capturados**, **Presentados (Apto)**,
  **Contratados** y **Conversión** (contratados entre presentados: un capturado que nunca llegó a *Apto* no la baja).
- ☐ *Embudo por etapa* y *Fuentes de reclutamiento* muestran el mismo proceso por etapa y por fuente.
- ☐ *Resumen de reclutamiento* cuenta vacantes y candidatos y compara con el periodo anterior; *Exportar Excel*
  descarga el archivo.
- ☐ Un usuario sin el permiso *Reportes de reclutamiento* no ve la sección.

### HU-A12 · Corregir una contratación por error
**Como** Administrador, **quiero** deshacer una contratación capturada por error, **para** que la vacante refleje la
realidad.

- ☐ Un Reclutador no puede sacar a un candidato de *Contratado* (su menú no lo ofrece).
- ☐ Como Administrador, *Mover a…* desde *Contratado* pide un motivo y avisa que la vacante puede volver a *En proceso*.
- ☐ El motivo queda en el *Historial* y en la *Actividad* de la vacante; la vacante deja de estar *Cubierta*.
- ☐ *Vacantes solicitadas* no puede bajar de los contratados que ya tiene la vacante.

### HU-A9 · Cubrir a un reclutador (Ver como reclutador)
**Como** Administrador, **quiero** ver y operar el espacio de un reclutador cuando falta, **para** que sus candidatos
no se queden detenidos.

- ☐ *Reclutadores → Mónica → Ver como reclutador*: entro a **su «Mi día»** y aparece el aviso «Viendo como Mónica Soto ·
  estás cubriendo su trabajo; lo que hagas queda registrado a tu nombre · Salir».
- ☐ Recargar la página o escribir una dirección sigue en el modo cubrir (el aviso no desaparece).
- ☐ Solo veo sus vacantes y candidatos. *Mis vacantes* y *Mis candidatos* abren en «Activas»: con «Todos» / «Todas»
  aparecen también las cubiertas y los contratados.
- ☐ Su campana se ve como «Avisos de Mónica Soto · Solo lectura»: lo que ella no ha leído sigue nuevo para ella.
- ☐ Una nota escrita en este modo dice «(cubriendo a Mónica Soto)».
- ☐ **Salir** me regresa a mi vista completa.

### HU-A14 · Desactivar a un reclutador y pasar su trabajo
**Como** Administrador, **quiero** que el trabajo de una reclutadora que se va pase a otra, **para** que ninguna vacante
ni candidato se quede sin responsable.

- ☐ *Reclutadores → Laura → Activo* (o *Usuarios → Desactivar usuario*): si tiene trabajo en curso, el diálogo
  «¿Desactivar a Laura Treviño?» lo resume («Lidera 2 vacantes y tiene N candidatos en proceso.») y pide el
  **reclutador que recibe su trabajo** (preelegido si hay un único apoyo).
- ☐ *Desactivar y reasignar* → «Laura Treviño: inactivo; su trabajo se reasignó». La nueva queda como líder de sus
  vacantes y reclutadora de sus candidatos en proceso, y recibe un aviso; las entrevistas pendientes cambian de
  entrevistador.
- ☐ Los candidatos cerrados y las vacantes cubiertas o canceladas siguen a nombre de Laura, como historial.
- ☐ Sin otro reclutador activo, el diálogo lo dice y no la desactiva. Sin trabajo en curso, se desactiva como cualquier
  usuario.

---

## 2. Reclutador — el día a día

> **Como** reclutadora, **quiero** ver solo mis vacantes y mover a mis candidatos por las etapas, **para** cubrir las
> posiciones lo antes posible.

### HU-R1 · Activar mi cuenta
- ☐ El correo de invitación abre «Define tu contraseña» (en español, con mi correo): escribo y confirmo la contraseña
  y entro directo a **«Mi día»**.
- ☐ Un enlace usado o vencido dice que pida que me reenvíen la invitación.
- ☐ En *Mi perfil* reviso mi celular: es el que ven mis clientes y candidatos.
- ☐ Mi menú muestra solo *Mi día*, *Mis vacantes* y *Mis candidatos*: **no** veo Clientes, Reportes, Usuarios ni
  Nómina.

### HU-R2 · Empezar el día con «Mi día»
**Como** reclutadora, **quiero** ver en una sola pantalla qué me toca hoy, **para** organizar mi día.

- ☐ *Mi día* es mi pantalla de inicio. Muestra, con su número: *¿Se presentó?* (cuando aplica), *Entrevistas de hoy y
  mañana*, *Entrevistas sin resultado*, *Documentos por revisar*, *Comentarios del cliente sin responder*,
  *Respuestas del cliente*, *Candidatos detenidos* (5 días o más sin cambio de etapa) y *Pendientes de autorización*.
  Cada fila abre el candidato o la vacante en la pestaña correcta. Una entrevista que ya pasó trae **«Asistió»** /
  **«No se presentó»** en la fila: se guarda ahí y propone el siguiente paso. El entrevistador solo aparece si no soy yo.
- ☐ *Mis vacantes* abre en **«Activas»** y lista solo las vacantes donde soy líder o apoyo, con la columna *Mi rol*,
  *Contratados* «0 de 2» y la etiqueta «Oculta» solo si el cliente no la ve; la tabla cabe a 1366 px. *Mis candidatos* también abre en «Activas», con la etapa, sus días en la etapa
  y la última actividad.
- ☐ La campana 🔔 agrupa los avisos por día («Hoy», «Ayer»), con los nuevos resaltados: «Te asignaron … como
  líder/apoyo», documentos subidos, perfiles completos, comentarios y respuestas del cliente. Cada aviso abre la
  vacante o el candidato **en la pestaña correcta**. Al validar o rechazar un documento, o al responder al cliente, su
  aviso queda leído.
- ☐ En la vacante veo el Pipeline y la pestaña *Datos de la vacante*; no puedo crear ni editar vacantes (solo comentar).

### HU-R3 · Capturar un candidato nuevo
- ☐ Desde la vacante, *Nuevo candidato*: busco su nombre; como no existe, la lista ofrece **«No encontramos a nadie con
  «…». Crear nueva persona»** y la captura abre con el nombre ya escrito. Agrego correo `+candidato2`, fuente (ej.
  Facebook; «Otro» pide «¿Cuál?») y sueldo ofrecido.
- ☐ **«Guardar y capturar otro»** deja el panel abierto con la misma vacante, fuente y sueldo. Si falta un dato, el
  cursor va a ese campo; *Cancelar* con datos escritos pregunta antes de descartarlos.
- ☐ El cliente, puesto y reclutador se heredan de la vacante (no los edito).
- ☐ El candidato recibe el correo con su enlace; el aviso dice a qué correo.

### HU-R9 · Reutilizar a una persona ya capturada
**Como** reclutadora, **quiero** postular a otra vacante a alguien que ya está en el registro, **para** no capturar sus
datos ni pedirle sus documentos otra vez.

- ☐ *Nuevo candidato → Buscar persona ya capturada*: escribo al menos 3 caracteres (nombre, CURP o celular) y la elijo.
- ☐ Si ya está en proceso en otra vacante, avisa «Ya está en proceso en … con …» (no bloquea).
- ☐ La nueva postulación comparte sus datos y documentos ya entregados.
- ☐ El perfil muestra la tarjeta **«Otras postulaciones»** (vacante, etapa y reclutador; de una vacante que no es mía
  solo veo la etapa y la reclutadora, nunca sus notas).
- ☐ El candidato ve las dos postulaciones en *Mi postulación*.

### HU-R4 · Mover candidatos en el Kanban
**Como** reclutadora, **quiero** arrastrar las tarjetas entre etapas, **para** reflejar el avance real.

- ☐ Arrastro de **Nuevo → Contactado**. El tablero cabe en una pantalla de 1280 px: Nuevo, Contactado, Entrevista,
  Apto, Contratado y una columna angosta **«Cerrados»** (No apto y Descartado, con *Ver (n)* / *Ocultar*).
- ☐ Mover a **No apto** o **Descartado** pide un **motivo de la lista** (del catálogo; «Otro» pide escribirlo). El
  diálogo avisa que al candidato le llega un correo de cierre, sin el motivo.
- ☐ Cada tarjeta tiene **«Mover a…»**: el mismo cambio sin arrastrar (también con el teclado). Muestra «en esta etapa
  N d» y, si aplica, «Pendiente de autorización» y la respuesta del cliente.
- ☐ Cambiar una decisión (salir de Apto, No apto o Descartado) pide el motivo.
- ☐ La pestaña *Historial* del candidato muestra cada cambio de etapa con fecha y autor, y los correos que se le
  enviaron.

### HU-R5 · Programar una entrevista y escribir notas
- ☐ Al soltar una tarjeta en **Entrevista** (o *Mover a Entrevista*) se abre **«Programar entrevista»** con la
  entrevistadora (yo) y el *Lugar* (el sitio del cliente, si tiene uno) ya puestos. Si la cierro sin guardar, avisa
  «… quedó en Entrevista sin entrevista programada.» con *Programar*. También se programa desde el perfil → *Entrevistas*.
- ☐ El título dice con quién es («Programar entrevista de Juan Pérez García»). **Fecha** y **Hora** van separadas (la
  hora de una lista cada 30 minutos). Las **Notas internas** solo las ve el equipo y aparecen en la fila de la entrevista.
- ☐ *Entrevistador*: el equipo de reclutamiento o **«Con el cliente»**, con el *Contacto del cliente* que entrevista
  (ej. la gerente de HEB). *Lugar* ofrece los sitios del cliente con su dirección, o texto libre («Videollamada»).
- ☐ El candidato recibe el correo «Tu entrevista: …» con fecha, hora y lugar, y la ve en *Mi postulación*.
- ☐ Si cambio la fecha, la hora o el lugar, le llega «Cambió tu entrevista: …»; si la marco *Cancelada*, «Se canceló tu
  entrevista: …». El día anterior le llega un recordatorio.
- ☐ Si la misma persona ya tiene otra entrevista a menos de una hora, se guarda igual y aparece «Ojo: … ya tiene una
  entrevista el …».
- ☐ Pasada la hora, la fila de la entrevista (perfil y *Mi día*) trae **«Asistió»** / **«No se presentó»**: se guarda al
  momento y propone el siguiente paso (ej. pasar a Apto). Si alguien ya marcó el resultado, lo dice en vez de cambiarlo.
- ☐ En **Notas internas** escribo una nota con título y lista (Título / Subtítulo, negritas, listas, enlace).
- ☐ La nota aparece arriba, con mi nombre y fecha. Es interna: ni el cliente ni el candidato la ven.

### HU-R6 · Revisar y validar documentos
**Como** reclutadora, **quiero** revisar los documentos que sube el candidato, **para** completar su expediente.

- ☐ La campana avisa «… subió Identificación oficial»; el aviso abre el perfil en la pestaña *Documentos*. *Mi día* los
  lista en *Documentos por revisar*.
- ☐ Pestaña *Documentos*: veo «N entregados · N validados» y el % (solo validados); el documento está *Entregado*.
- ☐ **Validar** la INE muestra el documento junto a «Vigente hasta»; la credencial solo trae el año, así que lo escribo en
  **«¿Solo trae el año?»** (2031 → 31/12/2031) → *Validado*, con «Validado por Mónica Soto · fecha».
  **Rechazar** pide un **motivo de la lista** («Ilegible», «Incompleto», «Vencido»…; «Otro» con texto) y un
  **«Comentario para la persona»** opcional («Ilegible: la foto salió borrosa») → el aviso dice
  «Se envió correo al candidato»; el candidato recibe «Revisa tu documento: …», ve el motivo y puede volver a subirlo.
- ☐ *Correo al candidato → Recordar documentos pendientes* le envía la lista de lo que falta.
- ☐ El perfil muestra los datos que capturó el candidato (CURP, RFC, NSS, domicilio, fecha de nacimiento), sin
  cortar el correo ni la CURP. Celular y correo son enlaces (llamar, WhatsApp, correo).

### HU-R7 · Responder al cliente
- ☐ La campana avisa «El cliente comentó en …» (a la líder y al apoyo de la vacante); el aviso abre la vacante en
  *Comentarios del cliente*. *Mi día* lo lista en *Comentarios del cliente sin responder*.
- ☐ En la **vacante**, pestaña *Comentarios del cliente* (no en el perfil del candidato): veo lo que escribió el cliente
  y le respondo con «Respuesta visible para el cliente» (la otra opción es una nota interna).
- ☐ Mi respuesta aparece en el portal del cliente.

### HU-R8 · Presentar y contratar
- ☐ En el perfil, la tarjeta **«Resumen para el cliente»**: escribo en pocas líneas su experiencia y disponibilidad →
  «Resumen guardado». El cliente lo lee junto a su nombre.
- ☐ Muevo al candidato a **Apto** → el cliente ve su nombre completo **solo si el candidato autorizó compartir sus
  datos** en el aviso de privacidad; si no, ve sus iniciales y «Pendiente de autorización del candidato», y la tarjeta
  del Kanban lo marca.
- ☐ **Mover a Contratado**: si faltan documentos obligatorios, el diálogo dice «Faltan N documentos obligatorios: …» y
  «Sin revisar: …» pero deja contratar.
- ☐ La **fecha de ingreso es obligatoria** («Indica la fecha de ingreso.») y no puede ser anterior a la captura → «1 de
  2 cubiertas».
- ☐ Si la persona está en proceso en otra vacante, el diálogo lo dice y ofrece **«Cerrar esa postulación (Descartado ·
  Contratado en otra vacante)»** (desmarcado); su reclutador recibe un aviso en cualquier caso.
- ☐ El candidato recibe el correo «¡Felicidades! La empresa te contrató» con su fecha de ingreso.
- ☐ Con el segundo contratado, la vacante queda *Cubierta*.
- ☐ El contratado **no** tiene botón para pasarlo a Nómina: su proceso termina aquí (es empleado del cliente).

### HU-R10 · Confirmar el ingreso (¿Se presentó?)
**Como** reclutadora, **quiero** registrar si el contratado se presentó a trabajar, **para** saber si la plaza quedó
realmente cubierta.

- ☐ Desde la fecha de ingreso, el perfil del contratado pregunta «¿Se presentó a su ingreso?» con *Ingreso confirmado*
  / *No se presentó*. Desde el día siguiente también aparece primero en *Mi día* y en la campana (a su reclutadora y a la
  líder).
- ☐ *Ingreso confirmado* → «Ingreso confirmado el …»; queda en la *Actividad* de la vacante.
- ☐ *No se presentó* pide confirmación: pasa a *Descartado* («No se presentó a su ingreso»), la vacante vuelve a *En
  proceso* si faltan plazas, el cliente lo sabe en su resumen diario y al candidato no se le envía correo.
- ☐ No se pregunta en una vacante en pausa o cancelada.
- ☐ *Preparado para la demo:* el contratado de la demo entra hoy, así que la pregunta aparece en su perfil sin esperar
  un día; la fila de *Mi día* se ve a partir del día siguiente.

---

## 3. Candidato

> **Como** candidato, **quiero** completar mis datos y subir mis documentos desde el celular, **para** avanzar en mi
> postulación sin ir a la oficina.

### HU-C1 · Entrar sin contraseña
- ☐ El correo «Tu postulación: …» me lleva a la app: escribo mi correo, me llega un enlace y con él entro, sin
  contraseña.
- ☐ La primera vez leo el **aviso de privacidad** y marco las casillas:
  - ☐ **Obligatoria:** «He leído el aviso de privacidad y acepto el tratamiento de mis datos, incluido el sueldo
    ofrecido, para las finalidades necesarias.» (*Continuar* se activa solo con ella).
  - ☐ **Opcional:** «Autorizo que, cuando me seleccionen, la empresa de la vacante vea mi nombre, el sueldo ofrecido,
    mi entrevista y el avance de mis documentos.»
  - ☐ **Opcional:** «Acepto que conserven mi perfil para ofrecerme otras vacantes (bolsa de talento).»
- ☐ Las opcionales vienen desmarcadas y las cambio cuando quiera en *Mi perfil → Mis autorizaciones*.
- ☐ Un enlace viejo o usado me deja pedir uno nuevo con mi correo.

### HU-C2 · Completar mi perfil
- ☐ *Mi perfil*: capturo CURP, RFC, NSS, celular y domicilio → Guardar. El estado de nacimiento se llena con la CURP;
  «Soy extranjero(a)» si aplica.
- ☐ Una CURP con formato inválido muestra el error en español.
- ☐ Al completar el perfil, mi reclutadora recibe un aviso.
- ☐ No hay ninguna sección de cuenta bancaria ni menciones de nómina o pago.

### HU-C3 · Subir mis documentos
- ☐ *Mis documentos* muestra los que pide la vacante (una lista por cada postulación abierta).
- ☐ Subo la INE (PDF) y el comprobante de domicilio (JPG; en el celular, con la cámara) → *En revisión*.
- ☐ Si el reclutador rechaza uno, veo *Rechazado* con el motivo y puedo subirlo otra vez.

### HU-C4 · Seguir mi postulación
- ☐ Al entrar, la app abre **Mi avance**: la vacante, mi avance (Recibida → Contactado → Entrevista → Seleccionado →
  Contratado) en palabras sencillas y, bajo «Te acompaña», el nombre, celular y correo de mi reclutador.
- ☐ Si tengo una entrevista pendiente, veo su fecha, hora y lugar.
- ☐ Al cambiar de etapa en la App Administración, veo la nueva etapa al actualizar (o al volver a la app).
- ☐ No veo notas internas, otros candidatos ni el sueldo de otros.
- ☐ Se ve bien en un celular: las tres pestañas caben sin cortarse.
- ☐ Al ser contratado veo «¡Felicidades! La empresa te contrató…», mi fecha de ingreso y todos los pasos completos.
- ☐ Si el proceso se cierra, el último paso dice «Concluido» sin explicar el motivo, y me llega «Gracias por tu
  interés: …» (si acepté la bolsa de talento, dice que conservan mi perfil para otras vacantes).

---

## 4. Cliente

> **Como** contacto del cliente (HEB), **quiero** consultar el avance de mis vacantes y responder sobre los
> candidatos, **para** saber cuándo tendré a la gente sin tener que llamar.

### HU-K1 · Entrar al portal
- ☐ El correo de invitación me lleva al portal: escribo mi correo, me llega un enlace y con él entro, sin contraseña.
- ☐ La primera vez acepto el **aviso de privacidad** y el compromiso de confidencialidad sobre los candidatos (casilla
  obligatoria); sin aceptarlo no veo el portal.
- ☐ El enlace del cliente no abre la App Administración.

### HU-K2 · Ver mis vacantes
- ☐ *Mis vacantes* muestra solo las vacantes de HEB marcadas como visibles.
- ☐ Cada tarjeta: estatus, solicitadas vs contratadas, días abierta, *Responsable* (nombre y celular de la reclutadora
  líder), candidatos por etapa y las novedades desde mi última visita («N candidatos sin revisar», «N mensajes nuevos»); una vacante cubierta dice «Cubierta en N días».
- ☐ En la vacante, la tarjeta **«Datos de la vacante»**: puesto, vacantes solicitadas, turno / horario, zona, sueldo,
  prestaciones y escolaridad. **No** veo sexo ni edad, ni el banco de pago ni las observaciones internas.
- ☐ Una vacante sin «Visible en el portal del cliente» no aparece.
- ☐ Recibo un **resumen diario** por correo cuando hay novedades (candidatos presentados, mensajes, contrataciones); lo
  apago en el menú de mi cuenta, *Recibir resumen diario*.

### HU-K3 · Ver candidatos con privacidad
**Como** cliente, **quiero** ver a los candidatos que me presentan, **para** prepararme para recibirlos, respetando su
privacidad hasta que estén aprobados y lo autoricen.

- ☐ Antes de *Apto*: solo iniciales, etapa y fecha de captura (la fuente es interna). Los nuevos desde mi última visita
  dicen «Sin revisar».
- ☐ Desde *Apto*, **si el candidato autorizó compartir sus datos**: nombre completo («Juan Pérez García»), el **resumen
  de la reclutadora**, sueldo ofrecido, la entrevista con la reclutadora («Entrevistado por el reclutador el …» cuando
  ya pasó) y «Documentos validados: N %».
- ☐ Desde *Apto*, **sin esa autorización**: sigo viendo sus iniciales con «Pendiente de autorización del candidato».
- ☐ Ya *Contratado*: fecha de ingreso y sueldo, sin la entrevista pasada ni el % de documentos (sin autorización: sus
  iniciales y la fecha de ingreso).
- ☐ Nunca veo los documentos personales, las notas internas ni exportaciones.

### HU-K6 · Responder sobre un candidato
**Como** cliente, **quiero** decirle al equipo qué me parece cada candidato que me presentan, **para** no tener que
llamar ni escribir correos.

- ☐ En cada candidato que veo por nombre: **Me interesa** (se envía al momento), **Agendar entrevista** (días u
  horarios que prefiero y notas, opcionales) y **No me interesa** (motivo de una lista: «El perfil no se ajusta», «Le
  falta experiencia», «Sueldo fuera de lo previsto», «Vive lejos o no tiene transporte», «Ya cubrimos la plaza» u
  «Otro» con texto).
- ☐ El aviso dice «Respuesta enviada. Le avisamos a Mónica Soto.»; la tarjeta dice «Tu respuesta: …» y puedo cambiarla.
- ☐ La líder, el apoyo y la reclutadora del candidato reciben en la campana «Al cliente le interesa …» / «El cliente
  pide entrevista con …» / «Al cliente no le interesa …», con lo que escribí; el aviso abre el perfil.
- ☐ En *Mi día* de la reclutadora aparece en **«Respuestas del cliente»** (con el motivo) hasta que mueva al candidato
  o programe la entrevista; la tarjeta del Kanban también lo muestra.
- ☐ No puedo responder sobre un candidato que solo veo con iniciales, uno ya contratado o en una vacante cancelada.

### HU-K4 · Comentar con el reclutador
- ☐ En la vacante escribo un comentario (opcionalmente sobre un candidato) → aparece en la conversación.
- ☐ Veo la respuesta del reclutador (HU-R7).

### HU-K5 · Ver la vacante cubierta
- ☐ Tras las dos contrataciones, la vacante aparece *Cubierta* con 2 de 2.
- ☐ Cada contratado muestra su fecha de ingreso; el que no autorizó compartir sus datos, con sus iniciales.

---

## 5. Orden sugerido para la demo (≈ 35 min)

1. **Admin** HU-A1 → A11 → A2 → A3 → A4 → A5 → A6 → A7: configuración en vivo (9 min).
2. **Reclutador** HU-R1 → A8 → R3 → R4 → R5 → R2 «Mi día» (6 min).
3. **Candidato** en el celular: HU-C1 (aviso de privacidad) → C2 → C3 → C4 (4 min).
4. **Documentos y cliente**: HU-R6 → K1 → K2 → K3 antes de *Apto* → R8 a *Apto* → K3 desde *Apto* (con y sin
   autorización) → **K6** respuestas del cliente → K4 → R7 (8 min).
5. **Cierre**: HU-R8 contratar (fecha de ingreso, cerrar la otra postulación) → **R10** ¿Se presentó? → K5 → A10
   (cerrar a los demás y reportes) → **A13** aviso de privacidad → R9 → A12; extras: A9 «Ver como reclutador» y **A14**
   desactivar a un reclutador (8 min).

Si el tiempo aprieta, A12, A9 y A14 se pueden omitir (2–3 min).

## 6. Notas para la demo

- **Notas con título:** los botones *Título / Subtítulo / Sección* funcionan en una nota vacía.
- **El tablero no impone orden:** se puede pasar de *Nuevo* a *Apto* directamente (decisión del dueño); úselo con
  intención en la demo.
- **Autorización del candidato:** el cliente ve el nombre de un candidato *Apto* solo si el candidato lo autorizó en su
  aviso. Para mostrar los dos casos, uno de los candidatos de la demo lo autoriza y otro no.
- **«¿Se presentó?»:** con la fecha de ingreso de hoy la pregunta sale en el perfil en el momento; *Mi día* y la campana
  la piden a partir del día siguiente.
- **Correos:** el resumen diario del cliente sale una vez al día por la mañana; en la demo se menciona, no se espera.
- **Dos vacantes del mismo cliente y puesto** se distinguen para el equipo con « · #2»; el cliente ve solo el puesto.
  Si duplica una vacante en la demo, cambie el puesto o la fecha de solicitud para que el cliente las distinga.
- **Ensayos:** la demo guiada recorre todas estas historias de principio a fin y confirma, entre otras cosas, la
  verificación en dos pasos (HU-A1), el aviso de CURP duplicada (HU-A8), la vacante oculta en el portal (HU-K2), el
  enlace ya usado (HU-C1) y que *Exportar Excel* descarga un `.xlsx` (HU-A10).

> Si algo falla en el ensayo, anótelo con la historia (ej. «HU-R6, el rechazo no llega al candidato») y la hora, para
> revisarlo después.
