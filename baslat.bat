@echo off
rem Kıbrıs haritasını yerel sunucuda açan başlatıcı (Windows).
rem
rem Bu dosyaya çift tıklayınca uygulama varsayılan tarayıcıda açılır.
rem Siyah pencereyi kapatmayın; sunucu orada çalışır. Kapatmak için Ctrl+C
rem ya da pencereyi kapatın.
rem
rem Alternatif: BASLAT.html dosyasına çift tıklayın (sunucu gerekmez).

setlocal
cd /d "%~dp0"

set "PYTHON="
where py >nul 2>nul
if %ERRORLEVEL%==0 set "PYTHON=py -3"
if not defined PYTHON (
	where python >nul 2>nul
	if %ERRORLEVEL%==0 set "PYTHON=python"
)

if not defined PYTHON (
	echo Python 3 bulunamadi. Lütfen Python 3.9 veya üzerini kurun.
	echo Alternatif: BASLAT.html dosyasina cift tiklayin ^(sunucu gerekmez^).
	pause
	exit /b 1
)

%PYTHON% tools\serve.py --open
pause
