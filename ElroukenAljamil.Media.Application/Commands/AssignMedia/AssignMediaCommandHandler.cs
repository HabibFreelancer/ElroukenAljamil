using ElroukenAljamil.BuildingBlocks.Common.Results;
using ElroukenAljamil.BuildingBlocks.EventBus.Events.Media;
using ElroukenAljamil.BuildingBlocks.Security.Services;
using ElroukenAljamil.Media.Domain.Interfaces;
using MassTransit;
using MediatR;
using Microsoft.Extensions.Configuration;

namespace ElroukenAljamil.Media.Application.Commands.AssignMedia
{
    public class AssignMediaCommandHandler : IRequestHandler<AssignMediaCommand, Result>
    {
        private readonly IMediaFileRepository _repository;
        private readonly ICurrentUserService _currentUser;
        private readonly IPublishEndpoint _publishEndpoint;
        private readonly string _minioPublicUrl;

        private const int MaxImagesPerListing = 20;

        public AssignMediaCommandHandler(
            IMediaFileRepository repository,
            ICurrentUserService currentUser,
            IPublishEndpoint publishEndpoint,
            IConfiguration configuration)
        {
            _repository = repository;
            _currentUser = currentUser;
            _publishEndpoint = publishEndpoint;
            _minioPublicUrl = configuration["MinIO:PublicUrl"] ?? "http://localhost:9000";
        }

        public async Task<Result> Handle(AssignMediaCommand request, CancellationToken ct)
        {
            if (_currentUser.UserId == Guid.Empty)
                return Result.Failure("Utilisateur non authentifié.");

            if (request.ListingId <= 0)
                return Result.Failure("ListingId invalide.");

            if (request.MediaIds == null || request.MediaIds.Count == 0)
                return Result.Failure("Aucun média à assigner.");

            if (request.MediaIds.Count > MaxImagesPerListing)
                return Result.Failure($"Maximum {MaxImagesPerListing} images par annonce.");

            var existingCount = await _repository.GetCountByListingAsync(request.ListingId, ct);
            if (existingCount + request.MediaIds.Count > MaxImagesPerListing)
                return Result.Failure($"L'annonce aurait plus de {MaxImagesPerListing} images au total.");

            var sortOrder = existingCount;
            var assignedFiles = new List<ElroukenAljamil.Media.Domain.Entities.MediaFile>();

            foreach (var mediaId in request.MediaIds)
            {
                var mediaFile = await _repository.GetByIdAsync(mediaId, ct);
                if (mediaFile is null)
                    return Result.Failure($"Média {mediaId} introuvable.");

                if (!mediaFile.IsOwnedBy(_currentUser.UserId))
                    return Result.Failure($"Vous n'êtes pas propriétaire du média {mediaId}.");

                mediaFile.AssignToListing(request.ListingId, sortOrder);
                await _repository.UpdateAsync(mediaFile, ct);
                assignedFiles.Add(mediaFile);
                sortOrder++;
            }

            // Publier l'événement pour que Search.Service mette à jour l'index
            var imageUrls = assignedFiles
                .OrderBy(f => f.SortOrder)
                .Select(f => $"{_minioPublicUrl}/{f.BucketName}/{f.StoragePath}")
                .ToList();

            await _publishEndpoint.Publish(new MediaAssignedEvent
            {
                ListingId = request.ListingId,
                OwnerId = _currentUser.UserId,
                ImageUrls = imageUrls,
                ThumbnailUrl = imageUrls.FirstOrDefault() ?? string.Empty
            }, ct);

            return Result.Success();
        }
    }

}
