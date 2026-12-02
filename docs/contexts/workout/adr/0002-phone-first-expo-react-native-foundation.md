# Phone-First: Expo/React Native as the App Foundation

The Workout App is first-and-foremost a phone application, so the UI foundation pivots from the current react-dom web build to Expo/React Native, rebuilding the screens on top of the existing hypertrophy engine (`workout-domain`) and the ADR 0001 repository seam rather than wrapping or hosting the existing web UI.

## Considered Options

- **Expo/React Native (chosen)** — the current UI was already slated for redesign, so the rewrite lands on code we intended to replace; Expo Go previews on a real phone same-day; EAS builds sideload an APK with no store account; Expo Updates make iteration cheap.
- **Capacitor wrap of the web build** — fastest to an APK, but polishes a discarded UI and adds wrapper plumbing that dies at any future native move. Rejected.
- **Hosted PWA** — needs hosting plus manifest/service-worker work, installs as a Chrome web app rather than a real app, and diverges from ADR 0001's on-device SQLite. Rejected.
- **Stay web-first** — contradicts the product's phone-driven identity. Rejected.

## Consequences

- The web build is frozen (no new features) and remains the domain test bed until React Native test coverage replaces it; it is then retired.
- Storage follows ADR 0001 unchanged: on-device SQLite via an expo-sqlite adapter at the repository seam; fresh start, no data migration.
- Desktop stays parked; library choices must not preclude react-native-web later, or must call out that they do.
- Store distribution stays parked until the app proves distinct; single-user dogfooding runs on sideloaded builds with OTA updates.
