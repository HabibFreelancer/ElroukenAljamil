using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ElroukenAljamil.Listings.Application.Interfaces;
using Microsoft.Extensions.Logging;

namespace ElroukenAljamil.Listings.Infrastructure.Services;

public class AiDescriptionService : IAiDescriptionService
{
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<AiDescriptionService> _logger;
    private readonly IHuggingFaceService _huggingFaceService;

    public AiDescriptionService(IHttpClientFactory httpClientFactory, ILogger<AiDescriptionService> logger, IHuggingFaceService huggingFaceService)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
        _huggingFaceService = huggingFaceService;
    }

    public async Task<string> GenerateDescriptionAsync(JsonElement context, CancellationToken ct = default)
    {
        var prompt = BuildPrompt(context);

        try
        {
            // Appel � l'infrastructure avec propagation du token d'annulation
            var description = await _huggingFaceService.CallHuggingFaceAsync(prompt, ct);
            if (!string.IsNullOrWhiteSpace(description))
            {
                return description;
            }
        }
        catch (OperationCanceledException)
        {
            _logger.LogInformation("La g�n�ration de la description par l'IA a �t� annul�e.");
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Erreur lors de l'appel � Hugging Face. Bascule sur le m�canisme de fallback.");
        }

        // Fallback: g�n�ration locale bas�e sur les templates
        return GenerateFallback(context);
    }

    // ==========================================
    // SECTION : LOGIQUE DE FALLBACK
    // ==========================================

    private string GenerateFallback(JsonElement context)
    {
        var category = context.TryGetProperty("category", out var cat) ? cat.GetString() ?? "" : "";
        var propertyType = context.TryGetProperty("propertyType", out var pt) ? pt.GetString() ?? "" : "";

        var normalized = category.ToLowerInvariant().Normalize(System.Text.NormalizationForm.FormD);
        normalized = new string(normalized.Where(c => System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark).ToArray());

        var isVehicule = normalized.Contains("vehicules") || normalized.Contains("voiture") || normalized.Contains("moto");
        var isImmobilier = !isVehicule && (normalized.Contains("immobilier") || normalized.Contains("immobili"));
        var isBureauCommerce = normalized.Contains("bureau") || normalized.Contains("commerce");

        if (isVehicule) return GenerateFallbackVehicule(context);
        if (isBureauCommerce) return GenerateFallbackBureauCommerce(context);
        if (isImmobilier) return GenerateFallbackImmobilier(context, propertyType);
        return GenerateFallbackDescription(context);
    }

    private string GenerateFallbackVehicule(JsonElement context)
    {
        var sb = new StringBuilder();
        var brand       = GetValue(context, "brand") ?? "";
        var model       = GetValue(context, "model") ?? "";
        var year        = GetValue(context, "year") ?? "";
        var fuel        = GetValue(context, "fuel") ?? "";
        var mileage     = GetValue(context, "mileage") ?? "";
        var gearbox     = GetValue(context, "gearbox") ?? "";
        var dinPower    = GetValue(context, "dinPower") ?? "";
        var fiscalPower = GetValue(context, "fiscalPower") ?? "";
        var vehicleType = GetValue(context, "vehicleType") ?? "";
        var seats       = GetValue(context, "seats") ?? "";
        var doors       = GetValue(context, "doors") ?? "";
        var color       = GetValue(context, "color") ?? "";
        var techControl = GetValue(context, "technicalControl") ?? "";
        var cylindree   = GetValue(context, "cylindree") ?? "";
        var motoType    = GetValue(context, "motoType") ?? "";
        var license     = GetValue(context, "license") ?? "";

        var isMoto = !string.IsNullOrEmpty(cylindree) || !string.IsNullOrEmpty(motoType);

        if (isMoto)
        {
            sb.Append($"Je vends ma {brand} {model}".Trim());
            if (!string.IsNullOrEmpty(year)) sb.Append($" de {year}");
            if (!string.IsNullOrEmpty(mileage)) sb.Append($" avec seulement {mileage} km au compteur");
            sb.AppendLine(".");
            if (!string.IsNullOrEmpty(brand))       sb.AppendLine($"- Marque : {brand}");
            if (!string.IsNullOrEmpty(model))       sb.AppendLine($"- Modèle : {model}");
            if (!string.IsNullOrEmpty(year))        sb.AppendLine($"- Année : {year}");
            if (!string.IsNullOrEmpty(mileage))     sb.AppendLine($"- Kilométrage : {mileage} km");
            if (!string.IsNullOrEmpty(cylindree))   sb.AppendLine($"- Cylindrée : {cylindree}");
            if (!string.IsNullOrEmpty(motoType))    sb.AppendLine($"- Type : {motoType}");
            if (!string.IsNullOrEmpty(color))       sb.AppendLine($"- Couleur : {color}");
            if (!string.IsNullOrEmpty(license))     sb.AppendLine($"- Permis : {license}");
        }
        else
        {
            sb.Append($"Je vends mon {brand} {model}".Trim());
            if (!string.IsNullOrEmpty(year)) sb.Append($" de {year}");
            if (!string.IsNullOrEmpty(vehicleType)) sb.Append($", un {vehicleType} spacieux et confortable");
            if (!string.IsNullOrEmpty(mileage)) sb.Append($" avec seulement {mileage} km au compteur");
            sb.AppendLine(".");
            if (!string.IsNullOrEmpty(brand))       sb.AppendLine($"- Marque : {brand}");
            if (!string.IsNullOrEmpty(model))       sb.AppendLine($"- Modèle : {model}");
            if (!string.IsNullOrEmpty(year))        sb.AppendLine($"- Année : {year}");
            if (!string.IsNullOrEmpty(mileage))     sb.AppendLine($"- Kilométrage : {mileage} km");
            if (!string.IsNullOrEmpty(dinPower))    sb.AppendLine($"- Motorisation : {dinPower} Ch");
            if (!string.IsNullOrEmpty(fuel))        sb.AppendLine($"- Carburant : {fuel}");
            if (!string.IsNullOrEmpty(gearbox))     sb.AppendLine($"- Boîte de vitesses : {gearbox}");
            if (!string.IsNullOrEmpty(color))       sb.AppendLine($"- Couleur : {color}");
            if (!string.IsNullOrEmpty(vehicleType)) sb.AppendLine($"- Type de véhicule : {vehicleType}");
            if (!string.IsNullOrEmpty(seats))       sb.AppendLine($"- Nombre de sièges : {seats}");
            if (!string.IsNullOrEmpty(doors))       sb.AppendLine($"- Nombre de portes : {doors}");
            if (!string.IsNullOrEmpty(fiscalPower)) sb.AppendLine($"- Puissance fiscale : {fiscalPower} CV");
            if (!string.IsNullOrEmpty(techControl)) sb.AppendLine($"- Contrôle technique : Valide jusqu'en {techControl}");
        }

        sb.AppendLine("\nN'hésitez pas à me contacter pour plus d'informations ou pour convenir d'un essai !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackDescription(JsonElement context)
    {
        var sb = new StringBuilder();
        var surface = GetValue(context, "surface") ?? "";
        var address = GetValue(context, "address") ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Bien de {surface} m� � vendre" : "Bien � vendre");
        if (!string.IsNullOrEmpty(address)) sb.Append($" � {address}");
        sb.AppendLine(".");
        sb.AppendLine("N'h�sitez pas � me contacter pour plus d'informations !");

        return sb.ToString().Trim();
    }

    private string GenerateFallbackImmobilier(JsonElement context, string propertyType)
    {
        var sb = new StringBuilder();
        var surface = GetValue(context, "surface") ?? "";
        var rooms = GetValue(context, "rooms") ?? "";
        var bedrooms = GetValue(context, "bedrooms") ?? "";
        var address = GetValue(context, "address") ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Belle propri�t� de {surface} m�" : "Beau bien immobilier");
        if (!string.IsNullOrEmpty(address)) sb.Append($" situ�e � {address}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(rooms)) sb.AppendLine($"Il comprend {rooms} pi�ces" + (!string.IsNullOrEmpty(bedrooms) ? $" dont {bedrooms} chambre(s)" : "") + ".");
        sb.AppendLine("N'h�sitez pas � me contacter pour organiser une visite.");

        return sb.ToString().Trim();
    }

    private string GenerateFallbackBureauCommerce(JsonElement context)
    {
        var sb = new StringBuilder();
        var surface = GetValue(context, "surface") ?? "";
        var address = GetValue(context, "address") ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Local professionnel de {surface} m�" : "Local professionnel");
        if (!string.IsNullOrEmpty(address)) sb.Append($" � {address}");
        sb.AppendLine(".");
        sb.AppendLine("Id�al pour investisseur ou activit� professionnelle. Contactez-nous pour plus de d�tails.");

        return sb.ToString().Trim();
    }

    // ==========================================
    // SECTION : CONSTRUCTION DES PROMPTS
    // ==========================================

    private string BuildPrompt(JsonElement context)
    {
        var category = GetValue(context, "category") ?? "";
        var propertyType = GetValue(context, "propertyType") ?? "";

        var isImmobilier = category.Contains("immobilier", StringComparison.OrdinalIgnoreCase) || category.Contains("immobili", StringComparison.OrdinalIgnoreCase);
        var isBureauCommerce = category.Contains("bureau", StringComparison.OrdinalIgnoreCase) || category.Contains("commerce", StringComparison.OrdinalIgnoreCase);

        if (isBureauCommerce) return BuildBureauCommercePrompt(context);
        if (isImmobilier) return BuildImmobilierPrompt(context, propertyType);

        var sb = new StringBuilder();
        sb.AppendLine("G�n�re une description d'annonce de vente en fran�ais en te basant sur ces informations :");

        foreach (var prop in context.EnumerateObject())
        {
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        }

        sb.AppendLine("\nR�ponds UNIQUEMENT avec la description g�n�r�e, sans commentaire.");
        return sb.ToString();
    }

    private string BuildImmobilierPrompt(JsonElement context, string propertyType)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"G�n�re une description d'annonce immobili�re pour un(e) {propertyType} en fran�ais, style professionnel et attractif.");
        sb.AppendLine("Voici les informations du bien :");

        foreach (var prop in context.EnumerateObject())
        {
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        }

        sb.AppendLine("\nR�ponds UNIQUEMENT avec la description g�n�r�e.");
        return sb.ToString();
    }

    private string BuildBureauCommercePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("G�n�re une description d'annonce pour un local de type bureau ou commerce en fran�ais.");

        foreach (var prop in context.EnumerateObject())
        {
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        }

        sb.AppendLine("\nR�ponds UNIQUEMENT avec la description g�n�r�e.");
        return sb.ToString();
    }

    private string? GetValue(JsonElement element, string propertyName)
    {
        if (element.TryGetProperty(propertyName, out var prop))
        {
            return prop.ValueKind switch
            {
                JsonValueKind.String => prop.GetString(),
                JsonValueKind.Number => prop.GetDecimal().ToString(),
                JsonValueKind.True => "Oui",
                JsonValueKind.False => "Non",
                _ => prop.ToString()
            };
        }
        return null;
    }
}
