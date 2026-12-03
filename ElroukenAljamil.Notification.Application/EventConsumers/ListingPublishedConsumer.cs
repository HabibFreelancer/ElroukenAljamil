using ElroukenAljamil.BuildingBlocks.EventBus.Events.Listings;
using ElroukenAljamil.Notification.Application.Commands.SendNotification;
using ElroukenAljamil.Notification.Domain.Enums;
using MassTransit;
using MediatR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Notification.Application.EventConsumers
{
    public class ListingPublishedConsumer : IConsumer<ListingPublishedEvent>
    {
        private readonly IMediator _mediator;
        private readonly IConfiguration _configuration;
        private readonly ILogger<ListingPublishedConsumer> _logger;

        public ListingPublishedConsumer(IMediator mediator, IConfiguration configuration, ILogger<ListingPublishedConsumer> logger)
        {
            _mediator = mediator;
            _configuration = configuration;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<ListingPublishedEvent> context)
        {
            var msg = context.Message;

            var emailEnabled = _configuration.GetValue<bool>("Notifications:ListingPublishedEmailEnabled", true);
            if (!emailEnabled)
            {
                _logger.LogInformation("Email ListingPublished désactivé par configuration — annonce {ListingId}", msg.ListingId);
                return;
            }

            _logger.LogInformation("Envoi email confirmation dépôt annonce {ListingId} à vendeur {SellerId}", msg.ListingId, msg.SellerId);

            var templateData = new Dictionary<string, object>
            {
                ["seller_name"]        = msg.SellerName,
                ["listing_title"]      = msg.Title,
                ["listing_category"]   = msg.Category,
                ["listing_description"] = msg.Description.Length > 300 ? msg.Description[..300] + "..." : msg.Description,
                ["listing_price"]      = msg.Price,
                ["listing_city"]       = msg.City ?? "",
                ["listing_id"]         = msg.ListingId
            };

            var testEmailEnabled = _configuration.GetValue<bool>("Notifications:TestEmail:Enabled", false);
            var recipientOverride = testEmailEnabled
                ? _configuration["Notifications:TestEmail:Address"]
                : null;

            if (testEmailEnabled)
                _logger.LogWarning("[TEST MODE] Email redirigé vers {TestEmail} au lieu du vendeur {SellerId}", recipientOverride, msg.SellerId);

            await _mediator.Send(new SendNotificationCommand(
                RecipientId:  msg.SellerId,
                Type:         NotificationType.ListingPublished,
                Language:     "fr",
                TemplateData: templateData,
                RecipientEmailOverride: recipientOverride
            ), context.CancellationToken);
        }
    }
}
