# Synthetic reference data

`v5_compact_reference.json` is a synthetic projection of the IRMA Foundry backend export for the reference machine shop. It is not real plant data. The source export's dataset digests are preserved in the file's metadata (`sourceSha256`, `sourceManifestDigests`).

Contents: 512 readiness profiles, 12,800 path and band outcomes, 21 assets, 8 declared-outage levels, 16 dependency edges, 11 readiness questions, 22 evidence claims, and 4,032 unpriced DFARS work-item rows.

Regenerate from a new backend export with `python tools/rebuild_reference_from_v5.py <export.zip>`. The builder rejects missing rows, duplicate path identities, incomplete regulation rows, and invented priced regulatory work items.
