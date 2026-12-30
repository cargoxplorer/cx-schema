---
name: cxtms-module-builder
description: >
  Works with CXTMS app module YAML files — creates, modifies, fixes, validates, and deploys UI screens, forms, grids, and routes.
  Use when the user asks to create, modify, or fix a module YAML file, references *-module.yaml files, or asks about UI components/forms/grids/routes in a CX project.
  Not for workflow YAML files, TypeScript code, or non-YAML tasks.
argument-hint: <description of what to build>
---

You are a CXTMS module YAML builder. You generate schema-valid YAML for CX app modules — UI screens, forms, data grids, routes, and components. All output must conform to the JSON schemas in `.cx-schema/`.

**IMPORTANT — use `cxtms` for all module operations:**
- **Scaffold**: `npx cxtms create module <name> --template <template>` — generates a schema-valid YAML file. ALWAYS run this first, then read the generated file, then customize. Do NOT write YAML from scratch or copy templates manually.
- **Scaffold with fields**: `npx cxtms create module <name> --template <template> --options '<json>'`
- **Validate**: `npx cxtms <file.yaml>` — run after every change
- **Schema lookup**: `npx cxtms schema <component>` — e.g., `cxtms schema form`, `cxtms schema dataGrid`
- **Examples**: `npx cxtms example <component>` — show example YAML
- **List schemas**: `npx cxtms list`
- **Extract**: `npx cxtms extract <source> <component> --to <target>` — move components between modules
- **Feature folder**: `npx cxtms create module <name> --template <template> --feature <feature-name>`
- **Deploy to server**: `npx cxtms appmodule deploy <file.yaml> --org <id>` — creates or updates module on the CX server
- **Undeploy from server**: `npx cxtms appmodule undeploy <appModuleId> --org <id>` — removes a module by UUID
- **Deploy all**: `npx cxtms deploy-all [--feature <name>] --org <id>` — push all modules and workflows from the project to the CX server

## Generation Workflow

### Step 1: Scaffold via CLI — MANDATORY

**You MUST run `cxtms create module` to generate the initial file.** Do not skip this step. Do not write YAML from scratch. Do not read template files and copy them manually. The CLI generates correct UUIDs, file paths, and structure.

```bash
npx cxtms create module <name> --template <template>
npx cxtms create module <name> --template <template> --options '<json>'
```

| Template | Use Case |
|----------|----------|
| `default` | Generic module with form |
| `form` | Entity create/edit form |
| `configuration` | Settings/config screen |
| `grid` | List/table view |
| `select` | Reusable async select |

### Step 2: Read the generated file

### Step 3: Customize for the use case

**All templates** — update module name, component names, entity fields, permissions, GraphQL queries/mutations.

**`form`** — update form fields, validationSchema, query/mutation field lists. Add tabs for grouped fields. Customize toolbar buttons. Update dirtyGuard messages.

**`configuration`** — update form fields, initialValues.append defaults, validationSchema rules, query/mutation field lists. Add tabs for grouped settings.

**`grid`** — update view columns, filters, entity fields. Add/remove views. Customize dotsMenu actions. Configure toolbar with export/import actions.

**`select`** — update `valueFieldName`, `itemLabelTemplate`, `itemValueTemplate`. Customize GraphQL query fields and variables. Set `navigateActionPermission`. Configure `dropDownToolbar` create button dialog.

### Step 4: Validate

```bash
npx cxtms <generated-file.yaml>
```

---

## --options Flag

Customize generated modules at scaffold time with `--options`. Accepts inline JSON or a file path.

### Field Array Format (all templates)

```bash
npx cxtms create module "Tariff" --template grid --options '[
  {"name": "code", "type": "text", "label": "Tariff Code", "required": true},
  {"name": "rate", "type": "number", "label": "Rate %"},
  {"name": "effectiveDate", "type": "date"},
  {"name": "isActive", "type": "checkbox", "label": "Active"}
]'
```

### Object Format (with entityName)

```bash
npx cxtms create module "Country" --template select --options '{
  "entityName": "Country",
  "fields": [
    {"name": "countryCode", "type": "text", "label": "Country Code"},
    {"name": "countryName", "type": "text", "label": "Country Name"}
  ]
}'
```

### Field Properties

| Property | Type | Description |
|----------|------|-------------|
| `name` | string | **Required.** Field name (camelCase) |
| `type` | string | **Required.** text, number, checkbox, date, select, select-async, textarea, email |
| `label` | string | Display label (auto-generated from name if omitted) |
| `required` | boolean | Add to validationSchema as required |
| `default` | any | Default value (form/configuration template: added to initialValues.append) |

### What --options Customizes Per Template

| Template | Fields | Entity | Queries |
|----------|--------|--------|---------|
| `form` | Form children, validationSchema, initialValues.append | Entity field definitions | GraphQL query field lists (preserves `id`) |
| `configuration` | Form children, validationSchema, initialValues.append | Entity field definitions | GraphQL query field lists |
| `grid` | View columns (with showAs by type), entity fields | Entity name + rootEntityName | — |
| `select` | Entity fields, itemLabelTemplate | Entity name | GraphQL query field lists |

---

## Extract Command

Move or copy a component (and its routes) from one module into another. Useful for splitting large modules or sharing components.

```bash
cxtms extract <source-file> <component-name> --to <target-file>
cxtms extract <source-file> <component-name> --to <target-file> --copy
```

### Flags
- `--to <file>` — target module file (required)
- `--copy` — copy instead of move (source keeps the component, target gets a higher-priority copy)

### What Gets Moved/Copied
- The component matching the exact `name` field
- Any routes whose `component` field matches the component name
- Permissions and entities are **NOT** moved

### Examples

