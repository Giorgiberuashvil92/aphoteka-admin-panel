# SPEC-002 • Hybrid product filtering

Approved by owner on 2026-12-14. Scope in docs/scope/hybrid-filtering.md. Pharmacist means operations with edit_products. Candidate fields are for isolated tests only. No live migration, deployment or merge.

REQUIRED UI DESIGN RULE FOR EVERY PHASE
Make each new or changed screen look and behave like the surrounding screens in that same app. Keep filter behaviour consistent across clients while preserving each app’s own visual conventions. This rule applies even if the local instructions omit it.

During F0, inspect the closest existing screen for each planned UI change and record its repository path. Start with these references and follow their imports to find shared components and styles.
- Admin filter management and category assignment — src/app/(admin)/(settings)/filters/page.tsx and src/components/products/CatalogFilterPicker.tsx.
- Admin catalogue and pharmacist editing — src/app/(admin)/(products)/products/pharmacist-catalog/page.tsx and the existing catalogue tables and edit modals. Check src/components/ui/ and src/app/globals.css for shared controls and theme values.
- Mobile — Kutuku-MobileApp/src/screens/SearchResultsScreen.tsx and Kutuku-MobileApp/src/components/common/ProductFilterSheet.tsx.
- Storefront — Norix-WebApp/src/components/catalog/CategoryPageView.tsx, CategoryFiltersSidebar.tsx and CategoryToolbar.tsx in that directory, plus Norix-WebApp/src/app/globals.css.

Once implementation is authorized, extend the existing screens and reuse their controls, theme values and icons. Match layout, typography, spacing, colors, borders, table density, modal placement and responsive behaviour. Preserve Georgian text conventions and follow existing patterns for focus, selected filters, disabled controls, loading, errors and empty results. When a component is missing, build it from the nearest existing pattern. Obtain explicit owner approval before introducing a different visual style or a new UI framework. Include the chosen reference paths in any downstream UI prompt or handoff.


MANDATORY MIXED-SOURCE TEST — AT-13
Build a synthetic fixture with a single exact match for the six conditions immediately below. Add six near matches, each failing exactly one condition. Assert the exact matching SKU set and count from the backend and equivalent results on mobile and web. Then change only SPF through the pharmacist workflow and verify that the product stops matching. Run a simulated Balance sync that changes brand and preserves SPF. Restore the selected SPF and verify that the changed brand still excludes the product. Restore the matching brand and verify inclusion. This test must exercise both sources and their persistence.
The separate JSON example in section 6 illustrates a different query. It is not the six-condition AT-13 fixture.


## The test that defines success  /  AT-13
In a synthetic catalogue, a shopper applies all six filters below in one search. Both apps must return only products satisfying all six conditions, with no distinction between data sources in the shopping interface.

Source | Filter | Selection
Balance | Category | Sun protection
Balance | Manufacturer brand | Vichy
Balance | Effective price | ₾50–100 inclusive
Admin panel | SPF | 50
Admin panel | Skin type | Sensitive
Admin panel | Water resistance | Yes


## How to use this document
Sections 1–4 cover ownership, fields and category rules. Sections 5–8 specify the admin workflow, customer search, API, storage and migration. Sections 9–10 define acceptance tests and delivery phases. Use the rule IDs in implementation notes and tests.

# 1   Data ownership and source audit

Rule | Required behaviour
DO-01 | Balance owns product identity and SKU. Preserve the SKU join to Balance Code.
DO-02 | Balance owns group names, hierarchy and stable identifiers.
DO-03 | Balance assigns products to groups. Resolve the full path automatically.
DO-04 | Treat supplied Balance information as read-only in the admin panel.
DO-05 | Administrators configure filter definitions and presentation.
DO-06 | Administrators maintain custom choices and their order.
DO-07 | Administrators configure category applicability and inheritance.
DO-08 | Pharmacists assign verified custom values to individual products.
DO-09 | The backend extracts automatic options from eligible product records.
DO-10 | The backend determines product matches, option counts and ranges.


## F0   Verify the actual Balance payload
Document each source endpoint, raw key, type, unit, null behaviour, database property and UI label. Check whether a column is supplied, derived or missing. Report gaps before implementing a fallback. Use sanitized fixtures.

