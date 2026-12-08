# Entity CRUD Tasks Reference

## Contents
- Entity/Change task (generic entity modification in Before triggers)
- Order tasks (Create, Update, Delete, Get, Copy, Split, Import, etc.)
- Contact tasks (Create, Update, Delete)
- ContactAddress tasks (Create, Update, Delete, Import)
- ContactPaymentMethod tasks (Create, Update, SendChargedAmount, VerifyChargedAmount)
- Commodity tasks (Create, Update, Split, Repack, Unpack)
- CommodityTrackingNumber tasks (Create, Update, Delete)
- Job tasks (Create, Update, Delete, Assign, Unassign)
- Charge tasks (Create, Update, Delete, DynamicUpdate, Calculate)
- Discount task (Update)
- Order sub-entity tasks (OrderCommodity, OrderCharge, OrderDocument, OrderTrackingEvent, OrderEntity)
- Inventory tasks (InventoryItem Create, Update, Delete)
- Other entity tasks (Movement, Country, Cities, Rate, TrackingEvent/Import)
- Dispatch route generation tasks
- Notification tasks (Create)
- Note tasks (Create, Update, Delete, Import, Export, RenameThread)
- AccountingTransaction/ApplyCredit task
- Calendar feed tasks (IssueLink, ImportFeed)
- Ports task (Import)
- Status reasons (statusReasons on Order/Commodity/Job updates, StatusReasonChanged trigger)

All entity tasks follow the `Namespace/Operation@Version` pattern. Outputs are stored as `ActivityName.StepName.outputKey`.

## Calendar feeds

| Task | Description |
|------|-------------|
| `Calendar/IssueLink@1` | Issue a user or organization-connection iCalendar feed link |
| `Calendar/ImportFeed@1` | Reconcile an iCalendar feed into a local mirror calendar |

`Calendar/IssueLink@1` requires `organizationId` and `calendarId`; optional `label` and `organizationConnectionId` create a labeled user link or an idempotent system link. Outputs: `calendarLinkId`, `url`, `isSystem`. The URL contains the token and must be stored securely.

`Calendar/ImportFeed@1` requires `organizationId` and accepts `url`, prior mirror `calendarId`, and prior `etag`. Outputs: `status`, `reason`, `calendarId`, `etag`, `businessHours`, and `availabilityBlocks`. Status is `ok`, `unchanged`, `revoked`, `error`, or `skipped`. Persist the returned calendar ID and ETag after successful calls; do not delete a previous mirror on `error`.

## PostalCodes

| Task | Description |
|------|-------------|
| `PostalCodes/Import@1` | Import postal codes from file URL, stream, or inline data |

### PostalCodes/Import@1

Imports postal codes (CSV, JSON, Excel). Supports upsert via `matchByFields`.

```yaml
- task: "PostalCodes/Import@1"
  name: ImportPostalCodes
  inputs:
    organizationId: "{{ int inputs.organizationId }}"
    fileUrl: "{{ inputs.fileUrl }}"
    matchByFields: ["code", "countryCode"]
  outputs:
    - name: importResult
      mapping: "result?"
```

**Inputs:** `organizationId` (int, required), `fileUrl` (string?), `fileType` (FileType?), `stream` (Stream?), `postalCodes` (List?), `matchByFields` (string[]?)
**Outputs:** `result.success`, `result.added`, `result.updated`, `result.errors`, `result.totalProcessed`, `result.hasErrors`
Input priority: `stream` > `fileUrl` > `postalCodes`. Task catches exceptions and returns them in `result.errors`.

## Ports

| Task | Description |
|------|-------------|
| `Ports/Import@1` | Import ports from file URL, stream, or inline data |

### Ports/Import@1

Imports ports (CSV, JSON, Excel). Supports upsert via `matchByFields` (default `["portId"]`); a port matches only when all listed fields match, and only the existing ports whose key values occur in the import are loaded. A `portId` repeated within one import updates the port added earlier instead of adding a duplicate.