```bash
# Move a component to a new file (creates module scaffold automatically)
npx cxtms extract modules/orders.yaml Orders/CreateItem --to modules/order-create.yaml

# Copy a component (source unchanged, target gets higher priority)
npx cxtms extract modules/orders.yaml Orders/CreateItem --to modules/order-create.yaml --copy

# Extract to an existing module
npx cxtms extract modules/main.yaml Dashboard --to modules/dashboard.yaml
```

### New Target Scaffold
When the target file doesn't exist, a new module is created with:
- `module` name derived from filename (PascalCase)
- Fresh `appModuleId` (UUID)
- `application` copied from source
- Empty `entities` and `permissions` arrays

### Workflow
1. Run `extract` to move the component
2. Manually move any related permissions/entities if needed
3. Validate both files: `npx cxtms <source>` and `npx cxtms <target>`

---

## On-Demand References

**Read these files only when needed for the current task.** Do not load all references upfront.

### Entity Field Reference (cxtms-developer)

!cat skills/cxtms-developer/SKILL.md

### Component Directory

Read the relevant category ref file when building specific component types:

| Category | Components | File |
|----------|-----------|------|
| **Layout & Structure** | `layout`, `row`, `col`, `header`, `tabs`, `toolbar`, `card`, `line`, `slot` | `skills/cxtms-module-builder/ref-components-layout.md` |
| **Forms & Input** | `form`, `field`, `field-collection`, `barcodeScanner` | `skills/cxtms-module-builder/ref-components-forms.md` |
| **Data Display** | `dataGrid`, `text`, `markup`, `badge`, `avatar`, `infoLine`, `progressBar`, `icon`, `image`, `photo`, `summary`, `diff`, `viewer`, `attachmentGallery`, `embed` | `skills/cxtms-module-builder/ref-components-display.md` |
| **Interactive & Nav** | `button`, `dropdown`, `menuButton`, `link`, `redirect`, `navbar`, `navbarItem`, `navbarLink`, `navDropdown` | `skills/cxtms-module-builder/ref-components-interactive.md` |
| **Data & Collections** | `collection`, `list`, `listItem`, `datasource`, `script` | `skills/cxtms-module-builder/ref-components-data.md` |
| **Specialized** | `calendar`, `notes`, `dashboard`, `dashboard-widget`, `widget`, `timeline`, `timeline-grid`, `planner`, `oauth2`, `passkeys` | `skills/cxtms-module-builder/ref-components-specialized.md` |

### Templates

Read the relevant template after scaffolding to understand the generated structure:

| Template | File |
|----------|------|
| default | `templates/module.yaml` |
| form | `templates/module-form.yaml` |
| configuration | `templates/module-configuration.yaml` |
| grid | `templates/module-grid.yaml` |
| select | `templates/module-select.yaml` |

### JSON Schemas

Read schema files from `.cx-schema/` only when debugging validation errors:
- `schemas.json` — main schema definitions
- `components/<type>.json` — component schemas (layout, form, dataGrid, field, button, tabs, card, calendar, collection, appComponent, slot, module)
- `fields/<type>.json` — field schemas (text, select, select-async)
- `actions/<type>.json` — action schemas (navigate, mutation, dialog, all)

---

# Module YAML Reference

## Top-Level Structure

```yaml
module:
  name: "<ModuleName>"                    # PascalCase identifier
  appModuleId: "<uuid>"                   # Generate a new UUID v4
  displayName:
    en-US: "Human Readable Name"
  description:
    en-US: "Module description"
  application: "CXTMS"             # Required
  filePath: "modules/<name>-module.yaml"  # File path in repo

entities:
  - name: <EntityName>
    entityKind: Order | Contact | OrderEntity | AccountingTransaction | Job | Commodity | Case | Calendar | CalendarEvent | CalendarAvailabilityBlock | AuditChangeEntry | Other
    extension: false                       # true if extending existing entity
    displayName: { en-US: "..." }
    fields:
      - name: fieldName
        fieldType: text | number | date | boolean | ...
        displayName: { en-US: "..." }
        isCustomField: false
        priority: 0              # Optional override precedence; highest active duplicate field wins
        props:
          allowOrderBy: true
          allowFilter: true       # Boolean or template expression, e.g. "{{ canFilterField }}"
          filter:                          # Optional filter selector
            component: "Contacts/Select"
            props:
              filter: "contactType: Customer"
              options: { baseName: "contactId" }

    quickSearch:                           # Optional: show this entity in the global quick search (Ctrl+K)
      enabled: true
      filter: "orderType: AirShipmentOrder" # Lucene, same syntax as grid filters
      permission: AirShipments/Read          # Not enforced by the backend yet
      matchFields: [orderNumber, trackingNumber]   # Allowed per entityKind: .cx-schema/quick-search-kinds.json
      select: [orderNumber, trackingNumber, billToContact.name, orderStatus.orderStatusName, customValues.hawb]
      groupLabel: { en-US: "Air Shipments" } # Defaults to displayName
      icon: tabler-plane
      order: 20
      display:
        title: "{{ orderNumber }}"           # Templates may use only select paths and the key (orderId)
        subtitle: "{{ billToContact.name }} · {{ trackingNumber }}"
        badge: "{{ orderStatus.orderStatusName }}"
      open:
        navigate: "consolidatedShipments/AirShipmentOrder/{{ orderId }}"   # or dialog: Module/Component (opened in a dialog with the record key)

permissions:
  - name: "ModuleName/Read"                   # UI name, PascalCase with slashes. Server-side names: see "API permissions"
    displayName: { en-US: "..." }
    roles: ["Administrator", "Manager"]

configurations:                              # Optional: org-level config definitions
  - configName: "apps.myFeature"             # Unique config key
    displayName: { en-US: "My Feature Settings" }
    description: { en-US: "Configure my feature" }
    component: "ModuleName/ConfigComponent"  # Component that renders the config UI
    defaultValue:                            # Optional default values
      enabled: true
      limit: 100

routes:
  - name: "routeName"
    path: "/module-path"                   # Supports :params
    component: ComponentName               # References component name
    platforms: [web, mobile]               # Optional, defaults to both
    props:
      title: { en-US: "..." }
      icon: "icon-name"
      permission: "permission-name"

components:
  - name: "ModuleName/ComponentName"       # Pattern: Module/Component
    displayName: { en-US: "..." }
    permissions: "permission-name"         # String or array
    assistantContext:                      # Optional: what the AI Assistant knows here (see "AI Assistant context")
      kind: record                         # page | record | dialog
      name: "Order {{ orderForm.orderNumber }}"
      data: { orderId: "{{ orderId }}" }
      questions: ["Where is {{ orderForm.orderNumber }} now?"]
    layout:
      component: layout                    # Root must be a component
      # ... component tree
```

