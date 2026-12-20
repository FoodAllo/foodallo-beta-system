#!/bin/bash
# Builds the 10 demo APKs (Trusted Web Activity). Output: $OUT/foodallo-<customer|retail>-demo-<lang>.apk
# Needs: JDK 17, Android SDK (platform 34, build-tools 34.0.0), Gradle 8.7, and the signing key OUTSIDE the repo:
#   FA_KEYSTORE=/workspace/foodallo/_apk-keystore/foodallo-demo.jks  FA_KS_PASS from /workspace/foodallo/_apk-keystore/ks.pass
set -euo pipefail
TC=${FA_TOOLCHAIN:-/workspace/foodallo/_apk-toolchain}; KS=${FA_KEYSTORE_DIR:-/workspace/foodallo/_apk-keystore}
OUT=${OUT:-/workspace/foodallo/_apk-build/out}; HIER=$(cd "$(dirname "$0")" && pwd)
export JAVA_HOME=$TC/jdk ANDROID_HOME=$TC/sdk ANDROID_SDK_ROOT=$TC/sdk PATH=$TC/jdk/bin:$TC/gradle-8.7/bin:$PATH
export FA_KEYSTORE=$KS/foodallo-demo.jks FA_KS_PASS=$(cat $KS/ks.pass)
mkdir -p "$OUT"; cd "$HIER"
gradle --no-daemon -q assembleRelease
for app in customer retail; do for lang in de en ar fr uk; do
  f=$(ls app/build/outputs/apk/${app}${lang^}/release/*.apk | head -1)
  cp "$f" "$OUT/foodallo-$app-demo-$lang.apk"
  $ANDROID_HOME/build-tools/34.0.0/apksigner verify "$OUT/foodallo-$app-demo-$lang.apk" >/dev/null && echo "ok $app $lang"
done; done
