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

1. ☐ **Días festivos** → «Agregar festivos de ley 2026» → aparecen los festivos oficiales. Repítalo con 2027.
2. ☐ **Prestaciones** → agregue «Bono de asistencia» → aparece en la lista.
3. ☐ Agréguela otra vez → «Ya existe una prestación con ese nombre.»
4. ☐ **Tipos de documento** → agregue «Constancia médica», marque que vence y ponga vigencia de 365 días → aparece en
   la lista.

   ![Catálogos: Tipos de documento](guia/img/03-catalogos.png)

5. ☐ **Motivos de No apto** → agregue «No tiene licencia de manejo» → aparece en la lista y se ofrece al mover un
   candidato a *No apto*.

   ![Catálogos: Motivos de No apto](guia/img/03b-catalogos-motivos.png)

6. ☐ **Fuentes de reclutamiento** → agregue «Radio» → se ofrece en «Fuente» al capturar un candidato.

   ![Catálogos: Fuentes de reclutamiento](guia/img/03d-catalogos-fuentes.png)

7. ☐ **Avisos de privacidad** → elija **Candidatos** → ve la *Versión vigente*, quién y cuándo la publicó, y la etiqueta
   **«Faltan datos por completar»**.
8. ☐ Reemplace los datos entre corchetes (razón social, domicilio, correo de privacidad…) → **«Vista previa»** → el
   aviso se ve completo.
9. ☐ **«Publicar nueva versión»** → confirme «¿Publicar la versión 2?» → «Versión 2 publicada».
10. ☐ Repita los pasos 7 a 9 con **Clientes**.

![Catálogos: Avisos de privacidad](guia/img/03c-catalogos-aviso.png)

> **Importante:** el aviso que viene de entrada es **provisional**. Publiquen el texto revisado por su abogado antes de
> invitar a candidatos y clientes reales.

> **Detalles**
>
> - **Tipos de documento:** la columna *Se pide a* dice *Ambos*, *Candidatos* o *Empleados*. No se aceptan nombres
>   repetidos, aunque cambien acentos o mayúsculas.
> - **Motivos:** hay cuatro listas: *No apto*, *Descartado*, *rechazo de documento* y *«No me interesa» (cliente)*. Todas
>   terminan en **«Otro»**, que pide escribir el motivo. Los que usa la plataforma («Contratado en otra vacante»,
>   «Vacante cubierta», «No se presentó a su ingreso») no se renombran ni se apagan.
> - **Fuentes:** *Referido* pide «Referido por» y *Otro* pide «¿Cuál?»; estas dos no se renombran ni se apagan. Una
>   fuente apagada deja de ofrecerse, pero los candidatos que la tienen la conservan.
> - **Avisos:** una versión publicada no se edita; cada cambio es otra versión y el *Historial* las guarda todas. Al
>   publicar una nueva, cada candidato o cliente la acepta en su siguiente visita («Cambiamos el aviso; léelo y acéptalo
>   de nuevo para continuar.»).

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

1. ☐ **«Nueva vacante»** → se abre un panel. Capture cliente, zona, puesto (ej. Auxiliar de limpieza), vacantes
   solicitadas: 2, sueldo mensual, horario, **banco de pago**, documentos requeridos, sexo y edad.
2. ☐ En prestaciones, agregue «Bono de asistencia» a las que ya vienen marcadas.
3. ☐ Deje marcado **«Visible en el portal del cliente»** → **Guardar** → «Vacante creada», estatus *Abierta*.

   ![Panel «Nueva vacante»](guia/img/11b-nueva-vacante.png)

4. ☐ Vuelva a la lista → la vacante aparece con cliente, puesto, prioridad, estatus, **Contratados «0 de 2»**, días
   abierta y líder. También está en la pestaña *Vacantes* del cliente.
5. ☐ Abra la vacante → arriba ve su estatus, la etiqueta **«Visible para el cliente · N usuarios»**, sus datos y los
   botones **Asignar reclutador**, **Editar** y **Más**.
