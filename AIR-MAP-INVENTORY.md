# Air map migration inventory

The published Wix HTML embed and all 30 linked archive CSVs have been preserved locally. Extraction began on 8 December 2026 UTC; this report was completed on 9 December 2026 Nairobi time. No public map, dataset or CMS publication was changed.

## Verified current update mechanism

Wix Editor → Air quality map → HTML component html1 → Edit Code contains the full map application. It requests contributor CSVs from portable-motoring.vercel.app first. If a request fails, it loads that filename's Wix-hosted archive URL from the mirrors object. All 30 filenames have archive mappings. Downloads point directly to the archives. Adding a filename/contributor or changing a mirror requires editing this code and publishing the Wix embed. Updating a primary CSV follows the owner's GitHub/Vercel process; the repository itself remains uninspected.

The extraction could not retrieve the primary Vercel sources from this environment. This is a connection observation, not proof that they are unavailable everywhere. All 30 archives returned HTTP 200 and were saved with SHA-256 checksums. They contain 25,088,086 bytes in total. The 19.9 MB dennis2.csv needed a longer timeout.

## Reconciliation

| Check | Result |
| --- | ---: |
| Archived CSVs preserved | 30 of 30 |
| Rows parsed before blank-row removal | 1,116,416 |
| Empty spreadsheet rows | 1,047,692 |
| Nonempty rows | 68,724 |
| Rows accepted by the historical map logic | 62,305 |
| Historical default-filter readings (PM2.5 0–500) | 62,215 |
| Historical default-filter average | 61.8 |
| Historical default-filter maximum | 500 |
| Rows passing numeric/coordinate/nonnegative PM validation | 60,190 |

The default-filter count, rounded average and maximum reproduce the values observed on the live Wix map. This verifies the archived snapshot against those UI statistics; it does not prove identity with inaccessible primary files. Statistics matching does not make every counted coordinate valid.

## Review before import

- raymondz.csv has 2,116 rows with invalid coordinate bounds, of which 2,115 contribute to the historical displayed statistics. Preserve and quarantine these pending a source correction; do not guess coordinates or silently discard them.
- 6,419 nonempty rows lack PM2.5. Validation categories overlap (one also has invalid coordinates).
- 90 otherwise valid readings exceed the current default PM2.5 maximum of 500. Retain them; a display filter is not a deletion rule.
- dennis2.csv has 1,047,692 empty spreadsheet rows, 883 nonempty rows, 812 valid measurements and no timestamps on those nonempty rows. Ignore empty rows during normalization while retaining the original file.
- Timestamp values in the other files have an ISO-like date/time shape with milliseconds but no explicit offset. Confirm the monitor/export timezone before normalization; do not assume UTC or Nairobi time.
- 15 repeated coordinate/concentration/raw-timestamp combinations occur within individual files. They are possible duplicates, not confirmed errors. No deduplication was performed; cross-file duplicate analysis remains pending.
- The 30 contributor labels may include spelling variants or separate sessions for the same person. Preserve original labels and request explicit mapping before merging profiles.
- CSV syntax parsing reported no errors. Numeric and scientific validation are separate checks; device quality, calibration and source dates remain to be reviewed.

## Per-file inventory

Valid means finite numeric coordinates within global latitude/longitude bounds and finite nonnegative PM2.5. Displayed means the old map's selection with PM2.5 between 0 and 500; it can exceed the valid count.

| File | Original contributor label | Nonempty rows | Valid rows | Historical displayed rows | Bytes |
| --- | --- | ---: | ---: | ---: | ---: |
| julian.csv | Owomugisha Julian | 1586 | 1530 | 1530 | 119327 |
| raymond.csv | Mujuni Raymond | 2165 | 2165 | 2165 | 206361 |
| ritah.csv | Arinaitwe Ritah | 2429 | 2420 | 2420 | 167163 |
| joseph1.csv | Joe Walker | 793 | 787 | 787 | 57539 |
| joseph.csv | Joseph Beyanga | 719 | 719 | 719 | 55992 |
| jackie.csv | Jackline Asiimwe | 1612 | 1454 | 1454 | 144436 |
| raymondz.csv | Raymond | 2116 | 0 | 2115 | 134611 |
| mackline.csv | Arinda Mackline | 1677 | 1499 | 1499 | 107164 |
| joel.csv | Joel Mukisa | 204 | 164 | 164 | 14833 |
| canary.csv | Mugume Canary | 4398 | 3587 | 3587 | 320742 |
| julian1.csv | Tabaro Juliann | 5180 | 4077 | 4077 | 397534 |
| julian2.csv | Tabaro Julian | 2811 | 2624 | 2606 | 240192 |
| julian3.csv | Owomugisha Juliann | 6997 | 5999 | 5962 | 503007 |
| inasio.csv | Inasio Govule | 335 | 330 | 330 | 21670 |
| muhoza.csv | Muhoza Maria | 4451 | 4198 | 4198 | 308826 |
| otim1.csv | Otim Geoffery1 | 1844 | 1726 | 1726 | 139472 |
| otim2.csv | Otim Geoffery2 | 4450 | 4051 | 4051 | 312340 |
| otim3.csv | Otim Geoffery3 | 2837 | 2278 | 2278 | 242938 |
| otim4.csv | Otim Geoffery4 | 2726 | 2211 | 2211 | 202970 |
| publicsquare.csv | Public Square Team | 637 | 557 | 557 | 45991 |
| localworks.csv | Localworks UG | 3256 | 3067 | 3067 | 250055 |
| norman.csv | Norman Westphal | 5412 | 5001 | 5001 | 438638 |
| akello.csv | Akello Patience | 356 | 340 | 340 | 26996 |
| dennis.csv | Odiya Dennis | 104 | 104 | 104 | 7308 |
| dennis1.csv | Odiya Dennis1 | 76 | 69 | 69 | 5345 |
| dennis2.csv | Odiya Dennis2 | 883 | 812 | 812 | 19945123 |
| youth.csv | Youth for Earth | 1270 | 1270 | 1269 | 91539 |
| doctor.csv | Kaggwa Henry | 2303 | 2303 | 2303 | 166933 |
| patience.csv | Akello Patience1 | 1496 | 1375 | 1375 | 135865 |
| boda.csv | Boda Boda Man | 3601 | 3473 | 3439 | 277176 |

## Local preservation and repeatability

Snapshot: var/map-migration/2026-12-08T19-10-47-514Z/

- wix-map-original.html: unchanged published embed.
- archive/: all 30 unchanged CSVs.
- manifest.json: source URLs, checksums, bytes, parsing counts and validation findings.
- var/map-migration/latest-snapshot.json: pointer to the snapshot.

These raw files stay outside Git and public server routes. The CMS backup script now includes map-migration when it is present under CMS_DATA_DIR. This local snapshot is not yet an off-site backup or a production data import.

Run node scripts/snapshot-air-map.mjs for a fresh acquisition. Pass an existing snapshot directory to resume missing archives and recheck checksums/validation using saved files. Resume preserves prior primary fetch observations; run a fresh acquisition to recheck primary availability. The script parses downloaded code as text and never executes it. CMS_DATA_DIR selects the storage root, defaulting to var.

## Next implementation

Build reusable contributors and collection revisions, then CSV upload → validation report → map preview → publish. Keep the historical snapshot available for comparison and require explicit resolution of invalid coordinates and ambiguous timezone before a production cutover. Publishing must atomically select a complete revision and support rollback. Continuous admin edits must not require GitHub commits or site deployments.
