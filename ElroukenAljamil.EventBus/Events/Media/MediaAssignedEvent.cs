namespace ElroukenAljamil.BuildingBlocks.EventBus.Events.Media
{
    /// <summary>
    /// Publié par Media.Service quand des médias sont assignés à une annonce.
    /// Consommé par Search.Service pour mettre à jour thumbnailUrl dans l'index.
    /// </summary>
    public record MediaAssignedEvent : IntegrationEvent
    {
        public int ListingId { get; init; }
        public Guid OwnerId { get; init; }
        public List<string> ImageUrls { get; init; } = new();
        public string ThumbnailUrl { get; init; } = string.Empty;
    }
}
