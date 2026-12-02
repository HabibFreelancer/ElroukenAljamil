$file = 'c:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\deposer-annonce\deposer-annonce.component.ts'
$content = [System.IO.File]::ReadAllText($file)

$replacements = @(
    @{ Old = '/annonces/suggest-categories'; New = '/listings/suggest-categories' },
    @{ Old = '/annonces/ad-types/'; New = '/listings/adtypes/' },
    @{ Old = '/annonces/price-estimate'; New = '/listings/price-estimate' },
    @{ Old = '/annonces/draft'; New = '/listings/draft' },
    @{ Old = '`${this.apiUrl}/annonces`'; New = '`${this.apiUrl}/listings`' }
)

foreach ($r in $replacements) {
    if ($content.Contains($r.Old)) {
        $content = $content.Replace($r.Old, $r.New)
        Write-Host "Replaced: $($r.Old) -> $($r.New)"
    } else {
        Write-Host "NOT FOUND: $($r.Old)"
    }
}

[System.IO.File]::WriteAllText($file, $content)
Write-Host "Done"
