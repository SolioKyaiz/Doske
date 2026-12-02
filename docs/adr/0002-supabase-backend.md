# Backend: Supabase

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
The app needs sign-in (including guests), a relational database, file storage for audio and a few server functions, on a $50 monthly budget.

## Decision
Use Supabase: Postgres with row-level security, Auth, Storage, Edge Functions and pg_cron.

## Alternatives considered
Firebase (NoSQL, weaker fit for relational content); self-hosted Django and Postgres (more operations work for one person).

## Consequences
SQL skills carry over; the free tier covers development. The free project pauses after a week idle, so the public beta moves to Pro ($25/month).
