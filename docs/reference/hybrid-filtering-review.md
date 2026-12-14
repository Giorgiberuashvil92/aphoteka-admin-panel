# SPEC-002 developer review · 14 December 2026

Base commit 5bed27d. One feature branch for the API, admin, storefront and mobile. No production sync, seed, migration, deployment or merge was performed. This is a review candidate. Database integration and interactive review remain outstanding.

## Sources and unresolved mappings

The source audit used repository code and isolated fixtures. No live Balance payload was requested. The checked-in discount fixture has 123 groups and 108 item rows with uid, Name, Group, IsGroup and IsDeleted. It cannot verify pharmaceutical field mappings or units.

| ID | Source and stored value | What to verify before rollout |
| --- | --- | --- |
| P01–02 | Items.Code → unique sku, Barcode or GTIN → barcode | Use exact SKU joins. Reject missing and duplicate codes on scheduled imports. |
| P03–05 | Name → name, UnitOfMeasure or Unit → unitOfMeasure | FullName is not a verified synonym. Search covers name, SKU and barcode. |
| P06 | Group → balanceCategoryUid. Category.balanceUid and balanceParentUid form each path | Parent UIDs resolve names with embedded slashes. Empty groups are retained. Legacy navigation names must resolve uniquely. |
| P07–08 | ItemsSeries and stock records → balanceItemSeries, serialNumber, expiryDate | Existing catalogue shows batches. No new shopper expiry facet. |
| P09–11 | ActiveIngredients, DosageForm and Strength → activeIngredients, dosageForm and strength | Check actual source data. No conversion across formulations or strengths. |
| P12 | Boolean PrescriptionRequired → balanceRx | Missing or ambiguous stays unknown. Verify the actual key, type and clinical meaning. |
| P13–14 | ProductNameBrand or Brand → productNameBrand, CountryOfOrigin → countryOfOrigin | Manufacturer remains separate. Review aliases with owner. |
| P15 | ProductDescriptionPDF displayed by existing catalogue | No new document ingestion. |
| P16 | Numeric PackageWeightKg → packageWeightKg | No conversion from Weight, package size or net weight. Confirm actual units. |
| P17 | Raw Filters remains separate in imported data | Existing editor could lock when this key appeared. The two target catalogues use independent custom edits. |
| A09–11 | Stored price, discount and reserved stock projections | Search uses public unit pricing. Buyer-restricted checkout rules require an authenticated buyer and basket and are excluded from public search. |

Trace an item through balance-sync.util.ts mapBalanceItemToProduct, BalanceProductsSyncService.syncFromBalance, HybridController.query and engine.search. The scheduled writer fetches before starting the Mongo transaction, matches products by SKU and never sets filterValues. The separately triggered Next sync still makes sequential API calls. Only scheduled sync has the transaction guarantee. Verify transaction support and timeout against a staging replica set before enabling it. Never test on the production ledger.

An administrator defines a field in HybridFilters. Enrichment submits changed keys only to HybridController.assign. Rule resolution starts at the closest UID and falls back to ancestors and the global * rule. An explicit null removes one path. Missing keys retain previous values. Removing an assigned option is blocked. Deactivate the definition to hide it, retaining assignments. The legacy general product form still has its own admin-only editing path. Review existing access to identity management and legacy write paths before rollout.

## API and client checks

All routes below use the Nest /api prefix.

| Method and path | Caller | Contract |
| --- | --- | --- |
| POST /filter-fields/hybrid/search | Public | See SPEC-002 §6. Also supports sort, warehouse UID, categoryId (Balance UID), categoryName and subcategories for legacy navigation. Up to 100 products per page. |
| GET /filter-fields/hybrid/management/config | Admin or operations with edit_products | Fields, groups, ancestry, source values, review flags and per-SKU completion. |
| PUT /filter-fields/hybrid/definitions/:key | Admin | Field object under field. Rules contain uid, enabled, required, order and visible. Keep keys and types stable. Changes append definition history. |
| PATCH /filter-fields/hybrid/values/:id | Admin or operations with edit_products | Send values with changed custom keys. Null means remove. Numeric ranges store a number in the configured unit. |

Stage the API first. The storefront uses NEXT_PUBLIC_HYBRID_FILTERS=true at build time for search and mapped categories. Existing unmapped web categories use the previous route. Mobile search and the admin editor require this API version. Do not deploy clients ahead of it. Mobile and storefront post the same search format. Only the authorized admin catalogue downloads management data. The public handler scans projected eligible records in server memory and uses the active/category index for scoped requests. Check Mongo execution plans, concurrency, memory and limits in staging.

