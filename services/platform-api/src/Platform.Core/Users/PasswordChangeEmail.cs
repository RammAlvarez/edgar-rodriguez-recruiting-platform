using System.Net;
using Platform.Core.Abstractions;

namespace Platform.Core.Users;

/// <summary>
/// PLAN D138 (UX inspection §2): «Cambiar contraseña» from staff «Mi perfil» emails the same one-time link to «Define tu
/// contraseña» that invitations use (D113). The email, not the open session, proves who asks.
/// </summary>
public static class PasswordChangeEmail
{
    public static EmailMessage Build(User user, string link)
    {
        const string note = "El enlace es de un solo uso y vence en una hora. Si no lo pediste, ignora este correo: tu contraseña no cambia.";
        var text = $"""
            Hola {user.DisplayName}:

            Para cambiar tu contraseña de Workforce Solutions, abre este enlace:

            {link}

            {note}
            """;
        static string e(string value) => WebUtility.HtmlEncode(value);
        var html = $"""
            <p>Hola {e(user.DisplayName)}:</p>
            <p>Para cambiar tu contraseña de Workforce Solutions, abre este enlace:</p>
            <p><a href="{e(link)}">Cambiar contraseña</a></p>
            <p style="color:#555">{e(note)}</p>
            """;
        return new EmailMessage(user.Email, "Cambia tu contraseña", html, text);
    }
}
