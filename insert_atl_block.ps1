$htmlPath = 'C:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\deposer-annonce\deposer-annonce.component.html'
$blockPath = 'C:\Users\X280\source\repos\leboncoin\atl_block.html'

$html  = [System.IO.File]::ReadAllText($htmlPath,  [System.Text.Encoding]::UTF8)
$block = [System.IO.File]::ReadAllText($blockPath, [System.Text.Encoding]::UTF8)

$anchor = "isImmobilierCategory() && stepHasField(step, 'propertyType')"

$idx = $html.IndexOf($anchor)
if ($idx -lt 0) { Write-Host "ANCHOR NOT FOUND"; exit 1 }

# Reculer jusqu'au debut de la ligne (trouver le dernier \n avant idx)
$lineStart = $html.LastIndexOf("`n", $idx)
if ($lineStart -lt 0) { $lineStart = 0 } else { $lineStart += 1 }

$newHtml = $html.Substring(0, $lineStart) + $block + $html.Substring($lineStart)
[System.IO.File]::WriteAllText($htmlPath, $newHtml, [System.Text.Encoding]::UTF8)
Write-Host "Done. New length: $($newHtml.Length)"
