$file = 'c:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\deposer-annonce\deposer-annonce.component.ts'
$lines = [System.IO.File]::ReadAllLines($file)

# Find the line index of isImmobilierCategory (0-based)
$startIdx = -1
for ($i = 0; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^\s+isImmobilierCategory\(\): boolean \{') {
        $startIdx = $i
        break
    }
}

if ($startIdx -eq -1) {
    Write-Host "isImmobilierCategory not found"
    exit 1
}

# Find closing brace
$endIdx = -1
for ($i = $startIdx + 1; $i -lt $lines.Length; $i++) {
    if ($lines[$i] -match '^\s+\}') {
        $endIdx = $i
        break
    }
}

Write-Host "Found isImmobilierCategory at lines $($startIdx+1) to $($endIdx+1)"

# Build replacement lines
$newLines = @(
    '  isImmobilierCategory(): boolean {',
    '    if (this.isVehiculeCategory) return false;',
    "    const cat = this.normalizeStr(this.annonce.category);",
    "    return cat.includes('immobilier') || cat.includes('immobili')",
    "        || cat.includes('ventes') || cat.includes('locations')",
    "        || cat.includes('location/') || cat.includes('neuf')",
    "        || cat.includes('coloc');",
    '  }'
)

# Replace lines startIdx..endIdx with newLines
$before = $lines[0..($startIdx-1)]
$after = $lines[($endIdx+1)..($lines.Length-1)]
$result = $before + $newLines + $after

[System.IO.File]::WriteAllLines($file, $result)
Write-Host "Done. Lines now:"
Get-Content $file | Select-Object -Index ($startIdx..($startIdx+9)) | ForEach-Object -Begin {$i=$startIdx+1} -Process { "$i`: $_"; $i++ }
