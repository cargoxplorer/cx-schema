import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import * as fs from 'fs';
import * as path from 'path';

const schema = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../schemas/components/dashboard.json'), 'utf-8')
);
const schemas = JSON.parse(fs.readFileSync(path.join(__dirname, '../schemas/schemas.json'), 'utf-8'));

const dashboard = (props: unknown) => ({ component: 'dashboard', name: 'storeDashboard', props });

describe('dashboard auto-refresh schema', () => {
  const ajv = new Ajv({ strict: false, allowUnionTypes: true });
  // Only the dashboard's own keys are under test: the shared definitions accept anything here.
  const definitions = Object.fromEntries(Object.keys(schemas.definitions).map((key) => [key, {}]));
  definitions.actionsList = { type: 'array' };
  ajv.addSchema({ $id: '/schemas.json', definitions });
  const validate = ajv.compile({ ...schema, $id: '/components/dashboard.json' });

  it('accepts the refresh options and actions', () => {
    const props = { options: { enableRefresh: true, refreshInterval: 60000 }, onRefresh: [{ refresh: 'storeView' }] };
    expect(validate(dashboard(props))).toBe(true);
  });

  it.each([
    { options: { refreshInterval: '60000' } },
    { options: { refreshInterval: 120000 } },
    { options: { refreshInterval: -1 } },
    { options: { enableRefresh: 'yes' } },
    { onRefresh: 'storeView' }
  ])('rejects %j', (props) => {
    expect(validate(dashboard(props))).toBe(false);
  });
});