ID | Source information | Intended use
P01–02 | SKU and barcode | Exact search
P03–05 | Name, unit and full name | Text search and configurable unit
P06 | Group and parent references | Category hierarchy
P07–08 | Batch or serial number and expiry | Admin search and date filtering
P09–11 | Active ingredient, dosage form, strength | Separate selection filters
P12 | Rx Required | Verified boolean
P13–14 | Manufacturer brand and country | Separate selection filters
P15 | Product description PDF | Product information
P16 | Package weight in kg | Numeric range
P17 | Filters, if present in the feed | Inspect payload and ownership


## Boundary for imported filters
If Balance supplies a Filters field, document its structure and resolve overlap before mapping it. A read-only imported field must not disable editing of unrelated custom attributes. Never write enrichment back to Balance.

# 2   Automatic filters
Map these logical keys to verified product fields. Retain API compatibility. A09–A11 are proposed commercial extensions using existing business calculations.

ID | Logical key | Customer label | Control
A01 | category | კატეგორია | Tree, multiple
A02 | activeIngredient | მოქმედი ნივთიერება | Multiple
A03 | dosageForm | გამოშვების ფორმა | Multiple
A04 | strength | დოზირება | Multiple
A05 | prescriptionRequired | რეცეპტის საჭიროება | Yes / No
A06 | brand | ბრენდი | Multiple
A07 | manufacturerCountry | მწარმოებელი ქვეყანა | Multiple
A08 | packageWeightKg | შეფუთვის წონა (კგ) | Range
A09 | price | ფასი | Range
A10 | availability | ხელმისაწვდომობა | Status
A11 | discount | ფასდაკლება | Status / range


## Extraction and normalization

Rule | Required behaviour
AF-01 | Use distinct values across all eligible products.
AF-02 | Include new options automatically when source values appear.
AF-03 | Refresh options and counts after product updates.
AF-04 | Ignore missing values, empty strings and verified placeholders.
AF-05 | Preserve valid zero and false values. Unknown is distinct from No.
AF-06 | Normalize equivalent capitalization and whitespace where safe.
AF-07 | Allow administrators to manage reviewed aliases for equivalent values.
AF-08 | Keep original Balance values intact.
AF-09 | Hide empty options except selected values that shoppers need to clear.
AF-10 | Refresh affected filters after a successful sync.
AF-11 | Show derived product values as read-only.
AF-12 | Generate options without manual entry for each new value.


## Preserve meaningful differences
Keep 100 mg, 100 mg/ml and 100 mg/5 ml distinct. Preserve combination ingredients and formulations. Separate package weight from net contents. Resolve effective price, stock and discounts in the correct warehouse and customer context.

# 3   Custom product characteristics
Extend filterfields and product.filterValues. Retain valid existing assignments. The initial inventory below is proposed. Confirm new definitions and options before production use.

ID | Key | Customer label | Control
B01 | product_type | პროდუქტის ტიპი | Single
B02 | vegan | ვეგანური | Yes / No
B03 | composition | შემადგენლობა | Multiple
B04 | does_not_contain | არ შეიცავს | Multiple
B05 | purpose | დანიშნულება | Multiple
B06 | volume | მოცულობა | Single
B07 | weight | პროდუქტის წმინდა წონა | Single
B08 | color | ფერი | Single
B09 | child_gender | ბავშვის სქესი | Single
B10 | bio | ბიო პროდუქტი | Yes / No
B11 | texture | ტექსტურა | Single
B12 | usage_rules | გამოყენების წესი | Single
B13 | age | ასაკი | Single
B14 | vitamins_minerals | ვიტამინები და მინერალები | Multiple
B15 | skin_type | კანის ტიპი | Multiple
B16 | spf | მზისგან დაცვის ფაქტორი | Single
B17 | water_resistance | წყლისადმი მდგრადობა | Yes / No


## Definition and assignment rules

Rule IDs | Behaviour
CF-01–03 | Admins create fields and manage options. Pharmacists assign applicable values. Support numeric ranges and numeric values with configurable units.
CF-04–05 | Preserve custom data during synchronization. Never let a custom field override a Balance-owned value.
CF-06–09 | Enforce unique keys and unique choices per field. Label changes retain assignments. Key changes require a migration.
CF-10–11 | Archive referenced options and fields safely. Inactive fields retain their data and disappear from customer results.
CF-12–14 | Distinguish unknown from false. Validate values against their definitions. Persist explicit removals, including clearing the last value.


