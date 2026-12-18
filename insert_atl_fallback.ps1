$filePath = 'C:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\deposer-annonce\deposer-annonce.component.ts'
$content = [System.IO.File]::ReadAllText($filePath, [System.Text.Encoding]::UTF8)

$newMethod = @'

  private buildAccTelephoneFallbackDescription(): string {
    const produit = this.getAtlProduitLabel(this.formData['atlProduit'] || '') || '';
    const marque  = this.getAtlMarqueLabel(this.formData['atlMarque']  || '') || '';
    const couleur = this.getAtlCouleurLabel(this.formData['atlCouleur'] || '') || '';
    const etat    = this.getAtlEtatLabel(this.formData['atlEtat']    || '') || '';
    let desc = 'Je vends';
    if (marque && marque !== 'Autre') desc += ' ' + marque;
    desc += produit ? ' ' + produit : ' un accessoire t\u00e9l\u00e9phone';
    if (etat) desc += ' en ' + etat.toLowerCase();
    desc += '.\n';
    if (produit)  desc += '- Produit : ' + produit + '\n';
    if (marque)   desc += '- Marque : ' + marque + '\n';
    if (couleur)  desc += '- Couleur : ' + couleur + '\n';
    if (etat)     desc += '- \u00c9tat : ' + etat + '\n';
    desc += `\nN'h\u00e9sitez pas \u00e0 me contacter pour plus d'informations !`;
    return desc;
  }

'@

$anchor = '  private buildConsolesFallbackDescription'
$idx = $content.IndexOf($anchor)
if ($idx -lt 0) { Write-Host "ANCHOR NOT FOUND"; exit 1 }

$newContent = $content.Substring(0, $idx) + $newMethod + $content.Substring($idx)
[System.IO.File]::WriteAllText($filePath, $newContent, [System.Text.Encoding]::UTF8)
Write-Host "Done. New length: $($newContent.Length)"
