@echo off
chcp 65001 >nul
setlocal EnableExtensions

pushd "%~dp0"

echo ============================================================
echo   ZOSAN / SPORTHUB - DUNG HE THONG ^(GIU NGUYEN DU LIEU^)
echo ============================================================
echo.

docker compose stop
if errorlevel 1 (
    echo [LOI] Khong the dung cac container. Kiem tra lai Docker Desktop.
) else (
    echo [OK] Da dung toan bo dich vu ZoSan. Du lieu database van duoc giu nguyen.
)

echo.
pause
popd
exit /b 0
