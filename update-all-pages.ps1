# PowerShell script to update all page colors to gold theme
$pages = Get-ChildItem -Path "frontend/public/pages" -Recurse -Filter "index.html"

foreach ($page in $pages) {
    Write-Host "Updating: $($page.FullName)"
    $content = Get-Content $page.FullName -Raw -Encoding UTF8
    
    # Replace primary color from teal to gold
    $content = $content -replace '"primary":\s*"#09b3ba"', '"primary": "#d4a373"'
    $content = $content -replace '"primary": "#09b3ba"', '"primary": "#d4a373"'
    
    # Replace background-dark
    $content = $content -replace '"background-dark":\s*"#102222"', '"background-dark": "#0a0c10"'
    $content = $content -replace '"background-dark": "#102222"', '"background-dark": "#0a0c10"'
    
    # Replace rgba colors (teal to gold)
    $content = $content -replace 'rgba\(9,179,186', 'rgba(212,163,115'
    $content = $content -replace 'rgba\(9, 179, 186', 'rgba(212, 163, 115'
    
    # Replace hex colors
    $content = $content -replace '#09b3ba', '#d4a373'
    $content = $content -replace '#0b1220', '#0a0c10'
    $content = $content -replace '#0f172a', '#111317'
    $content = $content -replace '#102222', '#0a0c10'
    
    # Replace tailwind classes that might use teal
    $content = $content -replace 'bg-teal-', 'bg-primary/'
    $content = $content -replace 'border-teal-', 'border-primary/'
    $content = $content -replace 'text-teal-', 'text-primary/'
    
    # Save the file
    Set-Content $page.FullName -Value $content -Encoding UTF8 -NoNewline
}

Write-Host "All pages updated successfully!"
```