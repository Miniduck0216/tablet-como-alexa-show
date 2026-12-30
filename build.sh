#!/bin/bash
# Builds panel.apk without Android Studio. Needs: JDK 17+, aapt, zipalign, apksigner,
# and in $TOOLS: android.jar (framework API) and r8.jar (https://storage.googleapis.com/r8-releases).
set -euo pipefail
cd "$(dirname "$0")"
TOOLS=${TOOLS:-/opt/abuild}
rm -rf out && mkdir -p out/gen out/classes
aapt package -f -m -J out/gen -M AndroidManifest.xml -S res -A assets -I "$TOOLS/android.jar" -F out/raw.apk
javac -nowarn -encoding UTF-8 --release 11 -classpath "$TOOLS/android.jar" -d out/classes $(find src out/gen -name '*.java')
java -cp "$TOOLS/r8.jar" com.android.tools.r8.D8 --release --min-api 30 --lib "$TOOLS/android.jar" --output out $(find out/classes -name '*.class')
(cd out && zip -q raw.apk classes.dex)
zipalign -f -p 4 out/raw.apk out/aligned.apk
# The key identifies the app: keep panel.keystore and keystore.pass (both ignored by Git),
# or updates will need an uninstall first.
[ -f keystore.pass ] || { [ ! -f panel.keystore ] || { echo "Falta keystore.pass"; exit 1; }; (umask 077; openssl rand -hex 24 > keystore.pass); }
[ -f panel.keystore ] || keytool -genkeypair -keystore panel.keystore -storepass:file keystore.pass -alias panel \
  -keyalg RSA -keysize 3072 -validity 20000 -dname "CN=Panel"
apksigner sign --ks panel.keystore --ks-pass file:keystore.pass --min-sdk-version 30 --out panel.apk out/aligned.apk
apksigner verify --min-sdk-version 30 panel.apk && ls -la panel.apk
