# Database ERD (generated from prisma/schema.prisma, Phase 12)

97 models. Monetary/quantity fields use Decimal (NUMERIC). Status fields are Prisma enums. Historical order items snapshot name/price/options/cost. Stock is derived from the movement ledger.

## Restaurant (`restaurants`)
Fields: id, name, slug, currency, timezone, createdAt, updatedAt
Relations: branches → Branch, settings → RestaurantSetting, users → User, roles → Role, siteSettings → SiteSettings, openingHours → OpeningHours, heroSlides → HeroSlide, homepageSections → HomepageSection, testimonials → Testimonial, galleryImages → GalleryImage, eventPosts → EventPost, newsletterSubscribers → NewsletterSubscriber, contactMessages → ContactMessage, menuCategories → MenuCategory, menuItems → MenuItem, promotions → Promotion, floors → Floor, diningTables → DiningTable, tableSessions → TableSession, reservations → Reservation, reservationSettings → ReservationSettings, notificationLogs → NotificationLog, serviceSettings → ServiceSettings, deliveryZones → DeliveryZone, customers → Customer, orders → Order, registerShifts → CashRegisterShift, kitchenStations → KitchenStation, kitchenTickets → KitchenTicket, suppliers → Supplier, inventoryItems → InventoryItem, stockMovements → StockMovement, recipes → Recipe, favourites → CustomerFavourite, stockCounts → StockCount, wastageRecords → WastageRecord, purchaseOrders → PurchaseOrder, supplierInvoices → SupplierInvoice, departments → Department, employees → Employee, shifts → Shift, leaveTypes → LeaveType, holidays → Holiday, payrollRuns → PayrollRun, expenseCategories → ExpenseCategory, financeAccounts → FinanceAccount, expenses → Expense, financeTransactions → FinanceTransaction, loyaltySettings → LoyaltySettings, loyaltyEntries → LoyaltyEntry, feedback → Feedback, notificationTemplates → NotificationTemplate, newsletterCampaigns → NewsletterCampaign

## Branch (`branches`)
Fields: id, restaurantId, name, slug, address, city, phone, email, whatsappNumber, latitude, longitude, isMain, isActive, isAcceptingOrders, dineInEnabled, pickupEnabled, deliveryEnabled, deliveryFee, deliveryMinOrder, deliveryEstimateMinutes, prepMinutes, taxRatePercent, serviceChargePercent, codEnabled, cashAtRestaurantEnabled, bankTransferEnabled, bankName, bankAccountTitle, bankAccountNumber, bankIban, qrPaymentEnabled, qrImagePath, qrLabel, sortOrder, createdAt, updatedAt
Relations: restaurant → Restaurant, openingHours → BranchOpeningHours, menuCategories → BranchMenuCategory, menuItems → BranchMenuItem, userBranches → UserBranch, deliveryZones → DeliveryZone, tables → DiningTable, reservations → Reservation, orders → Order, promotions → Promotion, feedback → Feedback, notificationLogs → NotificationLog, preferredByCustomers → Customer, customerAddresses → CustomerAddress

## RestaurantSetting (`restaurant_settings`)
Fields: id, restaurantId, key, value, updatedAt
Relations: restaurant → Restaurant

## User (`users`)
Fields: id, restaurantId, email, passwordHash, firstName, lastName, phone, lastLoginAt, createdAt, updatedAt
Relations: userBranches → UserBranch, restaurant → Restaurant, status → UserStatus, roles → UserRole, assignedTables → DiningTable, createdOrders → Order, assignedOrders → Order, registerShifts → CashRegisterShift, overrides → UserPermissionOverride, sessions → Session, auditLogs → AuditLog, employee → Employee, customerNotes → CustomerNote

## Role (`roles`)
Fields: id, restaurantId, name, slug, description, isSystem, createdAt, updatedAt
Relations: restaurant → Restaurant, permissions → RolePermission, users → UserRole

## Permission (`permissions`)
Fields: id, key, module, description
Relations: roles → RolePermission, overrides → UserPermissionOverride

## RolePermission (`role_permissions`)
Fields: roleId, permissionId
Relations: role → Role, permission → Permission

## UserRole (`user_roles`)
Fields: userId, roleId
Relations: user → User, role → Role

## UserPermissionOverride (`user_permission_overrides`)
Fields: userId, permissionId, granted
Relations: user → User, permission → Permission

