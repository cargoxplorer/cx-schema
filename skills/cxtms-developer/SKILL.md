---
name: cxtms-developer
description: >
  Shared CXTMS domain reference — entity fields, enums, customValues, GraphQL queries, and CLI auth.
  Use when the user asks about CX entity fields, enums, customValues, entity relationships, or needs domain reference for Orders, Contacts, Commodities, Jobs, Charges, or other CX entities.
  Also use when the user wants to look up, check, or query specific orders, parcel shipments, commodities, tracking events, workflow logs, or any CX data.
argument-hint: <entity name or question about fields>
---

Shared domain reference for CXTMS entities. Used by `cxtms-workflow-builder` and `cxtms-module-builder` skills for entity field names, types, navigation properties, enums, and customValues extension patterns.

## Feature File Layout

All modules and workflows are organized under feature directories:

```
features/
  <feature_name>/
    modules/          # UI module YAML files
    workflows/        # Workflow YAML files
```

When creating new modules or workflows, always place them under the correct feature directory:
- `features/<feature_name>/modules/<name>-module.yaml`
- `features/<feature_name>/workflows/<name>.yaml`

Use `--feature <feature_name>` with `cx-cli create` to automatically place files in the correct location.

## Entity Field Reference

### Primary Entities

!cat skills/cxtms-developer/ref-entity-order.md
!cat skills/cxtms-developer/ref-entity-contact.md
!cat skills/cxtms-developer/ref-entity-commodity.md
!cat skills/cxtms-developer/ref-entity-accounting.md

### Order Sub-Entities & Related

!cat skills/cxtms-developer/ref-entity-order-sub.md
!cat skills/cxtms-developer/ref-entity-job.md
!cat skills/cxtms-developer/ref-entity-dispatch-routing.md

### Pricing & Accounting Lookups

!cat skills/cxtms-developer/ref-entity-rate.md

### Shared & Lookup Entities

!cat skills/cxtms-developer/ref-entity-shared.md
!cat skills/cxtms-developer/ref-entity-geography.md

### Equipment & Fleet

!cat skills/cxtms-developer/ref-entity-equipment.md

### Warehouse & Inventory

!cat skills/cxtms-developer/ref-entity-warehouse.md

### Notifications

!cat skills/cxtms-developer/ref-entity-notification.md

| Category | Entities | Reference |
|----------|----------|-----------|
| **Primary** | Order, Contact, Commodity, AccountingTransaction | ref-entity-order/contact/commodity/accounting.md |
| **Order sub** | OrderEntity, TrackingEvent, EventDefinition, LinkedOrder, OrderDocument | ref-entity-order-sub.md |
| **Job** | Job, JobOrder, JobStatus | ref-entity-job.md |
| **Dispatch routing** | DispatchRouteStatus, DispatchRouteTemplate, DispatchRoute, stops | ref-entity-dispatch-routing.md |
| **Order moves** | OrderMove, OrderMoveLeg, move and leg statuses | ref-entity-dispatch-routing.md |
| **Pricing** | Rate, Lane, Discount, AccountingItem, AccountingAccount, PaymentTerm | ref-entity-rate.md |
| **Shared** | Tag, Attachment, Division, EquipmentType, Equipment, EquipmentStatus, PackageType, Note/NoteThread | ref-entity-shared.md |
| **Geography** | Country, State, City, Port, Vessel, CustomCode, ModeOfTransportation | ref-entity-geography.md |
| **Equipment** | Equipment, EquipmentStatus | ref-entity-equipment.md |
| **Warehouse** | InventoryItem, WarehouseLocation, CargoMovement (Order variant) | ref-entity-warehouse.md |
| **Notification** | Notification, UserNotification | ref-entity-notification.md |

## API Permissions

API permission names are `API/<Entity>[/<Subtype>]/<Action>`: the singular entity name and, where the entity has one, the value of its type field as the subtype (`ContactType` in `API/Contact/PoolPoint/Delete`, `OrderType` in `API/Order/DeliveryOrder/Update`). Workflow tasks are not permission-checked. Rules and YAML: "API permissions" in `cxtms-module-builder`.

## CustomValues Pattern

Most entities have `customValues` — a `Dictionary<string, object?>` stored as PostgreSQL `jsonb`:

- **Access (workflow)**: `{{ entity.customValues.fieldName }}` or `{{ entity.customValues['field-name'] }}`
- **Access (module)**: `customValues.fieldName` in GraphQL sort/filter paths
- **Update (workflow)**: `CustomValues.fieldName: "value"` (dot notation) or `customValues: { field: "value" }` (bulk merge)
- **Merge semantics**: upserts keys — does **not** replace entire dictionary
- **Full-text searchable**: included in PostgreSQL `tsvector` via `jsonb_to_tsvector`
- **GraphQL sort/filter**: use `CustomValues.fieldName` path — translates to `jsonb_extract_path_text`

### Entities with customValues

**Primary entities**: Order, Contact, Commodity, AccountingTransaction, Charge, Payment

**Sub-entities**: OrderEntity, OrderCommodity, ContactAddress, ContactPaymentMethod, CommodityType, CommodityTag, OrderTag, LinkedOrder, InventoryItemTag

**Lookup entities**: Job, JobStatus, DispatchRouteStatus, DispatchRouteTemplate, DispatchRoute, DispatchRouteStop, DispatchRouteTemplateStop, Tag, Attachment, EventDefinition, Rate, Lane, Discount, AccountingItem, Port, Country, State, City, ModeOfTransportation

**Fleet**: Equipment (replace semantics — null clears, non-null full-replaces)

**Without customValues**: Division, EquipmentType, EquipmentStatus, PackageType, Vessel, CustomCode, AccountingAccount, PaymentTerm, WarehouseLocation, JobOrder

### Audit Fields (AuditableEntity)

Most entities inherit these fields:

| Field | Type |
|-------|------|
| `created` | `DateTime` |
| `createdBy` | `string` (user ID) |
| `lastModified` | `DateTime` |
| `lastModifiedBy` | `string` (user ID) |
| `createdUser` | `User` navigation |
| `updatedUser` | `User` navigation |

### Entity Kind Mapping

Used in module `entityKind` and Flow workflow `entity.name`:

| EntityKind | Entities |
|------------|----------|
| `Order` | Order (all types: Brokerage, ParcelShipment, Quote, WarehouseReceipt, etc.) |
| `Contact` | Contact (all types: Customer, Carrier, Vendor, Driver, Employee, etc.) |
| `OrderEntity` | OrderEntity (Shipper, Consignee, Carrier roles on an order) |
| `AccountingTransaction` | Invoice, Bill, CreditMemo |
| `Commodity` | Commodity |
| `Job` | Job |
| `Case` | Case (case management: issues, exceptions, requests) |
| `Calendar` | CalendarEntity |
| `CalendarEvent` | CalendarEvent |
| `Other` | Any custom entity |
