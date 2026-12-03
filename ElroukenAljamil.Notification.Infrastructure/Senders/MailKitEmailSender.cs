using ElroukenAljamil.Notification.Domain.Interfaces;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using MimeKit;

namespace ElroukenAljamil.Notification.Infrastructure.Senders
{
    public class MailKitEmailSender : IEmailSender
    {
        private readonly IConfiguration _config;

        public MailKitEmailSender(IConfiguration config) => _config = config;

        public async Task SendAsync(string toEmail, string toName, string subject, string htmlBody, CancellationToken ct = default)
        {
            var useMailpit = _config.GetValue<bool>("Smtp:UseMailpit", false);

            string host, fromEmail, fromName;
            int port;
            string? user, password;
            SecureSocketOptions socketOptions;

            if (useMailpit)
            {
                host        = _config["Smtp:Host"] ?? "localhost";
                port        = _config.GetValue<int>("Smtp:Port", 1025);
                fromEmail   = _config["Smtp:FromEmail"] ?? "noreply@elrouken.local";
                fromName    = _config["Smtp:FromName"] ?? "Elrouken Dev [TEST]";
                user        = null;
                password    = null;
                socketOptions = SecureSocketOptions.None;
            }
            else
            {
                host        = _config["Brevo:SmtpHost"] ?? "smtp-relay.brevo.com";
                port        = _config.GetValue<int>("Brevo:SmtpPort", 587);
                fromEmail   = _config["Brevo:FromEmail"] ?? "noreply@elrouken.tn";
                fromName    = _config["Brevo:FromName"] ?? "Elrouken Aljamil";
                user        = _config["Brevo:SmtpUser"];
                password    = _config["Brevo:SmtpPassword"];
                socketOptions = SecureSocketOptions.StartTls;
            }

            var message = new MimeMessage();
            message.From.Add(new MailboxAddress(fromName, fromEmail));
            message.To.Add(new MailboxAddress(toName, toEmail));
            message.Subject = subject;
            message.Body = new TextPart("html") { Text = htmlBody };

            using var client = new SmtpClient();
            await client.ConnectAsync(host, port, socketOptions, ct);
            if (user is not null && password is not null)
                await client.AuthenticateAsync(user, password, ct);
            await client.SendAsync(message, ct);
            await client.DisconnectAsync(true, ct);
        }
    }
}
