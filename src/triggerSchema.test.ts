import { describe, it, expect } from 'vitest';
import Ajv from 'ajv';
import * as fs from 'fs';
import * as path from 'path';

// CXTMS-604: the StatusReasonChanged entity trigger exists for Order, Commodity and Job, after the save only.
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '../schemas/workflows/trigger.json'), 'utf-8'));
const validate = new Ajv({ strict: false, allErrors: true }).compile(schema);

const trigger = (fields: Record<string, unknown>) => ({
  type: 'Entity',
  entityName: 'Order',
  eventType: 'StatusReasonChanged',
  position: 'After',
  ...fields,
});

describe('StatusReasonChanged trigger', () => {
  it.each(['Order', 'Commodity', 'Job'])('accepts %s with position After', (entityName) => {
    expect(validate(trigger({ entityName }))).toBe(true);
  });

  it('rejects another entity', () => {
    expect(validate(trigger({ entityName: 'Contact' }))).toBe(false);
  });

  it('rejects position Before', () => {
    expect(validate(trigger({ position: 'Before' }))).toBe(false);
  });

  it('rejects a trigger without a position (it would never run)', () => {
    const { position, ...withoutPosition } = trigger({});
    expect(validate(withoutPosition)).toBe(false);
  });

  it('leaves other event types without a position alone', () => {
    expect(validate({ type: 'Entity', entityName: 'Contact', eventType: 'Modified' })).toBe(true);
  });
});
