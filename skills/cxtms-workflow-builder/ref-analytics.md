# Analytics Models

## Analytics/Model@1

Builds one analytics model for the workflow's organization: a view or table in that organization's own analytics schema, defined by one `SELECT`. Use it for numbers the live tables cannot give, such as how many orders sat in each status on a past day. Put the steps in a `scheduled` workflow; the workflow's cron decides when the models refresh.

```yaml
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
              select o.order_id, s.status_stage as stage, d.division_name as division
              from {{ source('orders') }} o
              join {{ source('order_statuses') }} s on s.order_status_id = o.order_status_id
              join {{ source('divisions') }} d on d.division_id = o.division_id

      - task: "Analytics/Model@1"
        name: OrderBacklogDaily
        inputs:
          model: order_backlog_daily
          materialized: incremental
          uniqueKey: [snapshot_date, stage, division]
          expose: true
          vars:
            timeZone: "America/Chicago"
            doneStage: "Archived"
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
| `model` | yes | Model name, snake_case, unique in the organization. It becomes the table or view name. |
| `sql` | yes | One `SELECT`, wrapped in `$raw`. |
| `materialized` | no | `view` (default), `table` or `incremental`. |
| `uniqueKey` | for `incremental` | Columns that identify a row. Rows are upserted on them. |
| `vars` | no | Values for `{{ var('name') }}`. |
| `expose` | no | `true` makes the model readable through the analytics GraphQL endpoint. Default `false`. |
| `relations` | no | Links to other models, for navigation in GraphQL. See below. |
| `fullRefresh` | no | `true` drops and rebuilds an incremental table. Default `false`. |

Outputs: `model`, `rowCount` (empty for a `view`), `durationMs`.

### The `sql` input: always `$raw`

The SQL contains `{{ }}`, which the workflow engine would otherwise try to resolve as a template expression. Wrap it in `$raw` so it reaches the task untouched. A plain string `sql` is rejected with a message that names `$raw`.

Because of `$raw`, workflow variables are not available inside the SQL. Pass values through `vars`, which are resolved normally:

```yaml
vars:
  timeZone: "{{ orgTimeZone }}"   # resolved by the workflow engine
sql:
  $raw: |
    select (now() at time zone {{ var('timeZone') }})::date as snapshot_date ...
```

### SQL dialect

PostgreSQL `SELECT` plus three functions. Anything else inside `{{ }}` is an error.

| Function | Resolves to |
|---|---|
| `{{ source('name') }}` | A source view over the organization's live data. Names and columns are listed below. |
| `{{ ref('name') }}` | Another model of the same organization. |
| `{{ var('name') }}` | The value from `vars`, written into the SQL as a quoted literal (text, number, boolean or date). |

Rules:
- Exactly one statement. No `;` separating statements.
- `E'...'` and `U&'...'` string literals are rejected. Use ordinary `'...'` strings.
- Only `source()` and `ref()` can be read. A model cannot select from an application table by name.
- The SQL runs as a database login that belongs to the organization and can see nothing else.

### Sources

| Source | Columns |
|---|---|
| `orders` | `order_id`, `order_number`, `division_id`, `order_status_id`, `order_type`, `tracking_number`, `bill_to_contact_id`, `is_draft`, `custom_values` (jsonb), `last_order_status_modified`, `created`, `last_modified` |
| `order_statuses` | `order_status_id`, `order_status_name`, `order_type`, `status_stage` |
| `divisions` | `division_id`, `division_name` |

`order_type` and `status_stage` are the enum names as text (`'Order'`, `'Archived'`), not numbers. `orders` leaves out deleted orders. Each source holds only the organization's own rows.

### Materializations

| `materialized` | What is built | When to use |
|---|---|---|
| `view` | A view; the SQL runs on every read | Staging steps and cheap queries |
| `table` | A table, rebuilt in full on every run | Results that are expensive to compute and may be replaced whole |
| `incremental` | A table; each run upserts the query's rows on `uniqueKey` | Daily snapshots that must keep earlier days |

Incremental rules:
- `uniqueKey` columns must never be null; a null key fails the build.
- An upsert never removes a row. If a second run on the same day returns fewer groups, the rows from the first run stay.
- Use `fullRefresh: true` once to rebuild the table after changing its columns.

### Build order

Steps run in the order they are written. There is no dependency graph: a step that uses `{{ ref('x') }}` must come after the step that builds `x`.

### Daily snapshots

Stamp the date in the organization's time zone, passed through `vars`. Do not use `current_date`: schedules run in UTC, so an end-of-day run is often already the next day.

```sql
select (now() at time zone {{ var('timeZone') }})::date as snapshot_date, ...
```

"End of day" is whenever the workflow's cron fires. A day on which the workflow does not run has no snapshot; there is no backfill.

### Relations

A relation lets a GraphQL query go from a row of this model to rows of another model.

```yaml
relations:
  - name: orderStates          # camelCase: letters and digits, starting with a lowercase letter
    model: order_state_daily   # the other model
    on:
      status: status           # this model's column: the other model's column
    many: true                 # true = a list, false = one row or null
```

- `name` is the GraphQL field name, so it is camelCase, unlike model and column names.
- Both models must have `expose: true`, or the relation is left out of the schema.
- The joined columns must have compatible types: the same type, or both numeric.

### Exposing a model in GraphQL

`expose: true` gives the model a root field at `POST /api/orgs/{organizationId}/analytics/graphql`. Querying it is covered in `cxtms-developer/ref-graphql-query.md`, "Analytics models".

Names are converted: column `snapshot_date` becomes field `snapshotDate`; model `order_backlog_daily` becomes field `orderBacklogDaily` and type `OrderBacklogDaily`. Every column must convert to a distinct, valid name. A model with a column named `_`, or with both `a_b` and `a__b`, or named like a built-in type (`query`, `models`, `model_info`), is left out of the schema and reported by the `models` field with a `problem`.

**Declare the permission.** Reading a model needs `API/AnalyticsModel/<model>/List`. API permissions are denied unless declared, so add the name to an app module with the roles that may read it; otherwise only administrators can query the model:

```yaml
permissions:
  - name: "API/AnalyticsModel/order_backlog_daily/List"
    roles: ["Administrator", "Manager"]
```

A relation field needs the permission of the model it points to.

### Pitfalls

- `sql` without `$raw` fails at run time, not at validation.
- A relation `name` in snake_case is rejected: `Relation name 'order_states' is invalid`.
- Removing a step does not remove its model. The table or view stays until dropped by hand.
- A `view` is not evaluated when it is built, so an error in its SQL that depends on data (a bad cast, division by zero) only appears when it is read.
