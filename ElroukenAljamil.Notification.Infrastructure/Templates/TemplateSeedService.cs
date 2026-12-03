using ElroukenAljamil.Notification.Domain.Interfaces;
using ElroukenAljamil.Notification.Infrastructure.Templates.Seeds;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Notification.Infrastructure.Templates
{
    public class TemplateSeedService : IHostedService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<TemplateSeedService> _logger;

        public TemplateSeedService(IServiceScopeFactory scopeFactory, ILogger<TemplateSeedService> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        public async Task StartAsync(CancellationToken ct)
        {
            using var scope = _scopeFactory.CreateScope();
            var repo = scope.ServiceProvider.GetRequiredService<ITemplateRepository>();

            var existing = await repo.GetAllActiveAsync(ct);

            foreach (var template in TemplateSeedData.GetTemplates())
            {
                var alreadyExists = existing.Any(t =>
                    t.Type == template.Type &&
                    t.Channel == template.Channel &&
                    t.Language == template.Language);

                if (!alreadyExists)
                {
                    await repo.AddAsync(template, ct);
                    _logger.LogInformation("Template seed\u00e9 : {Type} / {Channel} / {Language}",
                        template.Type, template.Channel, template.Language);
                }
            }
        }

        public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
    }
}
