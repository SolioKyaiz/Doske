# Payments: RevenueCat

Status: accepted (proposed in the system design document, 2026-11-11)

## Context
A 3-day trial and monthly or yearly subscriptions on both stores.

## Decision
Use RevenueCat; its webhook writes the entitlements table, and server functions trust only that table.

## Alternatives considered
StoreKit and Play Billing directly.

## Consequences
Trials and entitlements across both stores; free until $2,500 monthly tracked revenue.
