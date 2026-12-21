using System.Collections.Concurrent;
using Platform.Core.Abstractions;

namespace Platform.Tests.Support;

/// <summary>Keeps every email the API sends; <see cref="Fail"/> makes the next sends throw (provider down).</summary>
public sealed class FakeEmailSender : IEmailSender
{
    public ConcurrentQueue<EmailMessage> Sent { get; } = new();

    public bool Fail { get; set; }

    /// <summary>Only the sends this matches throw (one kind of email down, the rest going out).</summary>
    public Func<EmailMessage, bool>? FailIf { get; set; }

    /// <summary>Awaited before each send (a slow provider): lets a test act while a send is in flight.</summary>
    public Func<EmailMessage, Task>? Before { get; set; }

    public async Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        if (Before is { } before)
            await before(message);
        if (Fail || FailIf?.Invoke(message) == true)
            throw new HttpRequestException("provider down");
        Sent.Enqueue(message);
    }

    public IReadOnlyList<EmailMessage> To(string address) => Sent.Where(m => m.To == address).ToList();
}
