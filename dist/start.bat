@echo off
cd /d "%~dp0"
if not exist "index.html" (
  echo [!] Den vrethike to index.html. Kane prwta "Extract All" sto zip kai trexe to start.bat apo ton fakelo.
  pause & exit /b
)
set PORT=8000
where py >nul 2>nul && (set CMD=py -m http.server %PORT%& goto run)
where python >nul 2>nul && (python -c "import sys" >nul 2>nul && (set CMD=python -m http.server %PORT%& goto run))
where npx >nul 2>nul && (set CMD=npx --yes serve -l %PORT% .& goto run)
echo [!] Den vrethike Python oute Node.js.
echo     Egkatestise Python apo https://www.python.org/downloads/ (tsekare "Add python.exe to PATH")
echo     kai ksanatrexe to start.bat.
pause & exit /b
:run
echo Ksekinaei o server... Anoixe sto Chrome i Edge: http://localhost:%PORT%
echo (Min kleiseis afto to parathyro oso xrisimopoieis tin efarmogi)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%"
%CMD%
pause
