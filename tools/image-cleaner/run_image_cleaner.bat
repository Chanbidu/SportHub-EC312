@echo off
chcp 65001 >nul
cd /d "%~dp0"
if "%~1"=="" (
  echo ZoSan Image Cleaner v1.0.3
  echo.
  echo 1. doctor
  echo 2. scan
  echo 3. remove-bg
  echo 4. verify
  echo 5. cleanup-missing (exactly 15 + confirm)
  echo 6. generate-sql
  echo 7. apply
  echo.
  set /p MODE=Chon mode: 
  if "%MODE%"=="1" python image_cleaner.py doctor
  if "%MODE%"=="2" python image_cleaner.py scan
  if "%MODE%"=="3" python image_cleaner.py remove-bg
  if "%MODE%"=="4" python image_cleaner.py verify
  if "%MODE%"=="5" python image_cleaner.py cleanup-missing --expected 15 --yes-i-know
  if "%MODE%"=="6" python image_cleaner.py generate-sql
  if "%MODE%"=="7" python image_cleaner.py apply --yes-i-know
  pause
  exit /b
)
python image_cleaner.py %*
