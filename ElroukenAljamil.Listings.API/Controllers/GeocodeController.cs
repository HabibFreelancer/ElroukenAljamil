using Microsoft.AspNetCore.Mvc;

namespace ElroukenAljamil.Listings.API.Controllers
{
    [ApiController]
    [Route("api/geocode")]
    public class GeocodeController : ControllerBase
    {
        private readonly IHttpClientFactory _httpClientFactory;

        public GeocodeController(IHttpClientFactory httpClientFactory)
            => _httpClientFactory = httpClientFactory;

        /// <summary>Recherche de villes tunisiennes via Nominatim (proxy serveur → pas de CORS).</summary>
        [HttpGet("search")]
        public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int limit = 5, CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(q) || q.Length < 2)
                return Ok(Array.Empty<object>());

            var client = _httpClientFactory.CreateClient("nominatim");
            var url = $"search?q={Uri.EscapeDataString(q)}&format=json&countrycodes=tn&limit={limit}&addressdetails=1";
            var response = await client.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode)
                return StatusCode((int)response.StatusCode);

            var content = await response.Content.ReadAsStringAsync(ct);
            return Content(content, "application/json");
        }

        /// <summary>Géocodage inverse (lat/lon → adresse) via Nominatim.</summary>
        [HttpGet("reverse")]
        public async Task<IActionResult> Reverse([FromQuery] double lat, [FromQuery] double lon, CancellationToken ct = default)
        {
            var client = _httpClientFactory.CreateClient("nominatim");
            var url = $"reverse?lat={lat}&lon={lon}&format=json&addressdetails=1";
            var response = await client.GetAsync(url, ct);
            if (!response.IsSuccessStatusCode)
                return StatusCode((int)response.StatusCode);

            var content = await response.Content.ReadAsStringAsync(ct);
            return Content(content, "application/json");
        }
    }
}
