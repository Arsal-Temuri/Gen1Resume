import assert from 'node:assert/strict';
import test from 'node:test';
import { extractBearerToken } from './auth.ts';

test('extractBearerToken parses valid Bearer JWT headers', () => {
  const sampleJwt = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.signature_part_123';
  assert.equal(extractBearerToken(`Bearer ${sampleJwt}`), sampleJwt);
  assert.equal(extractBearerToken(`bearer   ${sampleJwt}  `), sampleJwt);
});

test('extractBearerToken rejects missing, malformed, or non-Bearer headers', () => {
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken(''), null);
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer not-a-jwt'), null);
  assert.equal(extractBearerToken('Bearer a.b'), null);
  assert.equal(extractBearerToken('Bearer a.b.c extra'), null);
});