## Session (`sessions`)
Fields: id, userId, tokenHash, userAgent, ipAddress, expiresAt, createdAt
Relations: user → User

## AuditLog (`audit_logs`)
Fields: id, actorId, action, entityType, entityId, metadata, ipAddress, createdAt
Relations: actor → User

## SiteSettings (`site_settings`)
Fields: id, restaurantId, name, tagline, logoPath, faviconPath, primaryColor, accentColor, phone, email, address, city, mapUrl, facebookUrl, instagramUrl, twitterUrl, youtubeUrl, tiktokUrl, whatsappNumber, seoTitle, seoDescription, ogImagePath, footerText, copyrightText, createdAt, updatedAt
Relations: restaurant → Restaurant

## OpeningHours (`opening_hours`)
Fields: id, restaurantId, dayOfWeek, opensAt, closesAt, isClosed, note
Relations: restaurant → Restaurant

## HeroSlide (`hero_slides`)
Fields: id, restaurantId, subtitle, title, description, imagePath, mobileImagePath, ctaLabel, ctaHref, sortOrder, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant

## HomepageSection (`homepage_sections`)
Fields: id, restaurantId, subheading, heading, body, imagePath, ctaLabel, ctaHref, sortOrder, isEnabled, createdAt, updatedAt
Relations: restaurant → Restaurant, type → HomepageSectionType

## Testimonial (`testimonials`)
Fields: id, restaurantId, name, role, quote, rating, imagePath, isApproved, sortOrder, createdAt, updatedAt
Relations: restaurant → Restaurant

## GalleryImage (`gallery_images`)
Fields: id, restaurantId, imagePath, caption, category, sortOrder, isVisible, createdAt, updatedAt
Relations: restaurant → Restaurant

## EventPost (`event_posts`)
Fields: id, restaurantId, title, slug, excerpt, body, imagePath, startsAt, endsAt, isPublished, publishedAt, createdAt, updatedAt
Relations: restaurant → Restaurant

## NewsletterSubscriber (`newsletter_subscribers`)
Fields: id, restaurantId, email, consent, isActive, source, subscribedAt, unsubscribedAt
Relations: restaurant → Restaurant

## ContactMessage (`contact_messages`)
Fields: id, restaurantId, name, email, phone, subject, message, isRead, createdAt
Relations: restaurant → Restaurant

## MenuCategory (`menu_categories`)
Fields: id, restaurantId, parentId, name, slug, description, imagePath, sortOrder, isActive, showOnWebsite, dineInEnabled, pickupEnabled, deliveryEnabled, archivedAt, createdAt, updatedAt
Relations: restaurant → Restaurant, parent → MenuCategory, children → MenuCategory, items → MenuItem, branchCategories → BranchMenuCategory, promotions → Promotion

## MenuItem (`menu_items`)
Fields: id, restaurantId, categoryId, name, slug, sku, description, imagePath, price, compareAtPrice, ingredients, allergens, dietary, prepTimeMinutes, kitchenStation, kitchenStationId, taxClass, isFeatured, isPopular, isNew, isAvailable, isActive, sortOrder, dineInEnabled, pickupEnabled, deliveryEnabled, dineInPrice, pickupPrice, deliveryPrice, costPrice, availableDays, availableFrom, availableTo, soldOutUntil, stockManaged, archivedAt, createdAt, updatedAt
Relations: restaurant → Restaurant, category → MenuCategory, kitchenStationRef → KitchenStation, images → MenuItemImage, variants → MenuVariant, addOnGroups → AddOnGroup, branchMenuItems → BranchMenuItem, addOnGroupAssignments → AddOnGroupAssignment, promotions → Promotion, recipes → Recipe, customerFavourites → CustomerFavourite

## MenuVariant (`menu_variants`)
Fields: id, menuItemId, name, priceDelta, isDefault, isAvailable, sortOrder
Relations: menuItem → MenuItem

## AddOnGroup (`add_on_groups`)
Fields: id, menuItemId, restaurantId, isReusable, name, minSelect, maxSelect, isRequired, sortOrder
Relations: menuItem → MenuItem, addOns → AddOn, assignments → AddOnGroupAssignment

## AddOn (`add_ons`)
Fields: id, groupId, name, priceDelta, isAvailable, sortOrder
Relations: group → AddOnGroup

