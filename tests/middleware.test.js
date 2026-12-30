const test = require("node:test");
const assert = require("node:assert/strict");
const sessionAuth = require("../backend/middleware/sessionAuth");

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("sessionAuth blocks unauthenticated requests with 401", () => {
  const res = makeRes();
  let nextCalled = false;
  sessionAuth({ session: {} }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
});

test("sessionAuth allows authenticated requests to proceed", () => {
  const res = makeRes();
  let nextCalled = false;
  sessionAuth({ session: { user_id: 42 } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});
