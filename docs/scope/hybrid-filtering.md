# Hybrid product filtering

Owner approved on 2026-12-14. Recorded at the owner's explicit request from Norix-Agent-Prompt.txt.

# Hybrid product filtering engine
Balance provides the core product information. The admin panel enriches the product with additional characteristics. The filtering engine combines both into a single customer-facing filtering experience.


## The test that defines success  /  AT-13
In a synthetic catalogue, a shopper applies all six filters below in one search. Both apps must return only products satisfying all six conditions, with no distinction between data sources in the shopping interface.

Source | Filter | Selection
Balance | Category | Sun protection
Balance | Manufacturer brand | Vichy
Balance | Effective price | ₾50–100 inclusive
Admin panel | SPF | 50
Admin panel | Skin type | Sensitive
Admin panel | Water resistance | Yes



The owner approved the attached requirements in SPEC-002, sections 1–10. Only administrators configure definitions and category rules. Administrators and operations staff with edit_products can assign product values. Candidate fields are for isolated tests only. No live migration, production deployment or merge is authorized. Submit one PR for developer review.