## Promotion (`promotions`)
Fields: id, restaurantId, menuItemId, categoryId, branchId, customerId, name, description, code, discountValue, buyQuantity, getQuantity, getDiscountPercent, startsAt, endsAt, minOrderAmount, maxDiscount, usageLimit, perCustomerLimit, serviceTypes, weekdays, timeFrom, timeTo, bannerTitle, bannerText, bannerImagePath, showBanner, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, menuItem → MenuItem, category → MenuCategory, branch → Branch, customer → Customer, discountType → DiscountType, usages → PromotionUsage, loyaltyEntries → LoyaltyEntry

## MenuItemImage (`menu_item_images`)
Fields: id, menuItemId, imagePath, altText, sortOrder, createdAt
Relations: menuItem → MenuItem

## Floor (`floors`)
Fields: id, restaurantId, name, sortOrder, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, sections → DiningSection, tables → DiningTable

## DiningSection (`dining_sections`)
Fields: id, floorId, name, sortOrder, isActive
Relations: floor → Floor, tables → DiningTable

## DiningTable (`dining_tables`)
Fields: id, restaurantId, branchId, floorId, sectionId, number, capacity, posX, posY, width, height, rotation, description, isActive, mergedIntoId, waiterId, createdAt, updatedAt
Relations: restaurant → Restaurant, branch → Branch, floor → Floor, section → DiningSection, shape → TableShape, status → TableStatus, mergedInto → DiningTable, mergedTables → DiningTable, waiter → User, sessions → TableSession, reservations → Reservation, orders → Order

## TableSession (`table_sessions`)
Fields: id, restaurantId, tableId, reservationId, guestName, guestCount, waiterId, startedAt, endedAt, notes
Relations: restaurant → Restaurant, table → DiningTable, reservation → Reservation, orders → Order

## ReservationSettings (`reservation_settings`)
Fields: id, restaurantId, advanceWindowDays, minNoticeMinutes, durationMinutes, bufferMinutes, slotIntervalMinutes, maxGuests, maxBookingsPerSlot, tableSelectionEnabled, depositRequired, depositAmount, cancellationCutoffMinutes, noShowPolicy, confirmationMode, emailRequired, updatedAt
Relations: restaurant → Restaurant

## Reservation (`reservations`)
Fields: id, branchId, restaurantId, reference, tableId, customerId, customerName, customerPhone, customerEmail, guestCount, startsAt, endsAt, seatingPreference, specialRequests, cancelReason, createdAt, updatedAt
Relations: branch → Branch, restaurant → Restaurant, table → DiningTable, customer → Customer, status → ReservationStatus, source → ReservationSource, history → ReservationHistory, session → TableSession, orders → Order

## ReservationHistory (`reservation_history`)
Fields: id, reservationId, actorId, reason, createdAt
Relations: reservation → Reservation, fromStatus → ReservationStatus, toStatus → ReservationStatus

## NotificationLog (`notification_logs`)
Fields: id, restaurantId, branchId, templateId, customerId, event, channel, provider, recipient, subject, body, status, attempts, lastError, nextRetryAt, sentAt, idempotencyKey, payload, reservationId, orderId, createdAt, updatedAt
Relations: restaurant → Restaurant, branch → Branch, template → NotificationTemplate, customer → Customer

## ServiceSettings (`service_settings`)
Fields: id, restaurantId, dineInEnabled, pickupEnabled, deliveryEnabled, guestCheckoutEnabled, taxRatePercent, serviceChargePercent, pickupPrepMinutes, pickupSlotMinutes, pickupMaxPerSlot, pickupInstructions, deliveryMinOrder, deliveryEstimateMinutes, deliveryInstructions, orderAcceptanceMode, paymentMode, registerVarianceThreshold, kitchenDefaultPrepMinutes, kitchenWarningPercent, kitchenSoundEnabled, kitchenNotifyOnReady, stockDeductionPoint, wastageApprovalThreshold, expiryAlertDays, wastageAlertQty, updatedAt
Relations: restaurant → Restaurant

## DeliveryZone (`delivery_zones`)
Fields: id, branchId, restaurantId, name, areas, fee, minOrder, estimateMinutes, isActive, sortOrder
Relations: branch → Branch, restaurant → Restaurant, orders → Order

