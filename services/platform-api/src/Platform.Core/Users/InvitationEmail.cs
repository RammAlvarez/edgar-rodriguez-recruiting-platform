using System.Net;
using Platform.Core.Abstractions;

namespace Platform.Core.Users;

/// <summary>The invitation (SPEC §6, ARCHITECTURE §4.1 step 1): staff set a password; Cliente users sign in by email link.</summary>
public static class InvitationEmail
{
    /// <param name="appUrl">Where staff sign in once the password is set (Admin app).</param>
    public static EmailMessage Build(User user, string inviter, string link, string appUrl)
    {
        var role = user.Role switch
        {
            UserRole.Administrator => "Administrador",
            UserRole.Recruiter => "Reclutador",
            _ => "Cliente",
        };
        var (action, button, note) = user.Role == UserRole.Client
            ? ("Entra al portal de clientes con este correo; te enviaremos un enlace para iniciar sesión, sin contraseña.",
                "Abrir el portal", "")
            : ("Para entrar, define tu contraseña con el enlace siguiente.", "Definir contraseña",
                $"Después entra en {appUrl} con tu correo y esa contraseña. El enlace es de un solo uso y vence en una hora; si vence, pide que te reenvíen la invitación.");
        // A Cliente only ever sees the portal of their vacantes; staff see the company's name, never the payroll side (D101, D103).
        var product = user.Role == UserRole.Client ? "al Portal de clientes" : "a Workforce Solutions";
        // «como Cliente» says nothing to a client contact: only staff are told their role.
        var roleText = user.Role == UserRole.Client ? "" : $" como {role}";
        var roleHtml = user.Role == UserRole.Client ? "" : $" como <strong>{role}</strong>";
        var subject = user.Role == UserRole.Client
            ? "Tu acceso al Portal de clientes"
            : "Tu acceso a Workforce Solutions";
        var text = $"""
            Hola {user.DisplayName}:

            {inviter} te dio acceso {product}{roleText}.
            {action}

            {link}

            {note}
            """;
        static string e(string value) => WebUtility.HtmlEncode(value);
        var html = $"""
            <p>Hola {e(user.DisplayName)}:</p>
            <p>{e(inviter)} te dio acceso {e(product)}{roleHtml}.<br>{e(action)}</p>
            <p><a href="{e(link)}">{button}</a></p>
            <p style="color:#555">{e(note)}</p>
            """;
        return new EmailMessage(user.Email, subject, html, text);
    }
}
