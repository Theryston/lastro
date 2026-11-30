# Lastro

Lastro is a mobile app for tracking personal finances on the device. Its first
product area covers bank accounts, credit cards, statements, transactions, and
recurring expenses. Keep the finance rules modular so investments can become a
separate area.

## Project language

Use English for all project work. This includes code identifiers, comments,
test names and fixtures, documentation, commit messages, GitHub issues and
pull requests, in-app copy, and accessibility labels. Translate Portuguese
labels from the Figma into English when implementing them. Follow the product's
requirements for currency, date, and number formatting.

## App foundation

- Build with Expo, TypeScript, Expo Router, and NativeWind. Use Nub to manage
  dependencies and version its lockfile. Keep the selected package versions
  compatible with the Expo SDK.
- Validate on Android first. Use `dev.theryston.lastro` as the Android
  application ID and verify development builds on a physical device via ADB.
- Use the [Lastro Figma](https://www.figma.com/design/zIZkhztHrgUaxV1o6DUbmY/Lastro?node-id=0-1)
  for UI work. Reuse its design tokens and shared components. Open **Overview**
  by default. The bottom navigation includes **Statement**, **Overview**,
  **Fixed costs**, and the **+** action.
- Organize app code by feature. Keep balance calculations, statement rules,
  and recurrence logic outside screen and UI components.
- Use `expo-sqlite` for on-device storage and
  `@tanstack/expo-db-sqlite-persistence` to persist reactive TanStack DB
  collections locally. Share the persistence instance and version database
  migrations. Add business tables and collections with the features that use
  them. A fresh installation starts with an empty database.

## Setup scope and verification

- Follow the [setup spec](https://github.com/Theryston/lastro/issues/1) and its
  subtickets for the foundation. Onboarding, account and card registration,
  financial workflows, backup, and cloud sync need separate feature work.
- Run type checking, lint, and the formatting check for code changes. For
  persistence changes, verify public behavior on Android with a separate test
  database. Write through a TanStack DB collection, close and reopen the
  database, recreate the collection, and verify that the record is recovered.
- For future onboarding work, reuse the regular account and card registration
  screens. Save the first bank account before moving to the first credit card,
  resume at the pending step after reopening, and finish at Overview. Both
  steps are required.
- For future statement payments, record the payment as a local transaction.
  Actual payments take place outside Lastro.

## Agent workflows

- **Issues and specs:** Use GitHub Issues for `Theryston/lastro`. Read
  [Issue tracker](docs/agents/issue-tracker.md) when publishing or linking work.
- **Triage:** Use the five standard labels in
  [Triage labels](docs/agents/triage-labels.md) when classifying issues.
- **Domain terms and architecture:** Read [Domain docs](docs/agents/domain.md)
  before changing domain behavior or terminology. Consult the root glossary
  and relevant ADRs when present.
