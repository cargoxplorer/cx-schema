# GraphQL Query Reference

## CLI Query Command

```bash
npx cxtms query '<graphql-query>'              # Inline query
npx cxtms query my-query.graphql               # From file
npx cxtms query '<query>' --vars '{"key":"v"}' # With variables
```

Requires active login (`npx cxtms login`). Uses the active organization.

## Query Arguments

All root entity queries follow this pattern:

```graphql
orders(
  organizationId: Int!    # Required — active org ID
  filter: String          # Lucene query syntax (see below)
  search: String          # Full-text search across key fields
  orderBy: String         # Comma-separated sort fields
  take: Int               # Page size (alias: limit)
  skip: Int               # Offset (alias: offset)
)
```

Entity-specific extras:
- `orders` — `includeDraft: Boolean` (default false)

Available root queries: `orders`, `contacts`, `commodities`, `accountingTransactions`, `jobs`, `entityFields`, and others.

`entityFields` returns field metadata. When `entityName` is supplied, the API filters out inactive fields and duplicate field names resolve to the active definition with the highest `priority`.

`getEntityFieldsLastModified(organizationId, entityName, filter)` returns the newest matching field timestamp (or `null`) for cheap saved-view reconciliation without fetching every definition. Entity-name matching is case-insensitive.

Order quick search (`orders.search` and `orderGroupBy.search`) matches order number, bill-to, carriers, tracking numbers, order entities, commodity text/tracking numbers, and InventoryItem values linked through order commodities or child/container commodities. Inventory item matches include `sku`, `productName`, `description`, `modelNumber`, and JSON `customValues` such as color or size.

Order-move quick search (`orderMoves.search`) matches the move name plus its owning order's tracking number and JSON custom values (for example, a container number). Matching is case-insensitive and accepts partial text.

## Cross-entity quick search

`quickSearchEntities(organizationId)` returns the organization's searchable entity configuration: entity name/kind, localized group label, icon and ordering, display templates, and the route or dialog used to open a result. Load this configuration before rendering a search palette.

`quickSearch(organizationId, query, entityNames?, take: 5)` searches all configured entities or an optional subset. Results are grouped by `entityName`; each group includes `total`, `hasMore`, `partial`, and ranked items with a stable string `key` and `data` map. Apply the matching entity configuration's display and open templates to `data`.

`agentSessionAttachments(organizationId, agentSessionId?, contentKind?, skip?, take?)` lists attachments from agent sessions visible to the caller. Omit the session id for an all-visible-sessions library; filter `contentKind` by `Image` or `Document`. Each item identifies its attachment, source session/workflow, file metadata, and whether its `origin` is `Uploaded` or `Produced`.

## App Module Metadata Visibility

GraphQL metadata queries hide rows attached to soft-deleted app modules:

- `appComponents` / `appComponent` require the parent `AppModule.IsDeleted != true`
- `appRoutes` and public route queries require the parent module to be active
- `appPermissions` require the parent module to be active
- `entityFields` exclude fields whose `EntityType.AppModule` is deleted

Do not add extra client-side `isDeleted` filters for these metadata screens unless the UI also needs to expose deleted-module diagnostics.

## Filter Syntax (Lucene Query)

Filters use **Lucene Query syntax** (not OData, not NCalc).

### Basic field matching
```
filter: "orderId:196596"
filter: "orderType:ParcelShipment"
filter: "status:Active"
```

### Wildcards
```
filter: "name:*pending*"        # Contains
filter: "code:ABC*"             # Starts with
filter: "status:*Active"        # Ends with
```

### Logical operators
```
filter: "countryCode:US AND name:Test"
filter: "status:Active OR status:Pending"
filter: "NOT customValues.po:123"
filter: "orderType:ParcelShipment AND (status:Active OR status:Pending)"
```

### Nested paths (dot notation)
```
filter: "orderEntities.entityType:Consignee"
filter: "orderEntities.contactId:7128"
filter: "jobs.orders.orderNumber:16*"
```

### Range queries
```
filter: "lastModified:[\"2026-01-01\" TO \"2026-03-15\"]"
filter: "lastModified:[\"2026-01-01\" TO *]"    # >= date
filter: "amount:[100 TO 500]"
```

### NULL checks
```
filter: "customValues.po:NULL"
```

### CustomValues (JSONB fields)
```
filter: "customValues.fieldName:value"
filter: "customValues.fieldName:\"exact match\""
filter: "customValues.fieldName:NULL"
```

