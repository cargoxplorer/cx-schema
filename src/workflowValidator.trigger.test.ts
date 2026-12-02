import { describe, it, expect, afterAll } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { WorkflowValidator } from './workflowValidator';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cx-trigger-'));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

async function validate(triggers: string) {
  const file = path.join(dir, `${Math.random().toString(36).slice(2)}.yaml`);
  fs.writeFileSync(file, `
workflow:
  name: "Setup / Create Global division"
  workflowId: "6f1c2c1e-1b2a-4d3e-9f00-000000000606"
  executionMode: "Sync"
  isActive: true
activities:
  - name: main
    steps:
      - task: "Utilities/Log@1"
        name: LogInstall
        inputs:
          message: "installed"
          level: Information
triggers:
${triggers}
`);
  return new WorkflowValidator().validateWorkflow(file);
}

function triggerErrors(result: { errors: { path: string; message: string }[] }, property: string) {
  return result.errors.filter(e => e.path === `triggers/0/${property}`);
}

describe('App trigger schema', () => {
  it('accepts type App with eventType Installed', async () => {
    const result = await validate(`
  - type: "App"
    eventType: "Installed"
`);
    expect(result.errors).toEqual([]);
  });

  it.each(['Added', 'Modified', 'Deleted', 'Updated', 'Uninstalled', 'installed'])(
    'rejects eventType %s on an App trigger',
    async eventType => {
      const result = await validate(`
  - type: "App"
    eventType: "${eventType}"
`);
      expect(triggerErrors(result, 'eventType')).not.toEqual([]);
    }
  );

  it('requires eventType on an App trigger', async () => {
    const result = await validate(`
  - type: "App"
`);
    expect(result.errors.some(e => /eventType/.test(e.message))).toBe(true);
  });

  it.each([
    ['entityName', 'entityName: "Order"'],
    ['position', 'position: "After"'],
    ['conditions', 'conditions:\n      - expression: "[isNewInstall] = true"']
  ])('rejects %s on an App trigger', async (property, line) => {
    const result = await validate(`
  - type: "App"
    eventType: "Installed"
    ${line}
`);
    expect(triggerErrors(result, property)).not.toEqual([]);
  });

  it('rejects the lower-case type app', async () => {
    const result = await validate(`
  - type: "app"
    eventType: "Installed"
`);
    expect(triggerErrors(result, 'type')).not.toEqual([]);
  });
});

describe('Entity and Manual trigger schema', () => {
  it.each(['Added', 'Modified', 'Deleted'])('accepts eventType %s on an Entity trigger', async eventType => {
    const result = await validate(`
  - type: "Entity"
    entityName: "Order"
    eventType: "${eventType}"
    position: "After"
    conditions:
      - expression: "any([changes], [each.key] = 'Status') = true"
`);
    expect(result.errors).toEqual([]);
  });

  it('rejects eventType Installed on an Entity trigger', async () => {
    const result = await validate(`
  - type: "Entity"
    entityName: "Order"
    eventType: "Installed"
    position: "After"
`);
    expect(triggerErrors(result, 'eventType')).not.toEqual([]);
  });

  it('still requires entityName and eventType on an Entity trigger', async () => {
    const result = await validate(`
  - type: "Entity"
`);
    expect(result.errors.some(e => /entityName/.test(e.message))).toBe(true);
    expect(result.errors.some(e => /eventType/.test(e.message))).toBe(true);
  });

  it('accepts a Manual trigger', async () => {
    const result = await validate(`
  - type: "Manual"
    name: ManualTrigger
`);
    expect(result.errors).toEqual([]);
  });

  it.each(['Manual', undefined])('rejects eventType Installed when type is %s', async type => {
    const result = await validate(`
  - name: SomeTrigger
    ${type ? `type: "${type}"` : ''}
    eventType: "Installed"
`);
    expect(triggerErrors(result, 'eventType')).not.toEqual([]);
  });
});