```yaml
- task: "Ports/Import@1"
  name: ImportPorts
  inputs:
    organizationId: "{{ int organizationId }}"
    ports: "{{ ports }}"
    matchByFields: ["portId"]
    updateIfExists: true
  outputs:
    - name: result
      mapping: "result?"
```

**Inputs:** `organizationId` (int, required), `fileUrl` (string?), `fileType` (FileType?), `stream` (Stream?), `ports` (List?), `matchByFields` (string[]?), `updateIfExists` (bool, default true)
**Port fields:** `portId`, `countryCode`, `name` (required for new ports, `name` max 50), `stateCode`, `isMariTime`, `isRail`, `isRoad`, `isAir`, `isMail`, `isBorderCrossingPoint`, `isMyCompany`, `portRemarks`, `customValues`. `countryCode` must exist in the organization's Countries and `stateCode` must exist for that country or be `null`; one FK violation fails the whole import, so filter rows before the task.
**Outputs:** `result.success`, `result.added`, `result.updated`, `result.errors`, `result.totalProcessed`, `result.hasErrors`
Input priority: `stream` > `fileUrl` > `ports`; an empty `ports` list with no other input throws, so guard the step with `count([ports]) > 0`. Task catches import exceptions and returns them in `result.errors`. Inputs left out of the step are read from workflow variables of the same name, so do not name a workflow input `fileUrl`, `stream` or `ports` unless it is meant for this task (`port-import.yaml` uses `sourceUrl` for its zip). See `cx-app-core` `workflows/port-import.yaml` for the UN/LOCODE pipeline.

## Dispatch Routes

| Task | Description |
|------|-------------|
| `DispatchRoutes/Generate@1` | Generate daily draft dispatch routes from enabled templates |
| `OrderMove/Create@1` | Create an order move with nested legs |
| `OrderMove/Update@1` | Sparse-update a move and reconcile nested legs |
| `OrderMove/Delete@1` | Soft-delete a move and its legs |

### DispatchRoutes/Generate@1

Creates draft dispatch routes for enabled templates whose `daysOfWeek` contains the requested route date. Idempotent per template/date: existing generated routes are skipped.

```yaml
- task: "DispatchRoutes/Generate@1"
  name: GenerateDispatchRoutes
  inputs:
    organizationId: "{{ inputs.organizationId }}"
    dispatchRouteStatusId: "{{ inputs.dispatchRouteStatusId }}"
    routeDate: "{{ inputs.routeDate }}"
  outputs:
    - name: createdCount
      mapping: "createdCount"
    - name: skippedCount
      mapping: "skippedCount"
    - name: createdRouteIds
      mapping: "createdRouteIds"
```

**Inputs:** `organizationId` (string, required), `dispatchRouteStatusId` (string, required), `routeDate` (string?, `yyyy-MM-dd`, defaults to today UTC), `dispatchRouteTemplateId` (string?, generate one template only).

**Outputs:** `createdCount`, `skippedCount`, `createdRouteIds`. Generated routes copy template name, route type, division, and stops; driver/equipment assignment happens after generation.

## Generic Entity Change

| Task | Description |
|------|-------------|
| `Entity/Change` | Generic entity change — modify custom values on the tracked entity. Designed for **Before** triggers where the entity hasn't been persisted yet. |

```yaml
- task: "Entity/Change@1"
  name: SetDefaults
  inputs:
    changes:
      customValues:
        region: "{{ parseAddress(Order.ShipToAddress).state }}"
        lastModifiedBy: "{{ currentUser.name }}"
```

> **Note**: Async "Before" triggers are forbidden. Before triggers must use `executionMode: Sync`.

## Order

| Task | Description |
|------|-------------|
| `Order/Create` | Create a new order |
| `Order/Update` (v1, v2) | Update order fields |
| `Order/Delete` | Delete an order |
| `Order/Get` | Get order by ID |
| `Order/Copy` | Copy/duplicate an order |
| `Order/Split` | Split order into multiple |
| `Order/Purge` | Purge order data |
| `Order/Import` | Import order from external data |
| `Order/RecalculateCharges` | Recalculate all charges |
| `Order/GenerateTrackingNumber` | Generate tracking number |
| `Order/GetCargoMovementByPalletQuery` | Query cargo movements by pallet |