An equality term on a custom value is encoded as JSON before it is compared, so a value with a quote, a backslash, or a tab is matched as it was typed instead of failing the query with a PostgreSQL `22P02` error.

- Text is encoded as a JSON string.
- A term that is a valid JSON number is matched as a number **and** as a string: `customValues.code:123` finds a stored `123` and a stored `"123"`.
- A term that reads as a number but is not valid JSON is matched as text only: `customValues.code:0123` matches the string `0123`, not the number `123`. The same holds for `1,234`.
- Numbers are read with the invariant culture, so `customValues.code:1.5` finds stored numbers whatever the server's locale.
- `true` and `false` are matched as a JSON boolean and as a string.
- A field whose name ends with `Ids` holds a list. A term with text is split on commas and each item encoded, so `customValues.tagIds:abc,def` matches a list holding `abc` and `def`. A term that is already a JSON array is used as it is: `customValues.tagIds:1,2` matches `[1,2]`.
- Wildcard, prefix, suffix, and proximity searches use a text comparison on the extracted value and are not affected by this encoding.

```
filter: "customValues.code:abc"          # {"code": "abc"}
filter: "customValues.code:0123"         # {"code": "0123"} — the string, not the number
filter: "customValues.code:123"          # {"code": 123} and {"code": "123"}
filter: "customValues.tagIds:abc,def"    # {"tagIds": ["abc","def"]}
```

### CustomValue join expressions

When a custom value stores a foreign key to a supported entity, use `customValues.key->entity.property` to filter by a property on the joined row. Supported join aliases include `contact`, `order`, `modeOfTransportation`, `country`, `terminal`, `contactAddress`, `port`, and `vessel`. Vessel keys are integer `VesselId` values.

```
filter: "customValues.carrierId->contact.name:Acme*"
filter: "customValues.terminalId->terminal.name:Chicago*"
filter: "customValues.portId->port.name:Los Angeles*"
filter: "customValues.vesselId->vessel.name:Ever*"
filter: "customValues.deliveryLocationId->contactAddress.name:Warehouse*"
filter: "NOT customValues.returnLocationId->contactAddress.contactAddressId:NULL"
```

For list-valued scalar columns, a negated match includes rows where the list column is null; a positive match requires a non-null list. For example, `NOT tags:Priority` matches null tag lists as well as lists that do not contain `Priority`.

### Filtered collections (bracket notation)
```
filter: "children[category:CatA].name:test"
filter: "contactAddresses[addressType:Billing|Shipping].contactAddressId:[1 TO *]"
filter: "dispatchRouteStopOrders.dispatchRouteStop.dispatchRouteStopStatus.statusStage:Completed"
```

Inside `[path:value]`, pipe-separated values are OR-combined after trimming and normal type conversion. Use this for exact multi-value bracket filters in both `filter` and `orderBy`, e.g. `children[category:CatA|CatB].name` or `lastTrackingEvent[eventDefinition.eventName:Departed|Delivered].eventDate`.

## Mutations

### `importContacts`

Bulk import contacts from an uploaded CSV, JSON, or XLSX file.

```graphql
mutation ImportContacts($input: ImportContactsInput!) {
  importContacts(input: $input) {
    added
    updated
    errors
  }
}
```

`ImportContactsInput` fields:

| Field | Type | Notes |
|-------|------|-------|
| `organizationId` | `Int!` | Tenant scope |
| `fileUploadUrl` | `String!` | Uploaded file URL/path |
| `contactType` | `ContactType` | Optional default for new rows; row-level `ContactType` wins |
| `columnMappings` | `MapOfString` | Map internal field paths to inbound column headers |

Behavior notes:
- Matches existing contacts by `ContactId` first.
- Ignores primary key fields during patching.
- Skips nulls and empty strings on updates so blank cells do not clear existing values.
- Resolves nested `division.divisionName` / `Division.DivisionName` to `DivisionId` when possible.

## OrderBy Syntax

```
orderBy: "orderNumber"                # Ascending
orderBy: "-orderNumber"               # Descending
orderBy: "-created,orderNumber"       # Multi-field
orderBy: "customValues.fieldName"     # Custom field sort
orderBy: "orderNumber~ToInt32"        # Type conversion during sort
```

Join expressions are also valid in `orderBy`, including terminal and contact-address custom-value references:

