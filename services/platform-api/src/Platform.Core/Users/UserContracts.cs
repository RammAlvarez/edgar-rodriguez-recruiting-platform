using FluentValidation;
using Platform.Core.Access;
using Platform.Core.Http;

namespace Platform.Core.Users;

public sealed record UserDto(
    Guid Id,
    string DisplayName,
    string Email,
    UserRole Role,
    Guid? ClientId,
    string? ClientName,
    bool MfaRequired,
    bool IsActive,
    DateTimeOffset? LastLoginAt,
    DateTimeOffset? InvitedAt,
    DateTimeOffset? AcceptedAt,
    IReadOnlyList<GrantDto> Grants,
    bool MfaEnabled,
    string? Phone);

/// <summary><see cref="InvitationSent"/> is false when the user was created but the email could not be sent (retry with «Reenviar invitación»).</summary>
public sealed record InviteResultDto(UserDto User, bool InvitationSent);

/// <summary>
/// «Invitar usuario» (SPEC §6). <see cref="Grants"/> only for Administradores; null = the defaults of a new Administrador
/// (everything except Reportes). <see cref="ClientContactId"/> links the contact invited from a client's Contactos tab.
/// </summary>
/// <summary><see cref="Phone"/>: the staff member's celular, shown to clients and candidates (PLAN D104).</summary>
public sealed record InviteUserRequest(string Email, string DisplayName, UserRole Role, Guid? ClientId,
    IReadOnlyList<GrantDto>? Grants, Guid? ClientContactId, string? Phone = null);

/// <summary>«Editar usuario»: same fields plus Activo and Requerir MFA. <see cref="Grants"/> replaces the set (Administradores).</summary>
/// <remarks>
/// <see cref="Phone"/>: null keeps the stored celular, an empty string clears it (PLAN D104). <see cref="ReplacementRecruiterId"/>:
/// the active Reclutador who receives a Reclutador's vacantes and candidates when this edit deactivates her or changes her role;
/// required only when she has work (PLAN D122, <c>GET /users/{id}/workload</c>).
/// </remarks>
public sealed record UpdateUserRequest(string Email, string DisplayName, UserRole Role, Guid? ClientId, bool IsActive,
    bool MfaRequired, IReadOnlyList<GrantDto>? Grants, string? Phone = null, Guid? ReplacementRecruiterId = null);

/// <summary>An active Reclutador who can receive the work (PLAN D122).</summary>
public sealed record RecruiterOptionDto(Guid Id, string DisplayName);

/// <summary>
/// What deactivating this user would hand over (PLAN D122): the counts for the dialog, the suggested replacement (the only apoyo
/// of the vacantes she leads) and the active Reclutadores to choose from. All zero = nothing to reassign.
/// </summary>
public sealed record UserWorkloadDto(int LeadOpenings, int SupportOpenings, int OpenCandidates, int PendingInterviews,
    Guid? SuggestedReplacementId, IReadOnlyList<RecruiterOptionDto> Replacements);

/// <summary>«Mi perfil»: what a staff user edits about themselves (PLAN D104).</summary>
/// <summary><see cref="UnansweredCommentsDigest"/>: an Administrador's opt-in (PLAN D141); null leaves it unchanged.</summary>
public sealed record UpdateMyProfileRequest(string? Phone, bool? UnansweredCommentsDigest = null);

public static class UserMessages
{
    public const string NotFound = "El usuario no existe.";
    public const string EmailTaken = "Ya existe un usuario con ese correo.";
    public const string EmailLocked = "El usuario ya aceptó la invitación; su correo no se puede cambiar.";
    public const string Self = "No puedes cambiar tu propio rol, tus permisos ni desactivarte; pídelo a otro administrador.";
    public const string LastUsersAdmin = "Debe quedar al menos un Administrador activo con el permiso de Usuarios para todos los clientes.";
    public const string MorePowerful = "Este usuario tiene permisos que tú no tienes; solo puedes cambiar su nombre y el requisito de MFA.";
    public const string Inactive = "El usuario está desactivado; actívalo antes de reenviar la invitación.";
    public const string ReplacementRequired =
        "Este reclutador tiene vacantes o candidatos en proceso; elige qué reclutador los recibe.";
    public const string ReplacementInvalid = "Elige otro reclutador activo para recibir su trabajo.";

