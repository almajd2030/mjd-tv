#!/bin/bash
set -e
SDK=/workspace/tools-android
export PATH=/workspace/tools-jdk/bin:$PATH
BT=$SDK/build-tools
AJ=$SDK/android.jar
cd "$(dirname "$0")"
rm -rf build && mkdir -p build/gen build/obj build/dex
echo "[1/7] aapt2 compile"
"$BT/aapt2" compile --dir res -o build/res.zip
echo "[2/7] aapt2 link"
"$BT/aapt2" link -o build/app-unsigned.apk -I "$AJ" --manifest AndroidManifest.xml -R build/res.zip --java build/gen --min-sdk-version 21 --target-sdk-version 34 --version-code 1 --version-name 1.0 --auto-add-overlay
echo "[3/7] javac"
javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath "$AJ" -classpath "$AJ" -d build/obj $(find java build/gen -name '*.java') 2>&1 | grep -v 'bootstrap class path' || true
echo "[4/7] d8"
"$BT/d8" --lib "$AJ" --min-api 21 --output build/dex $(find build/obj -name '*.class')
echo "[5/7] add dex"
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)
echo "[6/7] zipalign"
"$BT/zipalign" -f 4 build/app-unsigned.apk build/app-aligned.apk
echo "[7/7] sign"
if [ ! -f temp-release.jks ]; then
  keytool -genkeypair -keystore temp-release.jks -alias mjdtv -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass mjdTEMP2026 -keypass mjdTEMP2026 -dname "CN=MJD TV, O=Almagd, C=EG" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks temp-release.jks --ks-pass pass:mjdTEMP2026 --key-pass pass:mjdTEMP2026 \
  --v1-signing-enabled true --v2-signing-enabled true --out build/mjd-tv-1.0-temp.apk build/app-aligned.apk
"$BT/apksigner" verify --print-certs build/mjd-tv-1.0-temp.apk | head -4
ls -la build/mjd-tv-1.0-temp.apk
