@echo off
setlocal
cd /d "%~dp0"
title Financas do casal

set "PORT=3210"
set "APP_URL=http://localhost:%PORT%"

rem Find Bun (PATH or the default install folder).
where bun >nul 2>nul
if %errorlevel%==0 (
  set "BUN=bun"
) else if exist "%USERPROFILE%\.bun\bin\bun.exe" (
  set "BUN=%USERPROFILE%\.bun\bin\bun.exe"
) else (
  echo Bun nao encontrado. Instale com:
  echo   powershell -c "irm bun.sh/install.ps1 | iex"
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias...
  "%BUN%" install || goto :error
)

echo Compilando a interface...
"%BUN%" run build || goto :error

echo Abrindo o navegador em %APP_URL% ...
start "" "%APP_URL%"

echo Servidor iniciado. Feche esta janela para desligar.
"%BUN%" run start || goto :error
exit /b 0

:error
echo.
echo Algo deu errado. Veja a mensagem acima.
pause
exit /b 1
