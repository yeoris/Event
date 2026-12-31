set -euo pipefail
cd "$(dirname "$0")"; rm -rf assets/booth gen obj out; mkdir -p assets gen obj out
cp -r ../booth-4to assets/booth; rm -f assets/booth/README.md
AJ=/usr/lib/android-sdk/platforms/android-23/android.jar
aapt package -f -m -J gen -M AndroidManifest.xml -S res -I $AJ --min-sdk-version 24 --target-sdk-version 34
javac -Xlint:-options -source 8 -target 8 -bootclasspath $AJ -classpath $AJ -d obj gen/com/pieceof/lucky4to/R.java src/com/pieceof/lucky4to/MainActivity.java 2>&1 | grep -v "Picked up" || true
test -f obj/com/pieceof/lucky4to/MainActivity.class
dalvik-exchange --dex --min-sdk-version=24 --output=out/classes.dex obj
aapt package -f -M AndroidManifest.xml -S res -A assets -I $AJ --min-sdk-version 24 --target-sdk-version 34 -0 png -0 gif -F out/unsigned.apk
cd out && aapt add unsigned.apk classes.dex >/dev/null && zipalign -f -p 4 unsigned.apk aligned.apk
echo BUILD-OK; ls -la aligned.apk