6. ☐ Revise que estén las pestañas **Pipeline**, **Candidatos**, **Documentos requeridos**, **Comentarios del cliente**,
   **Actividad** y **Datos de la vacante**.

   ![Detalle de la vacante](guia/img/11-vacante.png)

7. ☐ Pestaña **Datos de la vacante** → fecha de solicitud, fecha cubierta, horario, prestaciones, banco de pago,
   escolaridad, experiencia, sexo / edad (interno) y observaciones.

   ![Datos de la vacante](guia/img/11d-datos-vacante.png)

8. ☐ **Más → Duplicar vacante** → se abre «Nueva vacante (copia)» con todo lleno y **oculta** al cliente. Nada se guarda
   hasta **Guardar**.
9. ☐ Con esa copia guardada, **Más → Pausar** → pide un motivo y dice qué pasa con los candidatos y las entrevistas.
10. ☐ En la misma copia, **Más → Cancelar vacante** → pide un motivo → queda cancelada.

![Menú «Más» de la vacante](guia/img/11c-mas.png)

> **Detalles**
>
> - **Banco de pago** es el banco en que el cliente paga la nómina.
> - **Sexo y edad** son internos: el cliente no los ve.
> - **Oculta:** solo una vacante oculta al cliente lleva la etiqueta **«Oculta»** en la lista; en su detalle dice
>   «Oculta al cliente».
> - **Nombre:** es «CLIENTE – Puesto». Una segunda vacante del mismo cliente y puesto se distingue con « · #2», solo para
>   el equipo.
> - **Pausar o cancelar:** el cliente ve el motivo. Al cancelar, cada candidato en proceso recibe un correo breve. Una
>   vacante *Cubierta* no se pausa ni se cancela.

### 4.3 Reclutador

*Reclutamiento → Reclutadores*

1. ☐ **«Invitar reclutador»** con el correo de reclutador y su **celular** (el rol ya viene elegido) → «Invitación
   enviada a …».
2. ☐ En una ventana de incógnito, abra el correo «Tu acceso a Workforce Solutions» → «Define tu contraseña» → entra
   directo a **Mi día**.
3. ☐ De vuelta como dueño, abra al reclutador → ve sus vacantes asignadas y los indicadores **Capturados**,
   **Presentados (Apto)**, **Contratados** y **Conversión**.

   ![Detalle del reclutador](guia/img/15-reclutador.png)

4. ☐ **«Asignar vacante»** → elija la vacante de 4.2 y **Líder** → el reclutador recibe en la campana 🔔 «Te asignaron
   … como líder».

   ![Asignar reclutador desde la vacante](guia/img/15b-asignar-reclutador.png)

5. ☐ **«Ver como reclutador»** → entra a **su Mi día** y la barra de arriba dice «Viendo como … · estás cubriendo su
   trabajo; lo que hagas queda registrado a tu nombre».
6. ☐ **«Salir»** → regresa a su propia sesión.

![Ver como reclutador: su Mi día](guia/img/15c-ver-como.png)

> **Detalles**
>
> - **Asignar** también se puede desde la vacante, con **«Asignar reclutador»**. Si ya tenía líder, el diálogo dice a
>   quién reemplaza.
> - En *Vacantes asignadas*, el menú **⋮** de cada fila tiene **Hacer líder** y **Quitar de la vacante**.
> - **Viendo como reclutador**, el menú se reduce a *Mi día*, *Mis vacantes* y *Mis candidatos*; su campana dice «Avisos
>   de … · Solo lectura» y las notas que escriba dicen «(cubriendo a …)».

### 4.4 Mi día de la reclutadora

**Quién:** el reclutador (o el dueño con «Ver como reclutador»). Algunas secciones se llenan conforme avance en 4.5 a 4.9.

1. ☐ Entre → abre en **Mi día**, con los pendientes agrupados y el número de cada grupo.
2. ☐ Haga clic en una fila → se abre el candidato o la vacante en la pestaña correcta.
3. ☐ En una entrevista que ya pasó, elija **«Asistió»** o **«No se presentó»** en la misma fila → el resultado se guarda y
   se propone el siguiente paso.

   ![Mi día](guia/img/05b-mi-dia.png)

