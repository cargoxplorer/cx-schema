import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import * as fs from 'fs';
import * as path from 'path';

const SCHEMAS_DIR = path.join(__dirname, '../schemas');

// ModuleValidator does not compile component schemas that reference ../schemas.json, so the schema is tested directly.
function compileDatasource() {
  const ajv = new Ajv({ strict: false, allErrors: true, allowUnionTypes: true });
  addFormats(ajv);
  for (const file of fs.readdirSync(SCHEMAS_DIR, { recursive: true, encoding: 'utf-8' })) {
    if (!file.endsWith('.json')) continue;
    const name = file.split(path.sep).join('/');
    const schema = JSON.parse(fs.readFileSync(path.join(SCHEMAS_DIR, file), 'utf-8'));
    ajv.addSchema({ ...schema, $id: `/${name}` }, name);
  }
  const validate = ajv.getSchema('components/datasource.json');
  if (!validate) throw new Error('components/datasource.json failed to compile');
  return validate;
}

describe('datasource queries schema', () => {
  const validate = compileDatasource();
  const isValid = (entry: object) =>
    validate({ component: 'datasource', name: 'dsTrend', props: { queries: [{ name: 'trend', ...entry }] } });

  const query = { command: 'query { items { id } }', path: 'items', variables: { filter: '{{ filter }}' } };

  it.each([
    { query },
    { queryAnalytics: query },
    { queryAnalytics: { command: query.command } },
    { workflow: { workflowId: '6563ba2f-1883-4b4e-9fd8-bb431e40c159' } }
  ])('accepts %j', entry => {
    expect(isValid(entry)).toBe(true);
  });

  it.each([
    {},
    { query, queryAnalytics: query },
    { queryAnalytics: {} },
    { queryAnalytics: query.command },
    { queryAnalytics: { ...query, endpoint: 'analytics' } }
  ])('rejects %j', entry => {
    expect(isValid(entry)).toBe(false);
  });
});
