@echo off
setlocal
title Fuy Aventura - Demostracion local

set "FUY_BASE=%~dp0"
set "FUY_ZIP=%FUY_BASE%Fuy-Aventura.zip"
set "FUY_DIR=%FUY_BASE%Fuy-Aventura"
if exist "%FUY_BASE%scripts\demo.mjs" goto extracted
if exist "%FUY_DIR%\scripts\demo.mjs" goto locate
if not exist "%FUY_ZIP%" goto nozip
if exist "%FUY_DIR%\" goto folderexists

echo Preparando Fuy Aventura...
mkdir "%FUY_DIR%"
if errorlevel 1 goto extractionerror
tar.exe -xf "%FUY_ZIP%" -C "%FUY_DIR%"
if errorlevel 1 goto extractionerror
if not exist "%FUY_DIR%\scripts\demo.mjs" goto extractionerror
goto locate

:extracted
set "FUY_DIR=%FUY_BASE%."

:locate
set "FUY_NODE="
for /f "delims=" %%N in ('where.exe node.exe 2^>nul') do call :tryNode "%%N"
if defined FUY_NODE goto version
call :tryNode "%ProgramFiles%\nodejs\node.exe"
if defined FUY_NODE goto version
if exist "%FUY_BASE%Node-local.txt" (
  for /f "usebackq delims=" %%N in ("%FUY_BASE%Node-local.txt") do call :tryNode "%%N"
)
if defined FUY_NODE goto version
for /f "delims=" %%N in ('powershell.exe -NoProfile -Command "$pkg=Get-AppxPackage -Name OpenAI.CodexPrimaryRuntime -ErrorAction SilentlyContinue; foreach($p in $pkg){$exe=Join-Path $p.InstallLocation 'dependencies/node/bin/node.exe'; if(Test-Path -LiteralPath $exe){$exe; break}}"') do call :tryNode "%%N"
if not defined FUY_NODE goto nonode

:version
pushd "%FUY_DIR%"
if errorlevel 1 goto extractionerror
set "NODE_ENV="
set "PORT="
set "DEMO_DB="
echo.
echo Copia al navegador la direccion que aparezca despues de demostracion en.
echo Manten esta ventana abierta mientras uses Fuy Aventura.
echo.
"%FUY_NODE%" scripts/demo.mjs
set "FUY_EXIT=%errorlevel%"
popd
if not "%FUY_EXIT%"=="0" goto starterror
exit /b 0

:tryNode
if defined FUY_NODE exit /b 0
if not exist "%~1" exit /b 0
"%~1" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 && typeof require('node:crypto').argon2 === 'function' && typeof require('node:sqlite').DatabaseSync === 'function' ? 0 : 1)" >nul 2>&1
if not errorlevel 1 set "FUY_NODE=%~1"
exit /b 0

:nozip
echo Guarda Abrir-Fuy-Aventura.cmd y Fuy-Aventura.zip en la misma carpeta.
pause
exit /b 1

:folderexists
echo La carpeta Fuy-Aventura ya existe y no contiene scripts\demo.mjs.
echo Mueve el ZIP y este lanzador a una carpeta vacia y vuelve a intentarlo.
pause
exit /b 1

:extractionerror
echo No fue posible extraer el ZIP. Comprueba que la carpeta permita escritura.
pause
exit /b 1

:nonode
echo Se necesita Node.js 24 o posterior para ejecutar Fuy Aventura.
echo Descarga Node.js 24 LTS desde https://nodejs.org/ y vuelve a abrir este archivo.
pause
exit /b 1

:starterror
echo.
echo No se pudo iniciar la demostracion. El motivo aparece arriba.
pause
exit /b %FUY_EXIT%
