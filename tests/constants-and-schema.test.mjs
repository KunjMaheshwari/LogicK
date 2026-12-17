import test from "node:test";
import assert from "node:assert/strict";
import { MessageRole, MessageType } from "@prisma/client";
import {
  MAX_PROJECT_NAME_LENGTH,
  MAX_PROMPT_LENGTH,
  MESSAGE_ROLE,
  MESSAGE_TYPE,
} from "../src/lib/constants.js";

test("client-safe MESSAGE_ROLE and MESSAGE_TYPE constants match Prisma enums", () => {
  assert.equal(MESSAGE_ROLE.USER, MessageRole.User);
  assert.equal(MESSAGE_ROLE.ASSISTANT, MessageRole.ASSISTANT);
  assert.equal(MESSAGE_TYPE.RESULT, MessageType.RESULT);
  assert.equal(MESSAGE_TYPE.ERROR, MessageType.ERROR);
});

test("validation limits are sane positive bounds", () => {
  assert.ok(MAX_PROMPT_LENGTH >= 1000 && MAX_PROMPT_LENGTH <= 10000);
  assert.ok(MAX_PROJECT_NAME_LENGTH >= 30 && MAX_PROJECT_NAME_LENGTH <= 200);
});