## Customer (`customers`)
Fields: id, restaurantId, preferredBranchId, name, phone, email, address, notes, passwordHash, dateOfBirth, preferences, notificationPrefs, marketingOptIn, loyaltyPoints, lifetimePoints, lastLoginAt, createdAt, updatedAt
Relations: restaurant → Restaurant, preferredBranch → Branch, status → CustomerStatus, orders → Order, reservations → Reservation, addresses → CustomerAddress, sessions → CustomerSession, resetTokens → PasswordResetToken, favourites → CustomerFavourite, staffNotes → CustomerNote, loyaltyEntries → LoyaltyEntry, feedback → Feedback, promotionUsages → PromotionUsage, personalPromotions → Promotion, notificationLogs → NotificationLog

## Order (`orders`)
Fields: id, branchId, paymentMethodChoice, internalNotes, estimatedReadyAt, restaurantId, number, customerId, customerName, customerPhone, customerEmail, tableId, reservationId, tableSessionId, deliveryZoneId, deliveryAddress, deliveryInstructions, pickupAt, subtotal, discountTotal, taxTotal, serviceChargeTotal, deliveryFee, grandTotal, couponCode, promotionId, loyaltyPointsRedeemed, loyaltyDiscount, loyaltyPointsEarned, manualDiscount, notes, cancelReason, createdById, assignedStaffId, splitFromId, combinedIntoId, receiptPrintCount, idempotencyKey, createdAt, updatedAt
Relations: branch → Branch, paymentVerificationStatus → PaymentVerificationStatus, restaurant → Restaurant, channel → OrderChannel, service → OrderService, status → OrderStatus, paymentStatus → PaymentStatus, customer → Customer, table → DiningTable, reservation → Reservation, tableSession → TableSession, deliveryZone → DeliveryZone, createdBy → User, assignedStaff → User, items → OrderItem, kitchenTickets → KitchenTicket, payments → Payment, history → OrderStatusHistory, financeTransactions → FinanceTransaction, paymentReceipts → PaymentReceipt, promotionUsages → PromotionUsage, loyaltyEntries → LoyaltyEntry, feedback → Feedback

## OrderItem (`order_items`)
Fields: id, orderId, menuItemId, nameSnapshot, skuSnapshot, categorySnapshot, kitchenStationSnapshot, kitchenStationId, kitchenTicketId, prepTimeSnapshot, kitchenReadyAt, kitchenServedAt, unitPrice, listUnitPrice, quantity, lineTotal, notes, isAdjustment, createdAt, costSnapshot
Relations: order → Order, kitchenStationRef → KitchenStation, kitchenTicket → KitchenTicket, kitchenStatus → KitchenStatus, options → OrderItemOption, stockMovements → StockMovement

## OrderItemOption (`order_item_options`)
Fields: id, orderItemId, groupName, optionName, priceDelta
Relations: orderItem → OrderItem

## OrderStatusHistory (`order_status_history`)
Fields: id, orderId, actorId, reason, createdAt
Relations: order → Order, fromStatus → OrderStatus, toStatus → OrderStatus

## Payment (`payments`)
Fields: id, orderId, amount, reference, reason, actorId, registerShiftId, createdAt
Relations: order → Order, kind → PaymentKind, method → PaymentMethod, registerShift → CashRegisterShift, financeTransactions → FinanceTransaction

## CashRegisterShift (`cash_register_shifts`)
Fields: id, restaurantId, userId, openingCash, countedCash, expectedCash, variance, varianceApprovedById, notes, openedAt, closedAt
Relations: restaurant → Restaurant, user → User, status → RegisterStatus, movements → CashMovement, payments → Payment

## CashMovement (`cash_movements`)
Fields: id, shiftId, amount, reason, orderId, actorId, createdAt
Relations: shift → CashRegisterShift, type → CashMovementType

## KitchenStation (`kitchen_stations`)
Fields: id, restaurantId, name, slug, color, isActive, sortOrder, createdAt, updatedAt
Relations: restaurant → Restaurant, menuItems → MenuItem, orderItems → OrderItem, tickets → KitchenTicket

## KitchenTicket (`kitchen_tickets`)
Fields: id, restaurantId, orderId, stationId, priority, acceptedAt, preparingAt, readyAt, servedAt, cancelledAt, createdAt, updatedAt
Relations: restaurant → Restaurant, order → Order, station → KitchenStation, status → KitchenStatus, items → OrderItem

## Supplier (`suppliers`)
Fields: id, restaurantId, name, contactPerson, phone, email, address, taxInfo, paymentTerms, notes, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, items → InventoryItem, purchaseOrders → PurchaseOrder, invoices → SupplierInvoice, creditNotes → SupplierCreditNote, expenses → Expense

