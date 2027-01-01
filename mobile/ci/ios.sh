#!/bin/bash
# يشغّل التطبيق في محاكي آيفون على خادم محلي، ويتأكد أن الصفحة حُمّلت فيه، ويصور الشاشة
set -e
DATA_DIR=$(mktemp -d) node server.mjs > /tmp/server.log 2>&1 &
server=$!
trap 'kill $server' EXIT
for _ in $(seq 60); do curl -sf localhost:3000/healthz && break; sleep 1; done
mkdir -p mobile/shots
phone=$(xcrun simctl list devices available | grep -E '^ +iPhone [0-9]+ \(' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl bootstatus "$phone" -b
xcrun simctl install "$phone" mobile/build/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl launch "$phone" com.nawagames.app
sleep 25
xcrun simctl io "$phone" screenshot mobile/shots/ios-home.png
xcrun simctl spawn "$phone" launchctl list | grep com.nawagames.app
# اتصال مفتوح بعد 25 ثانية هو WebSocket الألعاب: الصفحة حُمّلت وعملت داخل التطبيق
lsof -nP -iTCP:3000 -sTCP:ESTABLISHED | tee /tmp/conns
grep -q "^com.apple" /tmp/conns
