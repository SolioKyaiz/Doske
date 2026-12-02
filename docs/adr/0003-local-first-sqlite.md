# Data on the phone: local-first SQLite with an outbox

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
Learners practise on the metro and in the mountains, often offline, and screens must react instantly.

## Decision
Keep content packs, cards and an outbox of unsent changes in SQLite; sync in batches when online.

## Alternatives considered
Online-only reads and writes.

## Consequences
Reviews are an append-only log with client-generated UUIDs, so retries are harmless and two devices never conflict over a card; cards are rebuilt from the log.
