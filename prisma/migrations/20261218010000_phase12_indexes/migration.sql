-- Phase 12: indexes for customer order history, branch reservation calendar,
-- and menu-item sales reports (identified in QA index audit).
CREATE INDEX IF NOT EXISTS "orders_customerId_createdAt_idx" ON "orders"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "reservations_branchId_startsAt_idx" ON "reservations"("branchId", "startsAt");
CREATE INDEX IF NOT EXISTS "order_items_menuItemId_idx" ON "order_items"("menuItemId");
