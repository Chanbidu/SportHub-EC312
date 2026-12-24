@echo off
chcp 65001 >nul
setlocal EnableExtensions

pushd "%~dp0"

echo ============================================================
echo   ZOSAN / SPORTHUB - NAP LAI DU LIEU CHUAN TU DAU
echo ============================================================
echo.
echo CANH BAO: Thao tac nay se xoa du lieu MySQL cuc bo hien tai
echo va tu dong nap lai bo du lieu chuan ^(520 san pham active, 20 san,
echo 6 bai viet cong dong va 3 tai khoan dung thu^).
echo.
set /p CONFIRM="Ban co chac chan muon tiep tuc? (go Y roi nhan Enter): "
if /I not "%CONFIRM%"=="Y" (
    echo Da huy thao tac.
    pause
    popd
    exit /b 0
)

docker info >nul 2>&1
if errorlevel 1 (
    echo [LOI] Hay mo Docker Desktop truoc khi chay file nay!
    pause
    popd
    exit /b 1
)

if not exist "server-api\database\init\01_zosan_full.sql" (
    echo [LOI] Khong tim thay file server-api\database\init\01_zosan_full.sql!
    pause
    popd
    exit /b 1
)

echo [1/3] Kiem tra container MySQL...
docker inspect -f "{{.State.Running}}" zosan_mysql 2>nul | findstr /I "true" >nul
if not errorlevel 1 (
    echo [2/3] Dang lam moi database zosan_community ^(giu lai cache npm/composer cho nhanh^)...
    docker exec zosan_mysql mysql -uroot -prootpassword -e "DROP DATABASE IF EXISTS zosan_community; CREATE DATABASE zosan_community CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
    if errorlevel 1 (
        echo [LOI] Khong the tao lai database zosan_community.
        pause
        popd
        exit /b 1
    )
    docker exec -i zosan_mysql mysql -uroot -prootpassword --default-character-set=utf8mb4 zosan_community < "server-api\database\init\01_zosan_full.sql"
    if errorlevel 1 (
        echo [LOI] Khong the nap file 01_zosan_full.sql.
        pause
        popd
        exit /b 1
    )
    echo   - Da nap lai toan bo du lieu chuan thanh cong!
    echo [3/3] Dam bao toan bo dich vu dang hoat dong...
    call "%~dp0start-zosan.bat"
    popd
    exit /b 0
)

echo [2/3] Xoa container va volume du lieu cu...
docker compose down -v
if errorlevel 1 (
    echo [LOI] Khong the reset volume Docker.
    pause
    popd
    exit /b 1
)

echo [3/3] Khoi dong lai va tu dong nap bo du lieu chuan...
call "%~dp0start-zosan.bat"

popd
exit /b 0
