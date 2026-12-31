[CmdletBinding()]
param(
  [string]$LanIp,
  [string]$Cert,
  [string]$Key,
  [string]$AppOrigin
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Get-PackGuardBridge {
  # Pin both the official Windows x64 release and the executable in the local cache.
  $version = '1.23.0'
  $zipHash = '4bd2a2d5347c9644faa1479aacfb6bd7d376870f4b27a60de829ac8d3c5a1534'
  $exeHash = '337b20b0c3c348dc96f7762734da7a71d1d37e4dfe4dcf291a88ffb467c193f7'
  $dir = Join-Path $env:LOCALAPPDATA "PackGuard/camera/$version"
  $exe = Join-Path $dir 'mediamtx.exe'
  if (!(Test-Path -LiteralPath $exe)) {
    Write-Host "Đang tải MediaMTX $version cho Windows x64..."
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    $zip = Join-Path $dir "download-$PID.zip"
    try {
      $url = "https://github.com/bluenviron/mediamtx/releases/download/v$version/mediamtx_v${version}_windows_amd64.zip"
      Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip -TimeoutSec 120
      if ((Get-FileHash -LiteralPath $zip).Hash -ne $zipHash) { throw 'Gói tải về không khớp. Đã hủy.' }
      Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
    } finally {
      if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip }
    }
  }
  if ((Get-FileHash -LiteralPath $exe).Hash -ne $exeHash) { throw 'Tệp MediaMTX không khớp. Đã hủy.' }
  return $exe
}

function Read-PackGuardSource {
  Write-Host 'Dùng địa chỉ RTSP của camera hoặc kênh đầu ghi, ưu tiên H.264.'
  Write-Host 'Ví dụ cho kênh 1 của Hikvision: rtsp://192.168.1.50:554/Streaming/Channels/101'
  $address = (Read-Host 'Địa chỉ RTSP, không kèm tài khoản').Trim()
  $uri = $null
  if (![Uri]::TryCreate($address, [UriKind]::Absolute, [ref]$uri) -or
      $uri.Scheme -notin @('rtsp','rtsps') -or !$uri.Host -or $uri.UserInfo -or $uri.Fragment) {
    throw 'Cần địa chỉ rtsp:// hoặc rtsps:// hợp lệ. Nhập riêng tài khoản ở bước sau.'
  }
  $user = Read-Host 'Tài khoản chỉ xem (Enter nếu camera không yêu cầu)'
  if (!$user) { return $address }
  $password = Read-Host 'Mật khẩu camera' -AsSecureString
  try {
    $login = [Uri]::EscapeDataString($user)
    $secret = [Uri]::EscapeDataString([Net.NetworkCredential]::new('', $password).Password)
    return $address.Insert($address.IndexOf('://') + 3, "${login}:${secret}@")
  } finally {
    $password.Dispose()
  }
}

Write-Host 'PackGuard | Kết nối camera tại bàn đóng hàng' -ForegroundColor Cyan
$endpoint = 'http://127.0.0.1:8889/packguard/whep'
if ($LanIp) {
  $ip = [Net.IPAddress]::Parse($LanIp)
  if ($ip.AddressFamily -ne 'InterNetwork' -or $ip.ToString() -notmatch '^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)' -or
      !$Cert -or !$Key) {
    throw 'Qua Wi-Fi, cần -LanIp là IPv4 riêng của máy này, -Cert và -Key là tệp PEM cho HTTPS.'
  }
  $env:MTX_WEBRTCENCRYPTION = 'yes'
  $env:MTX_WEBRTCSERVERCERT = (Resolve-Path -LiteralPath $Cert).Path
  $env:MTX_WEBRTCSERVERKEY = (Resolve-Path -LiteralPath $Key).Path
  $env:MTX_WEBRTCADDRESS = "${ip}:8889"
  $env:MTX_WEBRTCLOCALUDPADDRESS = "${ip}:8189"
  $env:MTX_WEBRTCADDITIONALHOSTS = $ip.ToString()
  $endpoint = "https://${ip}:8889/packguard/whep"
  if (!$AppOrigin) { $AppOrigin = "https://${ip}:5173" }
}
if ($AppOrigin) {
  if ($AppOrigin -notmatch '^https://[a-zA-Z0-9.-]+(:[0-9]+)?$') { throw 'Cần địa chỉ HTTPS của PackGuard, không kèm đường dẫn.' }
  $env:MTX_WEBRTCALLOWORIGINS = "$AppOrigin,https://packguard.pages.dev"
}
$exe = Get-PackGuardBridge
if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 8889) {
  throw 'Cổng 8889 đang được dùng. Dừng phiên kết nối cũ trước khi mở camera.'
}
try {
  # Pass both secrets only to the child process. Never write a camera URL
  # containing credentials into a file, command line, or Vite environment.
  $env:MTX_PATHS_PACKGUARD_SOURCE = Read-PackGuardSource
  $bytes = New-Object byte[] 12
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $env:MTX_AUTHINTERNALUSERS_0_PASS = [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_')
  Write-Host 'Trong PackGuard, chọn Đóng hàng > Camera IP / đầu ghi.'
  Write-Host "Liên kết WHEP   $endpoint"
  Write-Host "Mã kết nối      $env:MTX_AUTHINTERNALUSERS_0_PASS" -ForegroundColor Green
  Write-Host 'Giữ cửa sổ này mở. Nhấn Ctrl+C để dừng sau khi lưu đơn cuối.'
  & $exe (Join-Path $PSScriptRoot 'mediamtx.yml')
  if ($LASTEXITCODE -ne 0) { throw 'Không mở được bộ kết nối camera. Kiểm tra cổng mạng và cấu hình.' }
} finally {
  Remove-Item Env:MTX_PATHS_PACKGUARD_SOURCE,Env:MTX_AUTHINTERNALUSERS_0_PASS -ErrorAction SilentlyContinue
}
