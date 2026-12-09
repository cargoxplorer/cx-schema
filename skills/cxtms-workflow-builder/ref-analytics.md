# Analytics Models

## Analytics/Model@1

Builds one analytics model for the workflow's organization: a view or table in that organization's own analytics schema, defined by one `SELECT`. Use it for numbers the live tables cannot give, such as how many orders sat in each status on a past day. The workflow's cron decides when the models refresh.

Scaffold with `npx cxtms create workflow <name> --template scheduled`, then delete the `pageSize`, `offset` and `hasMorePages` variables and replace the `PageLoop` step (with its `GetPage`, `ProcessItems` and `UpdatePagination` steps) with the `Analytics/Model@1` steps. Write the cron in UTC.

```yaml
variables:
  - name: snapshotTimeZone            # your own variable, not a system one
    value: "America/Chicago"

activities:
  - name: Build
    steps:
      - task: "Analytics/Model@1"
        name: StgOrders
        inputs:
          model: stg_orders
          materialized: view
          sql:
            $raw: |
              select o.order_id, o.order_number, s.status_stage as stage, d.division_name as division
              from {{ source('orders') }} o
              join {{ source('order_statuses') }} s on s.order_status_id = o.order_status_id
              join {{ source('divisions') }} d on d.division_id = o.division_id

      - task: "Analytics/Model@1"
        name: OrderStateDaily
        inputs:
          model: order_state_daily
          materialized: incremental
          uniqueKey: [snapshot_date, order_id]
          expose: true
          vars:
            timeZone: "{{ snapshotTimeZone }}"
            doneStage: "Completed"
          sql:
            $raw: |
              select (now() at time zone {{ var('timeZone') }})::date as snapshot_date,
                     order_id, order_number, stage, division
              from {{ ref('stg_orders') }}
              where stage <> {{ var('doneStage') }}

      - task: "Analytics/Model@1"
        name: OrderBacklogDaily
        inputs:
          model: order_backlog_daily
          materialized: incremental
          uniqueKey: [snapshot_date, stage, division]
          expose: true
          vars:
            timeZone: "{{ snapshotTimeZone }}"
            doneStage: "Completed"
          relations:
            - name: orderStates
              model: order_state_daily
              on: { snapshot_date: snapshot_date, stage: stage, division: division }
              many: true
          sql:
            $raw: |
              select (now() at time zone {{ var('timeZone') }})::date as snapshot_date,
                     stage, division, count(*) as orders
              from {{ ref('stg_orders') }}
              where stage <> {{ var('doneStage') }}
              group by 1, 2, 3
        outputs:
          - name: rowCount
            mapping: "rowCount"
```

### Inputs

| Input | Required | Description |
|---|---|---|
| `model` | yes | Model name; it becomes the table or view name. Lowercase letters, digits and underscores, at most 63 characters (60 for `incremental`), not starting with `src_`, not ending with `_uk`. Unique in the organization: a step in another workflow with the same name replaces the model. |
| `sql` | yes | One `SELECT`, wrapped in `$raw`. |
| `materialized` | no | `view` (default), `table` or `incremental`. |
| `uniqueKey` | for `incremental` | Columns that identify a row. Rows are upserted on them. |
| `vars` | no | Values for `{{ var('name') }}`: strings, numbers, booleans or null. Lists and objects fail. |
| `expose` | no | `true` makes the model readable through the analytics GraphQL endpoint. Default `false`. |
| `relations` | no | Links to other models, for navigation in GraphQL. See below. |
| `fullRefresh` | no | `true` drops and rebuilds an incremental table, losing its earlier rows. Default `false`. Ignored for `view` and `table`, which are replaced on every run anyway. |

Outputs: `model`, `rowCount` (empty for a `view`), `durationMs`.

A build is stopped after the server's build timeout (default 300 seconds). A step fails with `Model '<name>' is already being built` when another build of the same model does not finish within that time.

### The `sql` input: always `$raw`

The SQL contains `{{ }}`, which the workflow engine would otherwise try to resolve as a template expression. Wrap it in `$raw` so it reaches the task untouched. A plain string `sql` is rejected with a message that names `$raw`.

Because of `$raw`, workflow variables are not available inside the SQL. Pass values through `vars`, which are resolved normally:

```yaml
vars:
  timeZone: "{{ snapshotTimeZone }}"   # a workflow variable you define; resolved by the workflow engine
sql:
  $raw: |
    select (now() at time zone {{ var('timeZone') }})::date as snapshot_date ...
```

Never pass a secret through `vars`: the values are written into the model's SQL, which the organization's analytics logins can read.

### SQL dialect

PostgreSQL `SELECT` plus three functions. Anything else inside `{{ }}` is an error.

| Function | Resolves to |
|---|---|
| `{{ source('name') }}` | A source view over the organization's live data. Names and columns are listed below. |
| `{{ ref('name') }}` | Another model of the same organization. |
| `{{ var('name') }}` | The value from `vars`, written into the SQL as a literal: text quoted, numbers and booleans as they are, null as `NULL`. |

Rules:
- Exactly one statement. No `;` separating statements; one trailing `;` is allowed.
- `E'...'` and `U&'...'` string literals are rejected. Use ordinary `'...'` strings.
- Every output column needs a lowercase snake_case name, so give every expression an alias (`count(*) as orders`).
- Only `source()` and `ref()` can be read. A model cannot select from an application table by name.
- `ref()` to a model that does not exist yet fails with `Model 'x' is not built yet.`
- A `view` or `table` cannot `ref()` itself. An `incremental` model can, but only once it exists: its first run must build without the self-reference.
- The SQL runs as a database login that belongs to the organization and can see nothing else.

