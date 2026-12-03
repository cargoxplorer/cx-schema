# Job Entity Field Reference

Job groups related orders and accounting transactions.

## Job

### Fields

| Field | Type | Notes |
|-------|------|-------|
| `jobId` | `Guid` | PK (UUID) |
| `organizationId` | `int` | Tenant scope |
| `jobNumber` | `string` | Business-facing number |
| `description` | `string?` | |
| `isDraft` | `bool` | |
| `customerId` | `int?` | FK to Contact |
| `divisionId` | `int?` | FK to Division |
| `employeeId` | `int?` | FK to Contact |
| `jobStatusId` | `int?` | FK to JobStatus |
| `customValues` | `Dictionary` | jsonb |

### Navigation

| Field | Type |
|-------|------|
| `customer` | `Contact?` |
| `division` | `Division?` |
| `employee` | `Contact?` |
| `jobStatus` | `JobStatus?` |

### Collections

| Field | Type | Notes |
|-------|------|-------|
| `orders` | `[Order]` | Via JobOrder join |
| `accountingTransactions` | `[AccountingTransaction]` | Via JobAccountingTransaction join |
| `commodities` | `[Commodity]` | Direct FK |
| `statusReasons` | `[JobStatusReason]` | Reasons applied to the current status (`statusReasonId`, `notes`, `reason`). Filter: `statusReasons.reason.code:WAIT`. See "Status Reasons and Status History" in ref-entity-order.md |
| `statusHistory` | `[JobStatusHistory]` | One row per state with copied reasons; jobs without a status have none |

### GraphQL Child Resolvers

| Field | Type | Notes |
|-------|------|-------|
| `getJobOrders(filter)` | `[Order]` | Orders via JobOrder join |
| `getJobOrder(filter)` | `Order?` | Single order via JobOrder join (UseFirstOrDefault + projection) |
| `getJobCommodity(filter)` | `Commodity?` | Single commodity linked to job (by JobId) |

---

## JobOrder (Join Entity)

| Field | Type | Notes |
|-------|------|-------|
| `jobId` | `Guid` | FK to Job |
| `orderId` | `int` | FK to Order |

No customValues. No audit fields (uses BaseEntity, not AuditableEntity).

---

## JobStatus

| Field | Type | Notes |
|-------|------|-------|
| `jobStatusId` | `int` | PK |
| `organizationId` | `int` | |
| `jobStatusName` | `string` | |
| `priority` | `int` | |
| `statusStage` | `StatusStage` enum | Pending=1, InProgress, Completed |
| `customValues` | `Dictionary` | jsonb |

---

## StatusStage Enum

Used by JobStatus, OrderStatus, ContactStatus:

| Value | Int |
|-------|-----|
| `Pending` | 1 |
| `InProgress` | 2 |
| `Completed` | 3 |

---

## Job Workflow Triggers

`entityName: "Job"` raises `Modified` (Before and After, with `entity` and `changes`) for any job update,
`Deleted` for its soft delete (`deleteJob`), and `StatusReasonChanged` (After) when only its status reasons change.
Job has no `Added` trigger. A `Modified` trigger whose save changed `jobStatusId` also gets `statusReasons`.
