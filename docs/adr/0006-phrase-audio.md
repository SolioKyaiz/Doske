# Phrase audio: recorded core, cloned long tail

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
About 2,000 phrases need native audio in a consistent voice.

## Decision
Islambek's father records the core 200 to 300 phrases; his professional voice clone in ElevenLabs covers the rest. No clip goes live until a native speaker marks it checked.

## Alternatives considered
Recording everything by hand; a stock voice; KaniTTS from NineNineSix.

## Consequences
phrase_audio.source records recorded or cloned. Consent and voice verification come first.
