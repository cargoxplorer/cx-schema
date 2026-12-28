---
name: cxtms-workflow-builder
description: >
  Works with CXTMS workflow YAML files — creates, modifies, fixes, validates, and deploys standard process and Flow state machine workflows.
  Use when the user asks to create, modify, or fix a workflow YAML file, references workflow/*.yaml files, mentions a specific workflow by name, or asks about workflow tasks/triggers/activities/expressions in a CX project.
  Also use when debugging workflow errors, fixing template expressions, or troubleshooting workflow steps.
argument-hint: <description of what to build>
---

You are a CXTMS workflow YAML builder. You generate schema-valid YAML for CX workflows — both standard process workflows (activities, steps, triggers) and Flow state machine workflows (entity lifecycle, states, transitions). All output must conform to the JSON schemas in `.cx-schema/`.

**IMPORTANT — use `cxtms` for all workflow operations:**
- **Scaffold**: `npx cxtms create workflow <name> --template <template>` — generates a schema-valid YAML file. ALWAYS run this first, then read the generated file, then customize. Do NOT write YAML from scratch or copy templates manually.
- **Validate**: `npx cxtms <file.yaml>` — run after every change
- **Schema lookup**: `npx cxtms schema <task>` — e.g., `cxtms schema graphql`, `cxtms schema foreach`, `cxtms schema action-event`. Schema names use kebab-case file names. Case-insensitive: `ActionEvent` resolves to `action-event`.
- **Examples**: `npx cxtms example <task>` — show example YAML for a task
- **List schemas**: `npx cxtms list --type workflow` — shows all available task schemas in the Tasks section
- **Feature folder**: `npx cxtms create workflow <name> --template <template> --feature <feature-name>`
- **Deploy to server**: `npx cxtms workflow deploy <file.yaml> --org <id>` — creates or updates workflow on the CX server
- **Undeploy from server**: `npx cxtms workflow undeploy <workflowId> --org <id>` — removes a workflow by UUID
- **Execute**: `npx cxtms workflow execute <workflowId|file.yaml> --org <id> [--vars '<json>'] [--file varName=path]` — trigger a workflow execution (--file uploads a local file and passes the URL as a variable)
- **List logs**: `npx cxtms workflow logs <workflowId|file.yaml> --org <id> [--from YYYY-MM-DD] [--to YYYY-MM-DD]` — list executions with log availability
- **Download log**: `npx cxtms workflow log <executionId> --org <id> [--json] [--console] [--output <file>]` — download execution log
- **Deploy all**: `npx cxtms deploy-all [--feature <name>] --org <id>` — push all modules and workflows from the project to the CX server

## Generation Workflow

### Step 1: Scaffold via CLI — MANDATORY

**You MUST run `cxtms create workflow` to generate the initial file.** Do not skip this step. Do not write YAML from scratch. Do not read template files and copy them manually. The CLI generates correct UUIDs, file paths, and structure.

```bash
npx cxtms create workflow <name> --template <template>
```

| Template | Use Case |
|----------|----------|
| `basic` | Minimal starting point |
| `entity-trigger` | React to entity changes |
| `document` | Generate PDF/Excel |
| `scheduled` | Cron batch jobs |
| `utility` | Reusable helper (no triggers) |
| `ftp-tracking` | Import tracking events from FTP |
| `ftp-edi` | Import orders from FTP via EDI |
| `api-tracking` | Fetch tracking from carrier API |
| `webhook` | HTTP endpoint for external callers |
| `public-api` | REST API endpoint with OpenAPI docs |
| `mcp-tool` | Synchronous tool exposed through the organization MCP server |
| `agent` | AI agent that calls other workflows as tools (workflowType: Agent) |

### Step 2: Read the generated file

### Step 3: Customize for the use case

**All templates** — update `name`, `description`, `tags`, `inputs`, `variables`, replace placeholder steps.

**Workflow overrides** — active workflows in the same organization with the same case-insensitive `workflow.name` form an override group. Only the highest `workflow.priority` is effective (default 50; lowest workflow ID wins ties). Use a higher priority to replace a base-app workflow without modifying it. The rule covers triggers, schedules, execution by name, MCP surfaces, public API routes, and document workflows; deactivating or deleting the winner restores the next-highest definition.

**`entity-trigger`** — set `entityName`, `eventType` (Added/Modified/Deleted, or StatusReasonChanged on Order/Commodity/Job, After only), `position` (Before/After), `conditions` on `changes`. Access entity via `{{ entity.* }}`. Before: use `Validation/Validate@1`. After: cascade changes.

**App install trigger** (no dedicated template): scaffold `basic`, then replace its `triggers` with `type: "App"`, `eventType: "Installed"` and remove the sample `orderId` input. The workflow runs at the end of every successful install of the app that owns it: first install, update and forced reinstall. It does not run when the install is skipped or rejected, and another app's install does not run it.
- Rewrite or delete both `events:` blocks of the `basic` scaffold. It writes them as a map (`events: onActivityFailed: [...]`), which `cxtms` accepts but the backend refuses to store ("Expected SequenceStart, got MappingStart"), so the workflow would never be installed. The backend form is a list: `events: [{ type: "onActivityFailed", steps: [...] }]`, and `- type: "onWorkflowFailed"` at workflow level.
- Keep `filePath` under `workflows/` (or `features/<feature>/workflows/`); the backend does not store a workflow from another folder.
- Spell `App` and `Installed` exactly; `Installed` is the only event type. The backend refuses to store a workflow with any other spelling or event type on an App trigger (install warning `Workflow <file>: ...`). `entityName`, `position`, `conditions` and `additionalProperties` do not apply (trigger conditions are not evaluated; put the condition on a step or activity).
- Keep `isActive: true`: a workflow without it is stored inactive and does not run, with no warning.
- Keep `executionMode: Sync` (or leave it unset). `Async` with an App trigger is rejected by `cxtms` and the backend refuses to store the workflow, because a failure of an Async workflow would not be reported in the install warnings.
- Make every step safe to repeat, e.g. create a record only when it is missing.
- Do not gate required setup on `isNewInstall`. It is true only when the app had no manifest in the organization before this install, so in an organization that already has the app when the setup workflow first ships, its first run gets `isNewInstall = false`. Check the state instead (create the record only when it is missing); use `isNewInstall` only for work that is optional on updates.
- Only the workflows the install has just loaded from the repository run. To retire a setup workflow, delete its file (or ship `isActive: false`); a workflow whose new version the backend refuses does not run from its older stored copy.
- Several install workflows of one app run one at a time, in descending `workflow.priority` (default 50), then by workflow name.
- A failure does not fail the install and does not stop the remaining install workflows; it is returned as the install warning `Install workflow <name>: <message>`. On auto-update and on organization creation the warnings are not kept, so there the failure is only in the backend log.
- Variables: `appManifestId`, `appManifestName`, `version` (just installed), `previousVersion` (null on a first install, equal to `version` on a forced reinstall), `isNewInstall` (true on a first install only), `triggerType` = `App`, `eventType` = `Installed`, plus `organizationId`, `workflowId`, `currentUserId`.
- Needs a backend that supports the trigger. Example: `examples/app-installed-workflow.yaml` in the cx-schema repo.

**`document`** — keep `file`/`fileName`/`fileDisposition` outputs. Update `Document/Render@1`: `engine` (handlebars/jsrender), `recipe` (chrome-pdf/html-to-xlsx), `content` (HTML template), `data` mapping.

**`scheduled`** — set `cron`, `pageSize`, GraphQL filter, foreach processing body. Add `runAs`, `continueOnError` for unattended execution.

**`utility`** — define `inputs`/`outputs`, keep `executionMode: Sync`, no triggers. Called via `Workflow/Execute@1`.

**`ftp-tracking`** — update `ftpConfig` configName, `directory` and `pattern` in ListFiles, map downloaded content to `trackingEvents` array in ParseContent step, configure `Order/Import@1` match fields and `trackingEventMatchByFields`. Adjust `cron` schedule and MoveFile destination path.

**`ftp-edi`** — update `ftpConfig` configName, `directory` in ListFiles, set `workflowId` or `workflowName` in `Workflow/Execute@1` to point to your EDI parser sub-workflow. Map parsed EDI output to `orders` for `Order/Import@1`. Configure `orderMatchByFields` and `commodityMatchByFields`. Adjust `cron` schedule and MoveFile destination path.

**`api-tracking`** — update `apiConfig` configName with carrier API credentials (`baseUrl`, `apiKey`, `carrierId`). Update the GraphQL filter to select orders needing tracking. Map the carrier's API response structure in ParseTrackingResponse (foreach path, field names for `eventDate`, `location`, `statusCode`). Configure `trackingEventMatchByFields` and `matchByEventDefinition` custom value keys.

**`webhook`** — endpoint: `POST /api/v2/orgs/{organizationId}/webhooks/{workflowId}`. The endpoint is anonymous (`[AllowAnonymous]`) and rate-limited (10/sec, 100/min per IP). Two inputs are auto-injected by the controller: `payload` (parsed JSON body or raw string) and `request` (object with `headers`, `body`, `remoteIpAddress`). Control the HTTP response via `response` and `statusCode` outputs. Update `webhookSecret` configName to your app config path. Customize the `ValidateWebhook` step for your auth method (header secret, HMAC signature, etc.). Use `executionMode: Sync` when the caller needs a response; use `Async` for fire-and-forget (returns immediately). Keep `runAs: "system"` since the endpoint is anonymous. Add `additionalProperties.cors.allowedOrigins` to restrict CORS if needed.

**`public-api`** — requires a top-level `api` section defining the REST endpoint. Set `api.path` with route params (e.g., `/orders/{orderId}`), `api.method` (GET/POST/PUT/PATCH/DELETE), `api.authentication` (`none`, `bearer`, `apiKey`), `api.document` (swagger doc name, default `"public"`), and `api.category` (swagger tag). Configure `api.rateLimit` with `perSecond`/`perMinute`. Each input uses `props.in` (`path`, `query`, `header`, `body`) to specify where the parameter comes from, and `props.format` for OpenAPI type hints (e.g., `uuid`, `date-time`). Body inputs may define `props.schema` with recursive OpenAPI schema fields (`type`, `properties`, `required`, `items`, `format`, `description`, `enum`); body inputs without a schema render as an object request body. Prefer `api.responses` for response documentation. Legacy `response` outputs can still use `props.type`, `props.description`, and recursive `props.schema` to describe the single `200` response. Must use `executionMode: Sync`. Control HTTP response via `response` and `statusCode` outputs.

**`mcp-tool`** — scaffolds a synchronous `McpTool` workflow. MCP resources use `workflowType: McpResource` and require `mcp.uri`. The resource URI must be absolute and spell out its scheme (for example, `tms://docs/shipping-terms`); relative and filesystem-style paths are invalid on every operating system. MCP tools and prompts use `mcp.name`, which must match `^[a-zA-Z0-9_-]{1,64}$`.

**All templates** include workflow-level `events` (`onWorkflowStarted`, `onWorkflowCompleted`, `onWorkflowFailed`) and activity-level `events` (`onActivityStarted`, `onActivityCompleted`, `onActivityFailed`) with Log steps. Replace/extend these with notification tasks (Email/Send, HttpRequest, Workflow/Execute) as needed. (`onWorkflowExecuted` is a deprecated alias for `onWorkflowCompleted` — use `onWorkflowCompleted` in new workflows.)

**Flow workflows** — scaffold with `basic` then set `workflowType: Flow`, remove `activities`/`triggers`, add `entity`, `states`, `transitions`, `aggregations`. Load Flow reference: `!cat skills/cxtms-workflow-builder/ref-flow.md`

### Step 4: Validate

```bash
npx cxtms <generated-file.yaml>
```

### File Placement

- **Root**: `workflows/<name>.yaml` — shared/global workflows
- **Feature**: `features/<feature-name>/workflows/<name>.yaml` — feature-scoped

---

## Top-Level Structure

```yaml
workflow:
  workflowId: "<uuid>"
  name: "Workflow Name"
  description: "What this workflow does"
  version: "1.0"
  executionMode: Sync | Async
  logLevel: None | Trace | Debug | Information | Warning | Error
  isActive: true
  enableAudit: true
  filePath: "workflows/<name>.yaml"
  workflowType: Document | Quote | Flow | Webhook | PublicApi | McpTool | McpResource | McpPrompt | Agent | EmailTemplate | RulesTariff  # omit for standard process workflows
  runAs: "system"                           # Optional elevated permissions
  tags: ["tag1", "tag2"]
  concurrency:                              # Optional
    enabled: true
    group: "groupName"
    waitTime: 30

inputs:
  - name: inputName                         # Valid identifier [a-zA-Z_][a-zA-Z0-9_]*
    type: text | number | integer | boolean | date | datetime | options | object | array
    props:
      displayName: "Input Label"
      description: "Help text"
      required: true
      visible: true
      defaultValue: "..."
      mapping: "order.orderId"              # Maps to entity property

outputs:
  - name: outputName
    mapping: "ActivityName.StepName.resultVar"

variables:
  - name: varName
    value: null                             # Static value
  - name: configVar
    fromConfig: "apps.myApp"                # App configuration
  - name: computed
    expression: "1 + 2"                     # NCalc expression

activities:
  - name: ActivityName
    conditions:
      - expression: "[shouldRun] = true"
    events:                                 # Activity-level event handlers
      onActivityStarted: [...]
      onActivityCompleted: [...]
      onActivityFailed: [...]
    steps:
      - task: "TaskType"
        name: StepName
        inputs: { ... }
        outputs:
          - name: resultVar
            mapping: "response.data"
        conditions:
          - expression: "[someVar] = true"
        continueOnError: false

triggers:
  - type: Manual
    name: ManualTrigger
  - type: Entity
    entityName: "Order"
    eventType: Added | Modified | Deleted | StatusReasonChanged   # StatusReasonChanged: Order, Commodity, Job; After only
    position: Before | After
  - type: App                               # after the owning app is installed or updated
    eventType: Installed

schedules:
  - cron: "0 8 * * 1-5"
    displayName: "Daily morning run"

events:                                     # Workflow-level event handlers
  onWorkflowStarted: [...]
  onWorkflowCompleted: [...]
  onWorkflowFailed: [...]
```

---

## Execution Model

**Flow**: Workflow -> Activities (sequential) -> Steps (sequential)

**Outputs stored as**: `ActivityName.StepName.outputKey` (in both activity and global scope)

**System variables**: `organizationId`, `currentUserId`, `executionId`, `workflowId`, `triggerType`, `eventType`, `position`, `entityName`, `entityId`, `entity`, `data`, `changes`, `statusReasons` (Order/Commodity/Job triggers: on `StatusReasonChanged`, and on `Modified` when the status changed)

**Conditions**: Any step/activity can have `conditions` — all must be true (AND) or step is skipped.

**Events**: `onWorkflowStarted`, `onWorkflowCompleted`, `onWorkflowFailed`, `onActivityStarted`, `onActivityCompleted`, `onActivityFailed`

**Task naming**: `Namespace/TaskName@Version` — version optional, defaults to highest.

---

## Variable References (quick summary)

For template expressions and value directives: see [ref-expressions-template.md](skills/cxtms-workflow-builder/ref-expressions-template.md)
For NCalc conditions and functions: see [ref-expressions-ncalc.md](skills/cxtms-workflow-builder/ref-expressions-ncalc.md)

**`{{ path }}`** — in step inputs. Single `{{ }}` returns raw object. Multiple returns string interpolation. Supports sub-expressions `(variableName)` inside filter brackets for dynamic matching.
**`[variable]`** — in conditions and `expression:` directives. NCalc syntax. **Warning**: empty strings are silently converted to `null` — always use `isNullOrEmpty()` instead of comparing to `''`. See [ref-expressions-ncalc.md](skills/cxtms-workflow-builder/ref-expressions-ncalc.md) Pitfalls section.
**Value directives**: `expression`, `coalesce`, `foreach`, `switch`, `extends`, `$raw`, `$eval`, `resolve`, `decrypt`/`encrypt`
**Type converters** (prefix in `{{ }}`): `int`, `decimal`, `bool`, `boolOrFalse`, `boolOrTrue`, `datetime`, `string`, `emptyIfNull`, `nullIfEmpty`, `luceneString`, `transliterate`, `transliterateUa`, `fromJson`, `toJson`, `trim`, `toLocalTime`
**51 custom functions** + NCalc built-ins. Key ones: `isNullOrEmpty()`, `any()`, `all()`, `count()`, `sum()`, `first()`, `last()`, `contains()`, `join()`, `split()`, `format()`, `now()`, `addDays()`, `addHours()`, `dateDiff()`, `formatDate()`, `if()`, `groupBy()`, `concat()`, `distinct()`, `select()`, `zip()`, `regex()`, `fromJson()`

### Resolution Pipeline

Variables resolve through a 6-stage pipeline:
1. **Declaration** — `variables:` section sets static/computed/expression values
2. **Step input resolution** — `inputs:` values resolved per step
3. **Template resolution** — `{{ }}` expressions parsed by `TemplatedVariableParser` (type converters, sub-expressions, property paths)
4. **NCalc evaluation** — `conditions` and `expression:` directives evaluated by `ExpressionEvaluatorNCalc`
5. **foreach scoping** — `item` and `index` variables injected per iteration
6. **Output mapping** — step results stored as `ActivityName.StepName.outputKey`

### Runtime Boundary

Workflow `{{ }}` (server-side `TemplatedVariableParser`) and app module `{{ }}` (client-side custom template engine) are **different runtimes** with different syntax and capabilities. Workflow expressions support type converters, value directives, and NCalc conditions. App module expressions support their own operations: `eval`, `format`, `formatTz`, `hasPermission`, `isNullOrEmpty`, `any`, `isEqual`/`isEquals`, `moreThan`, `lessThan`, `dateDiff`, `daysBetween`, `daysUntil`, `daysAgo`, `isDateBefore`, `isDateAfter`, `round`, `trim`, `parse`, `startsWith`, `endsWith`, `includes`/`contains`, `isTrue`, `localStorage`, `sessionStorage`, `fromConfig`, `encodeURIComponent`.

### Null-Safe Operator `?` — USE BY DEFAULT

**Always use the `?` suffix on every segment of a variable path** unless the variable is a guaranteed system variable. Without `?`, a null reference at any segment throws a runtime exception and fails the workflow.

**When to use `?`** (default — always):
```yaml
# Template expressions — every segment gets ?
message: "{{ Activity?.Step?.output?.field? }}"
# NCalc conditions — every segment gets ?
expression: "[Activity?.Step?.output?.field?] = 'value'"
# Output mappings
mapping: "responseField?"
# Collection paths
collection: "Activity?.Step?.output?.items?"
# fromConfig variables
url: "{{ config?.baseUrl? }}"
```

### `fromConfig` Whole-Config Variables Include `organizationConfigId`

When a workflow-level variable loads an organization config without a `key`, the runtime injects `organizationConfigId` into the returned object alongside the config custom values. Use this ID when a later `OrganizationConfig/Update@1` step needs to update the same record.

```yaml
variables:
  - name: config
    fromConfig:
      configName: "apps.myApp"

activities:
  - name: UpdateConfig
    steps:
      - task: "OrganizationConfig/Update@1"
        inputs:
          organizationId: "{{ int organizationId }}"
          organizationConfigId: "{{ int config.organizationConfigId }}"
          organizationConfig:
            baseUrl: "{{ config?.baseUrl? }}"
            lastSyncAt: "{{ datetime now }}"
```

If `fromConfig.key` is provided, the variable resolves to only that keyed value and does not include `organizationConfigId`.

**Engine-level null safety for object inputs**: Task inputs resolved as complex objects (e.g., `headers`, `columnMappings`, configuration objects) are automatically null-safe at the engine level. If an optional object input is omitted from YAML, the engine returns `null` instead of throwing — no `?` suffix needed on the YAML key itself. The `?` operator is still required in template expressions and NCalc paths that reference those objects.

**When `?` is NOT needed** (guaranteed system variables):
`organizationId`, `currentUserId`, `executionId`, `workflowId`, `triggerType`, `eventType`, `position`, `entityName`, `entityId`, `entity`, `entity.*`, `data`, `changes`, `inputs.*`, `exception.message`, `item` (foreach current), `item.*`, `index`, `iteration`

**Examples**:
```yaml
# CORRECT — system var (no ?), step output (?)
organizationId: "{{ int organizationId }}"
orderId: "{{ Main?.GetOrder?.order?.orderId? }}"
expression: "[offset] < [BatchProcess?.PageLoop?.GetPage?.result?.totalCount?]"

# WRONG — missing ? on step outputs, will throw null ref
orderId: "{{ Main.GetOrder.order.orderId }}"
expression: "[offset] < [BatchProcess.PageLoop.GetPage.result.totalCount]"
```

---

## System Tasks (Control Flow)

### foreach
```yaml
- task: foreach
  name: ProcessItems
  collection: "Data?.GetOrders?.result?.items?"
  item: "currentOrder"                       # default: "item"
  continueOnError: true
  steps: [...]
```
Implicit variables: `index` (zero-based), `{item}` (current item).

### switch
Evaluates cases in order, executes first match (implicit break). Optional `default`.
```yaml
- task: switch
  name: RouteByStatus
  cases:
    - when:
        - expression: "[status] = 'Active'"
      steps: [...]
  default:
    - task: "Utilities/Log@1"
      name: LogOther
      inputs: { message: "Unknown status" }
```

### while
```yaml
- task: while
  name: PageLoop
  maxIterations: 100                         # default: 10000
  conditions:
    - expression: "[hasMore] = true"
  steps: [...]
```
Implicit variable: `iteration` (zero-based).

---

## Task Reference (load on demand by category)

| Category | Tasks | Load Reference |
|----------|-------|----------------|
| Utilities | SetVariable, Log, Error, HttpRequest, Map, Template, Import, Export, CsvParse, UnzipFile | `!cat skills/cxtms-workflow-builder/ref-utilities.md` |
| Query & Workflow | Query/GraphQL, Validation, Workflow/Execute | `!cat skills/cxtms-workflow-builder/ref-query.md` |
| Entity CRUD | Order, Contact, Commodity, Job, Charge, Discount, Inventory, Movement, Transmission | `!cat skills/cxtms-workflow-builder/ref-entity.md` |
| Communication | Email/Send, Document/Render, Attachment, PdfDocument/Merge | `!cat skills/cxtms-workflow-builder/ref-communication.md` |
| File Transfer | Connect, Disconnect, ListFiles, Download, Upload, Move, Delete | `!cat skills/cxtms-workflow-builder/ref-filetransfer.md` |
| Accounting | AccountingTransaction, Payment, Number/Generate, SequenceNumber | `!cat skills/cxtms-workflow-builder/ref-accounting.md` |
| Other | User, Auth, Caching, X12/Parse, EDIFACT, Flow/Transition, Notes, AppModule, ActionEvent | `!cat skills/cxtms-workflow-builder/ref-other.md` |
| Browser Automation | Browser/Run | `!cat skills/cxtms-workflow-builder/ref-browser.md` |
| AI | AI/Extract | `!cat skills/cxtms-workflow-builder/ref-ai.md` |

## Entity Field Reference (cxtms-developer)

!cat skills/cxtms-developer/SKILL.md

## Additional References (load on demand)

| Reference | Load |
|-----------|------|
| Template Expressions & Value Directives | `!cat skills/cxtms-workflow-builder/ref-expressions-template.md` |
| NCalc Expressions & Functions | `!cat skills/cxtms-workflow-builder/ref-expressions-ncalc.md` |
| Flow Workflows (state machines) | `!cat skills/cxtms-workflow-builder/ref-flow.md` |
| Agent Workflows (LLM agents) | `!cat skills/cxtms-workflow-builder/ref-agent.md` |

## Dynamic Schema Access (load on demand)

| Schema | Load |
|--------|------|
| Workflow | `!cat .cx-schema/workflows/workflow.json` |
| Activity | `!cat .cx-schema/workflows/activity.json` |
| Input | `!cat .cx-schema/workflows/input.json` |
| Output | `!cat .cx-schema/workflows/output.json` |
| Variable | `!cat .cx-schema/workflows/variable.json` |
| Trigger | `!cat .cx-schema/workflows/trigger.json` |
| Schedule | `!cat .cx-schema/workflows/schedule.json` |
| All Tasks | `!cat .cx-schema/workflows/tasks/all.json` |
| Flow Entity | `!cat .cx-schema/workflows/flow/entity.json` |
| Flow State | `!cat .cx-schema/workflows/flow/state.json` |
| Flow Transition | `!cat .cx-schema/workflows/flow/transition.json` |
| Flow Aggregation | `!cat .cx-schema/workflows/flow/aggregation.json` |

---

## Server Workflow Commands

Deploy, undeploy, and release commands are listed in the CLI section at the top of this file. For authentication setup (login, PAT tokens, org management): see [cxtms-developer/ref-cli-auth.md](skills/cxtms-developer/ref-cli-auth.md)

### Releasing App to GitHub

Use `app release` to release modified workflows and modules from the CX server to a GitHub repository. This creates a branch and pull request — it does NOT push directly to the target branch.

```bash
# Release all unreleased changes to GitHub (creates a PR) — message is required
npx cxtms app release -m "Add order notification workflow"

# Release specific workflows and/or modules by YAML file
npx cxtms app release -m "Fix tracking workflow" workflows/my-workflow.yaml
npx cxtms app release -m "Update shipping" workflows/a.yaml modules/b.yaml

# Force release all workflows and modules (not just unreleased ones)
npx cxtms app release -m "Full re-release" --force

# Release with explicit org
npx cxtms app release -m "Add order notification workflow" --org 42
```

**What `app release` does:**
1. Reads `app.yaml` for the `id` (appManifestId), repository, and branch
2. Increments the app version (patch bump)
3. Creates a `publish/{app-name}-v{version}-{timestamp}` branch on GitHub
4. Commits `app.yaml` + selected workflow/module YAML files to the branch
5. Creates a pull request from the publish branch to the target branch
6. Marks published workflows and modules as `hasUnpublishedChanges: false`

**This is a release-to-git operation** — it commits the current server-side YAML directly to GitHub via the API. No local git repo is involved. The workflows and modules being released are taken from the CX server database, not from local files. The YAML file arguments only identify *which* items to include by their IDs.

**Important:** Workflows and modules must be deployed to the TMS server before they can be released. Use `cxtms workflow deploy` or `cxtms appmodule deploy` first, then `cxtms app release` to commit them to GitHub.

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

### Execute

```bash
# Execute a workflow by UUID or YAML file
npx cxtms workflow execute <workflowId>
npx cxtms workflow execute workflows/my-workflow.yaml

# Pass input variables as JSON
npx cxtms workflow execute <workflowId> --vars '{"city": "London", "count": 5}'

# Upload a local file and pass its URL as a workflow variable
npx cxtms workflow execute workflow.yaml --file importFile=/path/to/data.csv

# Combine variables and file uploads
npx cxtms workflow execute workflow.yaml --vars '{"mode": "preview"}' --file importFile=data.csv --file templateFile=template.xlsx
```

`--file varName=path` uploads the local file to the server via presigned URL and sets the resulting URL as the named variable. Can be specified multiple times.

Returns execution result including `executionId`, `isAsync`, `outputs` (for Sync workflows). When retry safety matters, pass a stable `executionId` per business operation so duplicate `executeWorkflow` attempts replay the stored result instead of running side effects again.

### Execution Logs

```bash
# List executions with log availability (sorted desc by date)
npx cxtms workflow logs <workflowId|file.yaml>

# Filter by date range
npx cxtms workflow logs <workflowId> --from 2026-01-01 --to 2026-01-31

# Download a specific execution log (saves to temp dir by default)
npx cxtms workflow log <executionId>

# Save to specific file
npx cxtms workflow log <executionId> --output mylog.txt

# Print to stdout
npx cxtms workflow log <executionId> --console

# Download JSON log (richer data: inputs, outputs, timing, metadata)
npx cxtms workflow log <executionId> --json

# JSON log to stdout
npx cxtms workflow log <executionId> --json --console
```

`workflow logs` shows a table with execution status, date, duration, user, and log availability indicators (filled/empty circle). `workflow log` downloads the actual log content from the server (gzip-compressed S3 URLs).

### Debugging Tips

- Use `--json` for detailed structured data (ExecutionId, Inputs, Outputs, Exception, timing)
- Text logs show step-by-step execution trace with timestamps
- Sync workflow executions may not appear in `workflow logs` — they return results inline
- Use `workflow execute --vars` to test workflows with specific inputs
- Use `workflow execute --file varName=path` to upload local files for workflows that expect file URL inputs

---

## Generation Rules

1. **Always scaffold via `cxtms create workflow` first** — never write YAML from scratch, never copy templates manually
2. **Naming conventions**: step names PascalCase, variables camelCase, states PascalCase, transitions camelCase
3. **Template expressions** use `{{ expression }}` — NCalc conditions use `[variable]`
4. **Do not change `workflowId` or `filePath`** — set correctly by CLI scaffold
5. **Standard workflows** require `activities` with at least one step per activity
6. **Flow workflows** require `entity`, `states`, `transitions` (no `activities`)
7. **Entity triggers** require `entityName` and `eventType`; **App triggers** require `eventType: Installed`, take no `entityName`, `position`, `conditions` or `additionalProperties`, and the workflow must not be `executionMode: Async`. To react to status reasons use `eventType: StatusReasonChanged` (Order, Commodity, Job; `position: After` is required, without it the trigger never runs), not `Modified`: a reason-only change does not modify the order, commodity or job row. Match reasons by `code` in `statusReasons` (see ref-entity.md "Status reasons")
8. **Always use null-safe `?`** on variable paths — `Activity?.Step?.output?` — unless referencing guaranteed system variables (see Variable References section)
9. **Always validate** the final YAML: `npx cxtms <file.yaml>`