```
orderBy: "customValues.terminalId->terminal.name"
orderBy: "-customValues.returnLocationId->terminal.name"
orderBy: "customValues.deliveryLocationId->contactAddress.name"
orderBy: "customValues.portId->port.name"
orderBy: "customValues.vesselId->vessel.name"
orderBy: "orderSummary.totalPieces"
```

### Tracking-event synthetic sort paths (Order / Commodity)

Sort the result list by the winning tracking event of each order or commodity. Use `lastTrackingEvent` for the newest matching event and `firstTrackingEvent` for the oldest matching event. Winners are selected using `COALESCE(EventDate, Created)` plus `TrackingEventId` as a tie-breaker, so SQL-level ordering and per-row resolution stay consistent.

```
orderBy: "-lastTrackingEvent.eventDate"   # Latest event first (DESC)
orderBy: "lastTrackingEvent.eventDate"    # Newest-event winner, sorted ASC
orderBy: "firstTrackingEvent.eventDate"   # Oldest-event winner, sorted ASC
```

Filter to a specific event type using bracket notation before sorting:

```
orderBy: "-lastTrackingEvent[eventDefinition.eventName:Departed].eventDate"
orderBy: "-lastTrackingEvent[eventDefinition.eventName:Departed|Delivered].eventDate"
orderBy: "firstTrackingEvent[eventDefinition.eventName:Yard Scan|Archive Yard Scan].eventDate"
```

- The bracket predicate (`[path:value]`) filters the `TrackingEvents` collection before the winner is picked.
- Pipe-separated bracket values are OR-combined, so the winner can be selected from several event definitions.
- Only `.eventDate` is supported as the sub-path. The expression resolves to `COALESCE(winner.EventDate, winner.Created)`, so null `EventDate` values fall back to `Created`.
- Works on both `orders` and `commodities` top-level queries.

### Commodity `getContact` resolver

Commodities expose `getContact(idPropertyName: String!)` to resolve a contact ID stored in `customValues`. The lookup is scoped to the commodity organization and returns `null` when the custom value is missing or not a valid integer contact ID.

```graphql
{
  commodities(organizationId: 1, take: 1) {
    items {
      commodityId
      getContact(idPropertyName: "shipperContactId") {
        contactId
        name
      }
    }
  }
}
```

### Commodity related dispatch routes

Commodities expose `getRelatedDispatchRoutes(filter, orderBy)` for dispatch routes linked through non-draft orders attached to the commodity or any descendant commodity.

```graphql
commodities(organizationId: 1, filter: "commodityId:5001") {
  items {
    commodityId
    getRelatedDispatchRoutes(orderBy: "routeDate") {
      dispatchRouteId
      name
      routeDate
    }
  }
}
```

## Order Custom-Value Resolvers

Orders expose `getContactAddress(idPropertyName: String!)` to resolve a contact-address id stored in `customValues` into a `contactAddress` object. The lookup is organization-scoped and returns null/empty when the custom-value key is missing.

```graphql
orders(organizationId: 1, take: 1) {
  items {
    orderId
    getContactAddress(idPropertyName: "pickupContactAddressId") {
      contactAddressId
      name
      addressLine
      cityName
    }
  }
}
```

## Pagination

```graphql
{
  orders(organizationId: 1, take: 50, skip: 0) {
    items { orderId orderNumber }
    totalCount
    pageInfo { hasNextPage hasPreviousPage }
  }
}
```

## Grouped counts

Count per group on the server with `orderGroupBy` (orders) or `commodityGroupBy` (commodities). Do not read a
page with a large `take` and count it in a `transform`: past the `take` the figures are silently partial.

```graphql
{
  commodityGroupBy(organizationId: 1,
    filter: "orderCommodities[order.orderType:ParcelShipment].order.orderEntities[entityType:Consignee].contact.contactType:PoolPoint",
    groupBy: "orderCommodities[order.orderType:ParcelShipment].order.orderEntities[entityType:UltimateConsignee].contactId") {
    totalCount
    groups { keys count }
  }
}
```

`commodityGroupBy` rules:

- `filter` and `search` work as on `commodities`, so a figure and the list it opens agree when both use the same filter.
- `groupBy` is one path in the filter's syntax: a column (`commodityStatusId`), `customValues.x`, or a path through
  collections with `coll[path:value]`. Several keys in one call are rejected, and so are paths that end on an entity
  or a collection, or that go through user accounts or credentials (`createdUser.*`).