    public static string CannotGrant(PermissionModule module) =>
        $"No puedes otorgar ni quitar «{AccessMessages.Label(module)}» porque tú no tienes ese permiso para esos clientes.";
}

internal static class UserRules
{
    /// <summary>Delegated grants that never take a client scope (PLAN D67).</summary>
    public static readonly IReadOnlySet<PermissionModule> AllClientsOnly =
        new HashSet<PermissionModule> { PermissionModule.Recruiting, PermissionModule.Users, PermissionModule.RecruitingReports };

    public static void UserFields<T>(this AbstractValidator<T> v, Func<T, string> email, Func<T, string> name,
        Func<T, UserRole> role, Func<T, Guid?> clientId, Func<T, IReadOnlyList<GrantDto>?> grants)
    {
        v.RuleFor(r => email(r)).NotEmpty().WithMessage("Introduce un correo válido.").EmailAddress()
            .WithMessage("Introduce un correo válido.").MaximumLength(120).WithMessage("Admite hasta 120 caracteres.").OverridePropertyName("email");
        v.RuleFor(r => name(r)).NotEmpty().WithMessage("El nombre es obligatorio.").MaximumLength(120).WithMessage("Admite hasta 120 caracteres.").OverridePropertyName("displayName");
        v.RuleFor(r => role(r)).IsInEnum().OverridePropertyName("role");
        v.RuleFor(r => clientId(r)).NotNull().When(r => role(r) == UserRole.Client)
            .WithMessage("Elige el cliente al que pertenece el usuario.").OverridePropertyName("clientId");
        v.RuleFor(r => clientId(r)).Null().When(r => role(r) != UserRole.Client)
            .WithMessage("Solo un usuario Cliente se vincula a un cliente.").OverridePropertyName("clientId");
        v.RuleFor(r => grants(r)).Must(g => g is null || g.Count == 0).When(r => role(r) != UserRole.Administrator)
            .WithMessage("Solo un Administrador tiene permisos delegados.").OverridePropertyName("grants");
        v.RuleFor(r => grants(r)!).Must(g => g.All(x => x.ClientId is null || !AllClientsOnly.Contains(x.Module)))
            .When(r => grants(r) is not null)
            .WithMessage("Los permisos de Reclutamiento, Usuarios y Reportes de reclutamiento aplican a todos los clientes.")
            .OverridePropertyName("grants");
        v.RuleForEach(r => grants(r)).Must(g => Enum.IsDefined(g.Module)).WithMessage("Permiso desconocido.")
            .OverridePropertyName("grants");
    }
}

internal sealed class InviteUserRequestValidator : AbstractValidator<InviteUserRequest>
{
    public InviteUserRequestValidator()
    {
        this.UserFields(r => r.Email, r => r.DisplayName, r => r.Role, r => r.ClientId, r => r.Grants);
        RuleFor(r => r.Phone).OptionalMobile();
    }
}

internal sealed class UpdateUserRequestValidator : AbstractValidator<UpdateUserRequest>
{
    public UpdateUserRequestValidator()
    {
        this.UserFields(r => r.Email, r => r.DisplayName, r => r.Role, r => r.ClientId, r => r.Grants);
        RuleFor(r => r.Phone).OptionalMobile().When(r => !string.IsNullOrWhiteSpace(r.Phone));
    }
}

internal sealed class UpdateMyProfileRequestValidator : AbstractValidator<UpdateMyProfileRequest>
{
    public UpdateMyProfileRequestValidator() => RuleFor(r => r.Phone).OptionalMobile();
}

/// <summary>The grant arithmetic behind «you can only hand out what you hold» (PLAN D67).</summary>
public static class GrantRules
{
    public static bool Covers(IEnumerable<Grant> holder, PermissionModule module, Guid? clientId) =>
        holder.Any(g => g.Module == module && (g.ClientId is null || g.ClientId == clientId));

    /// <summary>The first grant in the symmetric difference of <paramref name="before"/> and <paramref name="after"/> the caller does not hold.</summary>
    public static PermissionModule? FirstUncovered(IReadOnlyList<Grant> caller, IEnumerable<GrantDto> before, IEnumerable<GrantDto> after)
    {
        var a = before.ToHashSet();
        var b = after.ToHashSet();
        return a.Except(b).Concat(b.Except(a)).Where(g => !Covers(caller, g.Module, g.ClientId))
            .Select(g => (PermissionModule?)g.Module).FirstOrDefault();
    }
}