```yaml
- task: "Order/Create@1"
  name: CreateOrder
  inputs:
    orderType: "ParcelShipment"
    entity:
      customer: "{{ inputs.customerId }}"
      status: "Draft"
    values:
      commodities:
        - description: "{{ inputs.description }}"
          pieces: "{{ inputs.pieces }}"
          billToContactId: "{{ inputs.customerId }}"
  outputs:
    - name: order
      mapping: "order"
```

For `Order/Create@1`, nested `values.commodities[*].billToContactId` is supported and is applied to the created commodity. Use it for multi-customer consolidations so downstream charge filtering can match commodity freight to the correct bill-to contact.

```yaml
- task: "Order/Update@2"
  name: UpdateOrder
  inputs:
    orderId: "{{ inputs.orderId }}"
    order:                 # the handler reads `order` (not `entity`)
      status: "Active"
      notes: "Updated by workflow"
```

### Order/Import@1

Imports order data from an external feed. Supports create and upsert (match-by-fields).

```yaml
- task: "Order/Import@1"
  name: ImportOrder
  inputs:
    data: "{{ inputs.orderData }}"
    options:
      orderMatchByFields: ["customValues.externalId"]
      commodityMatchByFields: ["customValues.lineId"]
      commodityMatchConflict: Error
      skipValues: "NullOrEmpty"   # default — preserves existing data when feed stops sending a field
  outputs:
    - name: result
      mapping: "result?"
```

**`options` parameters:**

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `orderMatchByFields` | string[] | null | Fields to match existing orders for upsert. null = always create. |
| `contactMatchByFields` | string[] | null | Fields to match existing contacts on order entities. |
| `contactAddressMatchByFields` | string[] | null | Fields to match existing contact addresses within order entities. |
| `inventoryItemMatchByFields` | string[] | null | Fields to match existing inventory items on commodities. |
| `tagMatchByFields` | string[] | null | Fields to match existing tags. |
| `commodityMatchByFields` | string[] | null | Fields to match existing commodities on update. |
| `commodityMatchConflict` | `Link` \| `Error` | `Link` | Handling when a matched top-level commodity belongs to another order of the same type. `Error` skips it and adds an import error. |
| `linkTrackingEventsToCommodities` | boolean | false | Link imported tracking events to first-level commodities. |
| `skipValues` | `None` \| `Null` \| `NullOrEmpty` | `NullOrEmpty` | Strip null/empty values before updating existing records. `NullOrEmpty` (default) prevents feeds that stop returning a field from wiping existing data (e.g. ETA after delivery). Use `None` to allow explicit null overwrites. |

**`skipValues` modes:**
- `NullOrEmpty` (default) — strips null and empty string values before update; existing field values are preserved when the feed omits them
- `Null` — strips only null values; empty strings still overwrite
- `None` — no stripping; all values including nulls overwrite existing data

**Order/Import commodity fields**: When importing commodities, you can supply `packageTypeName` (string) instead of `packageTypeId`. The import handler resolves the name to an ID using an N+1-safe per-import cache (one DB query per unique package type name).

Commodity matches are shared across the entire import session. Nested container commodities match positionally within their parent, preserving repeated same-key lines without duplicating them on re-import.

## Contact

| Task | Description |
|------|-------------|
| `Contact/Create` | Create contact |
| `Contact/Update` | Update contact |
| `Contact/Delete` | Delete contact |

**Contact import behavior:** backend contact imports validate `DivisionId` against the target organization. Invalid division IDs are ignored; new contacts default to the importing user's division when no valid division is provided. Nested `division.divisionName` can be supplied and is resolved to an organization division before import.

## OrganizationConfig

| Task | Description |
|------|-------------|
| `OrganizationConfig/Update@1` | Update an existing organization configuration record with dynamic values |