### Sources

| Source | Columns |
|---|---|
| `orders` | `order_id`, `order_number`, `division_id`, `order_status_id`, `order_type`, `tracking_number`, `bill_to_contact_id`, `is_draft`, `custom_values` (jsonb), `last_order_status_modified`, `created`, `last_modified` |
| `order_statuses` | `order_status_id`, `order_status_name`, `order_type`, `status_stage` |
| `divisions` | `division_id`, `division_name` |

`order_type` and `status_stage` are the enum names as text, not numbers. `status_stage` is one of `'Pending'`, `'InProgress'`, `'Completed'`; `order_type` values are the `OrderTypes` names in `cxtms-developer`. `orders` leaves out deleted orders. Each source holds only the organization's own rows.

### Materializations

| `materialized` | What is built | When to use |
|---|---|---|
| `view` | A view; the SQL runs on every read | Staging steps and cheap queries |
| `table` | A table, rebuilt in full on every run | Results that are expensive to compute and may be replaced whole |
| `incremental` | A table; each run upserts the query's rows on `uniqueKey` | Daily snapshots that must keep earlier days |

Incremental rules:
- `uniqueKey` columns must never be null; a null key fails the build.
- The query must return one row per key in a run; two rows with the same key fail the build.
- An upsert never removes a row. If a second run on the same day returns fewer groups, the rows from the first run stay.
- New columns are added automatically. Removing a column, changing a column's type, or changing `uniqueKey` fails until one run with `fullRefresh: true`.
- `fullRefresh` drops the table: all earlier snapshots are lost and cannot be rebuilt. Never leave it set in a scheduled workflow.

A change that recreates a model (a `view` or `table` with different columns, a different `materialized` kind, `fullRefresh`) fails with `cannot be replaced because other models depend on it` while a view model selects from it.

### Build order

Steps run in the order they are written. There is no dependency graph: a step that uses `{{ ref('x') }}` must come after the step that builds `x`.

### Daily snapshots

Stamp the date in the organization's time zone, passed through `vars`. Do not use `current_date`: the database session is in UTC, so near the end of the local day it is often already the next day.

```sql
select (now() at time zone {{ var('timeZone') }})::date as snapshot_date, ...
```

"End of day" is whenever the workflow's cron fires, and the cron is in UTC: for 23:55 in Chicago (UTC-5 in summer) write `55 4 * * *`. A day on which the workflow does not run has no snapshot; there is no backfill.

### Relations

A relation lets a GraphQL query go from a row of this model to rows of another model.

```yaml
relations:
  - name: orderStates          # camelCase: letters and digits, starting with a lowercase letter
    model: order_state_daily   # the other model; it need not be built yet
    on:                        # this model's column: the other model's column
      snapshot_date: snapshot_date
      stage: stage
      division: division
    many: true                 # true = a list, false (default) = one row or null
```

- `name` is the GraphQL field name, so it is camelCase, unlike model and column names. It must differ from the model's own field names, or the relation is left out of the schema.
- Both models must have `expose: true`, or the relation is left out of the schema.
- The joined columns must have compatible types: the same type, or both among `integer`/`bigint`/`numeric`. Floats join only floats; json and array columns cannot be keys.

### Exposing a model in GraphQL

`expose: true` gives the model a root field at `POST /api/orgs/{organizationId}/analytics/graphql`. Querying it is covered in `cxtms-developer/ref-graphql-query.md`, "Analytics Models". App module components (`dataGrid` and the rest) cannot query this endpoint yet: the frontend has one GraphQL client, fixed to `/api/graphql`. Until module support exists, the endpoint is for external clients and integrations.

Names are converted: column `snapshot_date` becomes field `snapshotDate`; model `order_backlog_daily` becomes field `orderBacklogDaily` and type `OrderBacklogDaily`. Every column must convert to a distinct, valid name. A model with a column named `_`, or with both `a_b` and `a__b`, is left out of the schema and reported by the `models` field with a `problem`. So is a model named like a built-in GraphQL type or scalar (`query`, `models`, `model_info`, `string`, `date_time`), and a model `x_page` next to a model `x`.

**Declare the permission.** Reading a model needs `API/AnalyticsModel/<model>/List`; a relation field needs the name of the model it points to. A name no role holds refuses everyone except system administrators; an organization's `Administrator` role passes only through the `API/*` that cx-app-core declares (see "API permissions" in `cxtms-module-builder`). Add the names to an app module with the roles that may read them; `API/AnalyticsModel/*` grants every model:

```yaml
permissions:
  - name: "API/AnalyticsModel/order_backlog_daily/List"
    roles: ["Administrator", "Manager"]
  - name: "API/AnalyticsModel/order_state_daily/List"
    roles: ["Administrator", "Manager"]
```

These names are refused only where API permission checking is turned on. Where it is off, every user of the organization can read every exposed model.

### Pitfalls

- `npx cxtms` validates only the workflow structure for this task. A misspelled task name, input name or `materialized` value, a bad `uniqueKey`, a missing `$raw` and all SQL errors appear only when the workflow runs. Run it once and check the execution log.
- A relation `name` in snake_case is rejected: `Relation name 'order_states' is invalid`.
- Removing a step does not remove its model. There is no task or API to remove a model: the table or view stays until a database administrator drops it.
- A `view` is not evaluated when it is built, so an error in its SQL that depends on data (a bad cast, division by zero) only appears when it is read.
