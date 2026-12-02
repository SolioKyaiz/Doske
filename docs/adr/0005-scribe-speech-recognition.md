# Speech recognition: ElevenLabs Scribe, pending the week-1 test

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
The core loop scores a learner's spoken phrase, and Kyrgyz is a low-resource language for speech recognition.

## Decision
Call Scribe from the score-speech Edge Function, then score words with our own normaliser and edit-distance alignment (shared/src/scoring.ts).

## Alternatives considered
A fine-tuned Whisper model for Kyrgyz; Google speech-to-text; in-house phoneme scoring.

## Consequences
Vendor-reported Kyrgyz accuracy and $0.20 per audio hour. This is a recognition check, not phoneme-level scoring. The spike/ tool measures it on real recordings before the feature is built; a fine-tuned Whisper is the fallback.