## InventoryItem (`inventory_items`)
Fields: id, restaurantId, code, name, category, purchaseUnit, consumptionUnit, conversionFactor, minStock, reorderQuantity, averageCost, lastPurchaseCost, preferredSupplierId, expiryTracked, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, itemType → InventoryItemType, preferredSupplier → Supplier, batches → StockBatch, movements → StockMovement, recipeLines → RecipeLine, countLines → StockCountLine, wastage → WastageRecord, purchaseLines → PurchaseOrderLine

## StockBatch (`stock_batches`)
Fields: id, inventoryItemId, batchCode, expiryDate, quantityReceived, quantityRemaining, unitCost, receivedAt
Relations: inventoryItem → InventoryItem, movements → StockMovement

## StockMovement (`stock_movements`)
Fields: id, restaurantId, inventoryItemId, batchId, quantity, unit, originalQuantity, originalUnit, unitCost, totalCost, referenceType, referenceId, orderItemId, actorId, reason, idempotencyKey, createdAt
Relations: restaurant → Restaurant, inventoryItem → InventoryItem, batch → StockBatch, type → StockMovementType, orderItem → OrderItem

## Recipe (`recipes`)
Fields: id, restaurantId, menuItemId, name, version, yieldQuantity, yieldUnit, prepInstructions, prepTimeMinutes, packagingCost, isActive, effectiveFrom, createdAt, updatedAt
Relations: restaurant → Restaurant, menuItem → MenuItem, lines → RecipeLine, usedInLines → RecipeLine

## RecipeLine (`recipe_lines`)
Fields: id, recipeId, inventoryItemId, subRecipeId, quantity, unit, appliesToVariant, appliesToAddOn, sortOrder
Relations: recipe → Recipe, inventoryItem → InventoryItem, subRecipe → Recipe

## StockCount (`stock_counts`)
Fields: id, restaurantId, notes, createdById, approvedById, approvedAt, createdAt, updatedAt
Relations: restaurant → Restaurant, status → StockCountStatus, lines → StockCountLine

## StockCountLine (`stock_count_lines`)
Fields: id, stockCountId, inventoryItemId, expectedQty, countedQty
Relations: stockCount → StockCount, inventoryItem → InventoryItem

## WastageRecord (`wastage_records`)
Fields: id, restaurantId, inventoryItemId, quantity, unit, estimatedCost, imagePath, notes, actorId, approvedById, createdAt
Relations: restaurant → Restaurant, inventoryItem → InventoryItem, reason → WastageReason, status → WastageStatus

## PurchaseOrder (`purchase_orders`)
Fields: id, restaurantId, number, supplierId, expectedDate, notes, createdById, approvedById, approvedAt, createdAt, updatedAt
Relations: restaurant → Restaurant, supplier → Supplier, status → PurchaseOrderStatus, lines → PurchaseOrderLine, receipts → GoodsReceipt, invoices → SupplierInvoice

## PurchaseOrderLine (`purchase_order_lines`)
Fields: id, purchaseOrderId, inventoryItemId, quantity, unit, expectedUnitCost, receivedQuantity
Relations: purchaseOrder → PurchaseOrder, inventoryItem → InventoryItem, receiptLines → GoodsReceiptLine

## GoodsReceipt (`goods_receipts`)
Fields: id, purchaseOrderId, receivedById, notes, createdAt
Relations: purchaseOrder → PurchaseOrder, lines → GoodsReceiptLine, invoices → SupplierInvoice

## GoodsReceiptLine (`goods_receipt_lines`)
Fields: id, goodsReceiptId, purchaseOrderLineId, acceptedQuantity, damagedQuantity, shortQuantity, unitCost, batchCode, expiryDate
Relations: goodsReceipt → GoodsReceipt, purchaseOrderLine → PurchaseOrderLine

## SupplierInvoice (`supplier_invoices`)
Fields: id, restaurantId, supplierId, purchaseOrderId, goodsReceiptId, invoiceNumber, invoiceDate, dueDate, amount, taxAmount, notes, createdAt
Relations: restaurant → Restaurant, supplier → Supplier, purchaseOrder → PurchaseOrder, goodsReceipt → GoodsReceipt, status → SupplierInvoiceStatus, payments → SupplierPayment, creditNotes → SupplierCreditNote, financeTransactions → FinanceTransaction

