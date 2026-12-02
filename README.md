# Lastro

Lastro is an Android app for tracking personal finances on the device.

## Android development

Install [Nub](https://nubjs.com/docs), a React Native 0.86-compatible Node.js
version (such as Node.js 24 LTS), JDK 17, and the Android SDK with Platform 36,
Build Tools 36.0.0, NDK 27.1.12297006, and Platform Tools. Set `ANDROID_HOME` to
the SDK directory.

Enable USB debugging on the phone and authorize the connection. Then run:

```sh
nub ci
adb devices
CI=1 ./node_modules/.bin/expo prebuild --platform android --no-clean --no-install
nub run android --device --no-bundler
nub run start --host localhost --android
```

Select the connected phone when prompted. Prebuild applies the Android
configuration, and the Android command installs **Lastro (Dev)**
(`dev.theryston.lastro`).
The start command runs Metro and opens Lastro on the connected phone over USB.
Use the start command again for JavaScript changes. Rebuild after changing native
dependencies or configuration.

Expo SDK 57.0.26 pairs React Native 0.86.3 with `expo-sqlite` ~57.0.3 and the
Reanimated and Worklets versions supported by
[NativeWind 4.2.7](https://www.nativewind.dev/docs/getting-started/installation).
The development client resolves Gesture Handler, Reanimated, and Worklets
through its dependencies. The manifest constrains those packages to the SDK's
compatible versions.

## Build a production APK

Use the Android toolchain above. For the first release, create a signing key
outside the repository. Reuse your existing release key if you already have one.

```sh
lastro_signing_dir="${XDG_DATA_HOME:-$HOME/.local/share}/lastro"
mkdir -p "$lastro_signing_dir"
(
  umask 077
  keytool -genkeypair -storetype PKCS12 \
    -keystore "$lastro_signing_dir/lastro-release.p12" -alias lastro \
    -keyalg RSA -keysize 2048 -validity 10000
)
```

Run the following from the repository root for each release. Prebuild regenerates
the Android project from the Expo configuration. `apksigner` prompts for the
keystore password. If you use an existing key, set `--ks`, `--ks-type`, and
`--ks-key-alias` to match it.

```sh
(
  set -eu
  lastro_signing_dir="${XDG_DATA_HOME:-$HOME/.local/share}/lastro"
  apksigner="${ANDROID_HOME:?Set ANDROID_HOME}/build-tools/36.0.0/apksigner"
  nub ci
  CI=1 ./node_modules/.bin/expo prebuild --platform android --no-install
  (cd android && ./gradlew :app:assembleRelease)
  mkdir -p dist
  "$apksigner" sign --ks "$lastro_signing_dir/lastro-release.p12" \
    --ks-type PKCS12 --ks-key-alias lastro --out dist/lastro-release.apk \
    android/app/build/outputs/apk/release/app-release.apk
  "$apksigner" verify --print-certs dist/lastro-release.apk
)
```

Share `dist/lastro-release.apk` for direct installation or install it over USB.
The release app is named **Lastro**.

```sh
adb install -r dist/lastro-release.apk
```

Both builds use the same application ID. Android requires removing a build
signed with a different key, such as the development build, before installing
the release APK. Uninstalling erases that app's local data. Keep the release
keystore and password for future updates and increase `expo.android.versionCode`
in `app.json` for each release. See [Android update requirements](https://developer.android.com/google/play/app-updates)
and [Android APK signing](https://developer.android.com/tools/apksigner).

Restart any running Metro server after `nub ci` so it picks up the installed
dependencies.

## Local persistence

Development mode starts with `lastro.db` and production mode starts with
`lastro-production.db`. Restoring a backup switches between that filename and
its `.restored` counterpart. Each database applies pending SQLite migrations
on startup.
The initial migration records the database version. Features can get the shared
adapter with `getAppPersistence()` and pass it to `persistedCollectionOptions`
with a stable collection ID, a key function, and a schema version. Omit the
`sync` option for local-only collections.

To run the persistence test, install the development build on a physical Android
device and start Metro with the test enabled:

```sh
EXPO_PUBLIC_RUN_PERSISTENCE_TEST=1 nub run start --host localhost --android
```

Look for `Lastro persistence test passed.`,
`Lastro bank account persistence test passed.`,
`Lastro bank transaction persistence test passed.`,
`Lastro bank transaction update test passed.`,
`Lastro bank transaction deletion test passed.`,
`Lastro credit card persistence test passed.`, and
`Lastro credit card purchase persistence test passed.` in the Android JavaScript logs
(`adb logcat -s ReactNativeJS`). Each test writes through a TanStack DB collection
in a separate temporary database, recovers the record after reopening it, and
removes its test database.

## App shell

Lastro opens the pending registration until a bank account and a credit card have
been saved. It then opens **Overview**. The tab routes live in `src/app/(tabs)`,
and the **+** action opens transaction entry. Shared controls, the page header,
and the bottom navigation live in `src/shared/ui`. Use the NativeWind tokens in
`tailwind.config.js` when building new screens.

## Checks

```sh
nub run typecheck
nub run lint
nub run format:check
```
