# Mobile framework: Expo (React Native, TypeScript)

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
One developer has to ship iOS and Android, keep a server and write content scripts.

## Decision
Use Expo with TypeScript and expo-router.

## Alternatives considered
Flutter (works well, as Praktika shows, but adds Dart while the server stays TypeScript); native Swift and Kotlin (two codebases, suited to large teams like Duolingo's); a web app (weaker audio recording on iPhone).

## Consequences
One language across app, Edge Functions and scripts; cloud iOS builds and over-the-air updates through EAS. Heavy custom animation needs Reanimated or Rive rather than Flutter's own renderer.