## SupplierPayment (`supplier_payments`)
Fields: id, invoiceId, amount, method, reference, actorId, createdAt
Relations: invoice → SupplierInvoice

## SupplierCreditNote (`supplier_credit_notes`)
Fields: id, supplierId, invoiceId, amount, reason, actorId, createdAt
Relations: supplier → Supplier, invoice → SupplierInvoice

## Department (`departments`)
Fields: id, restaurantId, name, description, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, employees → Employee

## Employee (`employees`)
Fields: id, restaurantId, departmentId, userId, employeeCode, firstName, lastName, email, phone, address, emergencyContactName, emergencyContactPhone, designation, joiningDate, weeklyOffDays, basicSalary, allowances, overtimeRatePerHour, documents, createdAt, updatedAt
Relations: restaurant → Restaurant, department → Department, user → User, status → EmploymentStatus, shiftAssignments → ShiftAssignment, attendance → Attendance, leaveRequests → LeaveRequest, leaveBalances → LeaveBalance, payrollLines → PayrollLine, advances → SalaryAdvance

## Shift (`shifts`)
Fields: id, restaurantId, name, startTime, endTime, breakMinutes, graceMinutes, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, assignments → ShiftAssignment

## ShiftAssignment (`shift_assignments`)
Fields: id, employeeId, shiftId, effectiveFrom, effectiveTo, createdAt
Relations: employee → Employee, shift → Shift

## Attendance (`attendance`)
Fields: id, employeeId, date, checkIn, checkOut, breakMinutes, lateMinutes, earlyMinutes, workedMinutes, overtimeMinutes, notes, createdAt, updatedAt
Relations: employee → Employee, status → AttendanceStatus, source → AttendanceSource, corrections → AttendanceCorrection

## AttendanceCorrection (`attendance_corrections`)
Fields: id, attendanceId, requestedById, reason, proposedCheckIn, proposedCheckOut, decidedById, decidedAt, createdAt
Relations: attendance → Attendance, status → CorrectionStatus

## LeaveType (`leave_types`)
Fields: id, restaurantId, name, daysPerYear, isPaid, isActive, createdAt
Relations: restaurant → Restaurant, requests → LeaveRequest, balances → LeaveBalance

## LeaveBalance (`leave_balances`)
Fields: id, employeeId, leaveTypeId, year, entitled, used
Relations: employee → Employee, leaveType → LeaveType

## LeaveRequest (`leave_requests`)
Fields: id, employeeId, leaveTypeId, startDate, endDate, days, reason, decidedById, decidedAt, createdAt
Relations: employee → Employee, leaveType → LeaveType, status → LeaveRequestStatus

## Holiday (`holidays`)
Fields: id, restaurantId, name, date, createdAt
Relations: restaurant → Restaurant

## SalaryAdvance (`salary_advances`)
Fields: id, employeeId, amount, date, recoveredInPayrollLineId, notes, createdAt
Relations: employee → Employee

## PayrollRun (`payroll_runs`)
Fields: id, restaurantId, periodStart, periodEnd, approvedById, approvedAt, paidAt, createdAt, updatedAt
Relations: restaurant → Restaurant, status → PayrollStatus, lines → PayrollLine, financeTransactions → FinanceTransaction

## PayrollLine (`payroll_lines`)
Fields: id, payrollRunId, employeeId, basicSalary, allowances, overtimeHours, overtimePay, bonuses, advances, deductions, unpaidLeaveDays, unpaidLeaveDeduction, absentDays, netPayable, paymentMethod, paymentReference, paidAt, breakdown, createdAt, updatedAt
Relations: payrollRun → PayrollRun, employee → Employee, status → PayrollLineStatus

## ExpenseCategory (`expense_categories`)
Fields: id, restaurantId, name, description, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, expenses → Expense

## FinanceAccount (`finance_accounts`)
Fields: id, restaurantId, name, openingBalance, notes, isActive, createdAt, updatedAt
Relations: restaurant → Restaurant, type → FinanceAccountType, transactions → FinanceTransaction, expenses → Expense

## Expense (`expenses`)
Fields: id, restaurantId, categoryId, accountId, supplierId, title, amount, taxAmount, date, reference, attachmentName, attachmentUrl, notes, createdById, createdAt, updatedAt
Relations: restaurant → Restaurant, category → ExpenseCategory, account → FinanceAccount, supplier → Supplier, status → ExpenseStatus, transactions → FinanceTransaction

