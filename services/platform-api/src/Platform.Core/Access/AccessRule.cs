using Platform.Core.Users;

namespace Platform.Core.Access;

/// <summary>
/// Route metadata from the permission matrix (DATA_MODEL §8): which roles may call the route and, for
/// Administradores, which delegated grant is required; <see cref="AllowsCandidate"/> lets a signed-in candidate (no users row,
/// PLAN D77) through as well; <see cref="AllowsAnonymous"/> lets anyone through, signed in or not (PLAN D130: only the public
/// aviso de privacidad). Every <c>/v1</c> route must carry exactly one.
/// </summary>
public sealed record AccessRule(IReadOnlySet<UserRole> Roles, PermissionModule? Grant = null, bool AllowsCandidate = false,
    bool AllowsAnonymous = false)
{
    /// <summary>
    /// Anyone, without a session (PLAN D130). Only for public reads that carry no personal data: today the current aviso de
    /// privacidad. A request with a bad token is still refused by the authentication middleware.
    /// </summary>
    public static AccessRule Anonymous { get; } =
        new(new HashSet<UserRole>(Enum.GetValues<UserRole>()), AllowsCandidate: true, AllowsAnonymous: true);

    /// <summary>Anyone signed in, candidates included (<c>/v1/me</c>).</summary>
    public static AccessRule AnySignedInUser { get; } =
        new(new HashSet<UserRole>(Enum.GetValues<UserRole>()), AllowsCandidate: true);

    /// <summary>Only a candidate, on their own data (Candidates app).</summary>
    public static AccessRule Candidate { get; } = new(new HashSet<UserRole>(), AllowsCandidate: true);

    public static AccessRule Administrator(PermissionModule? grant = null) =>
        new(new HashSet<UserRole> { UserRole.Administrator }, grant);

    public static AccessRule ForRoles(params UserRole[] roles) => new(roles.ToHashSet());
}

public static class AccessMessages
{
    public const string NotSignedIn = "Inicia sesión para continuar.";
    // Shared by staff, clients and candidates (the API cannot tell which app asked): check the email, then ask who invited you.
    public const string NoAccount =
        "Este correo no tiene acceso. Revisa que sea el mismo correo con el que te registraron o pide ayuda a quien te invitó.";
    public const string CandidateEmailShared =
        "Tu correo está registrado en más de una persona. Pide a tu reclutador que lo corrija para poder entrar.";
    public const string EmailNotVerified =
        "Confirma tu correo con el enlace de invitación (o restablece tu contraseña) para entrar.";
    public const string Inactive = "Tu cuenta está desactivada. Contacta al administrador.";
    public const string RoleNotAllowed = "No tienes permiso para esta sección.";
    public const string CoverModeAdminOnly = "Solo un Administrador puede cubrir a un reclutador.";
    public const string CoverModeTargetInvalid = "La persona que intentas cubrir no es un reclutador.";
    public const string CoverModeReadOnly =
        "Este reclutador está inactivo: en «Ver como reclutador» solo puedes consultar su historial, no hacer cambios.";

    public static string MissingGrant(PermissionModule module) => $"No tienes permiso de «{Label(module)}». Pídelo al administrador.";

    public static string Label(PermissionModule module) => module switch
    {
        PermissionModule.Recruiting => "Reclutamiento",
        PermissionModule.RecruitingReports => "Reportes de reclutamiento",
        PermissionModule.PayrollPrepayroll => "Prenómina",
        PermissionModule.PayrollAttendance => "Asistencia",
        PermissionModule.PayrollIncidents => "Incidencias",
        PermissionModule.PayrollStaff => "Personal",
        PermissionModule.PayrollPaymentFiles => "Archivos de pago",
        PermissionModule.PayrollCardRequests => "Solicitud de tarjetas",
        PermissionModule.Users => "Usuarios",
        _ => module.ToString(),
    };
}
