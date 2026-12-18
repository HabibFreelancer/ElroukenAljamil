using ElroukenAljamil.BuildingBlocks.Security.Services;
using ElroukenAljamil.Listings.Application.Commands.DeleteAnnonce;
using ElroukenAljamil.Listings.Application.Commands.PauseAnnonce;
using ElroukenAljamil.Listings.Application.Commands.ToggleFavorite;
using ElroukenAljamil.Listings.Application.Commands.TrackView;
using ElroukenAljamil.Listings.Application.DTOs;
using ElroukenAljamil.Listings.Application.Queries.GetAdTypesByCategory;
using ElroukenAljamil.Listings.Application.Queries.GetListingById;
using ElroukenAljamil.Listings.Application.Queries.GetListings;
using ElroukenAljamil.Listings.Application.Queries.GetMyListings;
using ElroukenAljamil.Listings.Application.Queries.GetPriceEstimate;
using ElroukenAljamil.Listings.Domain.Entities;
using ElroukenAljamil.Listings.Infrastructure.EventPublishing;
using ElroukenAljamil.Listings.Infrastructure.Persistence;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Listings.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ListingsController : ControllerBase
    {
        private readonly IMediator _mediator;
        private readonly ICurrentUserService _currentUser;
        private readonly ListingsDbContext _db;
        private readonly ListingIntegrationEventPublisher _eventPublisher;
        private readonly ILogger<ListingsController> _logger;

        public ListingsController(
            IMediator mediator,
            ICurrentUserService currentUser,
            ListingsDbContext db,
            ListingIntegrationEventPublisher eventPublisher,
            ILogger<ListingsController> logger)
        {
            _mediator = mediator;
            _currentUser = currentUser;
            _db = db;
            _eventPublisher = eventPublisher;
            _logger = logger;
        }

        /// <summary>Estimation de prix basée sur les annonces similaires.</summary>
        [HttpPost("price-estimate")]
        [AllowAnonymous]
        public async Task<IActionResult> GetPriceEstimate([FromBody] PriceEstimateRequest request, CancellationToken ct)
        {
            var result = await _mediator.Send(
                new GetPriceEstimateQuery(request.CategoryId, request.Brand, request.Model), ct);
            return Ok(result);
        }

        /// <summary>Types d'annonces pour une catégorie (avec fallback sur la catégorie parente).</summary>
        [HttpGet("adtypes/{categoryId:int}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetAdTypes(int categoryId, CancellationToken ct)
        {
            var result = await _mediator.Send(new GetAdTypesByCategoryQuery(categoryId), ct);
            return Ok(result);
        }

        /// <summary>Détail d'une annonce par id.</summary>
        [HttpGet("{id:int}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetById(int id, CancellationToken ct)
        {
            var result = await _mediator.Send(new GetListingByIdQuery(id), ct);
            if (result == null) return NotFound();
            return Ok(result);
        }

        /// <summary>Supprime une annonce.</summary>
        [HttpDelete("{id:int}")]
        [Authorize]
        public async Task<IActionResult> DeleteAnnonce(int id, CancellationToken ct)
        {
            var deleted = await _mediator.Send(new DeleteAnnonceCommand(id), ct);
            if (!deleted)
            {
                _logger.LogWarning("Suppression annonce {AnnonceId} — introuvable", id);
                return NotFound();
            }
            _logger.LogInformation("Annonce {AnnonceId} supprimée par utilisateur {UserId}", id, _currentUser.UserId);
            return NoContent();
        }

        /// <summary>Pause / reprend une annonce (toggle published ↔ paused).</summary>
        [HttpPut("{id:int}/pause")]
        [Authorize]
        public async Task<IActionResult> PauseAnnonce(int id, CancellationToken ct)
        {
            var status = await _mediator.Send(new PauseAnnonceCommand(id), ct);
            if (status == null)
            {
                _logger.LogWarning("Pause annonce {AnnonceId} — introuvable", id);
                return NotFound();
            }
            _logger.LogInformation("Annonce {AnnonceId} — statut changé en {Status} par {UserId}", id, status, _currentUser.UserId);
            return Ok(new { status });
        }

        /// <summary>Toggle favori sur une annonce (authentifié requis).</summary>
        [HttpPost("{id:int}/favorite")]
        [Authorize]
        public async Task<IActionResult> ToggleFavorite(int id, CancellationToken ct)
        {
            var userId = _currentUser.UserId.ToString();
            var favorited = await _mediator.Send(new ToggleFavoriteCommand(id, userId), ct);
            return Ok(new { favorited });
        }

        /// <summary>Enregistre une vue sur une annonce.</summary>
        [HttpPost("{id:int}/view")]
        [AllowAnonymous]
        public async Task<IActionResult> TrackView(int id, [FromBody] TrackViewRequest request, CancellationToken ct)
        {
            var userId = request.UserId ?? "anonymous";
            await _mediator.Send(new TrackViewCommand(id, userId), ct);
            return Ok();
        }

        /// <summary>Annonces de l'utilisateur connecté.</summary>
        [HttpGet("mine")]
        [Authorize]
        public async Task<IActionResult> GetMyAnnonces(
            [FromQuery] string? search,
            [FromQuery] string? status,
            [FromQuery] string? sortBy,
            CancellationToken ct)
        {
            var result = await _mediator.Send(new GetMyListingsQuery(_currentUser.UserId.ToString(), search, status, sortBy), ct);
            return Ok(result);
        }

        /// <summary>Toutes les annonces triées par date décroissante.</summary>
        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetAll(CancellationToken ct)
        {
            var result = await _mediator.Send(new GetListingsQuery(), ct);
            return Ok(result);
        }

        /// <summary>Crée une annonce publiée.</summary>
        [HttpPost]
        [Authorize]
        public async Task<IActionResult> Create([FromBody] CreateAnnonceRequest request, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(request.Title) || request.CategoryId == 0)
                return BadRequest(new { message = "Le titre et la catégorie sont obligatoires." });

            var category = await _db.Categories
                .Include(c => c.Menu)
                .FirstOrDefaultAsync(c => c.Id == request.CategoryId, ct);

            var catName  = category?.Name?.ToLower() ?? "";
            var menuName = category?.Menu?.Name?.ToLower() ?? "";

            var isImmobilier = menuName.Contains("immobilier") || catName.Contains("immobilier")
                            || catName.Contains("immobili")   || catName.Contains("coloc")
                            || catName.Contains("location")   || catName.Contains("bureau")
                            || catName.Contains("commerce");

            var isBureauCommerce = catName.Contains("bureau") || catName.Contains("commerce");

            var condition = request.Condition ?? "";
            var location  = request.Location  ?? "";

            if (isImmobilier && request.ExtraData != null)
            {
                if (string.IsNullOrEmpty(condition) && request.ExtraData.TryGetValue("condition", out var condObj))
                    condition = condObj?.ToString() ?? "";
                if (string.IsNullOrEmpty(location) && request.ExtraData.TryGetValue("address", out var addrObj))
                    location = addrObj?.ToString() ?? "";
            }

            var price = request.Price;
            if (price == 0 && request.ExtraData != null)
            {
                if (isBureauCommerce
                    && request.ExtraData.TryGetValue("salePrice", out var spObj)
                    && decimal.TryParse(spObj?.ToString(), out var sp) && sp > 0)
                    price = sp;
                else if (request.ExtraData.TryGetValue("monthlyRent", out var rentObj)
                    && decimal.TryParse(rentObj?.ToString(), out var rent) && rent > 0)
                    price = rent;
            }

            var annonce = new Annonce
            {
                Title       = request.Title.Trim(),
                Description = request.Description ?? "",
                Price       = price,
                CategoryId  = request.CategoryId,
                AdType      = request.AdType ?? "",
                Condition   = condition,
                Location    = location,
                Phone       = request.Phone ?? "",
                Email       = request.Email ?? "",
                HidePhone   = request.HidePhone,
                ExtraData   = request.ExtraData != null
                                ? System.Text.Json.JsonSerializer.Serialize(request.ExtraData,
                                    new System.Text.Json.JsonSerializerOptions { WriteIndented = false })
                                : "{}",
                Status      = "published",
                UserId      = _currentUser.UserId.ToString()
            };

            _db.Annonces.Add(annonce);
            await _db.SaveChangesAsync(ct);

            _logger.LogInformation("Annonce {AnnonceId} créée par utilisateur {UserId} — {Title}",
                annonce.Id, annonce.UserId, annonce.Title);

            // Indexation Elasticsearch + email via RabbitMQ
            var categoryName = category?.Name ?? "";
            var imageUrls = request.ExtraData != null
                && request.ExtraData.TryGetValue("imageUrls", out var imgObj)
                && imgObj is System.Text.Json.JsonElement imgEl
                    ? imgEl.EnumerateArray().Select(e => e.GetString() ?? "").Where(s => s != "").ToList()
                    : new List<string>();
            var city = request.Location ?? "";
            if (request.ExtraData != null && request.ExtraData.TryGetValue("city", out var cityObj))
                city = cityObj?.ToString() ?? city;
            var sellerName = request.ExtraData != null
                && request.ExtraData.TryGetValue("sellerName", out var snObj)
                    ? snObj?.ToString() ?? ""
                    : "";
            var brand = ExtractBrand(request.ExtraData);
            await _eventPublisher.PublishListingPublishedAsync(
                annonce.Id, annonce.Title, annonce.Description, annonce.Price,
                categoryName, annonce.Condition ?? string.Empty, brand, sellerName, Guid.TryParse(annonce.UserId, out var sid) ? sid : Guid.Empty,
                city, imageUrls, CancellationToken.None);

            return Ok(new { id = annonce.Id, message = "Annonce déposée avec succès !" });
        }

        /// <summary>Met à jour une annonce existante et ré-indexe dans Elasticsearch.</summary>
        [HttpPut("{id:int}")]
        [Authorize]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateAnnonceRequest request, CancellationToken ct)
        {
            var annonce = await _db.Annonces
                .Include(a => a.Category).ThenInclude(c => c!.Menu)
                .FirstOrDefaultAsync(a => a.Id == id, ct);

            if (annonce == null)
            {
                _logger.LogWarning("Mise à jour annonce {AnnonceId} — introuvable", id);
                return NotFound();
            }

            // Vérifier que l'utilisateur est propriétaire
            if (annonce.UserId != _currentUser.UserId.ToString())
            {
                _logger.LogWarning("Mise à jour annonce {AnnonceId} refusée — utilisateur {UserId} n'est pas propriétaire",
                    id, _currentUser.UserId);
                return Forbid();
            }

            annonce.Title       = request.Title.Trim();
            annonce.Description = request.Description ?? "";
            annonce.Price       = request.Price;
            annonce.CategoryId  = request.CategoryId > 0 ? request.CategoryId : annonce.CategoryId;
            annonce.AdType      = request.AdType      ?? annonce.AdType;
            annonce.Condition   = request.Condition   ?? annonce.Condition;
            annonce.Location    = request.Location    ?? annonce.Location;
            annonce.Phone       = request.Phone       ?? annonce.Phone;
            annonce.Email       = request.Email       ?? annonce.Email;
            annonce.HidePhone   = request.HidePhone;
            if (request.ExtraData != null)
                annonce.ExtraData = System.Text.Json.JsonSerializer.Serialize(
                    request.ExtraData, new System.Text.Json.JsonSerializerOptions { WriteIndented = false });

            await _db.SaveChangesAsync(ct);

            _logger.LogInformation("Annonce {AnnonceId} mise à jour par utilisateur {UserId}", id, _currentUser.UserId);

            // Ré-indexation Elasticsearch via RabbitMQ
            var categoryName = annonce.Category?.Name ?? "";
            await _eventPublisher.PublishListingUpdatedAsync(
                annonce.Id, annonce.Title, annonce.Description, annonce.Price,
                categoryName, annonce.Location, new List<string>(), CancellationToken.None);

            return Ok(new { id = annonce.Id, message = "Annonce mise à jour avec succès." });
        }

        /// <summary>Enregistre un brouillon d'annonce.</summary>
        [HttpPost("draft")]
        [Authorize]
        public async Task<IActionResult> SaveDraft([FromBody] CreateDraftRequest request, CancellationToken ct)
        {
            var annonce = new Annonce
            {
                Title       = request.Title ?? "Brouillon",
                Description = request.Description ?? "",
                Price       = request.Price,
                CategoryId  = request.CategoryId > 0 ? request.CategoryId : 1,
                AdType      = request.AdType ?? "",
                Condition   = request.Condition ?? "",
                Location    = request.Location ?? "",
                Phone       = request.Phone ?? "",
                Email       = request.Email ?? "",
                HidePhone   = request.HidePhone,
                CurrentStep = request.CurrentStep,
                ExtraData   = request.ExtraData != null
                                ? System.Text.Json.JsonSerializer.Serialize(request.ExtraData,
                                    new System.Text.Json.JsonSerializerOptions { WriteIndented = false })
                                : "{}",
                Status      = "draft",
                UserId      = _currentUser.UserId.ToString()
            };

            _db.Annonces.Add(annonce);
            await _db.SaveChangesAsync(ct);

            _logger.LogInformation("Brouillon {AnnonceId} enregistré par utilisateur {UserId}", annonce.Id, annonce.UserId);

            return Ok(new { id = annonce.Id, message = "Brouillon enregistré." });
        }

        // Mapping value → label pour toutes les marques connues (tous préfixes)
        private static readonly Dictionary<string, string> _brandLabels = new(StringComparer.OrdinalIgnoreCase)
        {
            // Accessoires téléphone
            {"amazon","Amazon"},{"anker","Anker"},{"fitbit","Fitbit"},{"garmin","Garmin"},
            {"kase","Kase"},{"otterbox","OtterBox"},{"polar","Polar"},{"rhinoshield","RhinoShield"},
            {"spigen","Spigen"},{"tuya","Tuya"},
            // Téléphones
            {"apple","Apple"},{"huawei","Huawei"},{"samsung","Samsung"},{"xiaomi","Xiaomi"},
            {"alcatel","Alcatel"},{"archos","Archos"},{"asus","Asus"},{"blackberry","Blackberry"},
            {"fairphone","Fairphone"},{"google","Google"},{"honor","Honor"},{"htc","HTC"},
            {"lenovo","Lenovo"},{"lg","LG"},{"microsoft","Microsoft"},{"mobiwire","Mobiwire"},
            {"motorola","Motorola"},{"nokia","Nokia"},{"oneplus","One plus"},{"oppo","Oppo"},
            {"sony","Sony"},{"wiko","Wiko"},{"zte","ZTE"},
            // Ordinateurs
            {"hp","HP"},{"dell","Dell"},{"acer","Acer"},{"msi","MSI"},
            // Photo/Audio
            {"canon","Canon"},{"nikon","Nikon"},{"fujifilm","Fujifilm"},{"gopro","GoPro"},
            {"dji","DJI"},{"bose","Bose"},{"jbl","JBL"},{"sennheiser","Sennheiser"},
            {"yamaha","Yamaha"},{"panasonic","Panasonic"},{"tcl","TCL"},
        };

        // Clés extraData contenant la marque selon le préfixe de catégorie
        private static readonly string[] _brandKeys =
            { "conMarque", "atlMarque", "telMarque", "pcMarque", "tabMarque", "pavMarque", "accMarque", "brand" };

        private static string ExtractBrand(Dictionary<string, object>? extraData)
        {
            if (extraData == null) return "";
            foreach (var key in _brandKeys)
            {
                if (extraData.TryGetValue(key, out var val) && val != null)
                {
                    var raw = val.ToString() ?? "";
                    if (!string.IsNullOrEmpty(raw))
                        return _brandLabels.TryGetValue(raw, out var label) ? label : raw;
                }
            }
            return "";
        }

        /// <summary>Ré-indexe une annonce existante dans Elasticsearch (admin).</summary>
        [HttpPost("{id:int}/reindex")]
        [Authorize]
        public async Task<IActionResult> Reindex(int id, CancellationToken ct)
        {
            var annonce = await _db.Annonces
                .Include(a => a.Category).ThenInclude(c => c!.Menu)
                .FirstOrDefaultAsync(a => a.Id == id, ct);

            if (annonce == null) return NotFound();

            var extraData = string.IsNullOrEmpty(annonce.ExtraData)
                ? null
                : System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, object>>(annonce.ExtraData);

            var imageUrls = extraData != null
                && extraData.TryGetValue("imageUrls", out var imgObj)
                && imgObj is System.Text.Json.JsonElement imgEl
                    ? imgEl.EnumerateArray().Select(e => e.GetString() ?? "").Where(s => s != "").ToList()
                    : new List<string>();

            var city = annonce.Location ?? "";
            if (extraData != null && extraData.TryGetValue("city", out var cityObj))
                city = cityObj?.ToString() ?? city;

            var brand = ExtractBrand(extraData);

            await _eventPublisher.PublishListingPublishedAsync(
                annonce.Id, annonce.Title, annonce.Description, annonce.Price,
                annonce.Category?.Name ?? "", annonce.Condition ?? "", brand, "",
                Guid.TryParse(annonce.UserId, out var sid) ? sid : Guid.Empty,
                city, imageUrls, CancellationToken.None);

            _logger.LogInformation("Annonce {AnnonceId} ré-indexée avec brand='{Brand}'", id, brand);
            return Ok(new { id, brand, message = "Ré-indexation lancée." });
        }

        /// <summary>Suggère des catégories basées sur les annonces existantes correspondant à la query.</summary>
        [HttpGet("suggest-categories")]
        [AllowAnonymous]
        public async Task<IActionResult> SuggestCategories([FromQuery] string query, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(query) || query.Length < 2)
                return Ok(new List<object>());

            var matchingCategoryIds = await _db.Annonces
                .Where(a => a.Title.Contains(query) || a.Description.Contains(query))
                .Select(a => a.CategoryId)
                .Distinct()
                .ToListAsync(ct);

            var categories = await _db.Categories
                .Where(c => matchingCategoryIds.Contains(c.Id))
                .Include(c => c.Menu)
                .ToListAsync(ct);

            var results = categories.Select(c => new
            {
                categoryId   = c.Id,
                categoryName = c.Name,
                menuId       = c.MenuId,
                menuName     = c.Menu?.Name ?? "",
                menuIcon     = c.Menu?.Icon ?? "",
                slug         = c.Slug
            }).Take(6);

            return Ok(results);
        }
    }
}