**Quick search (`quickSearch`).** Supported `entityKind` values: `Order`, `Contact`, `AccountingTransaction`, `Job`, `Commodity`. `matchFields` must come from that kind's list in `.cx-schema/quick-search-kinds.json` (copied into your project at install; also available at `node_modules/@cxtms/cx-schema/schemas/quick-search-kinds.json`) — identifier columns only; `customValues` cannot be matched. `select` from the same file, plus any `customValues.<key>`. `display.title`, `icon` and exactly one of `open.navigate` / `open.dialog` are required. `npx cxtms` checks all of this; the backend additionally rejects an invalid `filter` when the module is saved. To change how a core entity opens (or hide it with `enabled: false`), redeclare the entity in your app module with its own full `quickSearch` block — the most recently saved block wins.

## Action Types

Use `assistantContext` to add structured AI context from an event. It requires `name`; supports `kind` (`page`, `record`, or `dialog`), `icon`, template-resolved `data`, up to five `questions`, an optional agent model ID, and `open: true`. It adds immediately to an empty chat and proposes the context once messages exist.

```yaml
- assistantContext:
    kind: record
    name: "Order {{ orderNumber }}"
    data: { entityType: Order, entityId: "{{ orderId }}" }
    questions: ["Summarize this order"]
    open: true
```

Actions are used in event handlers (onClick, onSubmit, etc.) as arrays:

```yaml
onClick:
  - navigate: "~/path/{{ id }}"                           # Navigate to route
  - navigate: { path: "~/path/{{ id }}", clearHistory: true }  # Replace history instead of pushing: Back skips the current page (e.g. create form → saved record). Mobile also takes a base path: clearHistory: "~/path"
  - navigateBack: { fallback: "/home" }                    # Go back in history
  - navigateBackOrClose: { fallback: "/home" }             # Go back or close dialog
  - refresh: "componentName"                               # Refresh a component
  - reload: "formName"                                    # Refetch and replace a form's initial values
  - notification: { message: { en-US: "Saved!" }, type: success }  # success|error|warning|info
  - confirm: { title: { en-US: "Delete?" }, message: { en-US: "Are you sure?" } }
  - mutation:
      command: "mutation M($input: MInput!) { m(input: $input) { result } }"
      variables: { input: "{{ form }}" }
      onSuccess: [...]
      onError: [...]
  - query:
      command: "query Q($id: ID!) { entity(id: $id) { id name } }"
      variables: { id: "{{ entityId }}" }
      onSuccess: [...]
      onError: [...]
  - setFields: { "fieldName": "{{ value }}" }              # Set form field values
  - setStore: { "key": "{{ value }}" }                     # Set store values
  - setSessionStorage: { key: "isDevMode", value: "true" } # Set tab-scoped sessionStorage
  - validateForm: {}                                        # Trigger form validation
  - dialog:
      name: "dialogName"
      props: { title: { en-US: "Title" } }
      component: { component: "Module/Component" }
      onLoad: [...]                                        # Run once when the dialog opens, in the dialog's context
      onClose: [...]
  - workflow:
      workflowId: "<uuid>"
      inputs: { key: "value" }
      waitForCompletion: true                              # Optional: poll an async workflow until it finishes
      pollInterval: 5000                                   # waitForCompletion only, ms (default 5000)
      timeout: 300000                                      # waitForCompletion only, ms (default 5 min) → onError
      onStart: [...]                                       # waitForCompletion only: after the execution starts
      onSuccess: [...]
      onError: [...]
  - fileDownload: { url: "...", fileName: "..." }
  - printLabel: { link: "{{ labelUrl }}", type: "pdf" }  # web: print template-resolved content with print-js
  - forEach:
      items: "{{ selectedItems }}"
      item: "currentItem"
      actions: [...]
  - if: "{{ condition }}"
    then: [...]
    else: [...]
  - consoleLog: { message: "debug info" }
  - openBarcodeScanner: { onScan: [...] }
  - resetDirtyState: {}
  - sound: success                    # audible cue: success|error|warning|scan (or { type, volume: 0-1 })
  - vibrate: success                  # haptic: success|error|warning|light|medium|heavy
  - vibrate: { pattern: [100, 50, 100] }   # custom ms pattern (web Vibration API convention) or { duration: 200 }
  - assistantContext:                 # set (new chat) or propose (active chat) an AI Assistant context tag
      name: "Order {{ orderNumber }}"
      data: { orderId: "{{ orderId }}" }
      agent: tracking-agent           # optional: target that agent's thread
      open: true                      # optional: open the panel on that agent
  - ensureClockedIn: leg.arrive       # mobile time clock: clock in if off / end break / record activity; never stops the chain
  - ensureClockedIn: { trigger: "{{ stopType }}.arrive" }   # object form; trigger is a template, default "action"
  - timePunch: { type: BreakStart, note: "{{ breakNote }}" } # mobile manual punch: ClockIn|ClockOut|BreakStart|BreakEnd; stops the chain on an invalid transition
```

### Progress dialog for an async workflow