4. ☐ Abra la campana 🔔 → los avisos están agrupados por día.
5. ☐ Haga clic en «… subió Identificación oficial» → se abre el perfil en la pestaña **Documentos**.

   ![Campana con avisos](guia/img/05c-campana.png)

6. ☐ **Mis vacantes** → abre en **«Activas»**; con «Todos» en *Estatus* aparecen también las cubiertas.
7. ☐ **Mis candidatos** → abre en **«Activas»**; con «Todas» en *Postulaciones* aparecen también los contratados.

**Qué significa cada grupo de Mi día**

| Grupo | Qué hay que hacer |
|---|---|
| **¿Se presentó?** | Confirmar si el contratado llegó a su ingreso (4.9). Solo aparece cuando aplica. |
| **Entrevistas de hoy y mañana** | Prepararlas. El entrevistador solo aparece si es otra persona. |
| **Entrevistas sin resultado** | Marcar *Asistió* o *No se presentó*. |
| **Documentos por revisar** | Validar o rechazar (4.8). |
| **Comentarios del cliente sin responder** | Responder con una respuesta visible para el cliente. |
| **Respuestas del cliente** | Mover al candidato o programar la entrevista. |
| **Candidatos detenidos** | Dar seguimiento: llevan 5 días o más sin cambio de etapa. |
| **Pendientes de autorización** | El candidato aún no autoriza compartir sus datos con el cliente. |

> **Detalles**
>
> - Después de *Asistió* se propone Apto / No apto; después de *No se presentó*, Reprogramar / Descartar.
> - Al validar o rechazar un documento, su aviso queda leído para todos. Al responder al cliente con un comentario
>   visible, sus comentarios en esa vacante también.
> - Si un documento rechazado se sube de nuevo, el aviso dice «… volvió a subir … (antes rechazado)».
> - *Mis vacantes* tiene la columna *Mi rol*; *Mis candidatos*, los días en la etapa y la última actividad.

### 4.5 Candidato y Kanban

*Vacante → pestaña Pipeline*

**Capturar**

1. ☐ **«Nuevo candidato»** → escriba al menos 3 caracteres en **Buscar persona ya capturada** → si no existe, ofrece **«No
   encontramos a nadie con «…». Crear nueva persona»**.
2. ☐ Elija crearla → el panel abre con lo que escribió ya puesto. Capture el correo de candidato1, la **fuente** y el
   sueldo ofrecido.
3. ☐ **Guardar** → la tarjeta aparece en **Nuevo**, la vacante pasa a *En proceso* y el aviso dice a qué correo se le
   escribió («Tu postulación: …»).
4. ☐ Capture a candidato2 y a otra persona con **«Guardar y capturar otro»** → el panel se queda abierto con la misma
   vacante, fuente y sueldo.

   ![Panel «Nuevo candidato»](guia/img/12b-nuevo-candidato.png)

**Mover por las etapas**

5. ☐ Revise el tablero → columnas **Nuevo**, **Contactado**, **Entrevista**, **Apto**, **Contratado** y **«Cerrados»**
   (No apto y Descartado), que se abre con **Ver (n)**.

   ![Pipeline con la columna Cerrados abierta](guia/img/12-pipeline.png)

6. ☐ **Arrastre** una tarjeta a **Contactado** → cambia de columna.
7. ☐ Mueva otra con los tres puntos → **«Mover a…»** → mismo resultado sin arrastrar.

   ![«Mover a…» en una tarjeta](guia/img/12e-mover-a.png)

8. ☐ Suelte una tarjeta en **Entrevista** → se abre **«Programar entrevista de …»**, con usted como entrevistador y el
   sitio del cliente como *Lugar*.
9. ☐ Elija **Fecha** y **Hora** → **Guardar** → al candidato le llega «Tu entrevista: …».

   ![Programar entrevista al soltar en Entrevista](guia/img/12d-programar-entrevista.png)

