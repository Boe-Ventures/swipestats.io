import { describe, expect, it } from "bun:test";
import { extractHingeData } from "./extract-hinge-data";
import { parseAnonymizedHingeBlob } from "./hinge-runtime-schema";
function userFile(age = 30) {
  return {
    preferences: {},
    identity: {
      email: "person@example.com",
      fbid: "sensitive-facebook-id",
      phone_number: "+15555550123",
    },
    account: {
      signup_time: "2020-01-01T00:00:00.000Z",
      last_seen: "2026-07-01T00:00:00.000Z",
      device_model: "sensitive-account-device",
    },
    installs: [
      {
        install_time: "2020-01-01T00:00:00.000Z",
        ip_address: "203.0.113.11",
        idfa: "sensitive-idfa",
        network_name: "sensitive-network-name",
      },
    ],
    devices: [
      {
        device_id: "sensitive-device-id",
        ip_address: "203.0.113.10",
        user_agent: "sensitive-user-agent",
        device_platform: "ios",
      },
    ],
    profile: {
      first_name: "Example",
      last_name: "Person",
      age,
    },
  };
}
describe("extractHingeData", () => {
  it("removes account and device identifiers before blob upload", async () => {
    const result = await extractHingeData([
      JSON.stringify(userFile()),
      JSON.stringify([
        { like: [{ timestamp: "2026-01-01T00:00:00.000Z", like: [] }] },
      ]),
      JSON.stringify([{ plan: "premium", receipt: "sensitive-receipt" }]),
    ]);
    expect(result.anonymizedHingeJson.User.identity).not.toHaveProperty("fbid");
    expect(result.anonymizedHingeJson.User.devices?.[0]).not.toHaveProperty(
      "device_id",
    );
    expect(result.anonymizedHingeJson.User.devices?.[0]).not.toHaveProperty(
      "ip_address",
    );
    expect(result.anonymizedHingeJson.User.account).not.toHaveProperty(
      "device_model",
    );
    expect(result.anonymizedHingeJson.User.installs[0]).toEqual({
      install_time: "2020-01-01T00:00:00.000Z",
    });
    expect(result.anonymizedHingeJson.User.profile).not.toHaveProperty(
      "first_name",
    );
    expect(result.anonymizedHingeJson.extra).toEqual({
      Subscriptions: [{ plan: "premium" }],
    });
    const serialized = JSON.stringify(result.anonymizedHingeJson);
    expect(serialized).not.toContain("person@example.com");
    expect(serialized).not.toContain("sensitive-network-name");
    expect(serialized).not.toContain("sensitive-facebook-id");
    expect(serialized).not.toContain("sensitive-user-agent");
    expect(parseAnonymizedHingeBlob(JSON.parse(serialized))).toHaveProperty(
      "extra",
    );
    expect(serialized).not.toContain("sensitive-receipt");
  });
});