## FinanceTransaction (`finance_transactions`)
Fields: id, restaurantId, accountId, amount, date, category, description, referenceType, referenceId, orderId, paymentId, supplierInvoiceId, payrollRunId, expenseId, transferGroupId, reversalOfId, idempotencyKey, attachmentName, attachmentUrl, notes, actorId, createdAt
Relations: restaurant → Restaurant, account → FinanceAccount, type → FinanceTxnType, order → Order, payment → Payment, supplierInvoice → SupplierInvoice, payrollRun → PayrollRun, expense → Expense, reversalOf → FinanceTransaction, reversedBy → FinanceTransaction

## BranchOpeningHours (`branch_opening_hours`)
Fields: id, branchId, dayOfWeek, opensAt, closesAt, isClosed
Relations: branch → Branch

## BranchMenuCategory (`branch_menu_categories`)
Fields: id, branchId, categoryId, isEnabled, isFeatured, sortOrder
Relations: branch → Branch, category → MenuCategory

## BranchMenuItem (`branch_menu_items`)
Fields: id, branchId, menuItemId, isEnabled, isPublished, isAvailable, isFeatured, priceOverride, compareAtPriceOverride, sortOrder
Relations: branch → Branch, menuItem → MenuItem

## UserBranch (`user_branches`)
Fields: id, userId, branchId, createdAt
Relations: user → User, branch → Branch

## AddOnGroupAssignment (`add_on_group_assignments`)
Fields: id, groupId, menuItemId, sortOrder
Relations: group → AddOnGroup, menuItem → MenuItem

## PaymentReceipt (`payment_receipts`)
Fields: id, orderId, branchId, method, amount, transactionReference, fileName, storedPath, mimeType, sizeBytes, tokenHash, reviewedById, reviewedAt, reviewNotes, customerPhone, createdAt, updatedAt
Relations: order → Order, status → ReceiptStatus

## CustomerAddress (`customer_addresses`)
Fields: id, customerId, branchId, label, line1, line2, area, city, postalCode, instructions, isDefault, createdAt, updatedAt
Relations: customer → Customer, branch → Branch

## CustomerSession (`customer_sessions`)
Fields: id, customerId, tokenHash, userAgent, ipAddress, expiresAt, createdAt
Relations: customer → Customer

## PasswordResetToken (`password_reset_tokens`)
Fields: id, customerId, tokenHash, expiresAt, usedAt, createdAt
Relations: customer → Customer

## CustomerFavourite (`customer_favourites`)
Fields: id, customerId, menuItemId, createdAt, restaurantId
Relations: customer → Customer, menuItem → MenuItem, restaurant → Restaurant

## CustomerNote (`customer_notes`)
Fields: id, customerId, authorId, body, isRestricted, createdAt, updatedAt
Relations: customer → Customer, author → User

## LoyaltySettings (`loyalty_settings`)
Fields: id, restaurantId, isEnabled, earnPointsPerAmount, earnAmountUnit, pointValue, minRedeemPoints, maxRedeemPercent, expiryDays, earnOnDiscountedTotal, tiers, updatedAt
Relations: restaurant → Restaurant

## LoyaltyEntry (`loyalty_entries`)
Fields: id, restaurantId, customerId, points, balanceAfter, orderId, promotionId, reason, actorId, sourceKey, expiresAt, createdAt
Relations: restaurant → Restaurant, customer → Customer, type → LoyaltyEntryType, order → Order, promotion → Promotion

## Feedback (`feedback`)
Fields: id, restaurantId, branchId, customerId, orderId, rating, title, body, displayName, consentPublish, isPublished, adminResponse, respondedById, respondedAt, moderatedById, moderatedAt, createdAt, updatedAt
Relations: restaurant → Restaurant, branch → Branch, customer → Customer, order → Order, status → FeedbackStatus

## PromotionUsage (`promotion_usages`)
Fields: id, promotionId, customerId, orderId, customerPhone, discountAmount, createdAt
Relations: promotion → Promotion, customer → Customer, order → Order

## NotificationTemplate (`notification_templates`)
Fields: id, restaurantId, event, channel, subject, body, isEnabled, createdAt, updatedAt
Relations: restaurant → Restaurant, logs → NotificationLog

## NewsletterCampaign (`newsletter_campaigns`)
Fields: id, restaurantId, subject, body, recipientCount, provider, createdById, createdAt
Relations: restaurant → Restaurant