10. ☐ Mueva a la tercera persona a **No apto** → elija un **motivo de la lista** → «Marcar como no apto» → la tarjeta pasa
    a *Cerrados* y le llega un correo de cierre **sin el motivo**.

    ![Motivo de la lista al mover a No apto](guia/img/12c-motivo.png)

**Trabajar en el perfil**

11. ☐ **«Ver perfil»** → el perfil se abre en un panel sobre el Pipeline. «Cerrar perfil» o Esc para volver.

    ![Perfil del candidato](guia/img/13-candidato.png)

12. ☐ Pestaña **Entrevistas** → **Editar** la hora → al candidato le llega «Cambió tu entrevista: …».

    ![Entrevistas del candidato](guia/img/13b-entrevistas.png)

13. ☐ **Notas internas** → escriba una nota con un título y una lista → **Guardar nota** → aparece arriba con su nombre y
    fecha.
14. ☐ **«Resumen para el cliente»** → **Escribir** → «2 años como auxiliar de limpieza; disponible para el turno
    matutino» → **Guardar** → «Resumen guardado».

    ![Resumen para el cliente](guia/img/13c-resumen-cliente.png)

15. ☐ Pestaña **Historial** → cada cambio de etapa con fecha, autor y motivo, y los correos que se le enviaron.

> **Detalles: captura**
>
> - La búsqueda acepta nombre, CURP o celular, y sirve para reutilizar a una persona ya capturada.
> - En *Fuente*, «Otro» pide «¿Cuál?» y «Referido» pide «Referido por».
> - Con la misma CURP o RFC, el panel avisa «Ya existe una persona con esa CURP» y ofrece **«Usar esta persona»**. Con el
>   mismo celular o correo solo avisa.
> - Si la persona ya está en proceso en otra vacante, avisa «Ya está en proceso en … con …» sin bloquear, y el perfil
>   muestra la tarjeta **«Otras postulaciones»**.
> - Si falta un dato, el cursor va a ese campo. **Cancelar** con datos escritos pregunta antes de descartarlos.

> **Detalles: tarjetas y entrevistas**
>
> - Cada tarjeta dice «en esta etapa N d» y, si aplica, «Pendiente de autorización» y la respuesta del cliente («Le
>   interesa al cliente», «No le interesa al cliente»).
> - *Entrevistador* puede ser alguien del equipo o **«Con el cliente»**, con el *Contacto del cliente* que entrevista. La
>   hora se elige cada 30 minutos, de 7:00 a 21:30.
> - Si cierra el panel sin guardar, avisa «… quedó en Entrevista sin entrevista programada.» con **Programar**.
> - Cambiar la fecha, la hora o el lugar envía «Cambió tu entrevista: …»; marcarla *Cancelada*, «Se canceló tu
>   entrevista: …». El día anterior el candidato recibe un recordatorio.
> - Si la persona tiene otra entrevista a menos de una hora, se guarda con el aviso «Ojo: … ya tiene una entrevista el …».
> - Pasada la hora, la fila trae **«Asistió»** / **«No se presentó»** y propone el siguiente paso.

> **Detalles: perfil**
>
> - Muestra los datos personales (celular y correo son enlaces) y las pestañas **Documentos**, **Entrevistas** e
>   **Historial**. La etapa se cambia también con el botón de arriba a la derecha.
> - Las notas son internas, también las de la entrevista: ni el cliente ni el candidato las ven.
> - El cliente lee el resumen junto al nombre solo cuando el candidato es *Apto* y autorizó compartir sus datos.

### 4.6 App Candidatos

**Quién:** el candidato, desde su celular o computadora.

1. ☐ Abra el correo «Tu postulación: …» → lleva a la app. Escriba su correo → **«Enviar enlace»** → «Te enviamos un enlace a …».

   ![Entrar a Mi postulación](guia/img/20-entrar.png)
   ![Enlace enviado](guia/img/20-enlace-enviado.png)

