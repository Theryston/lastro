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
nub run android --device --no-bundler
nub run start --host localhost --android
```

Select the connected phone when prompted. The Android command generates the
native project and installs the development build (`dev.theryston.lastro`).
The start command runs Metro and opens Lastro on the connected phone over USB.
Use the start command again for JavaScript changes. Rebuild after changing native
dependencies or configuration.

Expo SDK 57.0.26 pairs React Native 0.86.3 with `expo-sqlite` ~57.0.3 and the
Reanimated and Worklets versions supported by
[NativeWind 4.2.7](https://www.nativewind.dev/docs/getting-started/installation).
The development client resolves Gesture Handler, Reanimated, and Worklets
through its dependencies. The manifest constrains those packages to the SDK's
compatible versions.

## Local persistence

On startup, Lastro opens `lastro.db` and applies pending SQLite migrations.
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
