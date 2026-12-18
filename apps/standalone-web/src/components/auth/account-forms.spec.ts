import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accountDefaults,
  createAccountSchema,
  signInSchema,
} from "./account-forms";

void test("guest conversion accepts an empty recovery email only after consent", () => {
  const guest = {
    ...accountDefaults(),
    username: "guest123",
    password: "valid password",
  };
  assert.equal(createAccountSchema.safeParse(guest).success, false);
  const accepted = { ...guest, termsAccepted: true };
  assert.equal(createAccountSchema.parse(accepted).email, "");
  assert.equal(
    createAccountSchema.safeParse({ ...accepted, email: "wrong" }).success,
    false,
  );
  assert.equal(
    createAccountSchema.safeParse({ ...accepted, username: "a@b" }).success,
    false,
  );
  assert.equal(
    createAccountSchema.safeParse({ ...accepted, password: "short" }).success,
    false,
  );
});
void test("sign-in does not require sign-up fields and preserves the password", () => {
  const credentials = { username: "guest123", password: "  keep spaces  " };
  assert.deepEqual(signInSchema.parse(credentials), credentials);
});
