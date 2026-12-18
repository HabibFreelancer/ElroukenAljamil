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

        if (string.IsNullOrEmpty(prompt))
            return string.Empty;

        try
        {
            var description = await _huggingFaceService.CallHuggingFaceAsync(prompt, ct);
            if (!string.IsNullOrWhiteSpace(description))
                return description;
        }
        catch (OperationCanceledException)
        {
            _logger.LogInformation("La generation de la description par l'IA a ete annulee.");
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Erreur lors de l'appel a Hugging Face. Bascule sur le mecanisme de fallback.");
        }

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

        var isServiceRep  = normalized.Contains("service") && normalized.Contains("reparation");
        var isBtpChantier = normalized.Contains("btp") || (normalized.Contains("chantier") && normalized.Contains("oeuvre"));
        var isPoidsLourds = normalized.Contains("poids") && normalized.Contains("lourd");
        var isManutention = normalized.Contains("manutention") || normalized.Contains("levage");
        var isIndustriel  = normalized.Contains("industriel");
        var isRestaurant  = normalized.Contains("restaurant");
        var isCommerce    = normalized.Contains("commerce") || normalized.Contains("marche");
        var isMedical     = normalized.Contains("medical") || normalized.Contains("medic");
        var isOrdinateur  = normalized.Contains("ordinateur");
        var isAccInfo     = normalized.Contains("accessoire") && normalized.Contains("informatique");
        var isAccTelephone = normalized.Contains("accessoire") && (normalized.Contains("telephone") || normalized.Contains("objet"));
        var isJeuxVideo   = normalized.Contains("jeux") && normalized.Contains("video");
        var isConsole     = !isJeuxVideo && normalized.Contains("console");
        var isTablette    = normalized.Contains("tablette") || normalized.Contains("liseuse");
        var isPhotoAudio  = (normalized.Contains("photo") || normalized.Contains("audio") || normalized.Contains("video"))
                          && !normalized.Contains("ordinateur") && !normalized.Contains("tablette");
        var isTelephone  = normalized.Contains("telephone") || normalized.Contains("objet") && normalized.Contains("connecte");
        if (isServiceRep || isBtpChantier || isPoidsLourds || isManutention || isIndustriel || isRestaurant || isCommerce || isMedical) return string.Empty;

        var isEquipVelo          = normalized.Contains("equipements") && normalized.Contains("velo");
        var isVelo               = !isEquipVelo && (normalized.Contains("velo") || normalized.Contains("velos"));
        var isVehicule           = !isEquipVelo && !isVelo && (normalized.Contains("vehicules") || normalized.Contains("voiture") || normalized.Contains("moto"));
        var isImmobilier         = !isEquipVelo && !isVelo && !isVehicule && (normalized.Contains("immobilier") || normalized.Contains("immobili"));
        var isBureauFournitures  = normalized.Contains("materiel") && normalized.Contains("bureau");
        var isBureauCommerce     = !isBureauFournitures && (normalized.Contains("bureau") || normalized.Contains("commerce"));
        var isMaterielAgri       = normalized.Contains("materiel") && normalized.Contains("agri");

        if (isPhotoAudio)         return GenerateFallbackPhotoAudio(context);
        if (isTelephone)          return GenerateFallbackTelephone(context);
        if (isTablette)           return GenerateFallbackTablette(context);
        if (isAccTelephone)       return GenerateFallbackAccTelephone(context);
        if (isJeuxVideo)          return GenerateFallbackJeuxVideo(context);
        if (isConsole)            return GenerateFallbackConsole(context);
        if (isAccInfo)            return GenerateFallbackAccInfo(context);
        if (isOrdinateur)        return GenerateFallbackOrdinateur(context);
        if (isEquipVelo)         return GenerateFallbackEquipVelo(context);
        if (isVelo)              return GenerateFallbackVelo(context);
        if (isVehicule)          return GenerateFallbackVehicule(context);
        if (isBureauFournitures) return GenerateFallbackBureauFournitures(context);
        if (isBureauCommerce)    return GenerateFallbackBureauCommerce(context);
        if (isImmobilier)        return GenerateFallbackImmobilier(context, propertyType);
        if (isMaterielAgri)      return GenerateFallbackMaterielAgricole(context);
        return GenerateFallbackDescription(context);
    }

    private string GenerateFallbackPhotoAudio(JsonElement context)
    {
        var sb      = new StringBuilder();
        var univers = GetValue(context, "univers") ?? "";
        var produit = GetValue(context, "produit") ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var annee   = GetValue(context, "annee")   ?? "";
        var couleur = GetValue(context, "couleur") ?? "";
        var garantie= GetValue(context, "garantie")  ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        var item = !string.IsNullOrEmpty(produit) ? produit : (!string.IsNullOrEmpty(univers) ? univers : "un appareil");
        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        sb.Append($" {item}");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(univers))  sb.AppendLine($"- Univers : {univers}");
        if (!string.IsNullOrEmpty(produit))  sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))   sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(annee))    sb.AppendLine($"- Annee : {annee}");
        if (!string.IsNullOrEmpty(couleur))  sb.AppendLine($"- Couleur : {couleur}");
        if (garantie == "Oui")               sb.AppendLine("- Sous garantie constructeur");
        if (!string.IsNullOrEmpty(etat))     sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackTelephone(JsonElement context)
    {
        var sb      = new StringBuilder();
        var produit = GetValue(context, "produit") ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var stockage= GetValue(context, "stockage")  ?? "";
        var annee   = GetValue(context, "annee")   ?? "";
        var couleur = GetValue(context, "couleur") ?? "";
        var garantie= GetValue(context, "garantie")  ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(produit)) sb.Append($" {produit}");
        else sb.Append(" un smartphone");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(produit))  sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))   sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(stockage)) sb.AppendLine($"- Stockage : {stockage}");
        if (!string.IsNullOrEmpty(annee))    sb.AppendLine($"- Annee : {annee}");
        if (!string.IsNullOrEmpty(couleur))  sb.AppendLine($"- Couleur : {couleur}");
        if (garantie == "Oui")               sb.AppendLine("- Sous garantie constructeur");
        if (!string.IsNullOrEmpty(etat))     sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackTablette(JsonElement context)
    {
        var sb      = new StringBuilder();
        var produit = GetValue(context, "produit") ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var ecran   = GetValue(context, "ecran")   ?? "";
        var stockage= GetValue(context, "stockage")  ?? "";
        var annee   = GetValue(context, "annee")   ?? "";
        var couleur = GetValue(context, "couleur") ?? "";
        var garantie= GetValue(context, "garantie")  ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(produit)) sb.Append($" {produit}");
        else sb.Append(" une tablette");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(produit))  sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))   sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(ecran))    sb.AppendLine($"- Taille ecran : {ecran}");
        if (!string.IsNullOrEmpty(stockage)) sb.AppendLine($"- Stockage : {stockage}");
        if (!string.IsNullOrEmpty(annee))    sb.AppendLine($"- Annee : {annee}");
        if (!string.IsNullOrEmpty(couleur))  sb.AppendLine($"- Couleur : {couleur}");
        if (garantie == "Oui")               sb.AppendLine("- Sous garantie constructeur");
        if (!string.IsNullOrEmpty(etat))     sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackJeuxVideo(JsonElement context)
    {
        var sb      = new StringBuilder();
        var type    = GetValue(context, "type")    ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var modele  = GetValue(context, "modele")  ?? "";
        var typeAcc = GetValue(context, "typeAccessoire") ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        var isAccessoire = type.Equals("Accessoire", StringComparison.OrdinalIgnoreCase);
        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(modele) && modele != "Autre") sb.Append($" {modele}");
        else if (isAccessoire && !string.IsNullOrEmpty(typeAcc)) sb.Append($" {typeAcc}");
        else sb.Append(isAccessoire ? " un accessoire jeu vid\u00e9o" : " une console");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(type))    sb.AppendLine($"- Type : {type}");
        if (!string.IsNullOrEmpty(marque))  sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(modele) && modele != "Autre") sb.AppendLine($"- Mod\u00e8le : {modele}");
        if (isAccessoire && !string.IsNullOrEmpty(typeAcc)) sb.AppendLine($"- Type d'accessoire : {typeAcc}");
        if (!string.IsNullOrEmpty(etat))    sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackConsole(JsonElement context)
    {
        var sb      = new StringBuilder();
        var type    = GetValue(context, "type")    ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var modele  = GetValue(context, "modele")  ?? "";
        var couleur = GetValue(context, "couleur") ?? "";
        var annee   = GetValue(context, "annee")   ?? "";
        var garantie= GetValue(context, "garantie")  ?? "";
        var etat    = GetValue(context, "etat")    ?? "";
        var typeAcc = GetValue(context, "typeAccessoire") ?? "";

        var isAccessoire = type.Equals("Accessoire", StringComparison.OrdinalIgnoreCase);
        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(modele) && modele != "Autre") sb.Append($" {modele}");
        else if (isAccessoire && !string.IsNullOrEmpty(typeAcc)) sb.Append($" {typeAcc}");
        else sb.Append(isAccessoire ? " un accessoire console" : " une console");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(type))    sb.AppendLine($"- Type : {type}");
        if (!string.IsNullOrEmpty(marque))  sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(modele))  sb.AppendLine($"- Mod\u00e8le : {modele}");
        if (isAccessoire && !string.IsNullOrEmpty(typeAcc)) sb.AppendLine($"- Type d'accessoire : {typeAcc}");
        if (!string.IsNullOrEmpty(couleur)) sb.AppendLine($"- Couleur : {couleur}");
        if (!string.IsNullOrEmpty(annee))   sb.AppendLine($"- Ann\u00e9e : {annee}");
        if (garantie == "Oui")              sb.AppendLine("- Sous garantie constructeur");
        if (!string.IsNullOrEmpty(etat))    sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackAccTelephone(JsonElement context)
    {
        var sb      = new StringBuilder();
        var produit = GetValue(context, "produit") ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var couleur = GetValue(context, "couleur") ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(produit)) sb.Append($" {produit}");
        else sb.Append(" un accessoire téléphone");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(produit))  sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))   sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(couleur))  sb.AppendLine($"- Couleur : {couleur}");
        if (!string.IsNullOrEmpty(etat))     sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackAccInfo(JsonElement context)
    {
        var sb     = new StringBuilder();
        var produit = GetValue(context, "produit") ?? "";
        var marque  = GetValue(context, "marque")  ?? "";
        var etat    = GetValue(context, "etat")    ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(produit)) sb.Append($" {produit}");
        else sb.Append(" un accessoire informatique");
        if (!string.IsNullOrEmpty(etat)) sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(produit)) sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))  sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(etat))    sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackOrdinateur(JsonElement context)
    {
        var sb     = new StringBuilder();
        var type   = GetValue(context, "type")   ?? "";
        var marque = GetValue(context, "marque") ?? "";
        var usage  = GetValue(context, "usage")  ?? "";
        var ecran  = GetValue(context, "ecran")  ?? "";
        var annee  = GetValue(context, "annee")  ?? "";
        var etat   = GetValue(context, "etat")   ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Autre") sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(type))  sb.Append($" {type}");
        else sb.Append(" un ordinateur");
        if (!string.IsNullOrEmpty(etat))  sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(type))   sb.AppendLine($"- Type : {type}");
        if (!string.IsNullOrEmpty(marque)) sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(usage))  sb.AppendLine($"- Usage : {usage}");
        if (!string.IsNullOrEmpty(ecran))  sb.AppendLine($"- Taille ecran : {ecran}");
        if (!string.IsNullOrEmpty(annee))  sb.AppendLine($"- Annee : {annee}");
        if (!string.IsNullOrEmpty(etat))   sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackEquipVelo(JsonElement context)
    {
        var sb = new StringBuilder();
        var univers   = GetValue(context, "univers")   ?? "";
        var produit   = GetValue(context, "produit")   ?? "";
        var marque    = GetValue(context, "marque")    ?? "";
        var taille    = GetValue(context, "taille")    ?? "";
        var etat      = GetValue(context, "etat")      ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(marque) && marque != "Sans marque" && marque != "Autre")
            sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(produit))
            sb.Append($" {produit}");
        else
            sb.Append(" un équipement vélo");
        if (!string.IsNullOrEmpty(etat))
            sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(univers)) sb.AppendLine($"- Univers : {univers}");
        if (!string.IsNullOrEmpty(produit)) sb.AppendLine($"- Produit : {produit}");
        if (!string.IsNullOrEmpty(marque))  sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(taille))  sb.AppendLine($"- Taille : {taille}");
        if (!string.IsNullOrEmpty(etat))    sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackVelo(JsonElement context)
    {
        var sb = new StringBuilder();
        var marque      = GetValue(context, "marque")       ?? "";
        var type        = GetValue(context, "type")         ?? "";
        var univers     = GetValue(context, "univers")      ?? "";
        var tailleCadre = GetValue(context, "taille_cadre") ?? "";
        var tailleRoue  = GetValue(context, "taille_roue")  ?? "";
        var couleur     = GetValue(context, "couleur")      ?? "";
        var etat        = GetValue(context, "etat")         ?? "";

        sb.Append("Je vends mon velo");
        if (!string.IsNullOrEmpty(marque) && marque != "Sans marque" && marque != "Autre")
            sb.Append($" {marque}");
        if (!string.IsNullOrEmpty(type))
            sb.Append($" ({type})");
        if (!string.IsNullOrEmpty(etat))
            sb.Append($" en {etat.ToLower()}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(univers))     sb.AppendLine($"- Univers : {univers}");
        if (!string.IsNullOrEmpty(type))        sb.AppendLine($"- Type : {type}");
        if (!string.IsNullOrEmpty(marque))      sb.AppendLine($"- Marque : {marque}");
        if (!string.IsNullOrEmpty(tailleCadre)) sb.AppendLine($"- Taille cadre : {tailleCadre}");
        if (!string.IsNullOrEmpty(tailleRoue))  sb.AppendLine($"- Taille de roue : {tailleRoue}");
        if (!string.IsNullOrEmpty(couleur))     sb.AppendLine($"- Couleur : {couleur}");
        if (!string.IsNullOrEmpty(etat))        sb.AppendLine($"- Etat : {etat}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations ou pour convenir d'un rendez-vous !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackVehicule(JsonElement context)
    {
        var sb = new StringBuilder();
        var brand       = GetValue(context, "brand")            ?? "";
        var model       = GetValue(context, "model")            ?? "";
        var year        = GetValue(context, "year")             ?? "";
        var fuel        = GetValue(context, "fuel")             ?? "";
        var mileage     = GetValue(context, "mileage")          ?? "";
        var gearbox     = GetValue(context, "gearbox")          ?? "";
        var dinPower    = GetValue(context, "dinPower")          ?? "";
        var fiscalPower = GetValue(context, "fiscalPower")       ?? "";
        var vehicleType = GetValue(context, "vehicleType")       ?? "";
        var seats       = GetValue(context, "seats")             ?? "";
        var doors       = GetValue(context, "doors")             ?? "";
        var color       = GetValue(context, "color")             ?? "";
        var techControl = GetValue(context, "technicalControl")  ?? "";
        var cylindree   = GetValue(context, "cylindree")         ?? "";
        var motoType    = GetValue(context, "motoType")          ?? "";
        var license     = GetValue(context, "license")           ?? "";

        var isMoto = !string.IsNullOrEmpty(cylindree) || !string.IsNullOrEmpty(motoType);

        if (isMoto)
        {
            sb.Append($"Je vends ma {brand} {model}".Trim());
            if (!string.IsNullOrEmpty(year))    sb.Append($" de {year}");
            if (!string.IsNullOrEmpty(mileage)) sb.Append($" avec seulement {mileage} km au compteur");
            sb.AppendLine(".");
            if (!string.IsNullOrEmpty(brand))     sb.AppendLine($"- Marque : {brand}");
            if (!string.IsNullOrEmpty(model))     sb.AppendLine($"- Modele : {model}");
            if (!string.IsNullOrEmpty(year))      sb.AppendLine($"- Annee : {year}");
            if (!string.IsNullOrEmpty(mileage))   sb.AppendLine($"- Kilometrage : {mileage} km");
            if (!string.IsNullOrEmpty(cylindree)) sb.AppendLine($"- Cylindree : {cylindree}");
            if (!string.IsNullOrEmpty(motoType))  sb.AppendLine($"- Type : {motoType}");
            if (!string.IsNullOrEmpty(color))     sb.AppendLine($"- Couleur : {color}");
            if (!string.IsNullOrEmpty(license))   sb.AppendLine($"- Permis : {license}");
        }
        else
        {
            sb.Append($"Je vends mon {brand} {model}".Trim());
            if (!string.IsNullOrEmpty(year))        sb.Append($" de {year}");
            if (!string.IsNullOrEmpty(vehicleType)) sb.Append($", un {vehicleType} spacieux et confortable");
            if (!string.IsNullOrEmpty(mileage))     sb.Append($" avec seulement {mileage} km au compteur");
            sb.AppendLine(".");
            if (!string.IsNullOrEmpty(brand))       sb.AppendLine($"- Marque : {brand}");
            if (!string.IsNullOrEmpty(model))       sb.AppendLine($"- Modele : {model}");
            if (!string.IsNullOrEmpty(year))        sb.AppendLine($"- Annee : {year}");
            if (!string.IsNullOrEmpty(mileage))     sb.AppendLine($"- Kilometrage : {mileage} km");
            if (!string.IsNullOrEmpty(dinPower))    sb.AppendLine($"- Motorisation : {dinPower} Ch");
            if (!string.IsNullOrEmpty(fuel))        sb.AppendLine($"- Carburant : {fuel}");
            if (!string.IsNullOrEmpty(gearbox))     sb.AppendLine($"- Boite de vitesses : {gearbox}");
            if (!string.IsNullOrEmpty(color))       sb.AppendLine($"- Couleur : {color}");
            if (!string.IsNullOrEmpty(vehicleType)) sb.AppendLine($"- Type de vehicule : {vehicleType}");
            if (!string.IsNullOrEmpty(seats))       sb.AppendLine($"- Nombre de sieges : {seats}");
            if (!string.IsNullOrEmpty(doors))       sb.AppendLine($"- Nombre de portes : {doors}");
            if (!string.IsNullOrEmpty(fiscalPower)) sb.AppendLine($"- Puissance fiscale : {fiscalPower} CV");
            if (!string.IsNullOrEmpty(techControl)) sb.AppendLine($"- Controle technique : Valide jusqu'en {techControl}");
        }

        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations ou pour convenir d'un essai !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackBureauFournitures(JsonElement context)
    {
        var sb    = new StringBuilder();
        var title = GetValue(context, "description") ?? "";

        sb.Append(!string.IsNullOrEmpty(title) ? $"Je vends {title}" : "Je vends du matériel de bureau");
        sb.AppendLine(".");
        sb.AppendLine("N'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackMaterielAgricole(JsonElement context)
    {
        var sb    = new StringBuilder();
        var type  = GetValue(context, "type")  ?? "";
        var annee = GetValue(context, "annee") ?? "";

        sb.Append("Je vends");
        if (!string.IsNullOrEmpty(type))
            sb.Append($" {type}");
        else
            sb.Append(" du matériel agricole");
        if (!string.IsNullOrEmpty(annee))
            sb.Append($" (année {annee})");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(type))  sb.AppendLine($"- Type : {type}");
        if (!string.IsNullOrEmpty(annee)) sb.AppendLine($"- Année modèle : {annee}");
        sb.AppendLine("\nN'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackDescription(JsonElement context)
    {
        var sb = new StringBuilder();
        var surface = GetValue(context, "surface") ?? "";
        var address = GetValue(context, "address") ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Bien de {surface} m2 a vendre" : "Bien a vendre");
        if (!string.IsNullOrEmpty(address)) sb.Append($" a {address}");
        sb.AppendLine(".");
        sb.AppendLine("N'hesitez pas a me contacter pour plus d'informations !");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackImmobilier(JsonElement context, string propertyType)
    {
        var sb = new StringBuilder();
        var surface  = GetValue(context, "surface")  ?? "";
        var rooms    = GetValue(context, "rooms")    ?? "";
        var bedrooms = GetValue(context, "bedrooms") ?? "";
        var address  = GetValue(context, "address")  ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Belle propriete de {surface} m2" : "Beau bien immobilier");
        if (!string.IsNullOrEmpty(address)) sb.Append($" situee a {address}");
        sb.AppendLine(".");
        if (!string.IsNullOrEmpty(rooms))
            sb.AppendLine($"Il comprend {rooms} pieces" + (!string.IsNullOrEmpty(bedrooms) ? $" dont {bedrooms} chambre(s)" : "") + ".");
        sb.AppendLine("N'hesitez pas a me contacter pour organiser une visite.");
        return sb.ToString().Trim();
    }

    private string GenerateFallbackBureauCommerce(JsonElement context)
    {
        var sb = new StringBuilder();
        var surface = GetValue(context, "surface") ?? "";
        var address = GetValue(context, "address") ?? "";

        sb.Append(!string.IsNullOrEmpty(surface) ? $"Local professionnel de {surface} m2" : "Local professionnel");
        if (!string.IsNullOrEmpty(address)) sb.Append($" a {address}");
        sb.AppendLine(".");
        sb.AppendLine("Ideal pour investisseur ou activite professionnelle. Contactez-nous pour plus de details.");
        return sb.ToString().Trim();
    }

    // ==========================================
    // SECTION : CONSTRUCTION DES PROMPTS
    // ==========================================

    private string BuildPrompt(JsonElement context)
    {
        var category     = GetValue(context, "category")     ?? "";
        var propertyType = GetValue(context, "propertyType") ?? "";

        var isServiceRep    = category.Contains("service", StringComparison.OrdinalIgnoreCase)
                            && (category.Contains("reparation", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("r\u00e9paration", StringComparison.OrdinalIgnoreCase));
        var isBtpChantier   = category.Contains("btp", StringComparison.OrdinalIgnoreCase)
                            || (category.Contains("chantier", StringComparison.OrdinalIgnoreCase)
                            && category.Contains("oeuvre", StringComparison.OrdinalIgnoreCase));
        var isPoidsLourds   = category.Contains("poids", StringComparison.OrdinalIgnoreCase)
                            && (category.Contains("lourd", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("lourds", StringComparison.OrdinalIgnoreCase));
        var isManutention   = category.Contains("manutention", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("levage", StringComparison.OrdinalIgnoreCase);
        var isIndustriel    = category.Contains("industriel", StringComparison.OrdinalIgnoreCase);
        var isRestaurant    = category.Contains("restaurant", StringComparison.OrdinalIgnoreCase);
        var isCommerce      = category.Contains("commerce", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("march\u00e9", StringComparison.OrdinalIgnoreCase);
        var isMedical       = category.Contains("m\u00e9dical", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("medical", StringComparison.OrdinalIgnoreCase);
        var isOrdinateur    = category.Contains("ordinateur", StringComparison.OrdinalIgnoreCase);
        var isAccInfo       = category.Contains("accessoire", StringComparison.OrdinalIgnoreCase)
                            && category.Contains("informatique", StringComparison.OrdinalIgnoreCase);
        var isAccTelephone  = category.Contains("accessoire", StringComparison.OrdinalIgnoreCase)
                            && (category.Contains("t\u00e9l\u00e9phone", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("telephone", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("objet", StringComparison.OrdinalIgnoreCase));
        var isJeuxVideo     = category.Contains("jeux", StringComparison.OrdinalIgnoreCase)
                            && (category.Contains("vid\u00e9o", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("video", StringComparison.OrdinalIgnoreCase));
        var isConsole       = !isJeuxVideo && category.Contains("console", StringComparison.OrdinalIgnoreCase);
        var isTablette      = category.Contains("tablette", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("liseuse", StringComparison.OrdinalIgnoreCase);
        var isPhotoAudio    = (category.Contains("photo", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("audio", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("vid\u00e9o", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("video", StringComparison.OrdinalIgnoreCase))
                            && !category.Contains("ordinateur", StringComparison.OrdinalIgnoreCase)
                            && !category.Contains("tablette", StringComparison.OrdinalIgnoreCase);
        var isTelephone     = category.Contains("t\u00e9l\u00e9phone", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("telephone", StringComparison.OrdinalIgnoreCase)
                            || (category.Contains("objet", StringComparison.OrdinalIgnoreCase)
                            && category.Contains("connect", StringComparison.OrdinalIgnoreCase));
        if (isServiceRep || isBtpChantier || isPoidsLourds || isManutention || isIndustriel || isRestaurant || isCommerce || isMedical) return string.Empty;

        var isEquipVelo         = (category.Contains("equipements", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("\u00e9quipements", StringComparison.OrdinalIgnoreCase))
                            && (category.Contains("velo", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("v\u00e9lo", StringComparison.OrdinalIgnoreCase));
        var isVelo              = !isEquipVelo && (category.Contains("velo", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("v\u00e9lo", StringComparison.OrdinalIgnoreCase));
        var isImmobilier        = !isEquipVelo && !isVelo && (category.Contains("immobilier", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("immobili", StringComparison.OrdinalIgnoreCase));
        var isBureauFournitures = (category.Contains("mat\u00e9riel", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("materiel", StringComparison.OrdinalIgnoreCase))
                            && category.Contains("bureau", StringComparison.OrdinalIgnoreCase);
        var isBureauCommerce    = !isBureauFournitures
                            && (category.Contains("bureau", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("commerce", StringComparison.OrdinalIgnoreCase));
        var isMaterielAgri      = (category.Contains("mat\u00e9riel", StringComparison.OrdinalIgnoreCase)
                            || category.Contains("materiel", StringComparison.OrdinalIgnoreCase))
                            && (category.Contains("agri", StringComparison.OrdinalIgnoreCase));

        if (isPhotoAudio)        return BuildPhotoAudioPrompt(context);
        if (isTelephone)         return BuildTelephonePrompt(context);
        if (isTablette)          return BuildTablettePrompt(context);
        if (isAccTelephone)      return BuildAccTelephonePrompt(context);
        if (isJeuxVideo)         return BuildJeuxVideoPrompt(context);
        if (isConsole)           return BuildConsolePrompt(context);
        if (isAccInfo)           return BuildAccInfoPrompt(context);
        if (isOrdinateur)        return BuildOrdinateurPrompt(context);
        if (isEquipVelo)         return BuildEquipVeloPrompt(context);
        if (isVelo)              return BuildVeloPrompt(context);
        if (isBureauFournitures) return BuildBureauFournituresPrompt(context);
        if (isBureauCommerce)    return BuildBureauCommercePrompt(context);
        if (isImmobilier)        return BuildImmobilierPrompt(context, propertyType);
        if (isMaterielAgri)      return BuildMaterielAgricolePrompt(context);

        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente en francais en te basant sur ces informations :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildPhotoAudioPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        var univers = GetValue(context, "univers") ?? "";
        sb.AppendLine($"Genere une description d'annonce de vente d'appareil {univers} en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'appareil :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildTelephonePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de telephone ou objet connecte en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'appareil :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildTablettePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de tablette ou liseuse en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'appareil :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildJeuxVideoPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de jeu video ou accessoire gaming en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildConsolePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de console de jeux ou accessoire gaming en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildAccTelephonePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente d'accessoire téléphone ou objet connecté en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'accessoire :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildAccInfoPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente d'accessoire informatique en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'accessoire :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildOrdinateurPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente d'ordinateur en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caracteristiques de l'ordinateur :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildBureauFournituresPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente d'équipements et fournitures de bureau en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les informations de l'annonce :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildMaterielAgricolePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de matériel agricole en francais, style naturel et professionnel.");
        sb.AppendLine("Voici les caractéristiques du matériel :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildEquipVeloPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente d'equipement velo en francais, style naturel et accrocheur.");
        sb.AppendLine("Voici les caracteristiques de l'equipement :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildVeloPrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce de vente de velo en francais, style naturel et accrocheur.");
        sb.AppendLine("Voici les caracteristiques du velo :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee, sans commentaire.");
        return sb.ToString();
    }

    private string BuildImmobilierPrompt(JsonElement context, string propertyType)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"Genere une description d'annonce immobiliere pour un(e) {propertyType} en francais, style professionnel et attractif.");
        sb.AppendLine("Voici les informations du bien :");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee.");
        return sb.ToString();
    }

    private string BuildBureauCommercePrompt(JsonElement context)
    {
        var sb = new StringBuilder();
        sb.AppendLine("Genere une description d'annonce pour un local de type bureau ou commerce en francais.");
        foreach (var prop in context.EnumerateObject())
            sb.AppendLine($"- {prop.Name}: {prop.Value}");
        sb.AppendLine("\nReponds UNIQUEMENT avec la description generee.");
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
                JsonValueKind.True   => "Oui",
                JsonValueKind.False  => "Non",
                _                   => prop.ToString()
            };
        }
        return null;
    }
}
