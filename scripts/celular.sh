#!/usr/bin/env bash
# Abre Pulso en el celular por Wi-Fi (adb en el puerto 5555) como localhost, para que la cámara funcione sin HTTPS.
# Uso: scripts/celular.sh [ip-del-celular]   (requiere `npm run dev` corriendo en el puerto 3000)
set -e
IP="${1:-192.168.1.22}"
adb connect "$IP:5555"
adb -s "$IP:5555" reverse tcp:3000 tcp:3000
adb -s "$IP:5555" shell am start -a android.intent.action.VIEW -d http://localhost:3000 com.android.chrome >/dev/null
echo "Pulso abierto en el celular ($IP)."
