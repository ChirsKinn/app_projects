# Build verification — December 4, 2026

Executed on Windows with Node 24.20.0 and npm 11.19.0.

| Check | Result |
|---|---|
| npm run typecheck | Passed |
| npm test | 19 tests passed |
| npx expo install --check | Reported ten newer SDK 58 package recommendations for the repository's existing versions. The SDK and lockfile were preserved. |
| npx expo export --platform android | Passed Metro and Hermes export |
| ESLint | Expo's wrapper failed after auto-configuration. Direct ESLint with the generated Expo config completed with zero errors and two pre-existing unused-import warnings. Generated tooling changes were removed. |

Mocked network tests cover normalization, missing and zero metrics, malformed data, dates, attachments, filters, successful cursor pagination, missing/repeated cursors, duplicate URIs, mixed sampling, engagement ordering, partial and empty searches, rate limits, network retries, cancellation and profile enrichment. Workflow tests cover credential-free templates from live summaries and cross-source comparison warnings. Storage tests use real Node SQLite with the app's schema, including reopening a file-backed database, preserving active selection and drafts, expiry, legacy payloads, new source metadata and removal of a reference across datasets.

## Live smoke test

The mobile research adapter ran under Node against the actual Bluesky service with no credentials or ViralIQ backend. The public API hostname returned HTTP 403. The same query on the official AppView hostname returned HTTP 200. A 24-hour Technology search collected and analyzed five real posts. A mixed search fetched successful first pages for both sorts, deduplicated 196 candidates and generated an eight-post sample. The optional profile lookup supplied follower counts for those eight posts. Both live continuation requests returned HTTP 403, and both partial coverage warnings appeared in the dataset. Successful traversal of a live second page could therefore only be checked with mocked responses.

## Device and hosted service checks

Physical device interaction, native Expo SQLite process restarts, the Share Sheet and clipboard behavior were not verified. Android export verifies bundling. Hosted AI with real credentials was not exercised. Use [the device checklist](ACCEPTANCE.md) to verify native behavior.
