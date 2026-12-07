This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

### Bundle gate before any publish

Any path that ships a JS bundle — Expo builds now, OTA publishes via the CD ticket — requires the bundle gate green first: `pnpm nx run workout-native:build` runs `expo export --platform android`, the same Metro bundling EAS performs at its "Bundle JavaScript" step. It rides `nx affected -t build` in CI, so a red bundle is a red PR. Android-only until an iOS build exists; `expo export:embed` is internal and remains an optional local deep-check.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Workspace notes (this monorepo)

- Package manager is **pnpm**. Prefer `pnpm exec expo <command>` over the `npx` forms above, or use the Nx targets.
- Expo/React Native dependencies are declared in **this package's** `package.json`, not the root one — root-level hoisting broke Expo's native peer resolution (settled during the JEF-14 foundation). Workspace deps (`@monorepo/*`) resolve via pnpm. Install from the repo root with `pnpm install`.
- Commands: serve (dev, Expo Go): `pnpm nx run workout-native:serve` · typecheck: `pnpm nx run workout-native:typecheck` · test: `pnpm nx run workout-native:test` · build (bundle gate): `pnpm nx run workout-native:build`.
- The Expo Router guidance above applies once routing lands (screens arrive in later tickets); the current shell is single-file.