2. ☐ Abra el enlace que le llega **en el mismo dispositivo** → aparece el **aviso de privacidad** con tres casillas.
3. ☐ Marque la **obligatoria** («He leído el aviso de privacidad y acepto…») → se activa **Continuar**.
4. ☐ Marque la de compartir sus datos («Autorizo que, cuando me seleccionen, la empresa de la vacante vea…») con
   *candidato1* y **no** con *candidato2* → así prueba los dos casos en 4.7. **Continuar**.

   ![Aviso de privacidad con sus autorizaciones](guia/img/20b-aviso.png)

5. ☐ **Mi avance** → la vacante, el avance en pasos (Recibida → Contactado → Entrevista → Seleccionado → Contratado), la
   entrevista pendiente y, en **«Te acompaña»**, los datos de su reclutador.

   ![Mi avance](guia/img/22-candidato-postulacion.png)

6. ☐ **Mi perfil** → escriba una CURP inválida → muestra el error en español.
7. ☐ Escriba una CURP válida → la fecha y el estado de nacimiento se llenan solos.
8. ☐ Complete RFC, NSS, celular y domicilio → **Guardar** → su reclutador recibe un aviso.

   ![Mi perfil](guia/img/20-candidato-perfil.png)

9. ☐ Más abajo, **Mis autorizaciones** → revise las dos casillas opcionales → **«Guardar autorizaciones»**.

   ![Mis autorizaciones](guia/img/20c-autorizaciones.png)

10. ☐ **Mis documentos** → **«Subir foto o PDF»** en INE (PDF) y en comprobante de domicilio (JPG; en el celular, con la
    cámara) → quedan **En revisión**.

    ![Mis documentos](guia/img/21-candidato-documentos.png)

> **Detalles**
>
> - Un enlace viejo o usado deja pedir uno nuevo.
> - **Obligatoria:** «He leído el aviso de privacidad y acepto el tratamiento de mis datos, incluido el sueldo ofrecido,
>   para las finalidades necesarias.»
> - **Opcional:** «Autorizo que, cuando me seleccionen, la empresa de la vacante vea mi nombre, el sueldo ofrecido, mi
>   entrevista y el avance de mis documentos.»
> - **Opcional:** «Acepto que conserven mi perfil para ofrecerme otras vacantes (bolsa de talento).»
> - Las dos opcionales se cambian cuando quiera en *Mis autorizaciones*.
> - La app se actualiza sola al volver a ella.
> - En *Mi perfil* hay «Soy extranjero(a)» para quien aplique. No hay ninguna sección de cuenta bancaria.
> - *Mis documentos* tiene una lista por cada postulación abierta, y el porcentaje cuenta solo los **validados**.
> - Escribir la CURP o el NSS en *Mi perfil* no basta: hay que subir el documento oficial.

### 4.7 App Clientes

**Quién:** el contacto del cliente. Para ver los dos casos del paso 4, primero mueva a candidato1 y candidato2 a *Apto*.

1. ☐ Abra el correo «Tu acceso al Portal de clientes» → escriba su correo → abra el enlace que le llega → la primera vez,
   acepte el **aviso de privacidad** y el compromiso de confidencialidad.
2. ☐ **Mis vacantes** → solo las vacantes visibles, con estatus, contratados de solicitados, días abierta,
   **Responsable**, candidatos por etapa y las novedades desde su última visita.

   ![Mis vacantes en el portal del cliente](guia/img/30a-cliente-vacantes.png)

3. ☐ Abra la vacante → **«Datos de la vacante»** muestra puesto, vacantes solicitadas, turno / horario, zona, sueldo,
   prestaciones y escolaridad. **No** aparecen sexo, edad, banco de pago ni observaciones internas.

   ![Datos de la vacante en el portal](guia/img/30c-cliente-datos-vacante.png)

4. ☐ **Candidatos** → compare a los dos: candidato1, que autorizó, aparece con su nombre; candidato2, con iniciales y
   «Pendiente de autorización del candidato».

   ![Vacante en el portal del cliente](guia/img/30-cliente-vacante.png)