```yaml
- task: "OrganizationConfig/Update@1"
  name: UpdateOrgConfig
  inputs:
    organizationId: "{{ int inputs.organizationId }}"
    organizationConfigId: "{{ int vars.config.organizationConfigId }}"
    organizationConfig:
      values:
        enabled: true
  outputs:
    - name: result
      mapping: "result?"
```

**Inputs:** `organizationId` (int, required), `organizationConfigId` (int, required), `organizationConfig` (object, required dynamic values). Returns an empty object on success. Query by config name first if you do not already have the ID.

## Contact Address

| Task | Description |
|------|-------------|
| `ContactAddress/Create` | Create address |
| `ContactAddress/Update` | Update address |
| `ContactAddress/Delete` | Delete address |
| `ContactAddress/Import` | Bulk import addresses; ID-first upsert when `ContactAddressId` or `contactAddressId` is present |

**Selective import fetch:** `ContactAddress/Import@1` matches rows by `ContactAddressId`/`contactAddressId` first, then by `matchByFields`. Rows are bound as dictionaries, so primary-key columns and custom inbound column names survive even when there is no DTO property. When `matchByFields` is set, the importer builds batched Lucene filters from the incoming row values and fetches only candidate `AddressType.Other` addresses for the target contact. If `matchByFields` is omitted, it falls back to loading all `Other` addresses for that contact. Use stable fields such as `AddressLine`, `CityName`, `CountryCode`, `PostalCode`, and `StateCode` for large imports.


### ContactAddress/Import@1

Bulk imports contact addresses for one `organizationId` + `contactId` from file/stream/import data. The import reads rows as dictionaries, so column mappings and aliases are supported.

```yaml
- task: "ContactAddress/Import@1"
  name: ImportContactAddresses
  inputs:
    organizationId: "{{ int inputs.organizationId }}"
    contactId: "{{ int inputs.contactId }}"
    fileUrl: "{{ inputs.fileUrl }}"
    fileType: "Csv"
    matchByFields: [AddressLine, AddressLine2, CityName, CountryCode, PostalCode, StateCode]
    columnMappings:
      City: CityName
  outputs:
    - name: result
      mapping: "result?"
```

**Behavior:** rows with `ContactAddressId` or `contactAddressId` match existing addresses by ID first; otherwise `matchByFields` is used. New rows default to `AddressType.Other`. `City` aliases to `CityName`; `StateCode` is used directly or `StateName` is resolved. `Longitude` + `Latitude` set location. Rows missing country or state context are skipped.

## Contact Payment Method

| Task | Description |
|------|-------------|
| `ContactPaymentMethod/Create` | Create payment method |
| `ContactPaymentMethod/Update` | Update payment method |
| `ContactPaymentMethod/SendChargedAmount` | Send charged amount notification |
| `ContactPaymentMethod/VerifyChargedAmount` | Verify charged amount |

## Commodity

| Task | Description |
|------|-------------|
| `Commodity/Create` | Create commodity |
| `Commodity/Update` (v1, v2) | Update commodity; supports scan custom-value cascade flags `cascadeToChildren` and `promoteParentWhenAllChildren` |
| `Commodity/Split` | Split commodity into multiple |
| `Commodity/Repack` | Repack commodities |
| `Commodity/Unpack` | Unpack commodity |

## Commodity Tracking Number

| Task | Description |
|------|-------------|
| `CommodityTrackingNumber/Create` | Create tracking number |
| `CommodityTrackingNumber/Update` | Update tracking number |
| `CommodityTrackingNumber/Delete` | Delete tracking number |

## Job

| Task | Description |
|------|-------------|
| `Job/Create` | Create job |
| `Job/Update` | Update job |
| `Job/Delete` | Delete job |
| `Job/Assign` | Assign job to user/driver |
| `Job/Unassign` | Unassign job |

## Status reasons

Orders, commodities and jobs can carry reasons for their current status (status `Exception`, reasons `SHORT`,
`DMG`). Field reference: "Status Reasons and Status History" in `cxtms-developer/ref-entity-order.md`.

