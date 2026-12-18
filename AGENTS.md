# AUREN WEAR frontend

Keep all experiences frontend-only until explicitly instructed otherwise. Storefront and administration use the same service adapter so each can transition to REST without changes to its UI. Keep deterministic fixtures in src/mock and browser storage behind the mock-service boundary. Mark simulated commerce and analytics where customers and operators see them. Keep campaign imagery local, honor reduced motion, and use the shared design tokens. Update FRONTEND_PLAN.md with executed checks.
