$files = Get-ChildItem -Path "frontend/public/pages" -Recurse -Filter "index.html"
foreach ($file in $files) {
    $content = Get-Content $file.FullName -Raw -Encoding UTF8
    # 替换主色
    $content = $content -replace 'primary: "#09b3ba"', 'primary: "#d4a373"'
    $content = $content -replace 'background-dark: "#102222"', 'background-dark: "#0a0c10"'
    # 替换 rgba 中的青色为金色
    $content = $content -replace 'rgba\(9,179,186', 'rgba(212,163,115'
    # 替换可能直接出现的十六进制青色（如边框色、文字色）
    $content = $content -replace '#09b3ba', '#d4a373'
    $content = $content -replace '#0b1220', '#0a0c10'  # 背景深色统一
    $content = $content -replace '#0f172a', '#111317'  # 导航背景
    Set-Content $file.FullName -Value $content -Encoding UTF8 -NoNewline
}
Write-Host "已更新所有独立页面的颜色配置"