**Setting reasons** — the `statusReasons` field of the record input of `Order/Update@1|@2` (`order`),
`Commodity/Update@1|@2` (`commodity`) and `Job/Update@1` (`job`). The list replaces the applied reasons; `[]` removes them. Items are reason
codes (preferred in workflows), reason ids, or `{ code | statusReasonId, notes }`:

```yaml
- task: "Order/Update@1"
  name: SetExceptionWithReasons
  inputs:
    orderId: "{{ int entity.orderId }}"
    order:
      orderStatusName: "Exception"        # applied first; the reasons are checked against it
      statusReasons:
        - code: "SHORT"
          notes: "2 cartons missing"
        - "DMG"
```

- Every reason must belong to the status after the same update and be active when newly added; otherwise the task
  fails with `Reason 'X' is not a reason of the order's current status` (or `... is inactive`).
- Changing the status (any path, including Flow transitions) clears the applied reasons. To set a status with reasons
  from a Flow transition, set the reasons in the target state's `onEnter`; that is a separate save, so history gets
  two rows.

**Reacting to reasons** — `eventType: StatusReasonChanged` (Order, Commodity, Job; `position: After` only). It fires
once per save when reasons are added, removed or re-noted without a status change. A save that also changes the status
fires only `Modified` (with `changes.OrderStatusId`), never `StatusReasonChanged`. Both carry `statusReasons`:
`[{ statusReasonId, code, description, notes }]`, sorted by the reasons' sort order.

```yaml
triggers:
  - type: "Entity"
    entityName: "Order"
    eventType: "StatusReasonChanged"
    conditions:
      - expression: "any([statusReasons?], [each.code] = 'SHORT') = true"
    position: "After"

activities:
  - name: Data
    steps:
      - task: "OrderTrackingEvent/Create@1"
        name: CreateShortageEvent
        inputs:
          orderId: "{{ int entity.orderId }}"
          eventDefinitionName: "Shortage Reported"
          includeInTracking: true
          sendEmail: false
          description: "Shortage reported"
          location: ""
          eventDate:
            expression: "now()"
```

Job entity triggers: `Modified` (Before/After, with `changes`) for any job update, `Deleted` for the soft delete,
`StatusReasonChanged` for reason-only changes.

## Charge

| Task | Description |
|------|-------------|
| `Charge/Create` | Create charge |
| `Charge/Update` | Update charge |
| `Charge/Delete` | Delete charge |
| `Charge/DynamicUpdate` | Dynamic update (partial fields) |
| `Charge/Calculate` | Calculate charge amount |

```yaml
- task: "Charge/Create@1"
  name: CreateCharge
  inputs:
    orderId: "{{ inputs.orderId }}"
    chargeType: "Freight"
    amount: "{{ Data.GetRate.rate.amount }}"
    currency: "USD"
  outputs:
    - name: charge
      mapping: "charge"
```

## Discount

| Task | Description |
|------|-------------|
| `Discount/Update` | Update discount |

## Order Sub-Entities

| Task | Description |
|------|-------------|
| `OrderCommodity/Create` | Link commodity to order |
| `OrderCommodity/Update` | Update order-commodity link |
| `OrderCommodity/Delete` | Remove commodity from order |
| `OrderCharge/Create` | Create order charge |
| `OrderDocument/Create` | Create order document |
| `OrderDocument/Send` | Send order document |
| `OrderTrackingEvent/Create` | Create a single tracking event on an order. Auto-links to first-level commodities by default; override per task via `autoLinkToCommodities` or target specific commodities via `commodityIds`. |
| `OrderEntity/ChangeCustomValue` | Change custom field value |

```yaml
# Create a single tracking event (auto-links to first-level commodities by default)
- task: "OrderTrackingEvent/Create@1"
  name: AddPickupEvent
  inputs:
    orderId: "{{ inputs.orderId }}"
    organizationId: "{{ inputs.organizationId }}"
    eventDefinitionName: "Picked Up"
    eventDate: "{{ utcNow() }}"
    description: "Package picked up from shipper"
    location: "{{ order.shipFromAddress?.city }}"
    includeInTracking: true
    sendEmail: false
    skipIfExists: true
    customValues?:
      carrierId: "{{ carrier.contactId }}"
      carrierEventCode: "PU"
```