For visual review compare /filters with the previous filter table, ExcelCatalogTable and the shared Modal in /products/pharmacist-catalog-source and /products/excel-catalog. Compare the web catalogue to CategoryPageView and CategoryFiltersSidebar. Mobile uses SearchResultsScreen, ProductFilterSheet and existing cards. Check long Georgian labels, light/dark supported themes, small screens, disabled controls, empty lists and errors. No visual or device check was possible in this workspace.

## Reproduction and rollback

Use the backend directory and an isolated dependency installation. Tests mock external services. Do not start the production-connected API.

```sh
npm run build
npm test -- --runInBand --watchman=false
node --test scripts/filter-inventory.test.cjs
node scripts/filter-benchmark.cjs
node scripts/filter-inventory.cjs inventory < sanitized-snapshot.json
```

Inventory input contains products (sku, balanceCategoryUid, filterValues), fields (key, automatic) and groups (uid, parent, name). It identifies overlapping legacy keys and unresolved categories. Use local sanitized files only. The optional offline plan command takes an object containing snapshot and renames. It returns next, before and verification hashes. Run rollback with current and change (the entire plan result). It refuses a changed snapshot. These commands never write to the database. No automatic conversion of Rx, country, manufacturer, price or promotional data is approved. For a future release, back up products, categories and filterfields separately. Revert clients first, then API and scheduled job, and reconcile post-backup edits before restoring any approved data changes.

## Acceptance evidence

Pass refers to isolated checks of the listed behaviour. Blocked means some checks ran but the end-to-end scenario still requires an external dependency. No simulated payment was sent to a bank.

| ID | Status | Evidence |
| --- | --- | --- |
| AT-01 | Pass | Synthetic import produced a brand facet. |
| AT-02 | Pass | New brand appeared and the scheduled writer changed the stored brand. |
| AT-03 | Pass | Three UIDs preserved a name containing a slash. |
| AT-04 | Pass | Overlapping parent and child counted once. |
| AT-05 | Pass | Definition write with a category rule and audit history, using a model double. |
| AT-06 | Pass | Child inherited required status. |
| AT-07 | Pass | Local exclusion won. |
| AT-08 | Blocked | Applicability checked in code tests. Editor rendering unverified. |
| AT-09 | Blocked | Isolated model reread passed. Real database and modal reopening pending. |
| AT-10 | Pass | Two scheduled sync passes preserved SPF in the model double. |
| AT-11 | Pass | Two selected brands matched either. |
| AT-12 | Pass | Brand and SPF intersected. |
| AT-13 | Blocked | Backend and both client adapters returned DEMO-01 alone. Each near match failed one condition. Changing SPF excluded it, changing brand preserved SPF, restoring SPF still excluded it and restoring brand included it. Real storage and client screens pending. |
| AT-14 | Pass | Inclusive price bounds and discounted price matched. |
| AT-15 | Pass | Numeric kg range in a synthetic fixture. |
| AT-16 | Pass | Unknown Rx did not count as false. |
| AT-17 | Pass | False completed a required boolean. |
| AT-18 | Pass | Moved product retained hidden values. |
| AT-19 | Pass | Renamed category retained the same UID. |
| AT-20 | Pass | 125 results and 5 on page seven at size 20. |
| AT-21 | Pass | Disabled definition omitted without changing stored values. |
| AT-22 | Pass | Label change retained matches. |
| AT-23 | Pass | Clearing selections restored seven products. |
| AT-24 | Pass | Both client request adapters against the same isolated controller yielded identical products and facets. |
| AT-25 | Pass | Permission guard and whitelist checks denied invalid inputs. Full HTTP authentication still needs staging. |
| AT-26 | Pass | Repeated scheduled upserts left one SKU and three groups, including an empty branch. |
| AT-27 | Pass | Multiple batches counted once per product. |
| AT-28 | Pass | Partial patch and two missing fields verified. |
| AT-29 | Pass | Explicit removal left an empty map after rereading the model double. |
| AT-30 | Blocked | Isolated order creation, effective price, BOG reference and redispatch round trip passed. Payment callbacks and device checkout unverified. |

Backend build and 14 Jest tests passed. The separate offline rollback test passed. Ten synthetic 10,000-row in-memory runs took approximately 11 ms median excluding data retrieval. Web TypeScript passed. Admin and mobile checks matched the base diagnostics (98 and 39 respectively). The mobile check used cached Expo 54.0.21 and RN 0.81.4 declarations and limited ambient types because the locked dependencies were unavailable. Both Next apps compiled in webpack compile mode with a temporary font fixture after Google Fonts was inaccessible. Clean full production builds and browser testing remain outstanding.
