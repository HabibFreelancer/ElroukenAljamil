using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Listings.Infrastructure.BackgroundJobs
{
    public class ListingExpirationWorker : BackgroundService
    {
        private readonly ILogger<ListingExpirationWorker> _logger;
        private readonly bool _enabled;
        private readonly TimeSpan _checkInterval = TimeSpan.FromHours(1);

        public ListingExpirationWorker(ILogger<ListingExpirationWorker> logger, IConfiguration configuration)
        {
            _logger = logger;
            _enabled = configuration.GetValue<bool>("Workers:ListingExpirationWorker", false);
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            if (!_enabled)
            {
                _logger.LogInformation("ListingExpirationWorker désactivé (Workers:ListingExpirationWorker = false).");
                return;
            }

            _logger.LogInformation("ListingExpirationWorker démarré.");

            while (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogInformation("Vérification des annonces expirées — à implémenter via IAnnonceRepository.");
                await Task.Delay(_checkInterval, stoppingToken);
            }
        }
    }
}
