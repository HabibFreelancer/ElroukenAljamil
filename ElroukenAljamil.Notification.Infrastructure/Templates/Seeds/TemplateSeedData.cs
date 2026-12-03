using ElroukenAljamil.Notification.Domain.Entities;
using ElroukenAljamil.Notification.Domain.Enums;

namespace ElroukenAljamil.Notification.Infrastructure.Templates.Seeds
{
    public static class TemplateSeedData
    {
        public static IEnumerable<NotificationTemplate> GetTemplates()
        {
            // --- ListingPublished : Email ---
            yield return NotificationTemplate.Create(
                type: NotificationType.ListingPublished,
                channel: NotificationChannel.Email,
                titleTemplate: "Votre annonce \"{{ listing_title }}\" est en ligne !",
                bodyTemplate: """
                    <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:8px">
                      <h2 style="color:#e63946">Votre annonce est publiée avec succès !</h2>
                      <p>Bonjour <strong>{{ seller_name }}</strong>,</p>
                      <p>Votre annonce a été déposée et est maintenant visible par tous les utilisateurs.</p>
                      <table style="width:100%;border-collapse:collapse;margin:16px 0">
                        <tr><td style="padding:8px;background:#f9fafb;font-weight:bold;width:140px">Titre</td><td style="padding:8px">{{ listing_title }}</td></tr>
                        <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Catégorie</td><td style="padding:8px">{{ listing_category }}</td></tr>
                        <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Description</td><td style="padding:8px">{{ listing_description }}</td></tr>
                        <tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Prix</td><td style="padding:8px">{{ listing_price }} TND</td></tr>
                        {{ if listing_city != "" }}<tr><td style="padding:8px;background:#f9fafb;font-weight:bold">Ville</td><td style="padding:8px">{{ listing_city }}</td></tr>{{ end }}
                      </table>
                      <p style="color:#6b7280;font-size:13px">Merci de faire confiance à ElroukenAljamil.</p>
                    </div>
                    """,
                language: "fr");

            // --- ListingPublished : InApp ---
            yield return NotificationTemplate.Create(
                type: NotificationType.ListingPublished,
                channel: NotificationChannel.InApp,
                titleTemplate: "Annonce publiée : {{ listing_title }}",
                bodyTemplate: "Votre annonce \"{{ listing_title }}\" dans la catégorie {{ listing_category }} est maintenant en ligne.",
                language: "fr");
        }
    }
}
