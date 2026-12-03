using ElroukenAljamil.Notification.Domain.Entities;
using ElroukenAljamil.Notification.Domain.Enums;
using ElroukenAljamil.Notification.Domain.Interfaces;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using MimeKit;

namespace ElroukenAljamil.Notification.Infrastructure.Senders
{
    public class EmailSender : INotificationSender
    {
        private readonly IConfiguration _config;
        private readonly ILogger<EmailSender> _logger;

        public EmailSender(IConfiguration config, ILogger<EmailSender> logger)
        {
            _config = config;
            _logger = logger;
        }

        public NotificationChannel Channel => NotificationChannel.Email;

        public async Task SendAsync(NotificationRecord notification, CancellationToken ct = default)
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
                _logger.LogInformation("[MAILPIT] Envoi email vers {Recipient} via {Host}:{Port}", notification.Metadata, host, port);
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
                _logger.LogInformation("[BREVO] Envoi email vers {Recipient}", notification.Metadata);
            }

            try
            {
                var message = new MimeMessage();
                message.From.Add(new MailboxAddress(fromName, fromEmail));
                message.To.Add(new MailboxAddress("", notification.Metadata ?? ""));
                message.Subject = notification.Title;
                message.Body = new TextPart("html") { Text = notification.Body };

                using var client = new SmtpClient();
                await client.ConnectAsync(host, port, socketOptions, ct);
                if (user is not null && password is not null)
                    await client.AuthenticateAsync(user, password, ct);
                await client.SendAsync(message, ct);
                await client.DisconnectAsync(true, ct);

                _logger.LogInformation("Email notification {NotificationId} envoyé avec succès", notification.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Échec envoi email notification {NotificationId} à {Recipient}",
                    notification.Id, notification.Metadata);
                throw;
            }
        }
    }
}