# 4   Category hierarchy and inheritance
Use Balance Group as the category filter. For Medicines (Rx & OTC) → Pain & fever relief → Adult pain relief → NSAID, selecting any of the four levels must include a product in NSAID.

Rule IDs | Category synchronization
CAT-01–04 | Synchronize the full tree, including empty branches. Preserve UIDs and resolve every ancestor at arbitrary depth.
CAT-05–06 | Include descendants and support multiple selections. Count a product once when selected branches overlap.
CAT-07–09 | Reflect renames, product moves and subtree moves automatically. Rebuild affected paths and inherited configuration.
CAT-10–11 | Keep category assignments read-only. Bind rules by UID so renaming does not break them.
CAT-12–13 | Detect missing parents, invalid IDs and cycles. Flag exceptions and retain removed group configurations for review.


## Applicability rules

Rule | Required behaviour
CA-01 | Bind each category rule to a stable Balance group UID.
CA-02 | Allow multiple filter definitions for each group.
CA-03 | Allow one definition to apply to multiple groups.
CA-04 | Inherit applicable rules from global scope and parent categories.
CA-05 | Allow an administrator to exclude inherited fields explicitly.
CA-06 | Apply the most specific explicit setting first.
CA-07 | Support required and optional custom characteristics.
CA-08 | Allow category-specific display order.
CA-09 | Give new categories applicable inherited settings automatically.
CA-10 | Flag new categories for administrator review.
CA-11 | Recalculate applicability whenever category membership changes.
CA-12 | Retain historical custom assignments when products move.
CA-13 | Exclude inapplicable values from customer filtering.
CA-14 | Disable inactive definitions globally, even with a local override.


## Worked example
Global rules supply brand, country, price and availability. Personal care adds vegan and composition. Skin care adds skin type and texture. Sun protection adds SPF and water resistance. Its products inherit all ten unless a more specific rule excludes one.

# 5   Admin and pharmacist workflows

## /filters   •   Filter management

Tab | Administrator actions
ავტომატური ფილტრები | Inspect source, type, distinct options, counts and missing data. Configure visibility, label, order, aliases and category scope. Keep source values read-only.
დამატებითი ფილტრები | Create fields, search and reorder options, review usage and associated categories, activate, deactivate or archive safely.
კატეგორიების ფილტრები | Search and expand the 1C tree. Show full paths, direct and subtree counts, assigned fields, required fields, configuration status and completeness.

In category details show source, enabled status, required status, inheritance and order. Allow overrides, reset to inherited settings, preview as pharmacist or shopper, save and cancel.

## /products/pharmacist-catalog-source
Keep existing columns. Show derived values, custom values, progress, missing requirements and status. In რედაქტირება, separate ინფორმაცია ბალანსიდან from დამატებითი მახასიათებლები. Flag missing or conflicting source information.
Render applicable fields with searchable choices, numeric inputs, units and Yes / No / Unknown. Show previous values, required indicators and validation. Allow save, partial save and cancel. Incomplete enrichment alone must not remove products from sale.

## Completion and status filters
Completion = 100 × completed required custom fields ÷ applicable required custom fields. False is complete. Empty arrays, blank strings and unknown values are incomplete. Measure Balance completeness separately.
Show “No mandatory fields” when a configured category has no requirements. Support filtering by შევსებული, ნაწილობრივ შევსებული, შესავსები, კატეგორია არ არის კონფიგურირებული and საჭიროებს გადამოწმებას.

## /products/excel-catalog
Show applicable and completed counts, missing requirements, separate completeness indicators, configuration status and conflicts. Link authorized staff to the same enrichment editor. Reuse the same product record in every editing interface.

# 6   Unified customer search

## Server-side matching
Apply visibility, search text, category scope, warehouse and pricing conditions before returning products. Combine choices in the same field with OR and different fields with AND. For an array-valued field, any selected option may match.
For each facet, keep all other constraints and remove only that facet’s selection when counting its options. Show distinct product counts across the complete result set before pagination. Never count batches or warehouses as additional products.
Recalculate applicable fields, choices and numeric bounds. Hide empty fields unless a selection needs clearing. Preserve selected options with zero matches. Both clients must use the same backend results.

## Illustrative JSON request and response
Adapt to existing endpoints and DTOs. This synthetic fixture has one eligible product. The response shows only a subset of returned fields and facets.

