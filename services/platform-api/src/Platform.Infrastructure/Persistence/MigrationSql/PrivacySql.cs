namespace Platform.Infrastructure.Persistence.MigrationSql;

/// <summary>
/// DATA_MODEL §3.12, PLAN D128 (migration <c>PrivacyNotices</c>): version 1 of both avisos de privacidad (the texts are the
/// record in <c>docs/AVISO_DE_PRIVACIDAD_CANDIDATOS.md</c> and <c>docs/AVISO_DE_PRIVACIDAD_CLIENTES.md</c>; a test keeps them
/// equal), the trigger that keeps published versions immutable, and the acceptances stamped on <c>people</c> before this
/// migration carried over as acceptances of version 1.
/// </summary>
public static class PrivacySql
{
    /// <summary>Version 1 of each audience, published by nobody (the installation). Also re-inserted by the test reset.</summary>
    public const string Notices = """
        INSERT INTO platform.privacy_notices (audience, version, body, published_at, published_by) VALUES
        ('candidate', 1, $aviso$# Aviso de privacidad integral para candidatos

        **Versión temporal.** Este aviso se publica mientras el área legal revisa el texto definitivo. Los datos entre corchetes los completa el Administrador en *Catálogos → Avisos de privacidad*.

        ## 1. Quién es responsable de tus datos

        [RAZÓN SOCIAL], que opera con el nombre comercial Workforce Solutions (en adelante, «nosotros»), con domicilio en [DOMICILIO COMPLETO], es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP).

        Contacto de privacidad: [NOMBRE O ÁREA RESPONSABLE], correo [CORREO DE PRIVACIDAD], teléfono [TELÉFONO DE PRIVACIDAD].

        ## 2. Qué datos tratamos

        - **Identificación y contacto:** nombre completo, CURP, RFC, número de seguridad social (NSS), fecha y estado de nacimiento, si eres extranjero, domicilio, celular y correo electrónico.
        - **Laborales y académicos:** puesto al que te postulas, escolaridad, experiencia, la fuente por la que llegaste y lo que nos cuentes en las entrevistas.
        - **Patrimoniales:** el sueldo que se te ofrece para la vacante. Para tratarlo pedimos tu consentimiento expreso.
        - **Documentos:** las imágenes o PDF que subes (por ejemplo identificación oficial, comprobante de domicilio, acta de nacimiento, CURP, constancia de situación fiscal o de NSS).

        **Datos sensibles.** No te pedimos datos sensibles (salud, origen étnico, creencias, preferencia sexual, opiniones políticas, datos genéticos o biométricos). Si una vacante llegara a requerir un documento con datos de salud, te lo pediremos por separado y solo lo trataremos con tu consentimiento expreso y por escrito.

        Si alguien del equipo capturó tus datos antes de que entraras a la app (por ejemplo, de tu solicitud o de una llamada), este aviso también aplica a esos datos.

        ## 3. Para qué usamos tus datos

        **Finalidades necesarias** para tu proceso de reclutamiento:

        - Evaluar tu perfil para la vacante a la que te postulas.
        - Contactarte por correo, teléfono o mensaje sobre tu proceso.
        - Programar tus entrevistas y avisarte de cambios o recordatorios.
        - Revisar y validar tus documentos.
        - Presentarte a la empresa que ofrece la vacante, cuando tu perfil es seleccionado y lo autorizas (ver sección 4).
        - Avisarte el resultado y, si te contratan, tu fecha de ingreso.
        - Cumplir obligaciones legales y atender requerimientos de autoridades.

        **Finalidad adicional**, que puedes aceptar o no sin que afecte tu proceso:

        - Conservar tu perfil y tus documentos para ofrecerte otras vacantes en el futuro (bolsa de talento).

        No usamos tus datos para publicidad ni los vendemos.

        ## 4. Con quién compartimos tus datos

        - **La empresa que ofrece la vacante.** Antes de que te seleccionemos, solo ve tus iniciales, la fuente, la etapa y la fecha de tu postulación. Cuando te seleccionamos para presentarte, y **solo si lo autorizas** en este aviso, ve tu nombre completo, el sueldo ofrecido, la fecha y el lugar de tu entrevista y el porcentaje de tus documentos validados; si te contrata, también tu fecha de ingreso. **Nunca** ve tus documentos, tu domicilio, tu CURP, tu RFC, tu NSS ni tus datos de contacto. La empresa debe tratar esos datos solo para decidir tu contratación, con las mismas obligaciones que nosotros.
        - **Autoridades**, cuando una ley o una orden judicial lo exija; esto no requiere tu consentimiento (artículo 36 de la LFPDPPP).

        Nuestros proveedores de nube, almacenamiento y envío de correo procesan los datos solo por nuestra cuenta y bajo nuestras instrucciones; no son una transferencia.

        Si te contratan, trabajarás para la empresa de la vacante: tus datos no pasan a ninguna nómina nuestra.

        ## 5. Cómo protegemos tus datos

        - Tus documentos se guardan en un almacenamiento privado; solo el equipo de reclutamiento los consulta y **cada consulta queda registrada** con quién y cuándo.
        - Las cuentas del equipo están protegidas con contraseña y pueden usar verificación en dos pasos.
        - Esta app solo guarda en tu navegador lo necesario para mantener tu sesión; no usamos cookies de publicidad ni de rastreo.

        ## 6. Cuánto tiempo los conservamos

        Mientras dure tu proceso de reclutamiento. Cuando termina, los conservamos bloqueados (sin usarlos) solo durante los plazos que exige la ley y después los eliminamos. Si aceptaste la bolsa de talento, conservamos tu perfil hasta [PLAZO, por ejemplo 2 años] desde tu última postulación, salvo que nos pidas eliminarlo antes.

        ## 7. Tus derechos (ARCO) y cómo ejercerlos

        Puedes **acceder** a tus datos, **rectificarlos** si están mal, **cancelarlos** u **oponerte** a su uso, **revocar** tu consentimiento y **limitar** su uso o divulgación. Escríbenos a [CORREO DE PRIVACIDAD] con:

        1. Tu nombre y un correo o domicilio para responderte.
        2. Una copia de tu identificación (o la de tu representante y el documento que lo acredite).
        3. Qué datos y qué derecho quieres ejercer, con una descripción clara.
        4. Cualquier dato que nos ayude a encontrar tu información (por ejemplo, la vacante).

        Te respondemos en un máximo de **20 días hábiles** y, si procede, lo hacemos efectivo en los **15 días hábiles** siguientes. Es gratuito; solo podrían cobrarse costos de envío o copias. La revocación no tiene efectos hacia atrás, y si la haces sobre las finalidades necesarias ya no podremos continuar tu proceso.

        Puedes corregir tus datos de contacto y domicilio tú mismo en *Mi perfil*.

        ## 8. Cambios a este aviso

        Si cambiamos este aviso, te mostraremos la nueva versión al entrar a la app y te pediremos aceptarla de nuevo. La versión vigente siempre está publicada en la página «Aviso de privacidad» de esta app.

        ## 9. Autoridad

        Si consideras que no atendimos tu solicitud, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, autoridad de protección de datos personales.$aviso$, now(), NULL),
        ('client', 1, $aviso$# Aviso de privacidad integral para usuarios del Portal de clientes

        **Versión temporal.** Este aviso se publica mientras el área legal revisa el texto definitivo. Los datos entre corchetes los completa el Administrador en *Catálogos → Avisos de privacidad*.

        ## 1. Quién es responsable de tus datos

        [RAZÓN SOCIAL], que opera con el nombre comercial Workforce Solutions (en adelante, «nosotros»), con domicilio en [DOMICILIO COMPLETO], es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP).

        Contacto de privacidad: [NOMBRE O ÁREA RESPONSABLE], correo [CORREO DE PRIVACIDAD], teléfono [TELÉFONO DE PRIVACIDAD].

        ## 2. Qué datos tuyos tratamos

        Como contacto de una empresa cliente: tu nombre, la empresa para la que trabajas, tu puesto, tu correo y tu celular, los comentarios que escribes en el portal y el registro de tus accesos (fecha y hora). No tratamos datos sensibles ni patrimoniales tuyos.

        ## 3. Para qué los usamos

        **Finalidades necesarias** para el servicio de reclutamiento que contrató tu empresa:

        - Darte acceso al Portal de clientes con un enlace a tu correo.
        - Mostrarte el avance de las vacantes de tu empresa y enviarte avisos sobre ellas.
        - Recibir y responder tus comentarios y solicitudes sobre las vacantes y los candidatos.
        - Llevar un registro de accesos por seguridad.

        No usamos tus datos para publicidad ni los vendemos.

        ## 4. Con quién los compartimos

        No transferimos tus datos a terceros, salvo a autoridades cuando una ley o una orden judicial lo exija (artículo 36 de la LFPDPPP). Nuestros proveedores de nube y envío de correo los procesan solo por nuestra cuenta; no son una transferencia.

        ## 5. Los datos de los candidatos que ves

        En el portal ves datos personales de candidatos: sus iniciales mientras están en proceso y, cuando los presentamos y ellos lo autorizan, su nombre completo, el sueldo ofrecido, su entrevista, el porcentaje de documentos validados y su fecha de ingreso. Al aceptar este aviso te comprometes, en nombre de tu empresa, a:

        - Usarlos **solo** para decidir y gestionar la contratación de esa vacante.
        - No copiarlos, compartirlos ni conservarlos fuera de ese fin.
        - Tratarlos con las mismas obligaciones que nosotros tenemos frente a los candidatos (artículo 35 de la LFPDPPP).

        ## 6. Cuánto tiempo los conservamos

        Mientras tengas acceso al portal y dure la relación con tu empresa; después, bloqueados durante los plazos que exige la ley, y luego los eliminamos.

        ## 7. Tus derechos (ARCO) y cómo ejercerlos

        Puedes **acceder** a tus datos, **rectificarlos**, **cancelarlos**, **oponerte** a su uso, **revocar** tu consentimiento y **limitar** su uso o divulgación escribiendo a [CORREO DE PRIVACIDAD] con tu nombre, un medio para responderte, copia de tu identificación (o la de tu representante y su acreditación), qué datos y qué derecho quieres ejercer y la empresa a la que perteneces.

        Respondemos en un máximo de **20 días hábiles** y, si procede, lo hacemos efectivo en los **15 días hábiles** siguientes. Es gratuito. Si revocas tu consentimiento o cancelas tus datos, ya no podrás usar el portal; otra persona de tu empresa puede recibir el acceso.

        ## 8. Cambios a este aviso

        Si cambiamos este aviso, te mostraremos la nueva versión al entrar al portal y te pediremos aceptarla de nuevo. La versión vigente siempre está publicada en la página «Aviso de privacidad» del portal.

        ## 9. Autoridad

        Si consideras que no atendimos tu solicitud, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, autoridad de protección de datos personales.$aviso$, now(), NULL);
        """;