5. ☐ En candidato1, elija **Agendar entrevista** → días, horarios y notas son opcionales → «Respuesta enviada. Le avisamos
   a …» y la tarjeta dice «Tu respuesta: …».

   ![Responder sobre un candidato: Agendar entrevista](guia/img/30d-cliente-respuesta.png)

6. ☐ En la App Administración → el reclutador recibe 🔔 «El cliente pide entrevista con …», y aparece en *Mi día →
   Respuestas del cliente* y en la tarjeta del Kanban.
7. ☐ De vuelta en el portal, escriba un comentario → **Enviar** → aparece en la conversación y en la pestaña
   **Comentarios**.

   ![Comentario del cliente](guia/img/30b-cliente-comentario.png)
   ![Comentarios](guia/img/31-cliente-comentarios.png)

8. ☐ Al día siguiente, revise el buzón → si hubo novedades, llegó **un correo por la mañana** («Novedades en tu vacante
   …»).

**Qué ve el cliente de cada candidato**

| | Antes de *Apto* | *Apto*, sin autorización | *Apto*, con autorización |
|---|---|---|---|
| Nombre | Iniciales | Iniciales | Completo |
| Etapa y fecha de captura | Sí | Sí | Sí |
| Resumen del reclutador, sueldo ofrecido, entrevista y % de documentos validados | No | No | Sí |
| Puede responder | No | No | Sí |

> **Detalles**
>
> - **Respuestas:** **Me interesa** se envía al momento; **Agendar entrevista** acepta días y notas; **No me interesa**
>   pide un motivo de la lista. Se pueden cambiar. No se responde sobre un candidato ya contratado ni en una vacante
>   cancelada.
> - La respuesta sigue en *Mi día* hasta que el reclutador mueva al candidato o programe la entrevista. «No me interesa»
>   llega como «Al cliente no le interesa …», con el motivo.
> - **Novedades:** «N candidatos sin revisar», «N mensajes nuevos» y la etiqueta **«Sin revisar»** en cada candidato que
>   llegó desde su última visita.
> - Una entrevista pasada dice «Entrevistado por el reclutador el …». Una vacante cubierta, «Cubierta en N días».
> - Un comentario puede ser *Sobre* un candidato. La fuente del candidato es interna.
> - **Resumen diario:** incluye candidatos presentados, mensajes del equipo, contrataciones y vacantes pausadas, canceladas
>   o cubiertas. Se apaga en el menú de su cuenta → **«Recibir resumen diario»**.

### 4.8 Documentos, Apto y contratación

**Revisar documentos**

1. ☐ Abra el perfil de candidato1 → muestra la CURP, RFC, NSS, domicilio y fecha de nacimiento que capturó en 4.6.
2. ☐ Pestaña **Documentos** → dice «N entregados · N validados» y el porcentaje.
3. ☐ **Validar** la INE → el documento se ve junto a «Vigente hasta». Capture la vigencia → queda *Validado*, con
   «Validado por … · fecha».

   ![Validar con el documento a la vista](guia/img/13e-validar-documento.png)

4. ☐ **Rechazar** el comprobante → elija «Ilegible» y comente «La foto salió borrosa» → «Documento rechazado. Se envió
   correo al candidato.»
5. ☐ En el buzón del candidato → llegó «Revisa tu documento: …», con el motivo; en la app puede volver a subirlo.
6. ☐ **«Correo al candidato» → «Recordar documentos pendientes»** → le llega la lista de lo que falta.

   ![Correo al candidato](guia/img/13d-correo-candidato.png)

**Responder al cliente**

7. ☐ En la **vacante**, pestaña **Comentarios del cliente** → responda el comentario de 4.7 con «Respuesta visible para el
   cliente» → aparece en el portal.

**Presentar y contratar**

8. ☐ Si no lo hizo en 4.7, mueva a los dos candidatos a **Apto** → candidato2 aparece en *Mi día → Pendientes de
   autorización*.
9. ☐ En candidato1, botón de etapa → **«Mover a Contratado»** → se abre **«Contratar a …»**.

   ![Cambiar de etapa](guia/img/16a-etapas.png)

