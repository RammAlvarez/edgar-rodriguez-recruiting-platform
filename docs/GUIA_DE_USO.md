# GUÍA DE USO — Workforce Solutions

> **Para:** Edgar Rodríguez y su equipo (pruebas de aceptación)
> **Ambiente:** DEV — los datos que capturen aquí son de prueba y pueden borrarse.
> **Versión:** 2026-12-21

Esta guía explica cómo usar la plataforma y, al mismo tiempo, sirve como lista de pruebas: cada paso dice **qué hacer**,
**qué debe aparecer** y tiene una casilla ☐ para marcarlo. Si algo no aparece como se describe, anótelo en la
[sección 7](#7-cómo-reportar-un-problema).

---

## Empiece aquí según su rol

No hace falta leer toda la guía. Busque su rol y siga solo sus secciones, en ese orden.

| Si usted es… | Entre a | Lea |
|---|---|---|
| **Dueño** | Administración | [2](#2-antes-de-empezar) → [3](#3-configuración-inicial-una-sola-vez) → [4](#4-negocio-1--reclutamiento) → [5](#5-negocio-2--servicios-profesionales--nómina) |
| **Reclutador(a)** | Administración | [4.4 Mi día](#44-mi-día-de-la-reclutadora) → [4.5 Candidatos](#45-candidato-y-kanban) → [4.8 Documentos y contratación](#48-documentos-apto-y-contratación) → [4.9 ¿Se presentó?](#49-se-presentó-y-cierre-de-la-vacante) |
| **Encargado(a) de nómina** | Administración | [5](#5-negocio-2--servicios-profesionales--nómina), solo los módulos que el dueño le dio |
| **Quien captura asistencia** | Administración | [5.4 Asistencia diaria](#54-asistencia-diaria) |
| **Contacto de un cliente** | Clientes | [4.7 App Clientes](#47-app-clientes) |
| **Candidato(a)** | Candidatos | [4.6 App Candidatos](#46-app-candidatos) |

Las direcciones de las tres apps están en la [sección 1](#1-la-plataforma-en-una-página). Si va a hacer la prueba
completa, siga la guía de principio a fin: cada sección usa lo que se creó en la anterior.

**Cómo leer los pasos:** antes de la flecha (→) está lo que hay que hacer; después, lo que debe aparecer. Los recuadros
**«Detalles»** explican reglas y excepciones: puede saltárselos la primera vez.

---

## Índice

1. [La plataforma en una página](#1-la-plataforma-en-una-página)
2. [Antes de empezar](#2-antes-de-empezar)
3. [Configuración inicial (una sola vez)](#3-configuración-inicial-una-sola-vez)
4. [Negocio 1 · Reclutamiento](#4-negocio-1--reclutamiento)
5. [Negocio 2 · Servicios profesionales / Nómina](#5-negocio-2--servicios-profesionales--nómina)
6. [Reglas importantes](#6-reglas-importantes)
7. [Cómo reportar un problema](#7-cómo-reportar-un-problema)
8. [Lista de verificación completa](#8-lista-de-verificación-completa)

---

## 1. La plataforma en una página

Una sola plataforma atiende **dos negocios distintos** de la misma empresa. Comparten la lista de clientes y el registro
de personas con sus documentos, pero **no se mezclan**: un candidato contratado en Reclutamiento es empleado **del
cliente**, no entra a la Nómina.

```mermaid
flowchart LR
  subgraph Admin["App Administración (equipo interno)"]
    R["Reclutamiento<br/>Inicio · Vacantes · Candidatos · Reclutadores · Clientes · Reportes<br/>(la reclutadora: Mi día · Mis vacantes · Mis candidatos)"]
    N["Nómina<br/>Personal · Calendario · Asistencia · Incidencias · Prenómina · Clientes (nómina) · Reportes de nómina"]
    A["Administración<br/>Usuarios · Catálogos"]
  end
  C["App Candidatos<br/>Mi avance · Mis documentos · Mi perfil"]
  K["App Clientes<br/>Mis vacantes · Comentarios"]
  R <-->|enlace por correo| C
  R <-->|enlace por correo · consulta y respuesta| K
  N -->|archivos Excel| B["Portales bancarios<br/>Banco Azteca · Banorte · Banregio"]
```

| App | Dirección (DEV) | Quién entra | Cómo entra |
|---|---|---|---|
| **Administración** | https://rass-project-2-admin.web.app | Dueño, administradores, reclutadores | Correo y contraseña (+ código de verificación en dos pasos si está activado) |
| **Candidatos** | https://rass-project-2-candidatos.web.app | Candidatos | Enlace que llega por correo (sin contraseña) |
| **Clientes** | https://rass-project-2-clientes.web.app | Contactos de los clientes | Enlace que llega por correo (sin contraseña) |

### Quién ve qué

| Rol | Qué puede hacer |
|---|---|
| **Administrador (dueño)** | Todo, incluidos Reportes y Usuarios. Su pantalla de entrada es *Inicio*. |
| **Administrador con permisos limitados** | Solo los módulos que el dueño le marque, y opcionalmente solo de un cliente (ej. «Asistencia de HFC»). |
| **Reclutador** | Solo sus vacantes y los candidatos de esas vacantes. Entra a *Mi día*; su menú es *Mi día*, *Mis vacantes* y *Mis candidatos*. |
| **Cliente** | Solo sus vacantes visibles y los términos de cada una (puesto, horario, zona, sueldo, prestaciones). Ve a los candidatos con **iniciales**; el nombre, el sueldo ofrecido, la entrevista y el avance de documentos solo desde *Apto* **y si el candidato autorizó compartirlos**. Responde sobre cada candidato que ve por nombre. Nunca ve sexo, edad, documentos personales ni notas internas. |
| **Candidato** | Solo su propio perfil, sus documentos, sus autorizaciones y el avance de su postulación. |

---

## 2. Antes de empezar

### 2.1 Lo que ya existe en DEV

El ambiente arranca **vacío**. Solo tiene:

- Su cuenta de dueño (Administrador con todos los permisos).
- Los catálogos de base: bancos, tipos de documento (INE, CURP, RFC, NSS, acta, comprobante de domicilio, …), las
  plantillas de expediente «Candidato — estándar» y «Empleado — expediente», zonas, niveles de estudio, prestaciones,
  los **motivos** (de No apto, de Descartado, de rechazo de documento y de «No me interesa» del cliente), los **avisos
  de privacidad** provisionales de candidatos y de clientes, y los conceptos de nómina.

**No hay** clientes, vacantes, candidatos, empleados, días festivos ni semanas de nómina: todo eso lo crean ustedes
siguiendo esta guía.

### 2.2 Correos para las pruebas

Las apps de Candidatos y Clientes, y las invitaciones de usuarios, funcionan con enlaces que llegan **por correo**. Usen
correos reales a los que tengan acceso. Sugerencia: con Gmail, `sunombre+candidato1@gmail.com`,
`sunombre+cliente1@gmail.com`, etc. llegan todos al mismo buzón.

| Para | Correo sugerido |
|---|---|
| Usuario de prueba con permisos limitados | `…+asistencia@…` |
| Reclutador | `…+reclutador@…` (y `…+reclutador2@…` para probar 4.11) |
| Contacto del cliente | `…+cliente1@…` |
| Candidatos | `…+candidato1@…`, `…+candidato2@…` |

> Los correos los envía `rass-project-2@website.rammalvarez.com`. Si no llegan, revisen *Spam* / *Promociones*.

### 2.3 Consejos

- Usen **Chrome** o **Edge** actualizados. Para entrar con dos usuarios a la vez, abran el segundo en una **ventana
  de incógnito**.
- En Admin, el botón **«Actualizar»** trae los datos más recientes sin recargar la página. Las apps de Candidatos y
  Clientes no lo tienen: los vuelven a pedir al regresar a la pestaña o a la app.
- La campana 🔔 muestra los avisos agrupados por día («Hoy», «Ayer»), con los nuevos resaltados. **Cada aviso abre el
  candidato o la vacante en la pestaña correcta** (Documentos, Comentarios del cliente, …).
- Los celulares y correos que aparecen en pantalla son enlaces: llamar, WhatsApp o escribir un correo.

---

## 3. Configuración inicial (una sola vez)

**Quién:** el dueño, en la App Administración.

### 3.1 Entrar

1. ☐ Abra la App Administración: la pantalla y la pestaña del navegador dicen **«Workforce Solutions»** → **Entrar**
   con una contraseña equivocada → «El correo o la contraseña no son correctos.»
2. ☐ Entre con su correo y contraseña correctos → ve el menú lateral con **Reclutamiento**, **Nómina** y
   **Administración**, y la pantalla *Inicio*.

![Inicio de sesión](guia/img/01-entrar.png)

### 3.2 Mi perfil y verificación en dos pasos (recomendado)

1. ☐ Menú de su nombre → **Mi perfil** → *Contacto*: capture su **celular** (10 dígitos) → **Guardar**. Es el que ven
   clientes y candidatos cuando usted lleva una vacante.
2. ☐ *Seguridad* → **«Verificación en dos pasos»** → **«Generar código QR»**.
3. ☐ Escanee el código con Google Authenticator / Microsoft Authenticator y escriba el código de 6 dígitos.
4. ☐ Guarde los **códigos de recuperación** en un lugar seguro.
5. ☐ Cierre sesión y vuelva a entrar → ahora le pide el código.
6. ☐ *Seguridad* → **«Cambiar contraseña»** → le llega un correo con el enlace a «Define tu contraseña».

![Mi perfil: contacto, avisos y seguridad](guia/img/02-perfil.png)

### 3.3 Catálogos

*Administración → Catálogos*

1. ☐ **Días festivos** → «Agregar festivos de ley 2026» → aparecen los festivos oficiales. (Repítalo con 2027.)
2. ☐ **Prestaciones** → agregue «Bono de asistencia» → aparece en la lista. Agregarla otra vez → «Ya existe una
   prestación con ese nombre.»
3. ☐ **Tipos de documento** → la columna *Se pide a* dice *Ambos*, *Candidatos* o *Empleados*. Agregue «Constancia
   médica», marcando que vence, vigencia 365 días → aparece en la lista. Un nombre repetido (aunque cambien acentos o
   mayúsculas) no se acepta.

   ![Catálogos: Tipos de documento](guia/img/03-catalogos.png)

4. ☐ **Motivos de No apto**, **Motivos de Descartado**, **Motivos de rechazo de documento** y **Motivos de «No me
   interesa» (cliente)**: cada lista trae motivos de entrada y termina en **«Otro»** (que pide escribir el motivo).
   Agregue uno («No tiene licencia de manejo») → aparece al mover un candidato a *No apto*. Los motivos que usa la
   plataforma («Contratado en otra vacante», «Vacante cubierta», «No se presentó a su ingreso») no se renombran ni se
   apagan.

   ![Catálogos: Motivos de No apto](guia/img/03b-catalogos-motivos.png)

5. ☐ **Fuentes de reclutamiento** → la lista que ofrece «Fuente» al capturar un candidato: Facebook, LinkedIn,
   WhatsApp, **Referido** (pide «Referido por»), Bolsa de trabajo, Indeed / OCC (en línea), Volanteo, Feria de empleo,
   Llegó a la oficina y **Otro** (pide «¿Cuál?»). Agregue «Radio» → aparece al capturar. Apague una fuente que ya no
   usen → deja de ofrecerse, pero los candidatos que la tienen la conservan. *Referido* y *Otro* no se renombran ni se
   apagan.

   ![Catálogos: Fuentes de reclutamiento](guia/img/03d-catalogos-fuentes.png)

6. ☐ **Avisos de privacidad** → elija **Candidatos** o **Clientes**. Arriba: *Versión vigente*, quién y cuándo la
   publicó, y la etiqueta **«Faltan datos por completar»** mientras el texto tenga datos entre corchetes (razón social,
   domicilio, correo de privacidad…). Reemplace los corchetes con los datos reales → **«Vista previa»** → **«Publicar
   nueva versión»** → confirme «¿Publicar la versión 2?» → «Versión 2 publicada». Una versión publicada no se edita:
   cada cambio es otra versión; el *Historial* guarda todas.

   ![Catálogos: Avisos de privacidad](guia/img/03c-catalogos-aviso.png)

> **Importante:** el aviso que viene de entrada es **provisional**. Publiquen el texto revisado por su abogado antes de
> invitar a candidatos y clientes reales. Al publicar una versión nueva, cada candidato o cliente la acepta de nuevo en
> su siguiente visita («Cambiamos el aviso; léelo y acéptalo de nuevo para continuar.»).

### 3.4 Usuarios y permisos

*Administración → Usuarios*

1. ☐ **«Invitar usuario»** → nombre «Prueba Asistencia», rol **Administrador**, deje marcado solo **Asistencia** →
   «Invitación enviada a …». *Permisos* solo muestra los permisos que usted tiene.
2. ☐ En una ventana de incógnito abra el correo **«Tu acceso a Workforce Solutions»** → la página **«Define tu
   contraseña»** (en español, con su correo) → escriba y confirme la contraseña → **«Guardar y entrar»** → el menú
   muestra **solo** Calendario y Asistencia.
3. ☐ Los reclutadores se invitan desde *Reclutamiento → Reclutadores → «Invitar reclutador»* (4.3), con correo y
   **celular**.
4. ☐ De vuelta como dueño: la lista muestra el último acceso de cada usuario, la columna **Verificación en dos pasos**
   (*Activa*, *Requerida, sin activar* o *No activada*) y «Invitación pendiente» para quien no ha entrado.

> **Delegar permisos.** Así se da a una persona solo lo que necesita: por ejemplo «solo Prenómina de ECOVIA» o «solo
> archivos de pago». *Reportes de reclutamiento* queda, por omisión, solo para el dueño. Un Administrador sin permisos
> de nómina no ve los catálogos de nómina (días festivos, plantilla de empleados, columnas SPEI de *Bancos*).

![Usuarios](guia/img/04-usuarios.png)

---

## 4. Negocio 1 · Reclutamiento

```mermaid
flowchart TD
  R1[4.1 Cliente + contacto con acceso al portal] --> R2[4.2 Vacante]
  R2 --> R3[4.3 Reclutador: invitar y asignar]
  R3 --> R4[4.4 Mi día de la reclutadora]
  R4 --> R5[4.5 Capturar candidato y moverlo por las etapas]
  R5 -->|correo con enlace| R6[4.6 App Candidatos: aviso, perfil, documentos, Mi avance]
  R5 -->|correo con enlace| R7[4.7 App Clientes: avance, respuestas y comentarios]
  R6 --> R8[4.8 Documentos, Apto y contratación]
  R7 --> R8
  R8 --> R9[4.9 ¿Se presentó? y cierre de la vacante]
  R9 --> R10[4.10 Reportes de reclutamiento]
  R10 --> R11[4.11 Bajas: reclutador y cliente]
```

**Las etapas de un candidato:** Nuevo → Contactado → Entrevista → Apto / No apto → Contratado / Descartado.
*Contratado* es el **final** del proceso: la persona pasa a ser empleada **del cliente**. El orden es libre: un
candidato puede moverse a cualquier etapa, pero **No apto** y **Descartado** piden un **motivo de la lista**, y salir
de una decisión (Apto, No apto, Descartado) también pide el motivo.

Las imágenes de esta sección son de la plataforma con datos de prueba (cliente HEB, reclutadora Mónica Soto,
candidatos Juan Pérez, Ana López, Pedro Sánchez y Rosa Garza; todos ficticios).

Todo Reclutamiento está en el menú lateral, bajo **Reclutamiento**: *Vacantes*, *Candidatos*, *Reclutadores*,
*Clientes* y *Reportes*. La página de **Inicio** resume las vacantes por cubrir; cada tarjeta y cada fila es un enlace.

![Inicio con el menú de Reclutamiento](guia/img/05-inicio.png)

### 4.0 El flujo de la reclutadora

Así avanza un candidato, de la vacante asignada a la plaza cubierta, y a quién le avisa la plataforma en cada paso.

```mermaid
flowchart TD
  S1["1 · Vacante asignada<br/>🔔 campana: «Te asignaron … como líder»"] --> S2["2 · Captura del candidato (Nuevo)<br/>✉ correo al candidato: «Tu postulación: …» con el aviso de privacidad"]
  S2 --> S3["3 · Contactado · el candidato completa perfil y documentos<br/>🔔 campana: «subió …», «completó su perfil» · ✉ «Revisa tu documento» si se rechaza"]
  S3 --> S4["4 · Entrevista: al soltar la tarjeta se abre «Programar entrevista»<br/>✉ «Tu entrevista: …», cambios y recordatorio del día anterior"]
  S4 --> S5["5 · Resultado: Asistió / No se presentó<br/>(se marca después de la hora)"]
  S5 --> S6["6 · Apto: presentado al cliente<br/>🖥 portal del cliente: nombre solo si el candidato lo autorizó<br/>🔔 respuesta del cliente: Me interesa · Agendar entrevista · No me interesa"]
  S6 --> S7["7 · Contratado: fecha de ingreso obligatoria<br/>✉ «¡Felicidades! La empresa te contrató» · 🖥 portal y resumen diario del cliente"]
  S7 --> S8{"8 · ¿Se presentó a su ingreso?"}
  S8 -->|Ingreso confirmado| F1["Vacante cubierta<br/>Más → «Cerrar a los demás»"]
  S8 -->|No se presentó| F2["Descartado · la vacante vuelve a En proceso<br/>(el cliente lo sabe en su resumen diario; al candidato no se le escribe)"]
  S3 -.->|en cualquier etapa| X["No apto / Descartado con motivo de la lista<br/>✉ correo de cierre «Gracias por tu interés: …», sin el motivo"]
  S4 -.-> X
  S6 -.-> X
  F1 -.->|los que siguen en proceso| X
```

| Paso | Candidato (correo / Mi avance) | Reclutadora (campana / Mi día) | Cliente (portal / resumen diario) |
|---|---|---|---|
| 1 Vacante asignada | — | 🔔 «Te asignaron … como líder / apoyo» | Ve la vacante y a su *Responsable* |
| 2 Captura | ✉ «Tu postulación: …» | — | Iniciales del candidato |
| 3 Documentos | ✉ «Revisa tu documento: …» si se rechaza; ✉ «Recordar documentos pendientes» | 🔔 «… subió …», «completó su perfil»; *Mi día → Documentos por revisar* | — |
| 4 Entrevista | ✉ «Tu entrevista: …», «Cambió tu entrevista», «Se canceló tu entrevista», recordatorio | *Mi día → Entrevistas de hoy y mañana* | La ve desde *Apto* (con autorización) |
| 5 Resultado | — | *Mi día → Entrevistas sin resultado* | — |
| 6 Apto | *Mi avance*: «Seleccionado» | 🔔 respuesta del cliente; *Mi día → Respuestas del cliente*, *Pendientes de autorización* | Nombre, sueldo ofrecido, entrevista, % de documentos (con autorización); botones de respuesta; resumen diario |
| 7 Contratado | ✉ «¡Felicidades! La empresa te contrató» con la fecha de ingreso | — | Fecha de ingreso; resumen diario |
| 8 ¿Se presentó? | — (sin correo si no se presentó) | *Mi día → ¿Se presentó?* y 🔔 desde el día siguiente | Resumen diario |
| Cierre (No apto / Descartado) | ✉ «Gracias por tu interés: …», sin el motivo | — | El candidato sale de su lista de activos |

### 4.1 Cliente

*Reclutamiento → Clientes*

1. ☐ **«Nuevo cliente»** → se abre un panel a la derecha. Capture nombre corto (se guarda en mayúsculas), razón social, RFC,
   contacto principal, correo y celular → **Guardar** → «Cliente creado». El contacto principal se crea con el cliente.

   ![Panel «Nuevo cliente»](guia/img/10b-nuevo-cliente.png)

2. ☐ Abra el cliente. Arriba ve sus contadores (vacantes abiertas, cubiertas, contactos, sitios) y tres pestañas:
   **Vacantes**, **Contactos** y **Sitios**.
3. ☐ Pestaña **Sitios** → «Nuevo sitio» con zona y código postal → «Sitio guardado». Los sitios se ofrecen como
   *Lugar* al programar una entrevista.
4. ☐ Pestaña **Contactos** → en el contacto principal (o en uno nuevo con **«Nuevo contacto»**) → **«Invitar al
   portal»** → el contacto queda con la etiqueta **«Con acceso al portal»** y aparece como usuario *Cliente* en
   *Usuarios*. Le llega el correo «Tu acceso al Portal de clientes», que termina con el aviso de privacidad
   simplificado. Su celular y correo son enlaces.

   ![Cliente, pestaña Contactos: contacto con acceso al portal](guia/img/10-cliente.png)

> Para invitar al portal se necesita el permiso **Usuarios** (el dueño lo tiene).

### 4.2 Vacante

*Reclutamiento → Vacantes*

1. ☐ **«Nueva vacante»** → en el panel capture: cliente, zona, puesto (ej. Auxiliar de limpieza), vacantes
   solicitadas: 2, sueldo mensual, prestaciones (incluya «Bono de asistencia»; las predeterminadas vienen marcadas),
   horario, **banco de pago** (el banco en que el cliente paga la nómina), documentos requeridos, sexo y edad (estos
   dos son **internos**: el cliente no los ve). **«Visible en el portal del cliente»** viene marcado → **Guardar** →
   «Vacante creada», estatus *Abierta*.

   ![Panel «Nueva vacante»](guia/img/11b-nueva-vacante.png)

2. ☐ La vacante aparece en la lista de *Vacantes* (columnas: cliente, puesto, prioridad, estatus, **Contratados «0 de
   2»**, días abierta y líder; la tabla cabe a 1366 px) y en la pestaña *Vacantes* del cliente. Solo una vacante
   **oculta** al cliente lleva la etiqueta **«Oculta»** junto al puesto. Su nombre es «CLIENTE – Puesto»; una segunda vacante del mismo cliente y puesto se
   distingue con « · #2» (solo para el equipo).
3. ☐ Abra la vacante: arriba, su estatus y la etiqueta **«Visible para el cliente · N usuarios»** (u «Oculta al
   cliente»), sus datos (solicitadas, contratados, candidatos, días abierta, sueldo) y los botones **Asignar
   reclutador**, **Editar** y **Más**. Abajo, las pestañas **Pipeline**, **Candidatos**, **Documentos requeridos**,
   **Comentarios del cliente**, **Actividad** y **Datos de la vacante**.

   ![Detalle de la vacante](guia/img/11-vacante.png)

4. ☐ Pestaña **Datos de la vacante** → fecha de solicitud, fecha cubierta, horario, prestaciones, banco de pago,
   escolaridad, experiencia, sexo / edad (interno) y observaciones.

   ![Datos de la vacante](guia/img/11d-datos-vacante.png)

5. ☐ **Más → Duplicar vacante** → se abre «Nueva vacante (copia)» con todo lleno y **oculta** al cliente; nada se
   guarda hasta **Guardar**. **Más → Pausar** / **Cancelar vacante** piden un motivo (el cliente lo ve) y el diálogo
   dice qué pasa con los candidatos y las entrevistas: al cancelar, cada candidato en proceso recibe un correo breve.
   Una vacante *Cubierta* no se pausa ni se cancela.

   ![Menú «Más» de la vacante](guia/img/11c-mas.png)

### 4.3 Reclutador

*Reclutamiento → Reclutadores*

1. ☐ **«Invitar reclutador»** (el rol ya es Reclutador) con el correo de reclutador y su **celular** → «Invitación
   enviada a …». Quien la recibe abre «Tu acceso a Workforce Solutions» → «Define tu contraseña» → entra directo a
   **Mi día**.
2. ☐ Abra al reclutador → ve sus vacantes asignadas y los indicadores **Capturados**, **Presentados (Apto)**,
   **Contratados** y **Conversión**. Su celular y correo son enlaces.

   ![Detalle del reclutador](guia/img/15-reclutador.png)

3. ☐ **«Asignar vacante»** (o, desde la vacante, **«Asignar reclutador»**) → elija **Líder** o **Apoyo** y la vacante
   de 4.2 → el reclutador recibe en la campana 🔔 el aviso «Te asignaron … como líder». Si la vacante ya tenía líder,
   el diálogo dice a quién reemplaza.

   ![Asignar reclutador desde la vacante](guia/img/15b-asignar-reclutador.png)

   > En *Vacantes asignadas*, el menú **⋮** de cada fila tiene **Hacer líder** y **Quitar de la vacante**.

4. ☐ **«Ver como reclutador»** → entra a **su Mi día**; la barra de arriba dice «Viendo como … · estás cubriendo su
   trabajo; lo que hagas queda registrado a tu nombre». El menú se reduce a *Mi día*, *Mis vacantes* y *Mis
   candidatos*; su campana se ve como «Avisos de … · Solo lectura». Una nota escrita aquí dice «(cubriendo a …)» →
   **«Salir»**.

   ![Ver como reclutador: su Mi día](guia/img/15c-ver-como.png)

### 4.4 Mi día de la reclutadora

**Quién:** el reclutador (o el dueño con «Ver como reclutador»).

1. ☐ **Mi día** es su pantalla de inicio. Muestra, con su número: **¿Se presentó?** (cuando aplica), **Entrevistas de
   hoy y mañana** (el entrevistador solo aparece si es otra persona), **Entrevistas sin resultado**, **Documentos por revisar**, **Comentarios del cliente sin
   responder**, **Respuestas del cliente**, **Candidatos detenidos** (5 días o más sin cambio de etapa) y **Pendientes
   de autorización**. Cada fila abre el candidato o la vacante en la pestaña correcta.
   Una entrevista que ya pasó trae los botones **«Asistió»** y **«No se presentó»** en la misma fila: el resultado se
   guarda ahí y se propone el siguiente paso (Apto / No apto, o Reprogramar / Descartar), sin abrir el perfil.

   ![Mi día](guia/img/05b-mi-dia.png)

2. ☐ La campana 🔔 agrupa los avisos por día: asignaciones, documentos subidos («… volvió a subir … (antes
   rechazado)»), perfiles completos, comentarios y respuestas del cliente. Haga clic en «… subió Identificación
   oficial» → se abre el perfil en la pestaña **Documentos**. Al validar o rechazar ese documento, el aviso queda
   leído para todos; al responder al cliente (comentario visible), sus comentarios en esa vacante también.

   ![Campana con avisos](guia/img/05c-campana.png)

3. ☐ **Mis vacantes** y **Mis candidatos** abren en **«Activas»** (sin cubiertas ni contratados); con «Todas» /
   «Todos» aparecen también. *Mis vacantes* tiene la columna *Mi rol*; *Mis candidatos*, los días en la etapa y la
   última actividad.

### 4.5 Candidato y Kanban

*Vacante → pestaña Pipeline*

1. ☐ **«Nuevo candidato»** → escriba en **Buscar persona ya capturada** (al menos 3 caracteres de nombre, CURP o
   celular) para reutilizar a una persona. Si no existe, la lista ofrece **«No encontramos a nadie con «…». Crear nueva
   persona»**, que abre la captura con el nombre (o CURP, o celular) ya escrito; capture el correo de candidato. Elija
   la **fuente** de la lista («Otro» pide «¿Cuál?», «Referido» pide «Referido por») y el sueldo ofrecido → **Guardar**.
   La tarjeta aparece en **Nuevo**, la vacante pasa a *En proceso* y el aviso dice a qué correo se le escribió («Tu
   postulación: …»). Para capturar varios seguidos use **«Guardar y capturar otro»**: el panel se queda abierto con la
   misma vacante, fuente y sueldo. Si falta un dato, el panel lleva el cursor a ese campo; **Cancelar** con datos
   escritos pregunta antes de descartarlos.

   ![Panel «Nuevo candidato»](guia/img/12b-nuevo-candidato.png)

   > Con la misma CURP o RFC, el panel avisa «Ya existe una persona con esa CURP» y ofrece **«Usar esta persona»**;
   > con el mismo celular o correo solo avisa. Si la persona ya está en proceso en otra vacante, avisa «Ya está en
   > proceso en … con …» (no bloquea) y el perfil muestra la tarjeta **«Otras postulaciones»**.

2. ☐ El tablero cabe en una pantalla: **Nuevo**, **Contactado**, **Entrevista**, **Apto**, **Contratado** y una columna
   angosta **«Cerrados»** (No apto y Descartado) con **Ver (n)** / **Ocultar**. Cada tarjeta dice «en esta etapa N d»
   y, si aplica, «Pendiente de autorización» y la respuesta del cliente («Le interesa al cliente», «No le interesa al
   cliente»).

   ![Pipeline con la columna Cerrados abierta](guia/img/12-pipeline.png)

3. ☐ **Arrastre** la tarjeta a **Contactado**, o use **«Mover a…»** (los tres puntos de la tarjeta; también con el
   teclado) para el mismo cambio sin arrastrar.

   ![«Mover a…» en una tarjeta](guia/img/12e-mover-a.png)

4. ☐ Suelte la tarjeta en **Entrevista** (o *Mover a Entrevista*) → se abre **«Programar entrevista»** con usted como
   entrevistador y el sitio del cliente como *Lugar*. *Entrevistador* puede ser alguien del equipo o **«Con el
   cliente»**, con el *Contacto del cliente* que entrevista. El título dice con quién es («Programar entrevista de …»).
   Elija la **Fecha** y la **Hora** (lista cada 30 minutos, de 7:00 a 21:30); las **Notas internas** solo las ve el
   equipo → **Guardar** → al candidato le llega
   «Tu entrevista: …». Si cierra el panel sin guardar, avisa «… quedó en Entrevista sin entrevista programada.» con
   **Programar**.

   ![Programar entrevista al soltar en Entrevista](guia/img/12d-programar-entrevista.png)

5. ☐ Mueva a un candidato a **No apto** o **Descartado** → pide un **motivo de la lista** («Otro» pide escribirlo) y
   avisa que al candidato le llega un correo de cierre, **sin el motivo** → «Marcar como no apto». La tarjeta pasa a
   *Cerrados*.

   ![Motivo de la lista al mover a No apto](guia/img/12c-motivo.png)

6. ☐ **«Ver perfil»** → el perfil se abre en un panel sobre el Pipeline, sin salir de la vacante («Cerrar perfil» o Esc
   para volver): datos personales (celular y correo son enlaces; la fuente con lo que se escribió en «Otro»), la tarjeta
   **«Resumen para el cliente»**, **Notas internas** y las pestañas **Documentos**, **Entrevistas** e **Historial**. La
   etapa se cambia también con el botón de arriba a la derecha.

   ![Perfil del candidato](guia/img/13-candidato.png)

7. ☐ Pestaña **Entrevistas** → la entrevista programada. **Editar** la fecha, la hora o el lugar envía «Cambió tu
   entrevista: …»; marcarla *Cancelada*, «Se canceló tu entrevista: …». El día anterior le llega un recordatorio. Si
   la persona ya tiene otra entrevista a menos de una hora, se guarda con el aviso «Ojo: … ya tiene una entrevista el
   …». Las notas internas de la entrevista aparecen en la fila. Pasada la hora, la fila trae **«Asistió»** / **«No se
   presentó»**: el resultado se guarda al momento y propone el siguiente paso.

   ![Entrevistas del candidato](guia/img/13b-entrevistas.png)

8. ☐ Escriba una **nota** con un título y una lista → **Guardar nota** → aparece arriba con su nombre y fecha. Las
   notas son internas: ni el cliente ni el candidato las ven.
9. ☐ Tarjeta **«Resumen para el cliente»** → **Escribir** → unas líneas de experiencia y disponibilidad («2 años como
   auxiliar de limpieza; disponible para el turno matutino») → **Guardar** → «Resumen guardado». El cliente lo lee
   junto al nombre solo cuando el candidato es *Apto* y autorizó compartir sus datos.

   ![Resumen para el cliente](guia/img/13c-resumen-cliente.png)
10. ☐ Pestaña **Historial** → cada cambio de etapa con fecha, autor y motivo, y los correos que se le enviaron.

### 4.6 App Candidatos

**Quién:** el candidato, desde su celular o computadora.

1. ☐ El correo «Tu postulación: …» lleva a la app → escriba su correo → **«Enviar enlace»** → abra el enlace que le
   llega **en el mismo dispositivo**. Un enlace viejo o usado deja pedir uno nuevo.

   ![Entrar a Mi postulación](guia/img/20-entrar.png)
   ![Enlace enviado](guia/img/20-enlace-enviado.png)

2. ☐ La primera vez aparece el **aviso de privacidad** con tres casillas:
   - **Obligatoria:** «He leído el aviso de privacidad y acepto el tratamiento de mis datos, incluido el sueldo
     ofrecido, para las finalidades necesarias.» (**Continuar** se activa solo con ella).
   - **Opcional:** «Autorizo que, cuando me seleccionen, la empresa de la vacante vea mi nombre, el sueldo ofrecido, mi
     entrevista y el avance de mis documentos.» Márquela con *candidato1* y **no** con *candidato2*, para probar los dos
     casos en 4.7.
   - **Opcional:** «Acepto que conserven mi perfil para ofrecerme otras vacantes (bolsa de talento).»

   ![Aviso de privacidad con sus autorizaciones](guia/img/20b-aviso.png)

3. ☐ **Mi avance** (la pestaña con que abre la app): la vacante, el avance en pasos (Recibida → Contactado →
   Entrevista → Seleccionado → Contratado) en palabras sencillas, la entrevista pendiente con fecha, hora y lugar, y,
   bajo **«Te acompaña»**, el nombre, celular, WhatsApp y correo de su reclutador. La app se actualiza sola al volver a
   ella.

   ![Mi avance](guia/img/22-candidato-postulacion.png)

4. ☐ **Mi perfil:** CURP (la fecha y el estado de nacimiento se llenan con ella), RFC, NSS, celular, domicilio;
   «Soy extranjero(a)» si aplica → **Guardar**. Una CURP inválida muestra el error en español. Al completar el perfil,
   su reclutador recibe un aviso. No hay ninguna sección de cuenta bancaria.

   ![Mi perfil](guia/img/20-candidato-perfil.png)

5. ☐ Más abajo en *Mi perfil*, **Mis autorizaciones**: las dos casillas opcionales del aviso, que puede cambiar cuando
   quiera → **«Guardar autorizaciones»**.

   ![Mis autorizaciones](guia/img/20c-autorizaciones.png)

6. ☐ **Mis documentos:** una lista por cada postulación abierta. **«Subir foto o PDF»** en INE (PDF) y comprobante de
   domicilio (JPG; en el celular, con la cámara) → quedan **En revisión**. El porcentaje cuenta solo los documentos
   **validados**. Las filas de CURP y NSS dicen «Escribir la CURP en *Mi perfil* no basta: sube el documento
   oficial.»

   ![Mis documentos](guia/img/21-candidato-documentos.png)

### 4.7 App Clientes

**Quién:** el contacto del cliente.

1. ☐ El correo «Tu acceso al Portal de clientes» lleva al portal → escriba su correo → abra el enlace que le llega →
   la primera vez acepte el **aviso de privacidad** y el compromiso de confidencialidad sobre los candidatos (casilla
   obligatoria) → **Mis vacantes** muestra solo las vacantes visibles: estatus, contratados de solicitados, días
   abierta, **Responsable** (nombre y celular del reclutador líder), candidatos por etapa y las novedades desde su
   última visita («N candidatos sin revisar», «N mensajes nuevos»). Una vacante cubierta dice «Cubierta en N días».

   ![Mis vacantes en el portal del cliente](guia/img/30a-cliente-vacantes.png)

2. ☐ Abra la vacante → la tarjeta **«Datos de la vacante»**: puesto, vacantes solicitadas, turno / horario, zona,
   sueldo, prestaciones y escolaridad. **No** aparecen sexo, edad, banco de pago ni observaciones internas.

   ![Datos de la vacante en el portal](guia/img/30c-cliente-datos-vacante.png)

3. ☐ **Candidatos:** antes de *Apto* solo iniciales, etapa y fecha de captura (la fuente es interna). Los que llegaron
   desde su última visita dicen **«Sin revisar»**. Desde *Apto*, **si el candidato autorizó compartir sus datos**
   (candidato1): nombre completo, el **resumen del reclutador**, sueldo ofrecido, la entrevista con el reclutador
   («Entrevistado por el reclutador el …» cuando ya pasó) y «Documentos validados: N %». **Sin esa autorización** (candidato2): sigue con sus iniciales y «Pendiente de autorización del candidato».

   ![Vacante en el portal del cliente](guia/img/30-cliente-vacante.png)

4. ☐ En cada candidato que ve por nombre, responda: **Me interesa** (se envía al momento), **Agendar entrevista**
   (días u horarios y notas, opcionales) o **No me interesa** (motivo de una lista, «Otro» con texto) → «Respuesta
   enviada. Le avisamos a …»; la tarjeta dice «Tu respuesta: …» y se puede cambiar. No se puede responder sobre un
   candidato con iniciales, uno ya contratado o en una vacante cancelada.

   ![Responder sobre un candidato: Agendar entrevista](guia/img/30d-cliente-respuesta.png)

5. ☐ En la App Administración, el reclutador recibe 🔔 «Al cliente le interesa …» / «El cliente pide entrevista con
   …» / «Al cliente no le interesa …»; *Mi día → Respuestas del cliente* lo lista (con el motivo) hasta que mueva al
   candidato o programe la entrevista, y la tarjeta del Kanban lo muestra.
6. ☐ Escriba un comentario (opcionalmente *Sobre* un candidato) → **Enviar** → aparece en la conversación y en la
   pestaña **Comentarios**.

   ![Comentario del cliente](guia/img/30b-cliente-comentario.png)
   ![Comentarios](guia/img/31-cliente-comentarios.png)

7. ☐ **Resumen diario:** cuando hay novedades (candidatos presentados, mensajes del equipo, contrataciones, una vacante
   pausada, cancelada o cubierta), el contacto recibe **un correo al día por la mañana** («Novedades en tu vacante …»).
   Se apaga en el menú de su cuenta → **«Recibir resumen diario»**. (En DEV, revise el buzón al día siguiente.)

### 4.8 Documentos, Apto y contratación

1. ☐ El perfil del candidato muestra la CURP, RFC, NSS, domicilio y fecha de nacimiento que capturó en 4.6.
2. ☐ Pestaña **Documentos**: «N entregados · N validados» y el porcentaje (solo validados). **Validar** la INE muestra el
   documento junto a «Vigente hasta»; si la credencial solo trae el año, escríbalo en **«¿Solo trae el año?»** (2031 →
   31/12/2031) → *Validado*, con «Validado por … · fecha». **Rechazar** pide un **motivo de la lista** («Ilegible»,
   «Incompleto», «Vencido»…; «Otro» con texto) y acepta un **«Comentario para la persona»** opcional («Ilegible: la foto
   salió borrosa») → «Documento rechazado. Se envió correo al candidato.»; el candidato recibe «Revisa tu documento:
   …», ve el motivo y puede volver a subirlo.

   ![Validar con el documento a la vista](guia/img/13e-validar-documento.png)

3. ☐ **«Correo al candidato» → «Recordar documentos pendientes»** le envía la lista de lo que falta. (La otra opción
   reenvía la invitación a Mi postulación.)

   ![Correo al candidato](guia/img/13d-correo-candidato.png)

4. ☐ En la **vacante**, pestaña **Comentarios del cliente** → está el comentario de 4.7; respóndalo con «Respuesta
   visible para el cliente» (la otra opción es una nota interna) → aparece en el portal.
5. ☐ Mueva a **Apto** → recargue la App Clientes: candidato1 aparece con su nombre; candidato2 sigue con iniciales y
   en *Mi día → Pendientes de autorización*.
6. ☐ Botón de etapa → **«Mover a Contratado»** → se abre **«Contratar a …»**:
   - La **fecha de ingreso es obligatoria** («Indica la fecha de ingreso.») y no puede ser anterior a la captura.
   - Si faltan documentos obligatorios, el diálogo los **nombra** («Faltan N documentos obligatorios: …», «Sin revisar:
     …»), pero deja contratar.
   - Si la persona está en proceso en otra vacante, ofrece **«Cerrar esa postulación (Descartado · Contratado en otra
     vacante)»** (desmarcado); su reclutador recibe un aviso en cualquier caso.
   - Si el candidato no autorizó compartir sus datos, lo dice: el cliente verá solo sus iniciales.

   → **«Marcar como contratado»** → «… 1 de 2 cubiertas». Al candidato le llega «¡Felicidades! La empresa te contrató»
   con su fecha de ingreso, y en *Mi avance* ve todos los pasos completos.

   ![Cambiar de etapa](guia/img/16a-etapas.png)
   ![Contratar: fecha de ingreso, documentos faltantes y la otra postulación](guia/img/16-contratar.png)

7. ☐ El candidato contratado **no** tiene ningún botón para pasarlo a Nómina: su proceso termina aquí.
8. ☐ Como **Administrador**, *Mover a…* desde *Contratado* pide un motivo y avisa que la vacante puede volver a *En
   proceso* (corregir una contratación por error). Un Reclutador no puede sacar a nadie de *Contratado*.

### 4.9 ¿Se presentó? y cierre de la vacante

1. ☐ Desde la fecha de ingreso, el perfil del contratado pregunta **«¿Se presentó a su ingreso?»** con **Ingreso
   confirmado** / **No se presentó**. Desde el día siguiente también aparece primero en *Mi día* y en la campana (al
   reclutador y al líder).

   ![¿Se presentó a su ingreso?](guia/img/16b-se-presento.png)

2. ☐ **Ingreso confirmado** → «Ingreso confirmado el …»; queda en la *Actividad* de la vacante.
3. ☐ (Con otro contratado) **No se presentó** pide confirmación → pasa a *Descartado* («No se presentó a su
   ingreso»), la vacante vuelve a *En proceso* si faltan plazas, el cliente lo sabe en su resumen diario y al candidato
   no se le envía correo.
4. ☐ Con el segundo contratado la vacante queda **Cubierta**; *Datos de la vacante* muestra la *Fecha cubierta*. En el
   portal, el cliente ve «Cubierta · 2 de 2» y la fecha de ingreso de cada contratado.
5. ☐ Si quedan candidatos en proceso: **Más → «Cerrar a los demás (N)»** → los pasa a *Descartado* con el motivo
   «Vacante cubierta», cancela sus entrevistas y envía a cada uno el correo de cierre **sin el motivo** → «Se cerró 1
   postulación. Se envió 1 correo de cierre.»

   ![Cerrar a los demás](guia/img/16c-cerrar-demas.png)

6. ☐ El candidato cerrado ve en *Mi avance* «Concluido» (sin el motivo) y recibe «Gracias por tu interés: …»; si
   aceptó la bolsa de talento, el correo dice que conservan su perfil para otras vacantes.

### 4.10 Reportes de reclutamiento

*Reclutamiento → Reportes* (solo dueño o quien tenga el permiso)

1. ☐ **Rendimiento por reclutador** → cada reclutador y sus vacantes con **Capturados**, **Presentados (Apto)**,
   **Contratados**, **Conversión** (contratados entre presentados: un capturado que nunca llegó a *Apto* no la baja) y
   **Días para cubrir**. Cada vacante dice si el reclutador es **Líder** o **Apoyo** (como apoyo, sus números son solo
   los candidatos que él capturó) y la tabla cierra con **Total del periodo**. Filtre por cliente, reclutador y periodo (Este mes, Trimestre, Año en curso o fechas).
2. ☐ Revise también **Resumen de reclutamiento** (compara con el periodo anterior), **Vacantes abiertas y
   envejecimiento**, **Embudo por etapa**, **Fuentes de reclutamiento** (una fila por fuente del catálogo) y **Vacantes por cliente**.
3. ☐ **«Exportar Excel»** / **«Exportar PDF»** descargan el reporte.

![Reportes de reclutamiento](guia/img/14-reportes.png)

### 4.11 Bajas: reclutador y cliente

1. ☐ **Desactivar a un reclutador con trabajo en curso** (*Reclutadores →* el reclutador *→ Activo*, o *Usuarios →
   Desactivar usuario*): el diálogo «¿Desactivar a …?» lo resume («Lidera N vacantes y tiene N candidatos en proceso.»)
   y pide el **reclutador que recibe su trabajo** → **«Desactivar y reasignar»** → «…: inactivo; su trabajo se
   reasignó». Quien recibe queda como líder de sus vacantes y reclutador de sus candidatos en proceso, recibe un aviso
   y las entrevistas pendientes cambian de entrevistador. Los candidatos cerrados y las vacantes cubiertas o canceladas
   siguen a nombre de quien se fue. Sin otro reclutador activo, el diálogo lo dice y no lo desactiva.

   ![Desactivar a un reclutador y pasar su trabajo](guia/img/15d-desactivar-reclutador.png)

2. ☐ **Desactivar un cliente** (*Clientes →* el cliente *→ Editar → Activo* → **Guardar**): el diálogo «¿Desactivar a
   …?» dice qué vacantes tiene abiertas y qué usuarios en el portal, y ofrece **pausar sus vacantes** (motivo «Cliente
   inactivo») y **desactivar a sus usuarios del portal** (las dos opciones, apagadas de entrada).

   ![Desactivar un cliente](guia/img/10c-desactivar-cliente.png)

---

## 5. Negocio 2 · Servicios profesionales / Nómina

```mermaid
flowchart TD
  N1[5.1 Cliente de nómina: grupo, puestos y tarifas] --> N2[5.2 Alta de empleados]
  N2 --> N3[5.3 Horario y Calendario]
  N3 --> N4[5.4 Asistencia diaria]
  N4 --> N5[5.5 Incidencias]
  N5 --> N6[5.6 Prenómina: revisar, ajustar, pagar y archivo de Banco Azteca]
  N2 -->|sin cuenta| N7[5.7 Alta de tarjetas Banorte / Banregio]
  N6 --> N8[5.8 Reportes de nómina]
  N7 --> N8
```

> **Importante:** la Nómina se alimenta **solo** con «Alta de empleado». Los candidatos de Reclutamiento no pasan aquí.

### 5.1 Cliente de nómina

*Nómina → Clientes (nómina)*

1. ☐ Abra el cliente (el mismo de 4.1 o uno nuevo creado en *Reclutamiento → Clientes*) → **«Nuevo grupo»**: nombre,
   período **Semanal**, día de corte **Domingo**, horas por turno, hora de cierre de asistencia → «Grupo … guardado».
2. ☐ **«Nuevo puesto»** con sus tarifas (SD bolsillo, SD IMSS, costo por hora, bono) → «Puesto guardado».
3. ☐ **Bonos y conceptos** → active los que apliquen → «Conceptos guardados».
4. ☐ La lista «Clientes con proyectos activos» muestra el cliente con sus grupos y puestos.

![Cliente de nómina](guia/img/40-cliente-nomina.png)

### 5.2 Alta de empleados

*Nómina → Personal*

1. ☐ **«Alta de empleado»** → persona nueva (nombre, CURP, celular), grupo y puesto del paso 5.1, turno, fecha de
   ingreso hace una semana, **con una cuenta CLABE** → se abre el detalle del empleado.
2. ☐ Segunda **«Alta de empleado»** **sin cuenta** → elija «Solicitar tarjeta» Banorte → en la lista aparece
   «Tarjeta solicitada · Banorte».
3. ☐ Dé de alta 2 o 3 empleados más para tener una cuadrilla de prueba.
4. ☐ La columna *Documentos* y el filtro «Documentos incompletos» cuentan los documentos **entregados o validados**
   del expediente de empleado (en Reclutamiento solo cuentan los validados).

![Alta de empleado](guia/img/41-personal.png)

### 5.3 Horario, estatus y Calendario

1. ☐ En el primer empleado → pestaña **Horario** → un horario semanal en el sitio del cliente.
2. ☐ **«Cambiar estatus»** → *Vacaciones* de mañana a pasado mañana → la etiqueta «Vacaciones · dd/mm – dd/mm».
   (**Reactivar** las quita.)
3. ☐ *Nómina → Calendario* → vista semana / día / mes muestra el horario y las vacaciones.

![Calendario](guia/img/42-calendario.png)

### 5.4 Asistencia diaria

*Nómina → Asistencia*

1. ☐ Elija hoy y el sitio → **«Todos presentes»** → marque a una persona con **Falta** → **Guardar** →
   «Asistencia guardada · n persona(s)».
2. ☐ Después de la hora de cierre del grupo el día dice «Este día ya cerró». Para corregirlo: **«Cambiar»** en una
   persona, con un motivo → «Día corregido: el cambio quedó registrado».
3. ☐ Entre como el usuario «Prueba Asistencia» (3.4): solo ve Calendario y Asistencia.

> **Regla del negocio:** si un día no se captura, la persona **no trabajó**. Los días cerrados solo se corrigen con
> motivo, y queda registrado quién y por qué.

![Asistencia](guia/img/43-asistencia.png)

### 5.5 Incidencias

*Nómina → Incidencias*

1. ☐ **«Nueva incidencia»** → *Tiempo extra doble*, 2 horas, a un empleado de la semana actual → aparece en la lista.
2. ☐ Otra: un **Descuento** → aparece en la lista.

![Incidencias](guia/img/47-incidencias.png)

### 5.6 Prenómina

*Nómina → Prenómina*

La semana aparece sola en cuanto hay asistencia capturada en ella.

1. ☐ Elija el grupo y la semana actual → la tabla con una fila por empleado; la fila del tiempo extra refleja la
   incidencia de 5.5 y la falta de 5.4.
2. ☐ Haga clic en una celda de SUELDO → **desglose** del cálculo → **«Ajustar celda»** con un motivo → el total cambia
   exactamente por la diferencia.
3. ☐ **Excel** descarga la prenómina.
4. ☐ Cuando la semana cierra queda *En revisión* → **«Pagar»** → **«Generar archivos de pago»** → la semana queda
   *Pagada* y se descarga el archivo de **Banco Azteca**.
5. ☐ Después de subirlo al portal del banco → **«Marcar subido al banco»**.

![Prenómina](guia/img/44-prenomina.png)

> Para probar el pago sin esperar a que cierre la semana, capture asistencia de la **semana pasada** el primer día de
> pruebas.

### 5.7 Alta de tarjetas (Banorte / Banregio)

*Prenómina → Tarjetas*

1. ☐ **Por solicitar** → Banorte → el empleado sin cuenta de 5.2 → sucursal → **«Revisar»** lista lo que el banco pide
   (CURP, correo, calle, número, colonia, CP, RFC; la calle sin signos de puntuación).
2. ☐ **«Corregir en Personal»** → Persona → «Editar» → complete los datos → «Datos actualizados» → «Revisar» ya sale
   limpio.
3. ☐ **«Generar alta»** → «Alta Banorte generada: 1 persona» y se descarga el archivo.
4. ☐ **Lotes** → «Marcar subido al banco» → **«Tarjeta recibida»** con un número válido de 16 dígitos → «… la tarjeta
   ·NNNN es su cuenta principal».


### 5.8 Reportes de nómina

*Nómina → Reportes de nómina*

1. ☐ **Costo de nómina** → la semana pagada con el mismo total que la prenómina.
2. ☐ **Rotación** → las altas de 5.2.
3. ☐ **Tarjetas y cuentas** → la tarjeta de 5.7.
4. ☐ Cada reporte se descarga en Excel y PDF con las mismas cifras de la pantalla.

![Reportes de nómina](guia/img/46-reportes-nomina.png)

---

## 6. Reglas importantes

| Tema | Regla |
|---|---|
| **Dos negocios** | Reclutamiento y Nómina están separados. Un contratado es empleado del cliente; en Nómina solo hay «Alta de empleado». |
| **Una persona, un registro** | Si alguien ya existe (misma CURP o RFC), la plataforma lo encuentra y no lo duplica, en cualquiera de los dos negocios; con el mismo celular o correo, avisa. Una persona puede estar en varias vacantes; al contratarla, la plataforma **ofrece** cerrar las otras, nunca lo hace sola. |
| **Aviso de privacidad** | Versionado por público (candidatos y clientes) en *Catálogos*. Cada candidato y cliente lo acepta al entrar y de nuevo con cada versión. Es público y viaja, simplificado, en los correos de invitación. |
| **Consentimiento del candidato** | El cliente ve el nombre, sueldo ofrecido, entrevista y avance de documentos de un candidato solo desde *Apto* **y si el candidato lo autorizó**; si no, iniciales y «Pendiente de autorización del candidato». El candidato cambia sus autorizaciones en *Mi perfil → Mis autorizaciones*. |
| **Lo que ve el cliente** | Sus vacantes visibles con sus términos (puesto, horario, zona, sueldo, prestaciones, escolaridad); nunca sexo, edad, banco de pago, observaciones, documentos personales ni notas internas. Responde por candidato y recibe un resumen diario que puede apagar. |
| **Motivos** | No apto, Descartado, el rechazo de un documento y el «No me interesa» del cliente se eligen de una lista (*Catálogos*); «Otro» pide escribirlo. Salir de Apto, No apto o Descartado también pide motivo. El motivo queda en el historial y **nunca** se envía al candidato. |
| **Correos al candidato** | Postulación, entrevista (programada, cambiada, cancelada y recordatorio), documento rechazado, documentos pendientes, contratación y cierre («Gracias por tu interés», sin el motivo). El *Historial* guarda cuáles se enviaron. |
| **Documentos** | En Reclutamiento el porcentaje cuenta solo documentos **validados** y vigentes; la CURP o el NSS escritos no sustituyen el documento oficial. En Nómina → Personal cuentan los entregados o validados. |
| **Asistencia** | Se captura diario; lo no capturado cuenta como no trabajado; los días cerrados se corrigen con motivo. |
| **Cuentas bancarias** | Se guardan cifradas; en pantalla solo se ven los últimos 4 dígitos. |
| **Bajas** | Un reclutador con trabajo en curso solo se desactiva pasando su trabajo a otro. Un cliente desactivado puede pausar sus vacantes y apagar a sus usuarios del portal. |
| **Bancos** | La plataforma genera los archivos en el formato de cada banco; subirlos al portal bancario lo hace una persona. |
| **Reportes** | *Reportes de reclutamiento* solo para quien el dueño autorice. |
| **Pantallas pequeñas** | Todas las apps funcionan en celular. |

---

## 7. Cómo reportar un problema

Por cada problema envíen:

1. **App y pantalla** (ej. «Administración → Prenómina»).
2. **Qué hicieron** (el número de paso de esta guía ayuda mucho, ej. «5.6 paso 2»).
3. **Qué esperaban** y **qué pasó**.
4. **Captura de pantalla** y la hora aproximada.

---

## 8. Lista de verificación completa

| # | Sección | Resultado | Notas |
|---|---|---|---|
| 3.1 | Entrar | ☐ OK ☐ Falla | |
| 3.2 | Mi perfil y verificación en dos pasos | ☐ OK ☐ Falla | |
| 3.3 | Catálogos (motivos, fuentes, avisos de privacidad) | ☐ OK ☐ Falla | |
| 3.4 | Usuarios y permisos | ☐ OK ☐ Falla | |
| 4.1 | Cliente | ☐ OK ☐ Falla | |
| 4.2 | Vacante | ☐ OK ☐ Falla | |
| 4.3 | Reclutador | ☐ OK ☐ Falla | |
| 4.4 | Mi día de la reclutadora | ☐ OK ☐ Falla | |
| 4.5 | Candidato y Kanban | ☐ OK ☐ Falla | |
| 4.6 | App Candidatos | ☐ OK ☐ Falla | |
| 4.7 | App Clientes | ☐ OK ☐ Falla | |
| 4.8 | Documentos, Apto y contratación | ☐ OK ☐ Falla | |
| 4.9 | ¿Se presentó? y cierre de la vacante | ☐ OK ☐ Falla | |
| 4.10 | Reportes de reclutamiento | ☐ OK ☐ Falla | |
| 4.11 | Bajas: reclutador y cliente | ☐ OK ☐ Falla | |
| 5.1 | Cliente de nómina | ☐ OK ☐ Falla | |
| 5.2 | Alta de empleados | ☐ OK ☐ Falla | |
| 5.3 | Horario, estatus y Calendario | ☐ OK ☐ Falla | |
| 5.4 | Asistencia diaria | ☐ OK ☐ Falla | |
| 5.5 | Incidencias | ☐ OK ☐ Falla | |
| 5.6 | Prenómina | ☐ OK ☐ Falla | |
| 5.7 | Alta de tarjetas | ☐ OK ☐ Falla | |
| 5.8 | Reportes de nómina | ☐ OK ☐ Falla | |