    public const string Up = """
        -- A published version is never edited nor removed: a change is a new version (PLAN D128).
        CREATE FUNCTION platform.privacy_notices_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'privacy_notices: a published version cannot be changed; publish a new one';
        END $$;
        CREATE TRIGGER tr_privacy_notices_immutable BEFORE UPDATE OR DELETE ON platform.privacy_notices
            FOR EACH ROW EXECUTE FUNCTION platform.privacy_notices_immutable();

        -- Candidates who accepted the earlier summary (stamped on people) keep it as an acceptance of version 1. That summary
        -- already told them the company sees their name, sueldo, interview and documents once selected, so the transfer
        -- consent is carried over; the bolsa de talento was never offered (PLAN D129).
        INSERT INTO platform.privacy_notice_acceptances (notice_id, person_id, accepted_at, data_use, client_transfer, talent_pool)
        SELECT n.uid, p.uid, p.privacy_notice_accepted_at, true, true, false
        FROM platform.people p
        JOIN platform.privacy_notices n ON n.audience = 'candidate' AND n.version = 1
        WHERE p.privacy_notice_accepted_at IS NOT NULL;
        """;

    public const string Down = """
        DROP TRIGGER tr_privacy_notices_immutable ON platform.privacy_notices;
        DROP FUNCTION platform.privacy_notices_immutable();
        """;
}
