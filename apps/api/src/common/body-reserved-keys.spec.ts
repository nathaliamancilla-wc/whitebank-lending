import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { containsReservedKey } from './body-reserved-keys';

describe('reserved field names', () => {
  it('finds own __proto__, constructor and prototype keys at any depth', () => {
    expect(containsReservedKey(JSON.parse('{"a":1,"__proto__":{"status":"APPROVED"}}'))).toBe(true);
    expect(containsReservedKey(JSON.parse('{"constructor":{"prototype":{"x":1}}}'))).toBe(true);
    expect(containsReservedKey(JSON.parse('{"applicant":{"prototype":1}}'))).toBe(true);
    expect(containsReservedKey(JSON.parse('{"list":[{"ok":1},{"__proto__":{}}]}'))).toBe(true);
  });

  it('lets ordinary bodies through', () => {
    expect(containsReservedKey(JSON.parse('{"proto":1,"constructor_name":"x","nested":{"prototypes":[1,2]}}'))).toBe(false);
    expect(containsReservedKey(JSON.parse('[1,"__proto__",{"a":null}]'))).toBe(false);
    expect(containsReservedKey(null)).toBe(false);
  });

  it('walks without recursion', () => {
    let deep: unknown = { __proto__x: 1 };
    for (let i = 0; i < 20_000; i++) deep = { next: deep };
    expect(containsReservedKey(deep)).toBe(false);
    const source = readFileSync(join(__dirname, 'body-reserved-keys.ts'), 'utf8');
    expect(source).not.toMatch(/containsReservedKey\(child/);
  });
});