{
  "search": "", "categoryUids": ["example-group-uid"],
  "filters": {
    "brand": ["Vichy", "Bioderma"], "manufacturerCountry": ["France"],
    "spf": ["50"], "water_resistance": true,
    "price": {"min": 50, "max": 100},
    "packageWeightKg": {"min": 0.1, "max": 0.5}
  },
  "page": 1, "limit": 24
}


{
  "products": [{"sku": "DEMO-01"}], "total": 1, "page": 1, "limit": 24,
  "facets": [
    {"key": "brand", "source": "balance", "type": "multi",
     "label": "ბრენდი", "options": [{"value": "Vichy", "count": 1},
       {"value": "Bioderma", "count": 0}]},
    {"key": "spf", "source": "custom", "type": "single",
     "label": "SPF", "options": [{"value": "50", "count": 1}]}
  ]
}


## Mobile and web
Offer category trees, multiple choices, search within long lists, boolean controls and numeric bounds. Support Apply, chips, individual removal, Clear all, counts, pagination, loading, empty results and errors. Preserve existing navigation, cart and checkout.

# 7   Storage, permissions and performance

## Data model

Record | Implementation contract
Product | Keep SKU, Balance product UID, category UID, native properties and filterValues. Add ancestry or indexed projections only where needed. Regenerate projections from their authoritative source.
Filter definition | Stable ID, unique key, Georgian and optional English labels, source, verified source mapping, type, ordered options, unit, active flag, order, admin and customer visibility, timestamps and audit history.
Category rule | Unique category UID and filter ID pair. Store enabled, required, inheritance, order and visibility. Identify explicit overrides separately from inherited values.
Custom value | Validate against field type and options. Preserve unrelated attributes when saving partial changes. Reuse existing product storage.


## Access controls

Action | Admin | Pharmacist | Customer
Configure filters and category rules | Yes | No | No
Assign custom product values | Yes | Yes | No
Inspect imported data | Yes | Yes | Public only
Modify Balance fields here | No | No | No
Use public filters | Yes | Yes | Yes

Map permissions to existing roles. Enforce them on both backend and UI. Explicitly declare guards and roles for new handlers. Deny by default. Expose only public product fields to shoppers.

## Request validation
Declare fields in DTOs compatible with whitelist and forbidNonWhitelisted. Accept only known keys and supported operators. Map native fields through an allowlist. Validate custom options, category IDs, types, units and ordered range bounds. Reject malformed input.

## Performance
Use indexed queries and benchmark representative data. Avoid per-product lookups, whole-catalogue client downloads and new live Balance calls per interaction. If caching, isolate pricing, permissions and warehouse contexts. Invalidate affected entries after data or configuration changes.

# 8   Synchronization and migration

Rule | Required behaviour
SY-01 | Derive automatic fields for newly synchronized products.
SY-02 | Refresh derived data after changes to product information.
SY-03 | Expose new eligible brand choices automatically.
SY-04 | Update effective price filtering after price changes.
SY-05 | Refresh availability for affected stock and warehouse contexts.
SY-06 | Resolve new ancestry and applicability when a product moves.
SY-07 | Inherit rules for new groups and flag them for review.
SY-08 | Preserve relationships when groups are renamed.
SY-09 | Retain removed category configurations for review.
SY-10 | Preserve custom values on every synchronization.
SY-11 | Keep the last consistent state available if synchronization fails.

Repeated synchronization must be idempotent. Avoid destructive category recreation. Do not trigger a production synchronization to test these rules.

## Reconcile existing definitions before cutover

Overlapping definitions | Migration decision to verify
Prescription requirement / prescription | Reconcile conflicts with verified Rx data. Keep unknown distinct from false.
Brand / manufacturer and brand | Resolve aliases without conflating manufacturers with brands.
Country of origin and country | Confirm the meaning of each country field before mapping translated names.
On promotion and promotional | Preserve meaningful offer types alongside the promotion flag.
Price range and price | Use authoritative effective prices.
Manual Category and Balance Group | Map to stable group UIDs using the full path. Flag ambiguous matches.


## Release safeguards
Inventory values and affected SKUs. Generate a dry-run report, preserve originals and provide a tested rollback. Review clinical and manufacturer conflicts with the owner. Maintain compatibility during rollout and update default seeding so retired definitions stay retired. Obtain explicit approval before production migration or deployment.

