#!/bin/bash
# خادم محلي من هذا الفرع ثم اختبار التطبيق عليه
set -e
NAWA_TEST_ORIGIN=http://localhost DATA_DIR=$(mktemp -d) node server.mjs > /tmp/server.log 2>&1 &
export SERVER_PID=$!
timeout 60 bash -c 'until curl -sf localhost:3000/healthz; do sleep 1; done'
cd mobile
node ci/android.mjs /tmp/test.apk || { adb logcat -d | grep -iE "capacitor|chromium|AndroidRuntime" | tail -60; exit 1; }
