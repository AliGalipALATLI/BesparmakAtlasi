#!/bin/sh
# Kıbrıs haritasını yerel sunucuda açan başlatıcı (Linux, BSD, Git Bash).
#
# Çift tıklamak yerine terminalde çalıştırılabilir:
#     sh baslat.sh
#
# Sunucu ayakta kalır; durdurmak için Ctrl+C.

cd "$(dirname "$0")" || exit 1

if command -v python3 >/dev/null 2>&1; then
	PYTHON="python3"
elif command -v python >/dev/null 2>&1; then
	PYTHON="python"
else
	echo "Python 3 bulunamadı. Lütfen Python 3.9 veya üzerini kurun."
	echo "Alternatif: BASLAT.html dosyasına çift tıklayın (sunucu gerekmez)."
	exit 1
fi

exec "$PYTHON" tools/serve.py --open
