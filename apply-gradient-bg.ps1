# Apply radial gradient background to all pages
$pages = Get-ChildItem -Path "frontend/public/pages" -Recurse -Filter "index.html"

foreach ($page in $pages) {
    Write-Host "Processing: $($page.Name)"
    $content = Get-Content $page.FullName -Raw -Encoding UTF8
    
    # Find body tag and add gradient class
    if ($content -match '<body class="([^"]*)"') {
        $currentClass = $matches[1]
        # Add bg-gradient-radial if not already present
        if ($currentClass -notmatch 'bg-gradient-radial') {
            $newClass = $currentClass -replace 'bg-background-dark', 'bg-background-dark bg-gradient-radial'
            $content = $content -replace "<body class=""$currentClass""", "<body class=""$newClass"""
        }
    }
    
    # Add gradient style if not present in head
    if ($content -notmatch 'bg-gradient-radial') {
        $gradientStyle = @"
    <style>
        .bg-gradient-radial {
            background: radial-gradient(circle at top right, rgba(212,163,115,0.08) 0%, #0a0c10 80%);
        }
    </style>
"@
        $content = $content -replace '(</head>)', "$gradientStyle`n`$1"
    }
    
    Set-Content $page.FullName -Value $content -Encoding UTF8 -NoNewline
}

Write-Host "All pages updated with radial gradient background!"