10. ☐ Déjelo sin fecha → «Indica la fecha de ingreso.»
11. ☐ Ponga la fecha de ingreso de hoy → **«Marcar como contratado»** → «… 1 de 2 cubiertas».

    ![Contratar: fecha de ingreso, documentos faltantes y la otra postulación](guia/img/16-contratar.png)

12. ☐ En el buzón del candidato → llegó «¡Felicidades! La empresa te contrató» con su fecha de ingreso, y *Mi avance*
    muestra todos los pasos completos.
13. ☐ Revise su perfil → **no** hay ningún botón para pasarlo a Nómina: su proceso termina aquí.

> **Detalles**
>
> - Si la credencial solo trae el año, escríbalo en **«¿Solo trae el año?»** (2031 → 31/12/2031).
> - El motivo de rechazo sale de una lista («Ilegible», «Incompleto», «Vencido»…; «Otro» con texto). El **«Comentario para
>   la persona»** es opcional.
> - *Correo al candidato* también reenvía la invitación a Mi postulación.
> - En *Comentarios del cliente*, la otra opción de respuesta es una nota interna.
> - La fecha de ingreso no puede ser anterior a la captura.
> - Si faltan documentos obligatorios, el diálogo los **nombra** («Faltan N documentos obligatorios: …», «Sin revisar: …»)
>   pero deja contratar.
> - Si la persona está en proceso en otra vacante, ofrece **«Cerrar esa postulación (Descartado · Contratado en otra
>   vacante)»**, desmarcado. Su reclutador recibe un aviso en cualquier caso.
> - Si el candidato no autorizó compartir sus datos, el diálogo lo dice: el cliente verá solo sus iniciales.
> - **Contratación por error:** solo un **Administrador** puede sacar a alguien de *Contratado*, con un motivo; la vacante
>   puede volver a *En proceso*.

### 4.9 ¿Se presentó? y cierre de la vacante

**Antes de empezar:** capture dos candidatos más en la vacante (4.5). Los pasos 3, 4 y 6 usan personas distintas.

1. ☐ Desde la fecha de ingreso, abra el perfil del contratado → pregunta **«¿Se presentó a su ingreso?»**.

   ![¿Se presentó a su ingreso?](guia/img/16b-se-presento.png)

2. ☐ **Ingreso confirmado** → «Ingreso confirmado el …»; queda en la *Actividad* de la vacante.
3. ☐ Contrate a otra persona y elija **No se presentó** → pide confirmación → pasa a *Descartado* («No se presentó a su
   ingreso») y la vacante sigue o vuelve a *En proceso* si faltan plazas.
4. ☐ Contrate a alguien más, hasta llenar las 2 plazas → la vacante queda **Cubierta** y *Datos de la vacante* muestra la
   *Fecha cubierta*.
5. ☐ En el portal → el cliente ve «Cubierta · 2 de 2» y la fecha de ingreso de cada contratado.
6. ☐ Con algún candidato aún en proceso, **Más → «Cerrar a los demás (N)»** → «Se cerró 1 postulación. Se envió 1 correo
   de cierre.»

   ![Cerrar a los demás](guia/img/16c-cerrar-demas.png)

7. ☐ En la app del candidato cerrado → *Mi avance* dice «Concluido», sin el motivo, y le llegó «Gracias por tu interés:
   …».

> **Detalles**
>
> - Desde el día siguiente al ingreso, la pregunta aparece primero en *Mi día* y en la campana, al reclutador y al líder.
> - Cuando alguien no se presenta, el cliente lo sabe en su resumen diario y al candidato no se le envía correo.
> - *Cerrar a los demás* los pasa a *Descartado* con el motivo «Vacante cubierta», cancela sus entrevistas y les escribe
>   **sin el motivo**.
> - Si el candidato aceptó la bolsa de talento, el correo dice que conservan su perfil para otras vacantes.

### 4.10 Reportes de reclutamiento

*Reclutamiento → Reportes* (solo dueño o quien tenga el permiso)

1. ☐ **Rendimiento por reclutador** → cada reclutador y sus vacantes con **Capturados**, **Presentados (Apto)**,
   **Contratados**, **Conversión** y **Días para cubrir**; la tabla cierra con **Total del periodo**.