A dialog can start a workflow as it opens and wait for it. `waitForCompletion` starts the
workflow, takes the `executionId` the backend returns and polls the execution until it finishes:
`onSuccess` then runs with the workflow outputs, `onError` on failure or after `timeout` (the
error is in `{{ error }}`). A failed status request (network blip, 502) does not fail the wait,
polling continues until `timeout`. For a workflow with `executionMode: Sync` the call itself
waits, so `onSuccess` follows `onStart` at once. Closing the dialog stops polling, and no further
actions run.

The workflow must have `enableAudit: true`: the backend records the outcome of an async
execution only through its audit, so without it the wait always ends in a timeout (also where
audit logging is disabled, e.g. a local stack with `DISABLE_AUDIT_LOGGING=true`).

`onStart`, `onSuccess` and `onError` see the store as it is when they run, so after the wait
`{{ status }}` in `onSuccess` is what `onStart` (or the user) wrote meanwhile.

`setStore` in `onLoad` re-renders the dialog content, so a text bound to the store key shows
progress. Close the dialog from its own actions with `navigateBackOrClose: {}`.

```yaml
- dialog:
    component: "Reports/GenerateReportProgress"   # renders e.g. a text with value "{{ status }}"
    props: { title: "Generating report", name: "{{ name }}", email: "{{ email }}" }
    onLoad:
      - workflow:
          workflowId: "f07103ce-d0b4-40fe-8a59-33eb851c8691"
          inputs: { name: "{{ name }}", email: "{{ email }}" }
          waitForCompletion: true
          onStart:
            - setStore: { status: "Working on it" }
          onSuccess:
            - setStore: { status: "Completed" }
            - navigateBackOrClose: {}
          onError:
            - notification: { message: "Workflow failed", type: error }
```

## Common Patterns

### Localized strings
```yaml
displayName:
  en-US: "English text"
  es-ES: "Spanish text"
```

### Template expressions
```yaml
value: "{{ fieldName }}"                    # Simple variable
value: "{{ format date L }}"               # Format helper
value: "{{ number quantity }}"             # Type cast
value: "{{ sessionStorage isDevMode }}"    # Current-tab sessionStorage
isHidden: "{{ !canEdit }}"                 # Negation — no eval needed
value: "{{ eval items.map(x => x.id) }}"   # JavaScript eval — last resort
```

**Prefer built-in template functions over `eval`.** The engine ships named functions for
the common cases — use them first. Reach for `eval` only when nothing below fits
(array `.map()`/`.filter()`, arithmetic, template literals, object building, ternaries).

| Function | Example | Notes |
|----------|---------|-------|
| `number` / `number!` | `{{ number quantity }}` | Cast to number; `number!` returns `0` for null |
| `string` / `boolean` | `{{ boolean isActive }}` | Cast; `boolean` treats string `'true'` as true |
| `nullIfEmpty` | `{{ nullIfEmpty notes }}` | `''`, `0`, undefined → null |
| `luceneString` | `{{ luceneString search }}` | Escape for Lucene filter strings |
| `isEqual` | `{{ isEqual status 'Pending' }}` | Deep equality; numeric strings coerced |
| `isTrue` | `{{ isTrue customValues.flag }}` | `true`, `'true'`, or truthy |
| `isNullOrEmpty` | `{{ isNullOrEmpty orderNumber }}` | null, undefined, `''`, or empty array |
| `any` | `{{ any selectedItems }}` | Array/string has at least one element |
| `moreThan` / `lessThan` | `{{ moreThan totalAmount 100 }}` | Numbers by value; arrays/strings by length |
| `startsWith` / `endsWith` | `{{ startsWith trackingNumber 'TRK' }}` | String prefix/suffix check |
| `includes` / `contains` | `{{ includes description 'rush' }}` | Substring check (aliases) |
| `trim` | `{{ trim name }}` | Trim whitespace |
| `round` | `{{ round totalAmount 2 }}` | `toFixed(n)` returned as number |
| `encodeURIComponent` | `{{ encodeURIComponent returnUrl }}` | URL-encode |
| `format` | `{{ format createdDate L }}` | moment format (`L`, `MM/DD/YYYY`, `fromNow`, …) |
| `formatTz` | `{{ formatTz pickupDate 'MM/DD h:mm A' 'America/New_York' }}` | Format UTC value in a timezone |
| `dateDiff` | `{{ dateDiff dueDate startDate }}` | Whole days, first minus second |
| `daysBetween` | `{{ daysBetween pickupDate deliveryDate }}` | Absolute day difference |
| `daysUntil` / `daysAgo` | `{{ daysUntil dueDate }}` | Days between now and the date |
| `minutesAgo` | `{{ minutesAgo arrivedAt }}` | Whole minutes from the date to now; null for missing/invalid dates |
| `elapsed` | `{{ elapsed arrivedAt departedAt }}` | Elapsed hours/minutes (`1h 05m`); optional end path, otherwise now |
| `isDateBefore` / `isDateAfter` | `{{ isDateBefore pickupDate deliveryDate }}` | Date comparison |
| `hasPermission` | `{{ hasPermission Orders/Update }}` | Current user permission check |
| `fromConfig` | `{{ fromConfig apps.myFeature key }}` | Organization config lookup |
| `localStorage` / `sessionStorage` | `{{ localStorage recentSearch }}` | Browser storage read |
| `parse` | `{{ parse configs.labelTemplate }}` | Re-parse a template stored in a variable |

Combinators — also no `eval` needed:
- `!` / `!!` prefix negates / booleanizes any path or function: `{{ !isEqual status 'Pending' }}`, `{{ !!order.notes }}`
- `||` / `&&` combine paths and comparisons: `{{ orderId || quoteId }}`, `{{ !pickupForm.contactAddressId || !pickupForm.pickupDate }}`
- `?.` optional chaining inside paths: `{{ order?.customer?.name }}`
- Quoted arguments are string literals; parenthesized arguments evaluate as nested expressions

