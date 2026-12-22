import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

import { getConfiguredReasoningEffort, getConfiguredTemperature } from "@/lib/ai/openaiClient";

afterEach(() => {
  delete process.env.OPENAI_REASONING_EFFORT;
  delete process.env.OPENAI_TEMPERATURE;
});

describe("getConfiguredReasoningEffort", () => {
  it("is undefined by default, so the model's own default applies", () => {
    expect(getConfiguredReasoningEffort()).toBeUndefined();
  });

  it("accepts valid levels, case- and whitespace-insensitively", () => {
    process.env.OPENAI_REASONING_EFFORT = " Low ";
    expect(getConfiguredReasoningEffort()).toBe("low");
    process.env.OPENAI_REASONING_EFFORT = "xhigh";
    expect(getConfiguredReasoningEffort()).toBe("xhigh");
  });

  it("ignores invalid or empty values instead of sending them to OpenAI", () => {
    process.env.OPENAI_REASONING_EFFORT = "turbo";
    expect(getConfiguredReasoningEffort()).toBeUndefined();
    process.env.OPENAI_REASONING_EFFORT = "";
    expect(getConfiguredReasoningEffort()).toBeUndefined();
  });
});

describe("getConfiguredTemperature", () => {
  it("is undefined by default and for out-of-range or non-numeric values", () => {
    expect(getConfiguredTemperature()).toBeUndefined();
    process.env.OPENAI_TEMPERATURE = "9";
    expect(getConfiguredTemperature()).toBeUndefined();
    process.env.OPENAI_TEMPERATURE = "warm";
    expect(getConfiguredTemperature()).toBeUndefined();
  });

  it("accepts a valid value", () => {
    process.env.OPENAI_TEMPERATURE = "0.2";
    expect(getConfiguredTemperature()).toBe(0.2);
  });
});