2. ☐ Filtre por cliente, reclutador y periodo (Este mes, Trimestre, Año en curso o fechas) → las cifras cambian.
3. ☐ Abra los demás: **Resumen de reclutamiento**, **Vacantes abiertas y envejecimiento**, **Embudo por etapa**, **Fuentes
   de reclutamiento** y **Vacantes por cliente**.
4. ☐ **«Exportar Excel»** y **«Exportar PDF»** → se descarga el reporte.

![Reportes de reclutamiento](guia/img/14-reportes.png)

> **Detalles**
>
> - **Conversión** es contratados entre presentados: un capturado que nunca llegó a *Apto* no la baja.
> - Cada vacante dice si el reclutador es **Líder** o **Apoyo**. Como apoyo, sus números son solo los candidatos que él
>   capturó.
> - *Resumen de reclutamiento* compara con el periodo anterior. *Fuentes* tiene una fila por fuente del catálogo.

### 4.11 Bajas: reclutador y cliente

1. ☐ *Reclutadores →* abra a un reclutador con trabajo en curso → apague **Activo** → «¿Desactivar a …?» resume su trabajo
   («Lidera N vacantes y tiene N candidatos en proceso.»).
2. ☐ Elija al **reclutador que recibe su trabajo** → **«Desactivar y reasignar»** → «…: inactivo; su trabajo se
   reasignó».

   ![Desactivar a un reclutador y pasar su trabajo](guia/img/15d-desactivar-reclutador.png)

3. ☐ *Clientes →* abra el cliente → **Editar** → apague **Activo** → **Guardar** → «¿Desactivar a …?» dice qué vacantes
   tiene abiertas y qué usuarios en el portal.

   ![Desactivar un cliente](guia/img/10c-desactivar-cliente.png)

> **Detalles**
>
> - Al reclutador también se le desactiva en *Usuarios → Desactivar usuario*. Sin otro reclutador activo, el diálogo lo
>   dice y no lo desactiva.
> - Quien recibe el trabajo queda como líder de sus vacantes, reclutador de sus candidatos en proceso y entrevistador de
>   sus entrevistas pendientes, y recibe un aviso. Los candidatos cerrados y las vacantes cubiertas o canceladas siguen a
>   nombre de quien se fue.
> - Al desactivar un cliente puede **pausar sus vacantes** (motivo «Cliente inactivo») y **desactivar a sus usuarios del
>   portal**. Las dos opciones vienen apagadas.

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

1. ☐ En **Período**, elija la semana actual de su grupo → una fila por empleado, con el tiempo extra de 5.5 y la falta de
   5.4.
2. ☐ Haga clic en un importe de SUELDO → se abre el **desglose** del cálculo.
3. ☐ **«Ajustar celda»** con un motivo → el total cambia exactamente por la diferencia.
4. ☐ **Excel** → se descarga la prenómina.
5. ☐ **«Cerrar captura»** → confirme → «Captura cerrada; el período está en revisión».
6. ☐ **«Pagar»** → **«Generar archivos de pago»** → la semana queda *Pagada* y se descarga el archivo de **Banco Azteca**.
7. ☐ Después de subirlo al portal del banco → **«Marcar subido al banco»**.

![Prenómina](guia/img/44-prenomina.png)

> **Detalles**
>
> - La semana pasa sola a *En revisión* cuando cierra su último día; **«Cerrar captura»** la adelanta. Al hacerlo, los días
>   sin captura quedan como **falta** y después solo se corrigen con «Cambiar» y un motivo.
> - Para no cerrar la semana en curso durante las pruebas, capture asistencia de la **semana pasada** el primer día y haga
>   con ella los pasos 5 a 7.
> - Una semana *Pagada* ya no cambia: las correcciones son un retroactivo en el siguiente período.
> - Si hay cuentas nuevas, el panel de pago avisa que se genera también un archivo de cuentas frecuentes: súbalo al banco
>   **primero**.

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
