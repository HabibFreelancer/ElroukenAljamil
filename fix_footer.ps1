$file = 'c:\Users\X280\source\repos\leboncoin\elrouken-aljamil-client\src\app\pages\home\home.component.html'
$content = [System.IO.File]::ReadAllText($file)

# Add footer-grid div after footer-section opening
$old = '<section class="footer-section">'
$new = '<section class="footer-section">' + "`r`n" + '  <div class="footer-grid">'

if ($content.Contains($old)) {
    $content = $content.Replace($old, $new)
    Write-Host "footer-grid added"
} else {
    Write-Host "NOT FOUND"
}

[System.IO.File]::WriteAllText($file, $content)
Write-Host "Done"
