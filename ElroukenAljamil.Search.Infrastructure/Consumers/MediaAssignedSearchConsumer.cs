using ElroukenAljamil.BuildingBlocks.EventBus.Events.Media;
using ElroukenAljamil.Search.Domain.Interfaces;
using MassTransit;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Search.Infrastructure.Consumers
{
    public class MediaAssignedSearchConsumer : IConsumer<MediaAssignedEvent>
    {
        private readonly ISearchRepository _searchRepository;
        private readonly ILogger<MediaAssignedSearchConsumer> _logger;

        public MediaAssignedSearchConsumer(
            ISearchRepository searchRepository,
            ILogger<MediaAssignedSearchConsumer> logger)
        {
            _searchRepository = searchRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<MediaAssignedEvent> context)
        {
            var message = context.Message;
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(30));

            var document = await _searchRepository.GetByIdAsync(message.ListingId, cts.Token);
            if (document is null)
            {
                _logger.LogWarning("Annonce {ListingId} introuvable dans l'index.", message.ListingId);
                return;
            }

            document.ThumbnailUrl = message.ThumbnailUrl;
            document.ImageUrls    = message.ImageUrls;

            await _searchRepository.UpdateAsync(document, cts.Token);
            _logger.LogInformation("Annonce {ListingId} — thumbnail mis à jour: {Url}", message.ListingId, message.ThumbnailUrl);
        }
    }
}