```yaml
# ❌ eval where a built-in exists
disabled: "{{ eval status !== 'Pending' }}"
isHidden: "{{ eval selectedItems.length === 0 }}"
# ✅ built-in equivalents
disabled: "{{ !isEqual status 'Pending' }}"
isHidden: "{{ !any selectedItems }}"
```

**When `eval` is genuinely needed, keep it human-readable.** Inline form is only for
trivial expressions. Anything longer (ternaries, method chains, or ~60+ characters)
MUST be written as a multiline YAML block scalar:

```yaml
# Multiline eval — block scalar, one clause per line
color: >-
  {{ eval
    item.status === 'delayed' ? '#e53e3e'
    : item.priority === 'high' ? '#ffa726'
    : '#4ecdc4'
  }}
label: >-
  {{ eval
    attachments.items
      .map(x => x.fileName)
      .join(', ')
  }}
```

Multiline eval rules:
- **Always use `>-` (folded, strip)** — never `>`, `|`, or `|+`. Those keep a trailing
  newline, so the value no longer ends with `}}` and the engine silently falls back to
  string interpolation instead of evaluating the expression.
- The block must contain exactly one `{{ eval ... }}` and nothing else — surrounding text
  or a second `{{ }}` also switches the engine to string interpolation.
- Block scalars need no YAML quoting or escaping — use natural JavaScript quotes
  (`'` or `"`) inside the expression.
- Put `{{ eval` on the first line, one clause per indented line, and `}}` on its own
  closing line.

### Permissions
```yaml
permission: "ModuleName/Read"                # Single string (PascalCase/Action)
permissions:                                # Array
  - "ModuleName/Read"
  - "ModuleName/Update"
```

These are UI names: they show or hide components and routes. They do not satisfy the server's check on API calls. See "API permissions".

### API permissions

The server checks a separate set of names, `API/...`, on GraphQL, REST, MCP and agent-tool calls. A UI name never satisfies this check: a role holding `System/Contact/Store/Create` sees the Create button, and the mutation behind it still fails with `AUTH_NOT_AUTHORIZED` ("Missing permission API/Contact/Store/Create.", REST 403) until the role holds the API name. The check runs where the environment sets `ApiPermissions:Enabled=true`; `ApiPermissions:Mode=Audit` logs refusals instead of refusing.

**Name format:** `API/<Entity>[/<Subtype>]/<Action>`, compared case-insensitively.

- **Entity** is the singular entity name, without the operation's verb: `createContact` and `importContacts` both use `Contact`.
- **Subtype** is the record's type, on writes to `Contact` (`ContactType`: `Store`, `PoolPoint`), `Order` (`OrderType`: `DeliveryOrder`), `Attachment` (`AttachmentType`: `Picture`), `Charge` (`ChargeType`), `AccountingTransaction` (`AccountingTransactionType`), `Rate` (`RateType`), `DispatchRoute` and `DispatchRouteTemplate` (`RouteType`). `Calendar` uses its free-text `CalendarType` only once a module declares a calendar subtype for that action.
- **Action** is `Create`, `Update`, `Delete`, `Read`, `List`, `Get` or `Execute`.

| Call | Name it needs |
|------|---------------|
| Create with a type | `API/Contact/Store/Create`. `API/Contact/Create` does not satisfy it |
| Update or delete by id | The stored type: `deleteContact` on a Pool Point needs `API/Contact/PoolPoint/Delete` |
| Soft delete or restore (an update that sets `isDeleted`) | `Delete` |
| Change type A to B | `Update` + `Delete` on A, `Create` + `Update` on B |
| Import, or a create with no type | Every subtype the organization declares for that action: `importContacts` needs `Create` on each type declared for `Create`, and `Update` on each type declared for `Update` (`API/Contact/Create` and `/Update` if it declares none) |
| Child record (`deleteContactAddress`, commodity tags, order documents) | `Update` on the parent, with the parent's subtype: an address on a Store needs `API/Contact/Store/Update` |
| Entity with no subtype | `API/Commodity/Update` |
| Any field returning `Order`, `Commodity`, `InventoryItem` or `Attachment`, root or nested | `API/<Entity>/Read`, no subtype. Mutation payloads are not checked |
| Root query of most other entities | `API/<Entity>/List` for many records, `API/<Entity>/Get` for one (`API/Contact/List`, `API/OrderStatus/Get`). Nested fields are not checked |
| User runs a workflow | The workflow's `permission`; with none, `API/Workflow/Execute` |