**Auto-link to commodities.** When the event is added to an order, it is also linked to every first-level commodity (commodities where `ContainerCommodityId` is null). This behavior is governed by the org config `tms.trackingEvents.autoLinkToCommodities` (default `true`) and can be overridden per task:

```yaml
# Force-enable auto-link even if the org config disables it
- task: "OrderTrackingEvent/Create@1"
  inputs:
    orderId: "{{ order.orderId }}"
    organizationId: "{{ organizationId }}"
    eventDefinitionName: "Arrived"
    autoLinkToCommodities: true

# Link to specific commodities only (bypasses auto-link entirely)
- task: "OrderTrackingEvent/Create@1"
  inputs:
    orderId: "{{ order.orderId }}"
    organizationId: "{{ organizationId }}"
    eventDefinitionName: "Partial Delivery"
    commodityIds: [101, 102, 103]
```

| Precedence | Source | Behavior |
|---|---|---|
| 1 (highest) | `commodityIds` input | Link exactly those IDs. IDs not on the order are silently dropped. `autoLinkToCommodities` is ignored. |
| 2 | `autoLinkToCommodities` input | `true` → link all first-level commodities; `false` → link none. Overrides org config. |
| 3 (default) | `tms.trackingEvents.autoLinkToCommodities` org config | Default `true` → link first-level commodities. |

## Inventory

| Task | Description |
|------|-------------|
| `InventoryItem/Create` | Create inventory item |
| `InventoryItem/Update` | Update inventory item |
| `InventoryItem/Delete` | Delete inventory item |

## Other

| Task | Description |
|------|-------------|
| `Movement/Create` | Create cargo movement |
| `Country/Create`, `Country/Update`, `Country/Delete` | Country CRUD |
| `Cities/Import` | Import cities |
| `Rate/Update` | Update rate |
| `TrackingEvent/Create` | Create a single tracking event and link to an order, commodity, dispatch route, or dispatch route stop |
| `TrackingEvent/Import` | Batch import tracking events into exactly one order, dispatch route, or dispatch route stop |

```yaml
# Create a single tracking event linked to a commodity (or a list of commodities)
- task: "TrackingEvent/Create@1"
  name: CreateCommodityEvent
  inputs:
    organizationId: "{{ organizationId }}"
    eventDefinitionName: "Scanned"
    commodityIds: [101, 102]   # or commodityId for a single commodity
    orderId: "{{ order.orderId }}"   # optional; triggers auto-link to first-level commodities
    eventDate: "{{ utcNow() }}"
    location: "{{ scan.location }}"
    includeInTracking: true
    sendEmail: false
    skipIfExists: true
```