- `keys` holds the `groupBy` path and its value: `null` when the path finds nothing (a carton on no shipment), an
  enum by name (`"ParcelShipment"`), so it can go back into a filter. A `customValues` value comes back as text
  (`5` as `"5"`), and a missing key and a JSON `null` both land in the `null` group.
- `totalCount` is the number of groups. The number of commodities is the sum of `count`.
- Groups come largest first. One commodity counts once, in one group; when the path has several values for it (a
  carton on two shipments of different stores), which group it lands in is not defined.
- Needs `API/Commodity/List`, and counts only the commodities the user can list.

## Audit Change History

### Entity-level: `changeHistory` computed field

Available on: **Order**, **Contact**, **Commodity**, **AccountingTransaction**

```graphql
{
  orders(organizationId: 1, filter: "orderId:196596", take: 1) {
    items {
      orderId
      changeHistory(maxResults: 20) {
        entityName
        hasMoreRecords
        continuationToken
        changes {
          state         # "Added" | "Modified" | "Deleted"
          userId
          timestamp
          user {
            fullName
            email
          }
          changedFields {
            fieldName
            originalValue
            currentValue
            fieldType
          }
        }
      }
    }
  }
}
```

Arguments: `startDate: DateTime`, `endDate: DateTime`, `maxResults: Int` (default 10)

### Root-level: `auditChanges` query

Query audit changes directly without fetching the entity first:

```graphql
{
  auditChanges(
    organizationId: 1
    filter: "entityName:Order AND primaryKey:196596"
    take: 20
  ) {
    items {
      state
      userId
      timestamp
      user { fullName email }
      changedFields {
        fieldName
        originalValue
        currentValue
        fieldType
      }
    }
  }
}
```

Arguments: `organizationId: Int!`, `filter: String`, `search: String`, `take: Int`, `skip: Int`, `orderBy: String`

Filter fields: `entityName`, `primaryKey`, `userId`, `state`

### Root-level: `auditEntityHistory` grid query filters

The paged audit-history query accepts DataGrid/Lucene filter strings:

- `entityName:"Order*"` — normalized to the entity path segment; quotes, trailing `*`, and trailing `~` are stripped.
- `primaryKey:"123"` — narrows the S3 path to one entity key.
- `timestamp:["2026-05-01T00:00:00Z" TO "NOW"]` — filters parsed audit file timestamps. ISO timestamps and date-math bounds (`NOW-7DAYS`, `NOW/DAY+1DAY`) are supported.
- `user.fullName:"Jane*"` — resolves users by full name, first/last name, username, or email and filters by persisted `userId`.

Sorting supports `timestamp` and `-timestamp`; descending timestamp is the default.

### Entity fields lookup

`entityFields(organizationId, entityName, filter, search, orderBy)` matches `entityName` with case-insensitive SQL `ILIKE`, so exact names and `ILIKE` patterns are both accepted. `search` matches field names by substring.

### Root-level: `auditChangeSummaries` query

High-level summary of changes (grouped by change event):

```graphql
{
  auditChangeSummaries(
    organizationId: 1
    startDate: "2026-03-01T00:00:00Z"
    endDate: "2026-03-15T23:59:59Z"
    maxResults: 50
  ) {
    items {
      changeId
      userId
      timestamp
      changePaths
      organizationId
    }
    continuationToken
    hasMoreRecords
  }
}
```

### Root-level: `auditChange` — single change detail

```graphql
{
  auditChange(filePath: "<s3-file-path>") {
    entityName
    state
    primaryKey
    userId
    timestamp
    originalValues
    currentValues
    fields {
      fieldName
      originalValue
      currentValue
      fieldType
    }
  }
}
```

## GraphQL Type Reference

### EntityAuditHistoryLightResult
| Field | Type |
|-------|------|
| `entityName` | `String` |
| `primaryKey` | `String` |
| `organizationId` | `Int` |
| `changes` | `[AuditChangeEntry!]!` |
| `continuationToken` | `String` |
| `hasMoreRecords` | `Boolean!` |

### AuditChangeEntry
| Field | Type | Notes |
|-------|------|-------|
| `state` | `String` | "Added", "Modified", "Deleted" |
| `userId` | `String` | |
| `timestamp` | `DateTime!` | |
| `user` | `AuditUser` | Lazy-loaded resolver |
| `changedFields` | `[AuditChangeField!]!` | Lazy-loaded resolver |

