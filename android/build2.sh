#!/bin/bash
set -e
export PATH=/workspace/tools-jdk/bin:$PATH
BT=/workspace/tools-android/android-14
AJ=/workspace/tools-android/android-34/android.jar
cd "$(dirname "$0")"
chmod +x "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" 2>/dev/null || true
rm -rf build && mkdir -p build/gen build/obj build/dex
echo "[1/7] aapt2 compile"; "$BT/aapt2" compile --dir res -o build/res.zip
echo "[2/7] aapt2 link"; "$BT/aapt2" link -o build/app-unsigned.apk -I "$AJ" --manifest AndroidManifest.xml -R build/res.zip --java build/gen --min-sdk-version 21 --target-sdk-version 34 --version-code 2 --version-name 1.1 --auto-add-overlay
echo "[3/7] javac"; javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath "$AJ" -classpath "$AJ" -d build/obj $(find java build/gen -name '*.java') 2>&1 | grep -v 'bootstrap class path' || true
echo "[4/7] d8"; "$BT/d8" --lib "$AJ" --min-api 21 --output build/dex $(find build/obj -name '*.class')
echo "[5/7] add dex"; (cd build/dex && zip -q ../app-unsigned.apk classes.dex)
echo "[6/7] zipalign"; "$BT/zipalign" -f 4 build/app-unsigned.apk build/app-aligned.apk
echo "[7/7] sign"; "$BT/apksigner" sign --ks temp-release.jks --ks-pass pass:mjdTEMP2026 --key-pass pass:mjdTEMP2026 --v1-signing-enabled true --v2-signing-enabled true --out build/mjd-tv-1.1.apk build/app-aligned.apk
"$BT/apksigner" verify --print-certs build/mjd-tv-1.1.apk | head -3
ls -la build/mjd-tv-1.1.apk
