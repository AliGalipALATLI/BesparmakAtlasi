#!/bin/sh
# Kıbrıs haritasını yerel sunucuda açan başlatıcı (macOS).
#
# Bu dosyaya çift tıklayınca Terminal açılır ve uygulama tarayıcıda açılır.
# Terminal penceresini kapatmayın; sunucu orada çalışır.
#
# Alternatif: BASLAT.html dosyasına çift tıklayın (sunucu gerekmez).

cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
	PYTHON="python3"
elif command -v python >/dev/null 2>&1; then
	PYTHON="python"
else
	echo "Python 3 bulunamadı. Lütfen Python 3.9 veya üzerini kurun."
	echo "Alternatif: BASLAT.html dosyasına çift tıklayın (sunucu gerekmez)."
	read -r -p "Kapatmak için Enter'a basın..."
	exit 1
fi

exec "$PYTHON" tools/serve.py --open