### AuditChangeField
| Field | Type |
|-------|------|
| `fieldName` | `String!` |
| `originalValue` | `Any` |
| `currentValue` | `Any` |
| `fieldType` | `String!` |

### AuditUser
| Field | Type |
|-------|------|
| `id` | `String` |
| `firstName` | `String` |
| `lastName` | `String` |
| `fullName` | `String` |
| `userName` | `String` |
| `email` | `String` |

## Workflow Execution Queries

### `executeWorkflow` idempotency

The `executeWorkflow` mutation accepts an optional `executionId` GUID. Use one stable ID per retryable business operation, especially offline or mobile sync actions. Replays with the same organization, workflow, and `executionId` return the stored result instead of executing the workflow again; using the same ID for another workflow or organization is rejected.

### `workflowExecutions` — paginated execution history

Returns paginated `WorkflowExecutionLog` records. Supports Lucene filter scoping, free-text search, and sorting.

```graphql
{
  workflowExecutions(
    organizationId: 1
    filter: "workflowId:abc123 AND status:Failed"
    search: "user@example.com"
    orderBy: "-executedAt"
    take: 50
    skip: 0
  ) {
    items {
      executionId
      workflowId
      status
      executedAt
      userId
    }
    totalCount
    pageInfo { hasNextPage hasPreviousPage }
  }
}
```

**Arguments:**

| Argument | Type | Notes |
|----------|------|-------|
| `organizationId` | `Int!` | Required |
| `filter` | `String` | Lucene query syntax — scope by any field |
| `search` | `String` | Free-text: matches `userId`, `executionId`, `workflowId` |
| `orderBy` | `String` | Default: `-executedAt` (newest first) |
| `take` / `skip` | `Int` | Pagination |

**`filter` examples:**
```
filter: "workflowId:abc123"
filter: "status:Failed"
filter: "userId:user@example.com AND status:Completed"
```

**`search` behavior:** case-insensitive match across `userId`, `executionId` (UUID string), and `workflowId` (UUID string).

### `workflowExecution` — single execution by ID

```graphql
{
  workflowExecution(
    organizationId: 1
    executionId: "00000000-0000-0000-0000-000000000000"
  ) {
    executionId
    workflowId
    status
    executedAt
    userId
  }
}
```

## Discovering Fields

**Always discover field names before building a query.** Do not guess field names — use the tools below.

### CLI: `cxtms gql` — schema exploration commands

```bash
# List all query root fields (what you can query)
npx cxtms gql queries
npx cxtms gql queries --filter order

# List all mutation root fields
npx cxtms gql mutations
npx cxtms gql mutations --filter order

# List all types (filter by name)
npx cxtms gql types --filter audit
npx cxtms gql types --filter order

# Inspect a specific type — shows fields, arguments, input fields, enum values
npx cxtms gql type OrderGqlDto
npx cxtms gql type AuditChangeEntry
npx cxtms gql type EntityAuditHistoryLightResult
npx cxtms gql type CreateOrderInput
```

### Workflow: discover → query

1. **Find the type** — `cxtms gql types --filter order` to find type names
2. **Inspect the type** — `cxtms gql type OrderGqlDto` to see all fields and their types
3. **Check query args** — `cxtms gql queries --filter order` to see arguments
4. **Build and run** — `cxtms query '<graphql-query>'`

### Fallback: error-driven discovery

GraphQL error messages reveal valid field/type names:
- "The field `foo` does not exist on the type `BarType`" — tells you the type name
- "The argument `bar` does not exist" — tells you valid argument patterns

### Other sources

- `npx cxtms schema <name>` — shows workflow/module JSON schema fields (not GraphQL)
- Entity reference files (`ref-entity-*.md`) — document common fields, computed properties, and enums


## Contact Nested Address Resolver

Contacts expose `getContactAddresses(filter, orderBy)` for loading only the addresses needed by a selection set. Prefer this resolver over raw `contactAddresses` when the UI/workflow needs server-side filtering or deterministic sorting.

```graphql
query {
  contacts(organizationId: 1, filter: "contactId:123") {
    items {
      contactId
      name
      getContactAddresses(filter: "addressType:Shipping", orderBy: "cityName") {
        contactAddressId
        addressType
        cityName
        stateCode
        countryCode
      }
    }
  }
}
```
