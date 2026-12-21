namespace Platform.Infrastructure.Persistence.MigrationSql;

/// <summary>DATA_MODEL §4.1 (with E9): the "Cliente – Puesto" name of every vacante.</summary>
internal static class RecruitingSql
{
    public const string Up = """
        -- The solicitud date is appended when the client has more than one open / in-process vacante for the same puesto.
        CREATE VIEW platform.job_opening_display AS
        SELECT o.uid AS id,
               cl.short_name || ' – ' || o.position_name
               || CASE WHEN count(*) FILTER (WHERE o.status IN ('open', 'in_progress'))
                            OVER (PARTITION BY o.client_id, lower(o.position_name)) > 1
                       THEN ' · ' || to_char(o.requested_at, 'DD/MM/YYYY') ELSE '' END AS display_name
        FROM platform.job_openings o JOIN platform.clients cl ON cl.uid = o.client_id;
        """;

    public const string Down = """
        DROP VIEW platform.job_opening_display;
        """;

    /// <summary>
    /// PLAN D133 (audit E-5): a stable, staff-only marker. The second and later vacantes of one client for the same puesto
    /// (any status, by creation) get « · #2», « · #3»; the first keeps the plain name, and nothing comes and goes as another
    /// vacante opens or closes. <c>public_name</c> («Cliente – Puesto») is what candidates read; the client portal shows the
    /// puesto alone (<c>position_name</c>).
    /// </summary>
    public const string DisplayMarkerUp = """
        DROP VIEW platform.job_opening_display;
        CREATE VIEW platform.job_opening_display AS
        SELECT o.uid AS id,
               cl.short_name || ' – ' || o.position_name
               || CASE WHEN row_number() OVER (PARTITION BY o.client_id, lower(o.position_name) ORDER BY o.id) > 1
                       THEN ' · #' || row_number() OVER (PARTITION BY o.client_id, lower(o.position_name) ORDER BY o.id)
                       ELSE '' END AS display_name,
               cl.short_name || ' – ' || o.position_name AS public_name,
               o.position_name
        FROM platform.job_openings o JOIN platform.clients cl ON cl.uid = o.client_id;
        """;

    public const string DisplayMarkerDown = """
        DROP VIEW platform.job_opening_display;
        """ + Up;
}
