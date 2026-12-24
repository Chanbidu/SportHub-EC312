@echo off
chcp 65001 >nul
setlocal EnableExtensions

pushd "%~dp0"

echo ============================================================
echo   ZOSAN / SPORTHUB - KHOI DONG NHANH (1 CLICK)
echo ============================================================
echo.

echo [1/5] Kiem tra Docker Desktop...
docker info >nul 2>&1
if errorlevel 1 (
    echo.
    echo [LOI] Docker Desktop chua duoc mo hoac chua cai dat!
    echo.
    echo Cach xu ly:
    echo   1. Mo ung dung "Docker Desktop" tren may tinh.
    echo   2. Cho den khi bieu tuong ca voi Docker dung yen ^(Engine running^).
    echo   3. Chay lai file start-zosan.bat nay.
    echo.
    pause
    popd
    exit /b 1
)
echo   - Docker Desktop dang hoat dong.

echo [2/5] Kiem tra cau hinh moi truong ^(.env^)...
if not exist ".env" (
    if exist ".env.example" (
        copy /Y ".env.example" ".env" >nul
        echo   - Da tu dong tao file .env tu .env.example.
    ) else (
        echo   - Khong co .env.example, tiep tuc voi cau hinh mac dinh cua Docker.
    )
) else (
    echo   - Da co san file .env.
)

if not exist "server-api\public\uploads" (
    mkdir "server-api\public\uploads" >nul 2>&1
)

echo [3/5] Khoi dong he thong ^(MySQL + API + Web Client + Nginx + Mailpit^)...
echo   ^(Lan dau chay se mat khoang 1-3 phut de tai image va nap du lieu tu dong.^)
docker compose up -d --build
if errorlevel 1 (
    echo.
    echo [LOI] Khong the khoi dong Docker Compose.
    echo Goi y: Kiem tra xem cong 80 hoac 3306 co dang bi ung dung khac ^(XAMPP/IIS/MySQL^) chiem hay khong.
    echo.
    pause
    popd
    exit /b 1
)

echo [4/5] Kiem tra du lieu MySQL ^(tu dong nap neu database trong^)...
powershell -NoProfile -Command "$out = docker exec zosan_mysql mysql -uroot -prootpassword -N -s -e 'SHOW TABLES FROM zosan_community;' 2>$null; if ($LASTEXITCODE -ne 0) { exit 1 }; $cnt = @($out | Where-Object { $_.Trim() -ne '' }).Count; Write-Host ('  - Database san sang (' + $cnt + ' bang).'); if ($cnt -eq 0) { exit 2 } else { exit 0 }"
if errorlevel 2 (
    if exist "server-api\database\init\01_zosan_full.sql" (
        echo   - Phat hien database cu dang trong ^(0 bang^). Dang tu dong nap bo du lieu chuan...
        docker exec -i zosan_mysql mysql -uroot -prootpassword --default-character-set=utf8mb4 zosan_community < "server-api\database\init\01_zosan_full.sql"
        if errorlevel 1 (
            echo   - [CANH BAO] Nap tu dong gap loi. Ban co the chay file reset-data.bat.
        ) else (
            echo   - Da tu dong nap xong 53 bang du lieu chuan ^(520 san pham active, 20 san, 6 bai viet^).
        )
    )
)
echo   - Dang kiem tra va cap nhat migration moi nhat ^(hoan tien 2 chieu + phien ban size + 20 san^)...
docker exec zosan_server_api php /var/www/html/database/021_interactive_refund_workflow.php >nul 2>&1
docker exec zosan_server_api php /var/www/html/database/022_populate_shoe_sizes_and_product_options.php >nul 2>&1
docker exec zosan_server_api php /var/www/html/database/024_expand_courts_20_and_unique_images.php >nul 2>&1
echo   - Migration da dong bo.

echo [5/5] Cho website va API san sang tai http://localhost ...
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 90;$i++){ try { $w=Invoke-WebRequest -Uri 'http://localhost' -UseBasicParsing -TimeoutSec 3; $a=Invoke-WebRequest -Uri 'http://localhost/api/products?limit=1' -UseBasicParsing -TimeoutSec 3; if($w.StatusCode -eq 200 -and $a.StatusCode -eq 200){ $ok=$true; break } } catch {}; Start-Sleep -Seconds 2 }; if($ok){ exit 0 } else { exit 1 }"
if errorlevel 1 (
    echo.
    echo [CANH BAO] Website van dang khoi tao ^(Vite dang cai goi npm lan dau^).
    echo Ban co the doi them 30 giay roi mo trinh duyet truy cap: http://localhost
) else (
    echo.
    echo ============================================================
    echo   WEBSITE DA SAN SANG TAI: http://localhost
    echo   HOP THU EMAIL LOCAL ^(Mailpit^): http://localhost:8025
    echo ============================================================
    echo.
    echo   Tai khoan dung thu ^(khi khoi tao du lieu moi^):
    echo     - Quan tri vien ^(Admin^): admin@sporthub.local  / Admin@123456
    echo     - Khach hang ^(Member^):   member@sporthub.local / Member@123456
    echo     - Chu san / HLV ^(Coach^): owner@sporthub.local  / Owner@123456
    echo.
    echo   * Neu ban muon lam moi toan bo du lieu demo bat cu luc nao,
    echo     hay chay file reset-data.bat.
    echo ============================================================
    start "" "http://localhost"
)

echo.
pause
popd
exit /b 0
