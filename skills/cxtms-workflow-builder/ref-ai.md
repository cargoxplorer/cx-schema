# AI workflow tasks

## AI/Extract@1

Reads structured data from an organization-owned JPG or PNG upload and returns `result` as a JSON object validated against the supplied schema.

```yaml
- task: "AI/Extract@1"
  name: ReadOdometer
  inputs:
    file: "{{ photoUrl }}"
    instructions: "Read the odometer. Report readable=false and reading=0 if any digit is unclear."
    schema:
      type: object
      additionalProperties: false
      required: [readable, reading]
      properties:
        readable: { type: boolean }
        reading: { type: integer, minimum: 0 }
    timeout: 15
  outputs:
    - name: answer
      mapping: "result?"
```

Inputs: `file`, `instructions`, and `schema` are required; `timeout` is optional (1-100 seconds). The schema root must be an object. Supported keywords are `type`, `properties`, `required`, `additionalProperties`, `items`, `enum`, numeric/string/array min/max constraints, `description`, and `title`; do not use `$ref`, `oneOf`, or `pattern`.

The task chooses the model and credentials from organization/system configuration. Never add model, key, URL, organization, or tool inputs. The upload must belong to the workflow organization. Set workflow `permission`, validate extracted values before using them, and provide a failed-step fallback when human entry is appropriate.
