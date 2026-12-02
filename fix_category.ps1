$file = 'c:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\deposer-annonce\deposer-annonce.component.ts'
$content = [System.IO.File]::ReadAllText($file)

# Fix 1: add normalizeStr + update isVehiculeCategory
$old1 = "  get isVehiculeCategory(): boolean {`r`n    const cat = this.annonce.category.toLowerCase();`r`n    return cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');`r`n  }"
$new1 = "  private normalizeStr(s: string): string {`r`n    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');`r`n  }`r`n`r`n  get isVehiculeCategory(): boolean {`r`n    const cat = this.normalizeStr(this.annonce.category);`r`n    return cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');`r`n  }"

if ($content.Contains($old1)) {
    $content = $content.Replace($old1, $new1)
    Write-Host "Fix1 OK"
} else {
    Write-Host "Fix1 NOT FOUND - trying LF only"
    $old1lf = "  get isVehiculeCategory(): boolean {`n    const cat = this.annonce.category.toLowerCase();`n    return cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');`n  }"
    $new1lf = "  private normalizeStr(s: string): string {`n    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');`n  }`n`n  get isVehiculeCategory(): boolean {`n    const cat = this.normalizeStr(this.annonce.category);`n    return cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');`n  }"
    if ($content.Contains($old1lf)) {
        $content = $content.Replace($old1lf, $new1lf)
        Write-Host "Fix1 LF OK"
    } else {
        Write-Host "Fix1 STILL NOT FOUND"
    }
}

# Fix 2: update isImmobilierCategory
$old2 = "  isImmobilierCategory(): boolean {`n    const cat = this.annonce.category.toLowerCase();`n    const isVehicule = cat.includes('vehicules') || cat.includes('voiture') || cat.includes('moto');`n    if (isVehicule) return false;`n`n    return cat.includes('immobilier') || cat.includes('immobili')`n        || cat.includes('ventes') || cat.includes('locations')`n        || cat.includes('location/') || cat.includes('neuf')`n        || cat.includes('coloc');`n`n  }"
$new2 = "  isImmobilierCategory(): boolean {`n    if (this.isVehiculeCategory) return false;`n    const cat = this.normalizeStr(this.annonce.category);`n    return cat.includes('immobilier') || cat.includes('immobili')`n        || cat.includes('ventes') || cat.includes('locations')`n        || cat.includes('location/') || cat.includes('neuf')`n        || cat.includes('coloc');`n  }"

if ($content.Contains($old2)) {
    $content = $content.Replace($old2, $new2)
    Write-Host "Fix2 OK"
} else {
    Write-Host "Fix2 NOT FOUND"
}

[System.IO.File]::WriteAllText($file, $content)
Write-Host "Done. normalizeStr present: $($content.Contains('normalizeStr'))"
