using ElroukenAljamil.Notification.Application.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Notification.Infrastructure.BackgroundJobs
{
    public class DigestBackgroundWorker : BackgroundService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<DigestBackgroundWorker> _logger;
        private readonly bool _enabled;
        private readonly TimeSpan _checkInterval = TimeSpan.FromHours(1);

        public DigestBackgroundWorker(
            IServiceScopeFactory scopeFactory,
            ILogger<DigestBackgroundWorker> logger,
            IConfiguration configuration)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
            _enabled = configuration.GetValue<bool>("Workers:DigestBackgroundWorker", false);
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            if (!_enabled)
            {
                _logger.LogInformation("DigestBackgroundWorker désactivé (Workers:DigestBackgroundWorker = false).");
                return;
            }

            _logger.LogInformation("DigestBackgroundWorker démarré. Intervalle : {Interval}.", _checkInterval);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopeFactory.CreateScope();
                    var digestService = scope.ServiceProvider.GetRequiredService<IDigestService>();
                    await digestService.ProcessPendingDigestsAsync(stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Erreur dans le DigestBackgroundWorker.");
                }

                await Task.Delay(_checkInterval, stoppingToken);
            }
        }
    }
}