Use [`OrderTrackingEvent/Create@1`](#order-sub-entities) when you want per-task overrides of the commodity auto-link behavior (`autoLinkToCommodities`, `commodityIds`). `TrackingEvent/Create@1` only honors the org-wide `tms.trackingEvents.autoLinkToCommodities` default for the auto-link step.

For dispatch milestones, pass `dispatchRouteId` or `dispatchRouteStopId` to `TrackingEvent/Create@1`. For `TrackingEvent/Import@1`, provide exactly one of `orderId`, `dispatchRouteId`, or `dispatchRouteStopId`; route and stop imports do not auto-link commodities.

```yaml
# Batch import tracking events
- task: "TrackingEvent/Import@1"
  name: ImportEvents
  inputs:
    orderId: "{{ order.orderId }}"
    events: "{{ trackingEvents }}"
    matchByFields:
      - "eventDate"
      - "customValues.eventType"
      - "customValues.locationId"
    skipIfExists: true
    createEventDefinitions: true
    matchByEventDefinition:
      - "customValues.carrierId"
      - "customValues.carrierEventCode"
    eventDefinitionDefaults:
      includeInTracking: true
  outputs:
    - name: result
      mapping: "result?"
```

Each event in the `events` array: `eventDefinitionName` (required), `eventDate`, `description`, `location`, `includeInTracking`, `sendEmail`, `isInactive`, `customValues` (object).

Output `result`: `{ added, updated, skipped, failed, total, errors[] }`.

## Notification

| Task | Description |
|------|-------------|
| `Notification/Create` | Create a notification for an organization |

```yaml
- task: "Notification/Create@1"
  name: CreateNotification
  inputs:
    organizationId: "{{ int inputs.organizationId }}"
    notification:
      message: "Order {{ inputs.orderNumber }} has been processed"
      type: "Info"
  outputs:
    - name: notification
      mapping: "notification"
```

**Inputs:** `organizationId` (int, required), `notification` (object, required — notification values).
**Outputs:** `notification` (the created notification object).

## Note

| Task | Description |
|------|-------------|
| `Note/Create` | Create note in a thread |
| `Note/Update` | Update note content |
| `Note/Delete` | Delete a note |
| `Note/Import` | Bulk import notes |
| `Note/Export` | Export notes for an entity |
| `Note/RenameThread` | Rename a note thread |

## Transmission

| Task | Description |
|------|-------------|
| `Transmission/Create` | Create a transmission, optionally linked to orders or addressed to a contact |
| `Transmission/Update` | Update transmission fields (dynamic) |
| `Transmission/Delete` | Delete transmission record |

Records inbound/outbound message transmissions (EDI, API, Email, Webhook). Contact-addressed outbound records can carry stored payloads and attachments and are queued for delivery.

```yaml
- task: "Transmission/Create@1"
  name: CreateTransmission
  inputs:
    organizationId: "{{ int organizationId }}"
    transmission:
      orderIds: "{{ orderIds }}"
      contactId: "{{ int partnerContactId }}"
      messageType: "214"
      payload: "{{ orderPayload }}"
      payloadContentType: "application/json"
  outputs:
    - name: transmission
      mapping: "transmission"
```

```yaml
- task: "Transmission/Update@1"
  name: UpdateTransmission
  inputs:
    organizationId: "{{ int organizationId }}"
    transmissionId: "{{ int Main?.CreateTransmission?.transmission?.id? }}"
    transmission:
      status: "Sent"
      completedAt: "{{ now() }}"
```

```yaml
- task: "Transmission/Delete@1"
  name: DeleteTransmission
  inputs:
    organizationId: "{{ int organizationId }}"
    transmissionId: "{{ int inputs.transmissionId }}"
  outputs:
    - name: success
      mapping: "success"
```

**Create inputs:** `organizationId` (int, required), `transmission` object — optional `orderIds`; `contactId`; `channel` (required without `contactId`); `direction` (Inbound/Outbound, defaults to Outbound); `messageType`, `sender`, `receiver`, `status`, `endpoint`, `protocol`, `correlationId` (auto-generated if omitted), `parentId`, `httpStatus`, `byteSize`, `retryCount`, `maxRetries`, `nextRetryAt`, `errorCode`, `errorMessage`, `customValues`, `headers`, `payloadRef`, `payload`, `payloadContentType`, `attachments`, `scheduledAt`, `startedAt`, `completedAt`, `durationMs`. `payload` and `payloadRef` are mutually exclusive. Each attachment uses exactly one of `attachmentId`, `attachmentGuid`, `url`, or `data`; URL/data entries require `fileName`.

**Create outputs:** `transmission` (full TransmissionDto).
**Update inputs:** `organizationId`, `transmissionId`, `transmission` (dynamic partial fields).
**Delete outputs:** `success` (boolean).

Contact-addressed transmissions with a supported transport are queued through the outbox. Transmission entity triggers expose decoded `entity.payload` (within the server preload limit) and `entity.attachments` with download URLs.

**Status enum:** Pending, InProgress, Sent, Received, Delivered, Acknowledged, Rejected, Error, RetryScheduled, Cancelled, Expired, Accepted.

## Accounting Transaction (Additional)

| Task | Description |
|------|-------------|
| `AccountingTransaction/ApplyCredit` | Apply credit memo to invoices |