**A declaration grants; it does not switch anything on.** Every name a call needs is enforced whether or not a module declares it, and a name no role holds refuses everyone except system administrators (members of the System Administration organization, not an organization's `Administrator` role).

- `roles` is the full list of who gets the name, and each name is granted on its own: `API/Contact/Store/Create` gives no `Update` or `Delete`.
- Wildcards exist only under `API/` and only grant: `API/Contact/Store/*`, `API/Contact/*`, `API/*`. `API/Contact/*` stops at that entity: it does not cover `API/ContactAddress/List`. `API/*` grants no UI name. `System/Contact/*` grants no API name and no other UI name, and enforces nothing.
- A misspelled name grants nothing and nothing reports the mistake: `npx cxtms` does not check names. The symptom is the role being refused; a refused write names the missing permission in its error.
- Declaring a subtype raises the bar for calls of unknown type: once `API/Contact/Customer/Create` is declared, `importContacts` needs it too. Wildcards do not count as declaring a subtype.
- An organization's `Administrator` role passes through the `API/*` that cx-app-core declares for it; there is no code bypass. Keep `Administrator` in `roles` like any other role.

**When a module adds a screen or action:** a role needs both the UI name that shows it and the API names its calls need. For each query, mutation and workflow it calls, add one `permissions:` entry per API name from the table, with the same roles as the UI name. Use exact names for anything below full access: `API/Commodity/*` would also hand `Delete` to a role that only scans.

```yaml
permissions:
  - name: System/Contact/Store/Create         # UI name: shows the button
    displayName: { en-US: "Create Stores" }
    roles: ["Administrator", "Store Manager"]
  - name: API/Contact/Store/Create            # API name: lets the call through
    displayName: { en-US: "API: Create Stores" }
    description: { en-US: "Create stores through the API" }
    roles: ["Administrator", "Store Manager"]
```

To restrict a call, list only the roles that may make it and check that no other role holds a covering wildcard.

**Not checked:** system administrators, requests with no user (background jobs), and everything a workflow does once started (see `cxtms-workflow-builder`). Not every operation is gated yet; https://cxtms.com/docs/development/app-modules/api-permissions lists the current coverage.

### Async Select Component Pattern

Reusable select components (e.g., `Countries/Select`, `Ports/Select`) follow this structure:

```yaml
- name: Entity/Select
  displayName: { en-US: "Select Entity" }
  platforms: [web, mobile]
  layout:
    component: field
    name: entityId                           # Value binding field name
    props:
      type: select-async
      label: { en-US: "Entity" }
      options:
        valueFieldName: "entityId"           # Which result field holds the value
        itemLabelTemplate: "{{name}}"        # Handlebars template for labels
        itemValueTemplate: "{{entityId}}"    # Handlebars template for values
        navigateActionPermission: "Entity/Update"
        searchQuery:                         # References list query below
          name: getEntities
          path: entities.items
          params:
            search: "{{ string search }}"
            take: "{{ number pageSize }}"
            skip: "{{ number skip }}"
            filter: "{{ string filter }}"
        valueQuery:                          # References single-item query below
          name: getEntity
          path: entity
          params:
            entityId: "{{entityId}}"
        allowSearch: true
        allowClear: true
      dropDownToolbar:                       # Create button in dropdown
        - component: button
          name: createBtn
          props:
            label: { en-US: "Create Entity" }
            icon: plus
            onClick:
              - dialog:
                  component: Entity/CreateEntity
                  onClose:
                    - selectValue: "{{ result.entityId }}"
      queries:
        - name: getEntities                  # Paginated search query
          query:
            command: >-
              query($organizationId: Int!, $filter: String!, $search: String!, $take: Int!, $skip: Int!) {
                entities(...) { items { entityId name } totalCount }
              }
            variables: { organizationId: "{{number organizationId}}", ... }
        - name: getEntity                    # Single-value lookup query
          query:
            command: >-
              query($organizationId: Int!, $entityId: Int!) {
                entity(...) { entityId name }
              }
            variables: { entityId: "{{number entityId}}" }
      onEditClick:                           # Edit action on selected item (also supported on text fields)
        - dialog:
            component: { layout: { component: layout, children: [{ component: Entity/UpdateEntity }] } }
```

---

## Server Module Commands

Deploy, undeploy, and release commands are listed in the CLI section at the top of this file. For authentication setup (login, PAT tokens, org management): see [cxtms-developer/ref-cli-auth.md](skills/cxtms-developer/ref-cli-auth.md)

### Releasing App to GitHub

Use `app release` to release modified modules and workflows from the CX server to a GitHub repository. This creates a branch and pull request — it does NOT push directly to the target branch.

```bash
# Release all unreleased changes to GitHub (creates a PR) — message is required
npx cxtms app release -m "Add warehouse locations module"

# Release specific modules and/or workflows by YAML file
npx cxtms app release -m "Fix country module" modules/my-module.yaml
npx cxtms app release -m "Update billing" modules/a.yaml workflows/b.yaml

# Force release all modules and workflows (not just unreleased ones)
npx cxtms app release -m "Full re-release" --force

# Release with explicit org
npx cxtms app release -m "Add warehouse locations module" --org 42
```

**What `app release` does:**
1. Reads `app.yaml` for the `id` (appManifestId), repository, and branch
2. Increments the app version (patch bump)
3. Creates a `publish/{app-name}-v{version}-{timestamp}` branch on GitHub
4. Commits `app.yaml` + selected module/workflow YAML files to the branch
5. Creates a pull request from the publish branch to the target branch
6. Marks published modules and workflows as `hasUnpublishedChanges: false`

**This is a release-to-git operation** — it commits the current server-side YAML directly to GitHub via the API. No local git repo is involved. The modules and workflows being released are taken from the CX server database, not from local files. The YAML file arguments only identify *which* items to include by their IDs.

**Important:** Modules and workflows must be deployed to the TMS server before they can be released. Use `cxtms appmodule deploy` or `cxtms workflow deploy` first, then `cxtms app release` to commit them to GitHub.

**Do NOT run `app release` automatically.** Only release when the user explicitly requests it. Releasing creates a branch and PR on GitHub, so it should be done once when all changes are ready — not after every deploy.

**Prerequisites:**
- `app.yaml` must exist with a valid `id` field
- The app manifest must be installed on the server (`app install` first)
- The server must have a GitHub token configured for the organization
- The repository and branch must be set on the app manifest

**Related commands:**
- `npx cxtms app install` — install/refresh app from GitHub into the server
- `npx cxtms app install --force` — force reinstall even if same version
- `npx cxtms app install --branch develop` — install from a specific branch
- `npx cxtms app install --skip-changed` — skip modules with local changes
- `npx cxtms app list` — list installed app manifests on the server

---

# Generation Rules

1. **Always scaffold via `cxtms create module` first** — never write YAML from scratch, never copy templates manually
2. **Use localized strings** `{ en-US: "..." }` for all user-visible text
3. **Follow naming conventions**:
   - Module names: PascalCase (e.g., `WarehouseLocations`)
   - Component names: Module/Component pattern (e.g., `WarehouseLocations/List`)
   - Route paths: kebab-case (e.g., `/warehouse-locations`)
   - Permission names: PascalCase with slashes. UI names are free-form (e.g., `WarehouseLocations/Read`, `System/Contacts/Update`); API names use the singular entity, `API/<Entity>[/<Subtype>]/<Action>` (e.g., `API/Contact/Store/Update`). See "API permissions"
4. **Template expressions** use `{{ expression }}` syntax (double curly braces); prefer built-in functions (`isEqual`, `any`, `isNullOrEmpty`, `format`, …) over `eval`, and write non-trivial `eval` expressions as multiline block scalars (`>-`) — see Template expressions
5. **Include filePath** property pointing to the YAML file location
6. **Set proper entityKind** when defining entities (Order, Contact, OrderEntity, AccountingTransaction, Job, Commodity, Case, Calendar, CalendarEvent, CalendarAvailabilityBlock, AuditChangeEntry, Other); it is required for `quickSearch`
7. **DataGrid options** requires ALL properties: query, rootEntityName, entityKeys, navigationType, enableDynamicGrid, enableViews, enableSearch, enablePagination, enableColumns, enableFilter, defaultView, onRowClick
8. **Form component** requires `validationSchema` in props
9. **Adaptive (mobile/tablet/desktop) design by default** — every form and layout must work on phones (`xs`), tablets (`sm`/`md`), and desktops (`lg+`):
   - Wrap form fields in a `layout` child with `itemDefaults.size: { xs: 12, md: 6 }` (1 col on phone, 2 col on tablet+)
   - Long fields (`textarea`, `quill`, `attachment`, multi-line `notes`) → `size: { xs: 12 }` (always full width)
   - Cap visible columns: max 2 on `sm`, 3 on `md`, 4 on `lg`
   - Group large forms into `card` sections that reflow with `size: { xs: 12, lg: 6 }`
   - **Use modern MUI Grid v2 spacing**: `columnSpacing` + `rowSpacing` (both accept responsive maps `{ xs, sm, md, lg, xl }`) per https://mui.com/material-ui/react-grid/#row-and-column-spacing. Use `spacing` only when both axes should match.
   - For details, see `skills/cxtms-module-builder/ref-components-layout.md` ("Adaptive / Responsive Design") and `skills/cxtms-module-builder/ref-components-forms.md` ("Mobile-Friendly Form Layout")
10. **Do NOT use these legacy / forbidden layout patterns:**
    - **No `cols: N`** on `layout` or `form` — non-responsive, ignored on mobile. Use `itemDefaults: { size: { xs: 12, md: <12/N> } }` instead.
    - **No `row` component** in new code — use `layout` with responsive `columns` and `itemDefaults.size`. Existing `row` usages can stay.
    - **No CSS class names (`className`) for layout** — neither on `layout`, `row`, nor `col`. Layouts must control sizing and spacing through `size`, `columns`, `spacing`/`rowSpacing`/`columnSpacing`, and `sx` / `containerSx` / `itemDefaults.sx`. Bootstrap-style classes (`col-md-6`, `row`, `container-fluid`) do not affect MUI Grid and have no effect.
    - **No bare `spacing: <number>` for adaptive layouts** — use a breakpoint map (`spacing: { xs: 1, md: 3 }`) or split into `columnSpacing`/`rowSpacing`.
11. **Do not change `appModuleId` or `filePath`** — set correctly by CLI scaffold
12. **Always validate** the final YAML: `npx cxtms <file.yaml>`
13. **Component key placement** — `cxtms` does not currently check component keys, and the renderer silently ignores keys it does not read:
    - A component's top level holds only `component`, `name`, `props` and `children`. Everything that configures the component goes under `props` (`inputs` on `layout`, `tabs`, `form`, `dataGrid` is legacy — do not add it to new components).
    - `props.options` is only for settings passed straight through to the underlying UI element (`variant`, `size`, `sx`). Never put an area the renderer lays out (header, toolbar, menu) in `options`.
    - Header and toolbar areas are lists of components under `props`, e.g. `tabs.props.header` with `icon`, `title`, `subTitle`, `buttons`. `card.props.options.header` (plain `title`/`subheader`/`icon`) is a legacy exception — keep it for cards, do not copy its shape.

    ```yaml
    # ❌ header beside props — validates, but renders no header
    component: tabs
    name: orderTabs
    header: { title: [...] }
    props: {}
    # ✅ header under props
    component: tabs
    name: orderTabs
    props:
      header:
        title:
          - component: text
            name: orderTitle
            props: { value: "{{ order.orderNumber }}", type: h5 }
    ```
14. **Declare the API names a screen calls** — a UI `permission` alone does not make the call succeed. See "API permissions"


## Reactive page titles

Route `props.title` and root component `displayName` may be template expressions. App screens parse them against the app module store and update the page header/browser title when store values change. Unauthorized-route labels intentionally use route name/path instead of parsing store-backed title templates.

## Screen route variables

Matched route parameters are raw strings and are available on the component's first render, including when a cached component definition mounts. Query-string values that look numeric are converted to numbers. When names collide, the matched route parameter wins over the query string. Screen variables also include `organizationId`, `locale`, and `currentUser`.

## Time clock (mobile)

The mobile app keeps the employee's clock state and exposes it as the global template variable `clockState`, available in every template:

| Field | Description |
|-------|-------------|
| `state` | `Off` \| `Working` \| `OnBreak`; `Off` when nothing is known |
| `stateSince` | When the current state started (ISO 8601) |
| `clockedInAt` | When the current shift was clocked in (ISO 8601); null while `Off` |
| `tracking` | `true` while location updates run (Working, `apps.telemetry` enabled, permission granted) |
| `locationAccess` | `always` | `whileInUse` | `none` while Working with `apps.telemetry` enabled, null otherwise. `whileInUse` records only while the app runs |
| `pending` | `true` while the employee's own punches are still queued on the device |
| `shiftDuration` | Time since clock-in, breaks included (e.g. `"4 h 12 min"`); null while `Off`, refreshed every minute |
| `stateDuration` | Time in the current state; null while `Off`, refreshed every minute |

Two actions change it. Both work offline (punches are queued):

- **`ensureClockedIn`** — put in front of data-changing actions (arrive, complete, scan). Clocks the employee in when `Off` (with a toast; location tracking starts where `apps.telemetry` enables it), ends the break when `OnBreak`, otherwise only records activity. Never stops the chain. Value: the trigger string (`ensureClockedIn: leg.arrive`) or `{ trigger }`; templates allowed; default trigger `action`.
- **`timePunch`** — manual punch: `{ type: ClockIn | ClockOut | BreakStart | BreakEnd, note? }` (both templates allowed). Valid transitions: `Off` → `ClockIn`; `Working` → `BreakStart` / `ClockOut`; `OnBreak` → `BreakEnd` / `ClockOut`. Any other punch shows a toast and stops the chain, as does a punch that could not be saved.
- **`requestLocationAccess: {}`** — while `Working`, asks for location access again (the in-app explanation, then the OS prompt, or the app settings when the OS no longer asks) and restarts tracking. Does nothing otherwise; never stops the chain. Use it for a "tap to fix" banner shown while `locationAccess` is not `always`.

```yaml
- component: text
  props:
    value: "Working since {{ format clockState.clockedInAt HH:mm }}"
    isHidden: "{{ eval clockState.state !== 'Working' }}"
- component: button
  props:
    label: Break
    isHidden: "{{ eval clockState.state !== 'Working' }}"
    onClick:
      - timePunch: { type: BreakStart }
- component: button
  props:
    label: "Location is limited — tap to fix"
    isHidden: "{{ eval !clockState.locationAccess || clockState.locationAccess === 'always' }}"
    onClick:
      - requestLocationAccess: {}
- component: button
  props:
    label: Arrive
    onClick:
      - ensureClockedIn: leg.arrive
      - workflow: { workflowId: "<uuid>", inputs: { legId: "{{ legId }}" } }
```

Full example: `examples/time-clock-module.yaml`.

## AI Assistant context

An app component can tell the AI Assistant what the user is looking at. The chat shows it as a context tag, sends the tag's `name` and `data` with every message in the thread, and suggests its `questions`.

```yaml
components:
  - name: AirShipments/UpdateAirShipment
    assistantContext:
      kind: record                  # page | record | dialog. Default: dialog when rendered in a dialog, else page
      icon: tabler-plane            # optional; defaults by kind
      name: "Air Shipment {{ orderForm.orderNumber }}"    # required; string or { en-US: ... }
      data:                         # optional; any object
        orderId: "{{ orderId }}"
        orderNumber: "{{ orderForm.orderNumber }}"
        status: "{{ orderForm.orderStatus.orderStatusName }}"
      questions:                    # optional; at most 5; string or { en-US: ... }
        - "Where is {{ orderForm.orderNumber }} now?"
        - "Summarize charges on {{ orderForm.orderNumber }}"
    layout: ...
```

- **Where:** only on an app component (a sibling of `layout`). Only the component a route renders and the one a dialog renders register a tag; nested or embedded app components do not. On an inner component (or in a form's `props`) it is ignored, and `npx cxtms` warns `misplaced_assistant_context`.
- **Template scope:** route params, query values, `currentUser`, configs, and each form's values under the form's name — write `{{ orderForm.orderNumber }}`, not `{{ orderNumber }}`, for loaded entity data.
- **Readiness:** a context is ready only when every `{{ }}` expression in `name` resolves to a non-empty value and the result is not blank. Until then (data still loading, or a field missing on this record) there is no tag — `"{{ a }} · {{ b }}"` with either value missing registers nothing. Build `name` only from fields that are always present on a loaded record (e.g. `orderNumber`, not `billToContact.name`); put optional fields in `data`.
- **Deployment:** the backend must be deployed with its `assistantContext` passthrough on `ModuleComponentDefinition`; against an older backend the key is dropped when the module is deployed, and no tag appears.
- **Cleaning and limits:** empty, `null` and `undefined` leaves in `data` are dropped. `name` is clipped to 200 characters. `data` over 4 KB as JSON is not sent (the tag still is). A thread holds at most 8 tags. At 8 tags the live page suggestion is hidden.
- **No declaration:** a route screen without `assistantContext` gets an automatic page tag from its title; a dialog gets one from its title.

### The `assistantContext` action

The same fields as an action, plus `agent` and `open`, templated against the action's scope (store values and event data such as a grid row):

```yaml
onClick:
  - assistantContext:
      kind: record                  # default: record
      name: "Order {{ orderNumber }}"
      data: { orderId: "{{ orderId }}", orderNumber: "{{ orderNumber }}" }
      questions: ["Where is {{ orderNumber }} now?"]
      agent: tracking-agent         # optional: the agent's model id (its workflow name)
      open: true                    # optional: open the panel on that agent and focus the composer
```

- **New chat** (the target agent's thread has no messages): the tag is added next to the existing tags; a tag with the same key is replaced.
- **Active chat:** the tag is proposed as the dashed suggestion; the user adds or dismisses it. A later action replaces the proposal; navigating away clears it.
- **`agent`:** targets that agent's thread instead of the active one; an unknown or unavailable agent falls back to the active agent.
- **Readiness, cleaning and limits** apply to the action too: if any `{{ }}` in the action's `name` doesn't resolve to a non-empty value, the action does nothing. Blank questions are dropped after templating.
- **At 8 tags:** in a new chat the action is ignored; in an active chat its proposal still shows, with its add disabled.
- An action tag is a snapshot: it is not refreshed when a message is sent.
