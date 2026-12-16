import test from "node:test";
import assert from "node:assert/strict";
import { validate, complete, format, sample, generate } from "../sdk";
test("canonical and formatted numbers", () => {
  assert.equal(format(sample), "8104 7259 35");
  assert.ok(validate(format(sample)));
  assert.equal(complete("000000001"), "0000000018");
});
test("invalid inputs", () => {
  for (const id of [
    "0000000000",
    "8104725934",
    "810472593",
    "81047259350",
    "8I04725935",
    "8104-7259-35",
  ])
    assert.equal(validate(id), false);
});
test("single substitutions fail", () => {
  for (let i = 0; i < 10; i++)
    for (const n of "0123456789")
      if (sample[i] !== n)
        assert.ok(!validate(sample.slice(0, i) + n + sample.slice(i + 1)));
});
test("generator", () => {
  for (let i = 0; i < 100; i++) assert.ok(validate(generate()));
});
test("generator rejects the biased tail of a 32-bit draw", (t) => {
  let draws = 0;
  t.mock.method(globalThis.crypto, "getRandomValues", (buffer: Uint32Array) => {
    buffer[0] = draws++ === 0 ? 2 ** 32 - 1 : 0;
    return buffer;
  });
  assert.equal(generate(), complete("000000001"));
  assert.equal(draws, 2);
});
