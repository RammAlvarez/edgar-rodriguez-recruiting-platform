# Historias de usuario — Demo de Reclutamiento

Historias de la presentación de **Workforce Solutions**: qué hace cada persona en la plataforma y qué debe pasar en cada
paso. **Solo Reclutamiento**: la Nómina no se muestra (son negocios separados). Cada historia trae sus criterios de
aceptación como casillas ☐, para revisarlos antes de la demo.

Este documento sigue a la **demo guiada** (`npm run demo:ui`): los nombres, datos y pasos son los suyos, y las capturas
salen de ella. Bajo cada historia se indica en qué sección de la demo aparece.

| Marca | Significado |
|---|---|
| ☐ | La demo guiada lo muestra. |
| ☐ ◇ | Es parte de la historia, pero la demo guiada **no lo muestra**; revíselo aparte si lo necesita. |

## Índice

| Persona | Historia | Sección de la demo |
|---|---|---|
| Administrador | [HU-A1 · Entrar por primera vez y proteger la cuenta](#hu-a1--entrar-por-primera-vez-y-proteger-la-cuenta) | A |
| Administrador | [HU-A11 · Revisar el Inicio](#hu-a11--revisar-el-inicio) | A |
| Administrador | [HU-A2 · Ajustar catálogos](#hu-a2--ajustar-catálogos) | A |
| Administrador | [HU-A13 · Publicar el aviso de privacidad](#hu-a13--publicar-el-aviso-de-privacidad) | E |
| Administrador | [HU-A3 · Dar de alta un cliente](#hu-a3--dar-de-alta-un-cliente) | A |
| Administrador | [HU-A4 · Invitar al contacto del cliente al portal](#hu-a4--invitar-al-contacto-del-cliente-al-portal) | A |
| Administrador | [HU-A5 · Invitar a un reclutador](#hu-a5--invitar-a-un-reclutador) | A |
| Administrador | [HU-A6 · Crear una vacante](#hu-a6--crear-una-vacante) | A |
| Administrador | [HU-A7 · Asignar la vacante al reclutador](#hu-a7--asignar-la-vacante-al-reclutador) | A |
| Administrador | [HU-A8 · Capturar el primer candidato](#hu-a8--capturar-el-primer-candidato) | B |
| Administrador | [HU-A10 · Cerrar la vacante y medir resultados](#hu-a10--cerrar-la-vacante-y-medir-resultados) | E |
| Administrador | [HU-A12 · Corregir una contratación por error](#hu-a12--corregir-una-contratación-por-error) | E |
| Administrador | [HU-A9 · Cubrir a un reclutador (Ver como reclutador)](#hu-a9--cubrir-a-un-reclutador-ver-como-reclutador) | E |
| Administrador | [HU-A14 · Desactivar a un reclutador y pasar su trabajo](#hu-a14--desactivar-a-un-reclutador-y-pasar-su-trabajo) | E |
| Reclutador | [HU-R1 · Activar mi cuenta](#hu-r1--activar-mi-cuenta) | B |
| Reclutador | [HU-R2 · Empezar el día con «Mi día»](#hu-r2--empezar-el-día-con-mi-día) | B |
| Reclutador | [HU-R3 · Capturar un candidato nuevo](#hu-r3--capturar-un-candidato-nuevo) | B |
| Reclutador | [HU-R9 · Reutilizar a una persona ya capturada](#hu-r9--reutilizar-a-una-persona-ya-capturada) | E |
| Reclutador | [HU-R4 · Mover candidatos en el Kanban](#hu-r4--mover-candidatos-en-el-kanban) | B |
| Reclutador | [HU-R5 · Programar una entrevista y escribir notas](#hu-r5--programar-una-entrevista-y-escribir-notas) | B |
| Reclutador | [HU-R6 · Revisar y validar documentos](#hu-r6--revisar-y-validar-documentos) | D |
| Reclutador | [HU-R7 · Responder al cliente](#hu-r7--responder-al-cliente) | D |
| Reclutador | [HU-R8 · Presentar y contratar](#hu-r8--presentar-y-contratar) | D (presentar) y E (contratar) |
| Reclutador | [HU-R10 · Confirmar el ingreso (¿Se presentó?)](#hu-r10--confirmar-el-ingreso-se-presentó) | E |
| Candidato | [HU-C1 · Entrar sin contraseña](#hu-c1--entrar-sin-contraseña) | C |
| Candidato | [HU-C2 · Completar mi perfil](#hu-c2--completar-mi-perfil) | C |
| Candidato | [HU-C3 · Subir mis documentos](#hu-c3--subir-mis-documentos) | C (el rechazo, en D) |
| Candidato | [HU-C4 · Seguir mi postulación](#hu-c4--seguir-mi-postulación) | C («Seleccionado», en D; «Contratado», en E) |
| Cliente | [HU-K1 · Entrar al portal](#hu-k1--entrar-al-portal) | D |
| Cliente | [HU-K2 · Ver mis vacantes](#hu-k2--ver-mis-vacantes) | D |
| Cliente | [HU-K3 · Ver candidatos con privacidad](#hu-k3--ver-candidatos-con-privacidad) | D (antes y desde Apto) |
| Cliente | [HU-K6 · Responder sobre un candidato](#hu-k6--responder-sobre-un-candidato) | D |
| Cliente | [HU-K4 · Comentar con el reclutador](#hu-k4--comentar-con-el-reclutador) | D |
| Cliente | [HU-K5 · Ver la vacante cubierta](#hu-k5--ver-la-vacante-cubierta) | E |

---

## 0. Preparación del ensayo

- ☐ Levante la demo guiada con `npm run demo:env`, prepare sus secciones con `npm run demo:prepare` y ábrala con
  `npm run demo:ui`. Los pasos están en la [guía del presentador](../demo/GUIA_DEL_PRESENTADOR.md).
- ☐ No necesita correos reales: los de la demo terminan en `@demo.test`, no salen a internet y se ven en la ventana
  «Correo».
- ☐ La demo abre sola una ventana por persona: la principal (Administrador), «reclutadora» (Mónica), «celular» (Juan),
  «cliente» (Gabriela) y «Correo».
- ☐ La demo ya trae los archivos de prueba del candidato: la INE en PDF y el comprobante de domicilio en JPG.
- ☐ Quien presenta es **Administrador Demo**, sin permisos de nómina: su menú no muestra Nómina y su *Inicio* no tiene
  indicadores de nómina.
- ☐ Los recuadros naranjas «Preparado para la demo» son pasos que se hacen por detrás. Dígalo en voz alta.

**Datos de la demo** (todos ficticios):

| Quién o qué | Datos |
|---|---|
| Administrador | **Administrador Demo** · `demo@demo.test` |
| Cliente | **HEB** · sitio *Monterrey Centro* · contacto **Gabriela Villarreal** (`gabriela.villarreal@demo.test`) |
| Vacante | *HEB – Auxiliar de limpieza* · 2 posiciones · $9,800.00 al mes |
| Reclutadora | **Mónica Soto** · `monica.soto@demo.test` |
| Otra reclutadora | **Laura Treviño**, con vacantes de otros clientes |
| Juan Pérez García | Referido. Autoriza compartir sus datos con la empresa; lo contratan |
| Ana López Martínez | De Facebook. **No** autoriza compartir sus datos; la contratan |
| Pedro Sánchez Leal | Autoriza compartir sus datos; al cliente no le interesa |
| Carlos Rangel Pérez | Ya está en el registro, por otra vacante (HU-R9) |

---

## 1. Administrador — primer acceso y configuración

> **Como** dueño de la agencia, **quiero** entrar por primera vez y dejar listo todo lo necesario (clientes,
> reclutadores, vacantes y candidatos), **para que** mi equipo empiece a trabajar el mismo día.

### HU-A1 · Entrar por primera vez y proteger la cuenta
*En la demo: sección A.*

**Como** Administrador, **quiero** entrar con mi correo y contraseña y activar la verificación en dos pasos, **para**
proteger los datos personales de los candidatos.

- ☐ Una contraseña equivocada muestra un mensaje de error en español.
- ☐ Con la contraseña correcta veo el menú lateral: Reclutamiento y Administración, sin Nómina (mi usuario no la tiene).
- ☐ *Mi perfil → Verificación en dos pasos → Generar código QR*: lo escaneo, escribo el código de 6 dígitos y recibo
  códigos de recuperación.
- ☐ Al cerrar sesión y volver a entrar, me pide el código.
- ☐ La pantalla de entrada y la pestaña del navegador dicen «Workforce Solutions»; nunca «Prenómina».
- ☐ ◇ Si pierdo el celular, otro Administrador usa *Usuarios → Restablecer verificación en dos pasos*; también puedo
  entrar con un código de recuperación.
- ☐ ◇ *Mi perfil → Cambiar contraseña* me envía un correo con el enlace para definir una nueva.

![Una contraseña equivocada muestra el error en español](demo-historias/HU-A1-contrasena-equivocada-recorte.jpg)

![Verificación en dos pasos: el código QR para la app de autenticación](demo-historias/HU-A1-codigo-qr-recorte.jpg)

### HU-A11 · Revisar el Inicio
*En la demo: sección A.*

**Como** dueño, **quiero** ver de un vistazo cómo va el reclutamiento, **para** saber dónde actuar hoy.

- ☐ *Inicio* muestra *Vacantes abiertas* («Abiertas y en proceso»), *Candidatos en proceso* («de N capturados») y
  *Contratados del mes*.
- ☐ Cada tarjeta y cada fila de *Vacantes por cubrir* / *Documentos por vencer* es un enlace a su lista o a su detalle.
  En la demo, una fila de *Vacantes por cubrir* abre la vacante.
- ☐ Un usuario sin nómina no ve indicadores de nómina.

![Inicio: vacantes abiertas, candidatos en proceso y contratados del mes](demo-historias/HU-A11-inicio.jpg)

### HU-A2 · Ajustar catálogos
*En la demo: sección A.*

**Como** Administrador, **quiero** revisar y completar los catálogos, **para que** las vacantes usen mis propios
términos.

- ☐ *Administración → Catálogos*: agrego una prestación («Bono de asistencia») y aparece en la lista.
- ☐ Agregarla otra vez muestra «Ya existe una prestación con ese nombre.»
- ☐ Reviso Tipos de documento (columna «Se pide a»: Ambos, Candidatos o Empleados) y la plantilla «Candidato —
  estándar» (INE, CURP, comprobante de domicilio, …).
- ☐ Los **motivos** también son catálogos: *Motivos de No apto*, *de Descartado*, *de rechazo de documento* y *de «No
  me interesa» (cliente)*, cada lista con «Otro». Los que usa la plataforma («Contratado en otra vacante», «Vacante
  cubierta», «No se presentó a su ingreso») no se renombran ni se apagan.
- ☐ ◇ **Fuentes de reclutamiento** es un catálogo: Facebook, LinkedIn, WhatsApp, Referido, Bolsa de trabajo, Indeed / OCC,
  Volanteo, Feria de empleo, Llegó a la oficina y «Otro» (pide «¿Cuál?»). Puedo agregar o apagar fuentes; *Referido* y
  *Otro* son de la plataforma.
- ☐ ◇ Un Administrador sin permisos de nómina no ve catálogos de nómina: ni *Días festivos*, ni la plantilla de
  empleados, ni la cuenta bancaria como tipo de documento, ni las columnas SPEI de *Bancos*. Los bancos sí aparecen
  porque la vacante los usa en *Banco de pago*.
- ☐ ◇ La plantilla marcada de entrada dice «Predeterminada».

![«Ya existe una prestación con ese nombre.»](demo-historias/HU-A2-prestacion-duplicada.jpg)

![La plantilla «Candidato — estándar» y sus documentos](demo-historias/HU-A2-plantilla.jpg)

### HU-A13 · Publicar el aviso de privacidad
*En la demo: sección E.*

**Como** Administrador, **quiero** publicar el aviso de privacidad que revisó el abogado, **para** cumplir la ley de
datos personales y que cada candidato y cliente lo acepte.

- ☐ *Catálogos → Avisos de privacidad*: elijo *Candidatos* o *Clientes*; veo la *Versión vigente*, quién y cuándo la
  publicó, y la etiqueta «Faltan datos por completar» mientras el texto tenga datos entre corchetes (razón social,
  domicilio, correo de privacidad…).
- ☐ Pego el texto revisado; *Vista previa* lo muestra como lo leerá el candidato o el cliente.
- ☐ *Publicar nueva versión* pregunta «¿Publicar la versión 2?» y avisa «Todos los clientes tendrán que aceptarlo de
  nuevo al entrar.» → «Versión 2 publicada». Una versión publicada no se edita: un cambio es otra versión.
- ☐ ◇ El *Historial* guarda todas las versiones, con fecha y autor.
- ☐ En su siguiente visita, el cliente (o el candidato) ve «Cambiamos el aviso; léelo y acéptalo de nuevo para
  continuar.» y no entra al portal hasta aceptarlo. Las autorizaciones opcionales del candidato que ya había dado
  aparecen marcadas.
- ☐ ◇ El aviso es público: cualquiera lo lee en *Aviso de privacidad* del portal, y viaja (en su versión simplificada) en
  los correos de invitación del candidato y del cliente.

![Vista previa del aviso con los datos de la empresa](demo-historias/HU-A13-vista-previa.jpg)

![«¿Publicar la versión 2?»: todos los clientes la aceptan de nuevo](demo-historias/HU-A13-publicar.jpg)

![Gabriela ve «Cambiamos el aviso» al volver a su portal](demo-historias/HU-A13-cambio-de-aviso-recorte.jpg)

### HU-A3 · Dar de alta un cliente
*En la demo: sección A.*

**Como** Administrador, **quiero** registrar a un cliente con sus sitios y contactos, **para** abrirle vacantes.

- ☐ *Reclutamiento → Clientes → Nuevo cliente*: nombre corto, razón social, RFC, contacto principal y celular →
  «Cliente creado». No me pregunta si es de reclutamiento o nómina.
- ☐ Pestaña *Sitios → Nuevo sitio* con zona y código postal → «Sitio guardado».
- ☐ El contacto principal se crea junto con el cliente: la pestaña *Contactos* ya lo muestra. «Nuevo contacto» es
  solo para un segundo contacto.
- ☐ Los sitios son las sucursales del cliente: se ofrecen como *Lugar* al programar una entrevista (HU-R5).
- ☐ ◇ Al desactivar un cliente (*Editar cliente → Activo*), el diálogo dice qué vacantes tiene abiertas y qué usuarios en
  el portal, y ofrece pausar esas vacantes y desactivar a sus usuarios (las dos opciones, apagadas de entrada).

![Nuevo cliente: HEB y su contacto principal](demo-historias/HU-A3-nuevo-cliente.jpg)

![El contacto principal ya aparece en Contactos](demo-historias/HU-A3-contactos.jpg)

### HU-A4 · Invitar al contacto del cliente al portal
*En la demo: sección A.*

**Como** Administrador, **quiero** dar acceso al portal a un contacto del cliente, **para que** vea el avance de sus
vacantes sin llamarme.

- ☐ En el contacto, **Invitar al portal** → queda «Con acceso al portal».
- ☐ El contacto aparece como usuario **Cliente** en *Administración → Usuarios*, ligado a HEB.
- ☐ A Gabriela le llega el correo «Tu acceso al Portal de clientes». Dice «te dio acceso al
  Portal de clientes», termina con el aviso de privacidad simplificado y no menciona nómina.
- ☐ ◇ Para quitarle el acceso, *Administración → Usuarios →* el contacto *→ Desactivar usuario*.

![Gabriela queda «Con acceso al portal»](demo-historias/HU-A4-con-acceso.jpg)

![El correo «Tu acceso al Portal de clientes»](demo-historias/HU-A4-correo-recorte.jpg)

### HU-A5 · Invitar a un reclutador
*En la demo: sección A.*

**Como** Administrador, **quiero** invitar a una reclutadora, **para** asignarle vacantes.

- ☐ *Reclutamiento → Reclutadores → Invitar reclutador* (el rol ya es Reclutador): nombre, correo y
  **celular** de Mónica → «Invitación enviada a monica.soto@demo.test».
- ☐ ◇ También se puede desde *Usuarios → Invitar usuario*.
- ☐ ◇ Al invitar un Administrador, *Permisos* muestra solo los permisos que yo tengo.
- ☐ La persona aparece en *Reclutamiento → Reclutadores*.
- ☐ El correo «Tu acceso a Workforce Solutions» lleva a la página «Define tu contraseña», en español (ver HU-R1).
- ☐ *Usuarios*: la columna *Verificación en dos pasos* dice *Activa* (Administrador Demo) o *No activada* (Mónica); el
  estatus de quien no ha entrado dice «Invitación pendiente».

![Invitar reclutador: el rol ya viene fijo](demo-historias/HU-A5-invitar.jpg)

![Usuarios: la columna «Verificación en dos pasos»](demo-historias/HU-A5-usuarios.jpg)

### HU-A6 · Crear una vacante
*En la demo: sección A.*

**Como** Administrador, **quiero** capturar la vacante tal como la pide el cliente, **para** empezar a buscar candidatos.

- ☐ *Reclutamiento → Vacantes → Nueva vacante*: cliente HEB, puesto, zona, 2 vacantes solicitadas, sueldo,
  prestaciones (incluida «Bono de asistencia»; las «Predeterminadas» vienen marcadas), horario, banco de pago (el banco
  en que el cliente paga la nómina: hay candidatos que no aceptan si tienen adeudo con él), documentos requeridos, sexo
  y edad.
- ☐ «Visible en el portal del cliente» queda marcado (viene así de entrada) → «Vacante creada», estatus *Abierta*.
- ☐ El encabezado de la vacante dice **«Visible para el cliente · N usuarios»** (u «Oculta al cliente»); las tablas
  muestran «Visible» / «Oculta» junto al puesto.
- ☐ Se muestra como «HEB – Auxiliar de limpieza» (nunca un código) y también aparece en la pestaña *Vacantes* del
  cliente.
- ☐ ◇ La segunda vacante del mismo cliente y puesto se distingue con « · #2» (solo para el equipo).
- ☐ ◇ Alternativa: desde el cliente, *Vacantes → Nueva vacante* abre el mismo formulario con el cliente ya fijo.
- ☐ ◇ *Más → Duplicar vacante* abre «Nueva vacante (copia)» con todo lleno y **oculta** al cliente; nada se guarda hasta
  *Guardar*. *Más → Pausar* / *Cancelar* la detienen con un motivo que el cliente ve («En pausa · Motivo: …»). El
  diálogo dice qué pasa con los candidatos en proceso y las entrevistas pendientes: en pausa el candidato lee «La
  vacante está en pausa por ahora…», sin correo; al cancelar se cancelan sus entrevistas y cada candidato en proceso
  recibe un correo breve. *Reabrir* pide confirmación. La líder y el apoyo reciben un aviso en la campana. Una vacante
  *Cubierta* no se pausa ni se cancela.

![Nueva vacante, «Visible en el portal del cliente»](demo-historias/HU-A6-nueva-vacante.jpg)

![La vacante creada: Abierta y visible para el cliente](demo-historias/HU-A6-vacante-creada.jpg)

### HU-A7 · Asignar la vacante al reclutador
*En la demo: sección A.*

**Como** Administrador, **quiero** asignar la vacante a una reclutadora como líder, **para que** sea responsable de
cubrirla.

- ☐ *Reclutadores → Mónica → Asignar vacante*: elijo **Líder** y la vacante → «1 vacante asignada».
- ☐ La vacante aparece en *Vacantes asignadas*; el menú **⋮** de la fila tiene *Quitar de la vacante* (y *Hacer líder*
  cuando es apoyo).
- ☐ La reclutadora recibe en la campana «Te asignaron … como líder» (se ve en HU-R2).
- ☐ ◇ Si la vacante ya tenía líder, el diálogo avisa a quién reemplaza.
- ☐ La actividad de la vacante registra la asignación.

![Asignar la vacante a Mónica como Líder](demo-historias/HU-A7-asignar.jpg)

![Vacantes asignadas, con el menú ⋮ de la fila](demo-historias/HU-A7-asignadas.jpg)

### HU-A8 · Capturar el primer candidato
*En la demo: sección B.*

**Como** Administrador, **quiero** capturar candidatos yo mismo cuando haga falta, **para** no frenar el proceso.

- ☐ *Vacante → Pipeline → Nuevo candidato → Crear nueva persona*: Juan Pérez García, con su
  CURP, celular y correo; fuente *Referido* (del catálogo *Fuentes de reclutamiento*) y sueldo ofrecido.
- ☐ La tarjeta aparece en **Nuevo** y la vacante pasa a *En proceso*. El aviso dice a qué correo se le escribió.
- ☐ Llega al candidato el correo «Tu postulación: …», con el aviso de privacidad simplificado.
- ☐ Si capturo otra persona con la misma CURP, aparece «Ya existe una persona con esa CURP: PÉREZ GARCÍA JUAN»; cancelo,
  porque es la misma persona.
- ☐ ◇ Con el mismo RFC también bloquea; con el mismo celular o correo, solo avisa («Usar esa persona»).
- ☐ La tarjeta y el encabezado del candidato dicen «Juan Pérez García»; las tablas y el Excel conservan
  «PÉREZ GARCÍA JUAN».

![La tarjeta de Juan en Nuevo; la vacante pasa a En proceso](demo-historias/HU-A8-tarjeta-nuevo.jpg)

![La misma CURP: «Ya existe una persona con esa CURP»](demo-historias/HU-A8-curp-duplicada.jpg)

### HU-A10 · Cerrar la vacante y medir resultados
*En la demo: sección E.*

**Como** dueño, **quiero** cerrar la vacante cubierta y ver los reportes de reclutamiento, **para** medir a mis
reclutadores y clientes.

- ☐ Al contratar las 2 posiciones, la vacante queda *Cubierta*; *Datos de la vacante* muestra la *Fecha cubierta* y los
  días abierta (menos de un día se muestra «Menos de 1 día»).
- ☐ Pedro sigue en proceso: *Más → Cerrar a los demás (1)* lo pasa a *Descartado* con el motivo «Vacante
  cubierta» y le envía un correo breve **sin el motivo** → «Se cerró 1
  postulación. Se envió 1 correo de cierre.»
- ☐ *Reclutamiento → Reportes → Rendimiento por reclutador*: Mónica con **Capturados**, **Presentados (Apto)**,
  **Contratados** y **Conversión** (contratados entre presentados: un capturado que nunca llegó a *Apto* no la baja).
- ☐ ◇ *Embudo por etapa* y *Fuentes de reclutamiento* muestran el mismo proceso por etapa y por fuente.
- ☐ *Resumen de reclutamiento* cuenta vacantes y candidatos y compara con el periodo anterior; *Exportar Excel*
  descarga el archivo.
- ☐ Un usuario sin el permiso *Reportes de reclutamiento* (Carla Reyes, preparada para la demo) no ve la sección.

![«¿Cerrar a los demás candidatos?»](demo-historias/HU-A10-cerrar-a-los-demas.jpg)

![Pedro recibe «Gracias por tu interés», sin el motivo](demo-historias/HU-A10-correo-de-cierre-recorte.jpg)

![Rendimiento por reclutador](demo-historias/HU-A10-rendimiento.jpg)

### HU-A12 · Corregir una contratación por error
*En la demo: sección E.*

**Como** Administrador, **quiero** deshacer una contratación capturada por error, **para** que la vacante refleje la
realidad.

- ☐ ◇ Un Reclutador no puede sacar a un candidato de *Contratado* (su menú no lo ofrece).
- ☐ Como Administrador, saco a Ana de *Contratado* (*Mover a Apto*): pide un motivo y avisa que la vacante puede volver
  a quedar en proceso.
- ☐ El motivo queda en el *Historial*, y la vacante deja de estar *Cubierta*.
- ☐ La recontrato con la fecha correcta → «2 de 2 cubiertas»: la vacante vuelve a quedar *Cubierta*.
- ☐ ◇ El motivo también queda en la *Actividad* de la vacante.
- ☐ ◇ *Vacantes solicitadas* no puede bajar de los contratados que ya tiene la vacante.

![Deshacer la contratación de Ana pide un motivo](demo-historias/HU-A12-deshacer.jpg)

![El motivo queda en el Historial](demo-historias/HU-A12-historial.jpg)

### HU-A9 · Cubrir a un reclutador (Ver como reclutador)
*En la demo: sección E.*

**Como** Administrador, **quiero** ver y operar el espacio de un reclutador cuando falta, **para** que sus candidatos
no se queden detenidos.

- ☐ *Reclutadores → Mónica → Ver como reclutador*: entro a **su «Mi día»** y aparece el aviso «Viendo como Mónica Soto ·
  estás cubriendo su trabajo; lo que hagas queda registrado a tu nombre · Salir».
- ☐ Recargar la página sigue en el modo cubrir (el aviso no desaparece).
- ☐ Solo veo sus vacantes y candidatos. *Mis vacantes* y *Mis candidatos* abren en «Activas»: con «Todos» / «Todas»
  aparecen también las cubiertas y los contratados.
- ☐ ◇ Su campana se ve como «Avisos de Mónica Soto · Solo lectura»: lo que ella no ha leído sigue nuevo para ella.
- ☐ Una nota escrita en este modo dice «(cubriendo a Mónica Soto)».
- ☐ **Salir** me regresa a mi vista completa.

![«Viendo como Mónica Soto»: el aviso sigue al recargar](demo-historias/HU-A9-viendo-como.jpg)

![La nota dice «(cubriendo a Mónica Soto)»](demo-historias/HU-A9-nota.jpg)

### HU-A14 · Desactivar a un reclutador y pasar su trabajo
*En la demo: sección E.*

**Como** Administrador, **quiero** que el trabajo de una reclutadora que se va pase a otra, **para** que ninguna vacante
ni candidato se quede sin responsable.

- ☐ *Reclutadores → Laura →* apago *Activo*: si tiene trabajo en curso, el diálogo
  «¿Desactivar a Laura Treviño?» lo resume («Lidera 2 vacantes y tiene N candidatos en proceso.») y pide el
  **reclutador que recibe su trabajo**: elijo a Mónica.
- ☐ *Desactivar y reasignar* → «Laura Treviño: inactivo; su trabajo se reasignó». La nueva queda como líder de sus
  vacantes y reclutadora de sus candidatos en proceso, y recibe un aviso; las entrevistas pendientes cambian de
  entrevistador.
- ☐ En la ficha de Mónica, sus vacantes asignadas ya incluyen las de Laura.
- ☐ ◇ Los candidatos cerrados y las vacantes cubiertas o canceladas siguen a nombre de Laura, como historial.
- ☐ ◇ Sin otro reclutador activo, el diálogo lo dice y no la desactiva. Sin trabajo en curso, se desactiva como cualquier
  usuario.

![Desactivar a Laura: Mónica recibe su trabajo](demo-historias/HU-A14-desactivar.jpg)

![Las vacantes de Laura ya están con Mónica](demo-historias/HU-A14-vacantes-de-monica.jpg)

---

## 2. Reclutador — el día a día

> **Como** reclutadora, **quiero** ver solo mis vacantes y mover a mis candidatos por las etapas, **para** cubrir las
> posiciones lo antes posible.

### HU-R1 · Activar mi cuenta
*En la demo: sección B.*

- ☐ El correo de invitación abre «Define tu contraseña» (en español, con mi correo): escribo y confirmo la contraseña
  y entro directo a **«Mi día»**.
- ☐ ◇ Un enlace usado o vencido dice que pida que me reenvíen la invitación.
- ☐ ◇ En *Mi perfil* reviso mi celular: es el que ven mis clientes y candidatos.
- ☐ Mi menú muestra solo *Mi día*, *Mis vacantes* y *Mis candidatos*: **no** veo Clientes, Reportes, Usuarios ni
  Nómina.

![«Define tu contraseña», con el correo de Mónica](demo-historias/HU-R1-define-contrasena-recorte.jpg)

### HU-R2 · Empezar el día con «Mi día»
*En la demo: sección B.*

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

![«Mi día»: mañana entrevistan a Juan](demo-historias/HU-R2-mi-dia.jpg)

![La campana: «Te asignaron … como líder»](demo-historias/HU-R2-campana.jpg)

### HU-R3 · Capturar un candidato nuevo
*En la demo: sección B.*

- ☐ Desde la vacante, *Nuevo candidato*: busco a Ana López; como no existe, la lista ofrece **«No encontramos a nadie con
  «…». Crear nueva persona»** y la captura abre con el nombre ya escrito. Agrego celular, correo, fuente
  *Facebook* y sueldo ofrecido.
- ☐ ◇ **«Guardar y capturar otro»** deja el panel abierto con la misma vacante, fuente y sueldo. Si falta un dato, el
  cursor va a ese campo; *Cancelar* con datos escritos pregunta antes de descartarlos.
- ☐ El cliente, puesto y reclutador se heredan de la vacante (no los edito).
- ☐ El candidato recibe el correo con su enlace; el aviso dice a qué correo.

![«No encontramos a nadie…»: crear la persona con el nombre ya escrito](demo-historias/HU-R3-crear-persona.jpg)

![Fuente y sueldo; la vacante no se edita](demo-historias/HU-R3-datos.jpg)

### HU-R9 · Reutilizar a una persona ya capturada
*En la demo: sección E.*

**Como** Administrador (o reclutadora), **quiero** postular a otra vacante a alguien que ya está en el registro, **para** no capturar sus
datos ni pedirle sus documentos otra vez.

- ☐ En *HEB – Cajero*, *Nuevo candidato → Buscar persona ya capturada*: escribo «Rangel» (al menos 3 caracteres de
  nombre, CURP o celular) y elijo a Carlos Rangel.
- ☐ Avisa «Ya está en proceso en DISTRIBUIDORA NORTE…» (no bloquea).
- ☐ La nueva postulación comparte sus datos y documentos ya entregados.
- ☐ El perfil muestra la tarjeta **«Otras postulaciones»** (en la demo, el de Ana en HU-R8: vacante, etapa y reclutador; de una vacante que no es mía
  solo veo la etapa y la reclutadora, nunca sus notas).
- ☐ ◇ El candidato ve las dos postulaciones en *Mi postulación*.

![Carlos Rangel ya está en proceso en otra vacante](demo-historias/HU-R9-ya-en-proceso.jpg)

### HU-R4 · Mover candidatos en el Kanban
*En la demo: sección B.*

**Como** reclutadora, **quiero** arrastrar las tarjetas entre etapas, **para** reflejar el avance real.

- ☐ Arrastro a Juan de **Nuevo → Contactado**. El tablero cabe en una pantalla de 1280 px: Nuevo, Contactado, Entrevista,
  Apto, Contratado y una columna angosta **«Cerrados»** (No apto y Descartado, con *Ver (n)* / *Ocultar*).
- ☐ Mover a **No apto** o **Descartado** pide un **motivo de la lista** (del catálogo; «Otro» pide escribirlo). El
  diálogo avisa que al candidato le llega un correo de cierre, sin el motivo. En la demo lo cancelo: Ana sigue en proceso.
- ☐ Cada tarjeta tiene **«Mover a…»**: el mismo cambio sin arrastrar (también con el teclado). Así paso a Ana a
  *Contactado*. Muestra «en esta etapa
  N d» y, si aplica, «Pendiente de autorización» y la respuesta del cliente.
- ☐ ◇ Cambiar una decisión (salir de Apto, No apto o Descartado) pide el motivo.
- ☐ La pestaña *Historial* del candidato muestra cada cambio de etapa con fecha y autor, y los correos que se le
  enviaron.

![Juan, arrastrado de Nuevo a Contactado](demo-historias/HU-R4-kanban.jpg)

![Soltar en No apto pide un motivo](demo-historias/HU-R4-motivo.jpg)

### HU-R5 · Programar una entrevista y escribir notas
*En la demo: sección B.*

- ☐ Al soltar una tarjeta en **Entrevista** (o *Mover a Entrevista*) se abre **«Programar entrevista»** con la
  entrevistadora (yo) y el *Lugar* (el sitio del cliente, si tiene uno) ya puestos. Si la cierro sin guardar, avisa
  «… quedó en Entrevista sin entrevista programada.» con *Programar*. También se programa desde el perfil → *Entrevistas*.
- ☐ El título dice con quién es («Programar entrevista de Juan Pérez García»). **Fecha** y **Hora** van separadas (la
  hora de una lista cada 30 minutos). Las **Notas internas** solo las ve el equipo y aparecen en la fila de la entrevista.
- ☐ *Entrevistador*: el equipo de reclutamiento o **«Con el cliente»**, con el *Contacto del cliente* que entrevista
  (en la demo, Gabriela, la gerente de HEB). *Lugar* ofrece los sitios del cliente con su dirección, o texto libre («Videollamada»).
- ☐ El candidato recibe el correo «Tu entrevista: …» con fecha, hora y lugar, y la ve en *Mi postulación*.
- ☐ ◇ Si cambio la fecha, la hora o el lugar, le llega «Cambió tu entrevista: …»; si la marco *Cancelada*, «Se canceló tu
  entrevista: …». El día anterior le llega un recordatorio.
- ☐ ◇ Si la misma persona ya tiene otra entrevista a menos de una hora, se guarda igual y aparece «Ojo: … ya tiene una
  entrevista el …».
- ☐ ◇ Pasada la hora, la fila de la entrevista (perfil y *Mi día*) trae **«Asistió»** / **«No se presentó»**: se guarda al
  momento y propone el siguiente paso (ej. pasar a Apto). Si alguien ya marcó el resultado, lo dice en vez de cambiarlo.
- ☐ En **Notas internas** escribo una nota con subtítulo, lista y negritas (también hay título y enlace).
- ☐ La nota aparece arriba, con mi nombre y fecha. Es interna: ni el cliente ni el candidato la ven.

![Programar entrevista «Con el cliente»: entrevista Gabriela](demo-historias/HU-R5-programar.jpg)

![La nota interna, con autora y fecha](demo-historias/HU-R5-nota.jpg)

### HU-R6 · Revisar y validar documentos
*En la demo: sección D.*

**Como** reclutadora, **quiero** revisar los documentos que sube el candidato, **para** completar su expediente.

- ☐ La campana avisa «… subió Identificación oficial»; el aviso abre el perfil en la pestaña *Documentos*. *Mi día* los
  lista en *Documentos por revisar*.
- ☐ Pestaña *Documentos*: veo «N entregados · N validados» y el % (solo validados); el documento está *Entregado*.
- ☐ **Validar** la INE muestra el documento junto a «Vigente hasta»; la credencial solo trae el año, así que lo escribo en
  **«¿Solo trae el año?»** (2031 → 31/12/2031) → *Validado*, con «Validado por Mónica Soto · fecha».
  **Rechazar** pide un **motivo de la lista** («Ilegible», «Incompleto», «Vencido»…; «Otro» con texto) y un
  **«Comentario para la persona»** opcional («Ilegible: la foto salió borrosa») → el aviso dice
  «Se envió correo al candidato»; el candidato recibe «Revisa tu documento: …», ve el motivo y puede volver a subirlo.
- ☐ En su celular, Juan ve *Rechazado* con el motivo y el comentario, y sube el comprobante otra vez → *En revisión*.
- ☐ ◇ *Correo al candidato → Recordar documentos pendientes* le envía la lista de lo que falta.
- ☐ El perfil muestra los datos que capturó el candidato (CURP, RFC, NSS, domicilio, fecha de nacimiento), sin
  cortar el correo ni la CURP. Celular y correo son enlaces (llamar, WhatsApp, correo).

![Validar la INE viendo el documento: 2031 → 31/12/2031](demo-historias/HU-R6-validar.jpg)

![Rechazar con un motivo de la lista y un comentario](demo-historias/HU-R6-rechazar.jpg)

### HU-R7 · Responder al cliente
*En la demo: sección D.*

- ☐ La campana avisa «El cliente comentó en …» (a la líder y al apoyo de la vacante); el aviso abre la vacante en
  *Comentarios del cliente*. *Mi día* lo lista en *Comentarios del cliente sin responder*.
- ☐ En la **vacante**, pestaña *Comentarios del cliente* (no en el perfil del candidato): veo lo que escribió el cliente
  y le respondo con «Respuesta visible para el cliente» (la otra opción es una nota interna).
- ☐ Mi respuesta aparece en el portal del cliente.

![El comentario de Gabriela, en la vacante](demo-historias/HU-R7-comentario.jpg)

![La respuesta visible para el cliente](demo-historias/HU-R7-respuesta.jpg)

### HU-R8 · Presentar y contratar
*En la demo: sección D (presentar) y E (contratar).*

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
  Contratado en otra vacante)»** (desmarcado). En la demo, Ana también está en proceso con Laura y marco la casilla; su
  reclutadora recibe un aviso en cualquier caso.
- ☐ El candidato recibe el correo «¡Felicidades! La empresa te contrató» con su fecha de ingreso.
- ☐ Con la segunda contratada (Ana), la vacante queda *Cubierta*.
- ☐ El contratado **no** tiene botón para pasarlo a Nómina: su proceso termina aquí (es empleado del cliente).

![El «Resumen para el cliente» de Juan](demo-historias/HU-R8-resumen.jpg)

![Contratar a Juan: documentos que faltan y fecha de ingreso](demo-historias/HU-R8-contratar.jpg)

![Contratar a Ana y cerrar su otra postulación](demo-historias/HU-R8-otra-postulacion.jpg)

### HU-R10 · Confirmar el ingreso (¿Se presentó?)
*En la demo: sección E.*

**Como** reclutadora, **quiero** registrar si el contratado se presentó a trabajar, **para** saber si la plaza quedó
realmente cubierta.

- ☐ Desde la fecha de ingreso, el perfil del contratado pregunta «¿Se presentó a su ingreso?» con *Ingreso confirmado*
  / *No se presentó*. Desde el día siguiente también aparece primero en *Mi día* y en la campana (a su reclutadora y a la
  líder).
- ☐ *Ingreso confirmado* → «Ingreso confirmado el …»; queda en la *Actividad* de la vacante.
- ☐ ◇ *No se presentó* pide confirmación: pasa a *Descartado* («No se presentó a su ingreso»), la vacante vuelve a *En
  proceso* si faltan plazas, el cliente lo sabe en su resumen diario y al candidato no se le envía correo.
- ☐ ◇ No se pregunta en una vacante en pausa o cancelada.
- ☐ *Preparado para la demo:* el contratado de la demo entra hoy, así que la pregunta aparece en su perfil sin esperar
  un día; la fila de *Mi día* se ve a partir del día siguiente.

![«¿Se presentó a su ingreso?» en el perfil de Juan](demo-historias/HU-R10-se-presento.jpg)

---

## 3. Candidato

> **Como** candidato, **quiero** completar mis datos y subir mis documentos desde el celular, **para** avanzar en mi
> postulación sin ir a la oficina.

### HU-C1 · Entrar sin contraseña
*En la demo: sección C.*

- ☐ El correo «Tu postulación: …» me lleva a la app: escribo mi correo, me llega un enlace y con él entro, sin
  contraseña.
- ☐ La primera vez leo el **aviso de privacidad** y marco las casillas:
  - ☐ **Obligatoria:** «He leído el aviso de privacidad y acepto el tratamiento de mis datos, incluido el sueldo
    ofrecido, para las finalidades necesarias.» (*Continuar* se activa solo con ella).
  - ☐ **Opcional:** «Autorizo que, cuando me seleccionen, la empresa de la vacante vea mi nombre, el sueldo ofrecido,
    mi entrevista y el avance de mis documentos.»
  - ☐ **Opcional:** «Acepto que conserven mi perfil para ofrecerme otras vacantes (bolsa de talento).»
- ☐ Las opcionales vienen desmarcadas: Juan marca la primera y deja sin marcar la bolsa de talento. Se cambian cuando
  quiera en *Mi perfil → Mis autorizaciones*.
- ☐ Un enlace viejo o usado me deja pedir uno nuevo con mi correo.

![Entra con su correo, sin contraseña](demo-historias/HU-C1-entrar-celular.jpg) ![El aviso y sus autorizaciones](demo-historias/HU-C1-aviso-celular.jpg)

### HU-C2 · Completar mi perfil
*En la demo: sección C.*

- ☐ *Mi perfil*: capturo CURP, RFC, NSS, celular y domicilio → Guardar. El estado de nacimiento se llena con la CURP;
  «Soy extranjero(a)» si aplica.
- ☐ Una CURP con formato inválido muestra el error en español.
- ☐ ◇ Al completar el perfil, mi reclutadora recibe un aviso.
- ☐ No hay ninguna sección de cuenta bancaria ni menciones de nómina o pago.

![Una CURP inválida muestra el error](demo-historias/HU-C2-curp-celular.jpg) ![Celular y domicilio](demo-historias/HU-C2-domicilio-celular.jpg)

### HU-C3 · Subir mis documentos
*En la demo: sección C (el rechazo, en D).*

- ☐ *Mis documentos* muestra los que pide la vacante (una lista por cada postulación abierta).
- ☐ Subo la INE (PDF) y el comprobante de domicilio (JPG; en el celular, con la cámara) → *En revisión*.
- ☐ Si el reclutador rechaza uno, veo *Rechazado* con el motivo y puedo subirlo otra vez.

![Los documentos que pide la vacante](demo-historias/HU-C3-documentos-celular.jpg) ![La INE, En revisión](demo-historias/HU-C3-en-revision-celular.jpg)

### HU-C4 · Seguir mi postulación
*En la demo: sección C («Seleccionado», en D; «Contratado», en E).*

- ☐ Al entrar, la app abre **Mi avance**: la vacante, mi avance (Recibida → Contactado → Entrevista → Seleccionado →
  Contratado) en palabras sencillas y, bajo «Te acompaña», el nombre, celular y correo de mi reclutador.
- ☐ Si tengo una entrevista pendiente, veo su fecha, hora y lugar.
- ☐ Al cambiar de etapa en la App Administración, veo la nueva etapa al actualizar (o al volver a la app).
- ☐ No veo notas internas, otros candidatos ni el sueldo de otros.
- ☐ Se ve bien en un celular: las tres pestañas caben sin cortarse.
- ☐ Al ser contratado veo «¡Felicidades! La empresa te contrató…», mi fecha de ingreso y todos los pasos completos.
- ☐ ◇ Si el proceso se cierra, el último paso dice «Concluido» sin explicar el motivo, y me llega «Gracias por tu
  interés: …» (si acepté la bolsa de talento, dice que conservan mi perfil para otras vacantes).

![En entrevista](demo-historias/HU-C4-entrevista-celular.jpg) ![Seleccionado (Apto)](demo-historias/HU-C4-seleccionado-celular.jpg) ![«¡Felicidades!»](demo-historias/HU-C4-contratado-celular.jpg)

---

## 4. Cliente

> **Como** contacto del cliente (HEB), **quiero** consultar el avance de mis vacantes y responder sobre los
> candidatos, **para** saber cuándo tendré a la gente sin tener que llamar.

### HU-K1 · Entrar al portal
*En la demo: sección D.*

- ☐ El correo de invitación me lleva al portal: escribo mi correo, me llega un enlace y con él entro, sin contraseña.
- ☐ La primera vez acepto el **aviso de privacidad** y el compromiso de confidencialidad sobre los candidatos (casilla
  obligatoria); sin aceptarlo no veo el portal.
- ☐ El enlace del cliente no abre la App Administración.

![El Portal de clientes: entra con su correo](demo-historias/HU-K1-entrar-recorte.jpg)

![El aviso de privacidad y la confidencialidad](demo-historias/HU-K1-aviso-recorte.jpg)

### HU-K2 · Ver mis vacantes
*En la demo: sección D.*

- ☐ *Mis vacantes* muestra solo las vacantes de HEB marcadas como visibles.
- ☐ Cada tarjeta: estatus, solicitadas vs contratadas, días abierta, *Responsable* (nombre y celular de la reclutadora
  líder), candidatos por etapa y las novedades desde mi última visita («N candidatos sin revisar», «N mensajes nuevos»); una vacante cubierta dice «Cubierta en N días».
- ☐ En la vacante, la tarjeta **«Datos de la vacante»**: puesto, vacantes solicitadas, turno / horario, zona, sueldo,
  prestaciones y escolaridad. **No** veo sexo ni edad, ni el banco de pago ni las observaciones internas.
- ☐ Una vacante sin «Visible en el portal del cliente» (en la demo, *HEB – Cajero*) no aparece.
- ☐ ◇ Recibo un **resumen diario** por correo cuando hay novedades (candidatos presentados, mensajes, contrataciones); lo
  apago en el menú de mi cuenta, *Recibir resumen diario*.

![Mis vacantes: solo la visible](demo-historias/HU-K2-mis-vacantes.jpg)

![«Datos de la vacante», sin sexo ni edad](demo-historias/HU-K2-vacante.jpg)

### HU-K3 · Ver candidatos con privacidad
*En la demo: sección D (antes y desde Apto).*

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

![Antes de Apto: solo iniciales](demo-historias/HU-K3-antes-de-apto.jpg)

![Desde Apto: Juan por su nombre; Ana, con iniciales](demo-historias/HU-K3-desde-apto.jpg)

### HU-K6 · Responder sobre un candidato
*En la demo: sección D.*

**Como** cliente, **quiero** decirle al equipo qué me parece cada candidato que me presentan, **para** no tener que
llamar ni escribir correos.

- ☐ Juan me interesa; Pedro no: elijo «Le falta experiencia» y dejo una nota.
- ☐ En cada candidato que veo por nombre: **Me interesa** (se envía al momento), **Agendar entrevista** (días u
  horarios que prefiero y notas, opcionales) y **No me interesa** (motivo de una lista: «El perfil no se ajusta», «Le
  falta experiencia», «Sueldo fuera de lo previsto», «Vive lejos o no tiene transporte», «Ya cubrimos la plaza» u
  «Otro» con texto).
- ☐ El aviso dice «Respuesta enviada. Le avisamos a Mónica Soto.»; la tarjeta dice «Tu respuesta: …» y puedo cambiarla.
- ☐ La líder, el apoyo y la reclutadora del candidato reciben en la campana «Al cliente le interesa …» / «El cliente
  pide entrevista con …» / «Al cliente no le interesa …», con lo que escribí; el aviso abre el perfil.
- ☐ En *Mi día* de la reclutadora aparece en **«Respuestas del cliente»** (con el motivo) hasta que mueva al candidato
  o programe la entrevista; la tarjeta del Kanban también lo muestra.
- ☐ ◇ No puedo responder sobre un candidato que solo veo con iniciales, uno ya contratado o en una vacante cancelada.

![«No me interesa»: motivo y nota](demo-historias/HU-K6-no-me-interesa.jpg)

![Las respuestas llegan a «Mi día» de Mónica](demo-historias/HU-K6-mi-dia.jpg)

### HU-K4 · Comentar con el reclutador
*En la demo: sección D.*

- ☐ En la vacante escribo un comentario (opcionalmente sobre un candidato) → aparece en la conversación.
- ☐ Veo la respuesta del reclutador (HU-R7).

![El comentario de Gabriela en la conversación](demo-historias/HU-K4-comentario.jpg)

### HU-K5 · Ver la vacante cubierta
*En la demo: sección E.*

- ☐ Tras las dos contrataciones, la vacante aparece *Cubierta* con 2 de 2.
- ☐ Cada contratado muestra su fecha de ingreso; el que no autorizó compartir sus datos, con sus iniciales.

![La vacante Cubierta, 2 de 2](demo-historias/HU-K5-cubierta.jpg)

---

## 5. Orden de la demo guiada (≈ 35 min)

1. **Sección A** · **Admin** HU-A1 → A11 → A2 → A3 → A4 → A5 → A6 → A7: configuración en vivo (9 min).
2. **Sección B** · **Reclutador** HU-R1 → A8 → R3 → R4 → R5 → R2 «Mi día» (6 min).
3. **Sección C** · **Candidato** en el celular: HU-C1 (aviso de privacidad) → C2 → C3 → C4 (4 min).
4. **Sección D** · **Documentos y cliente**: HU-R6 → K1 → K2 → K3 antes de *Apto* → R8 a *Apto* → K3 desde *Apto* (con y sin
   autorización) → **K6** respuestas del cliente → K4 → R7 (8 min).
5. **Sección E** · **Cierre**: HU-R8 contratar (fecha de ingreso, cerrar la otra postulación) → **R10** ¿Se presentó? → K5 → A10
   (cerrar a los demás y reportes) → **A13** aviso de privacidad → R9 → A12; extras: A9 «Ver como reclutador» y **A14**
   desactivar a un reclutador (8 min).

Si el tiempo aprieta, A12, A9 y A14 se pueden omitir (2–3 min).

## 6. Notas para la demo

- **Notas con título:** los botones *Título / Subtítulo / Sección* funcionan en una nota vacía.
- **El tablero no impone orden:** se puede pasar de *Nuevo* a *Apto* directamente (decisión del dueño); úselo con
  intención en la demo.
- **Autorización del candidato:** el cliente ve el nombre de un candidato *Apto* solo si el candidato lo autorizó en su
  aviso. En la demo se ven los dos casos: Juan lo autoriza y Ana no.
- **«¿Se presentó?»:** con la fecha de ingreso de hoy la pregunta sale en el perfil en el momento; *Mi día* y la campana
  la piden a partir del día siguiente.
- **Correos:** el resumen diario del cliente sale una vez al día por la mañana; en la demo se menciona, no se espera.
- **Dos vacantes del mismo cliente y puesto** se distinguen para el equipo con « · #2»; el cliente ve solo el puesto.
  Si duplica una vacante en la demo, cambie el puesto o la fecha de solicitud para que el cliente las distinga.
- **Ensayos:** la demo guiada recorre todas estas historias de principio a fin (no los criterios con ◇) y confirma, entre otras cosas, la
  verificación en dos pasos (HU-A1), el aviso de CURP duplicada (HU-A8), la vacante oculta en el portal (HU-K2), el
  enlace ya usado (HU-C1) y que *Exportar Excel* descarga un `.xlsx` (HU-A10).

> Si algo falla en el ensayo, anótelo con la historia (ej. «HU-R6, el rechazo no llega al candidato») y la hora, para
> revisarlo después.
