# Review scheduling: FSRS

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
The daily plan needs to know which phrases are due.

## Decision
Use FSRS through an open-source TypeScript library, running on the phone.

## Alternatives considered
SM-2; fixed intervals; building a custom model.

## Consequences
A modern open algorithm that Anki also ships; no server round trip to plan a session.