# 9   Acceptance tests
Use isolated fixtures. Record expected and actual results against each ID. Exercise combinations across API, admin, mobile and web where applicable.

ID | Scenario | Expected result
AT-01 | New product synchronized | Automatic values appear.
AT-02 | New manufacturer or brand | Relevant option appears automatically.
AT-03 | Product category displayed | Full Balance ancestry is available.
AT-04 | Parent selected | Matching descendants are included.
AT-05 | Custom definition created | Available for category assignment.
AT-06 | Parent rule saved | Eligible descendants inherit it.
AT-07 | Child override saved | Most specific setting wins.
AT-08 | Pharmacist opens editor | Only applicable custom fields appear.
AT-09 | Custom values saved | Values persist after reopening.
AT-10 | Balance sync repeated | Custom values are unchanged.
AT-11 | Two brands selected | Either brand matches.
AT-12 | Brand and SPF selected | Both conditions must match.
AT-13 | Mixed sources, six criteria | Only products passing every criterion match.
AT-14 | Price bounds selected | Effective prices respect both bounds.
AT-15 | Package weight range | Correct kg values match, independent of net weight.
AT-16 | Source data missing | No artificial option appears.
AT-17 | Boolean false assigned | Recognized as a valid completed value.
AT-18 | Product moved | Applicability updates and old values survive.
AT-19 | Category renamed | Configuration remains linked.
AT-20 | More than 100 results | Counts and options cover all matching records.
AT-21 | Definition disabled | Hidden from shoppers, values retained.
AT-22 | Display label changed | Assignments remain valid.
AT-23 | All filters cleared | Original eligible results return.
AT-24 | Identical mobile and web query | Same products and counts in the same context.
AT-25 | Unauthorized change attempted | Backend rejects it without a data change.
AT-26 | Identical sync repeated | No duplicates appear.
AT-27 | Several batches for one SKU | One product is counted.
AT-28 | Required fields incomplete | Partial save works and status reflects gaps.
AT-29 | Last custom value cleared | Removal persists after reload.
AT-30 | Order and payment regression tests | Existing checkout and payment flows pass.


# 10   Delivery plan and verification

Phase | Workstream | Evidence to deliver
F0 | Audit and approval | Field mapping, source gaps, ownership decisions, approved scope and specification.
F1 | Storage and definitions | Schema changes, source classification and compatibility tests.
F2 | Balance integration | Ancestry, automatic extraction and repeatable sync tests.
F3 | Custom filter management | Validated definitions, options and safe archival.
F4 | Category assignment | Tree, inheritance, overrides and preview.
F5 | Pharmacist catalogue | Enrichment editor and completion tests.
F6 | Common catalogue | Completeness and conflict reporting.
F7 | Unified backend | Documented API, matching tests and benchmarks.
F8 | Mobile application | Search, filter selection and pagination checks.
F9 | Web storefront | Equivalent filters and cross-client parity tests.
F10 | Migration preparation | Dry run, affected records, rollback and approvals.
F11 | Integration and handoff | Acceptance results, regressions, limitations and release notes.


## Where to start in the repository
Inspect the admin filters page, ExcelCatalogTable, PharmacistCatalogEditModal, CatalogFilterPicker, ProductFormModal and the filter-fields, catalogBalance and balanceSync API modules. Trace aphoteka-backend/src/{filter-fields,products,balance}.
Check SearchResultsScreen and ProductFilterSheet in Kutuku-MobileApp and CategoryFiltersSidebar in Norix-WebApp. Preserve existing API consumers. Coordinate contracts before client integration.

## Definition of done
For each changed UI, compare the rendered result with the chosen reference using isolated data at relevant screen sizes and in supported themes. Check long Georgian labels, selected filters, empty results and open dialogs or sheets where applicable. Fix unintended differences. Report the reference paths, sizes and themes checked, results and any approved differences. If rendering is unavailable, mark visual verification blocked and explain why.
For each phase, list affected files, cite the rules, add tests and run applicable type checks, builds and linting. Report failures, blockers and untested paths. Deliver schema and API documentation, source mapping, migration and rollback instructions, benchmarks and the completed test matrix.
Use isolated development data. Preserve unrelated changes and secrets. Never trigger live accounting, sales, refunds, payment simulations or destructive syncs during testing. Keep order, payment and courier workflows intact.


