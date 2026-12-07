using ElroukenAljamil.BuildingBlocks.EventBus.Events.Listings;
using ElroukenAljamil.Search.Domain.Interfaces;
using MassTransit;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Search.Infrastructure.Consumers
{
    public class ListingDeactivatedConsumer : IConsumer<ListingDeactivatedEvent>
    {
        private readonly ISearchRepository _searchRepository;
        private readonly ILogger<ListingDeactivatedConsumer> _logger;

        public ListingDeactivatedConsumer(
            ISearchRepository searchRepository,
            ILogger<ListingDeactivatedConsumer> logger)
        {
            _searchRepository = searchRepository;
            _logger = logger;
        }

        public async Task Consume(ConsumeContext<ListingDeactivatedEvent> context)
        {
            var message = context.Message;
            _logger.LogInformation("Suppression de l'annonce {ListingId} de l'index.", message.ListingId);

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(60));
            await _searchRepository.DeleteAsync(message.ListingId, cts.Token);
            _logger.LogInformation("Annonce {ListingId} supprimée de l'index.", message.ListingId);
        }
    }
}
