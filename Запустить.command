#!/bin/zsh
cd "${0:A:h}" || exit 1
echo 'Откройте во встроенном браузере http://127.0.0.1:8771/'
echo 'Оставьте окно открытым во время работы. Для остановки нажмите Ctrl+C.'
exec /usr/bin/python3 server.py
