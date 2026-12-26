/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { parseAnonymizedTinderData } from "@/server/services/profile/validation.service";
import { extractTinderData } from "./extract-tinder-data";
import { extraFieldNames } from "./saved-extras";
import { filterPayloadByConsent } from "@/lib/utils/filterTinderPayload";

const rawExport = {
  Usage: {
    app_opens: { "2026-01-12T00:00:00.000Z": 1 },
    swipes_likes: { "2026-01-12T00:00:00.000Z": 3 },
    swipes_passes: {},
    matches: {},
    messages_sent: {},
    messages_received: {},
  },
  User: {
    email: "private@example.com",
    full_name: "Private Person",
    name: "Private",
    username: "private-user",
    phone_id: "private-phone",
    birth_date: "2001-01-01T00:00:00.000Z",
    create_date: "2025-01-01T00:00:00.000Z",
    gender: "M",
    gender_filter: "F",
    interested_in: "F",
  },
  Messages: [],
  Photos: [],
};

describe("extractTinderData", () => {
  test("keeps unread fields apart and leaves personal ones out", async () => {
    const exportWithPrivateMetadata = {
      ...rawExport,
      private_top_level: { token: "never-upload" },
      Purchases: {
        subscription: [
          {
            product_type: "gold",
            create_date: "2025-03-01T00:00:00.000Z",
            pos: { lat: 59.91, lon: 10.75 },
            position_info: { city: "Oslo", zip_code: "0150" },
            email: "private@example.com",
          },
        ],
      },
      Usage: {
        ...rawExport.Usage,
        advertising_id: { "2026-01-12": "ad-id" },
        idfa: { "2026-01-12": "idfa" },
        future_private_metric: { secret: "never-upload" },
      },
      User: {
        ...rawExport.User,
        ip_address: "203.0.113.10",
        pos: { lat: 59.91, lon: 10.75 },
        travel_pos: { lat: 40.71, lon: -74 },
        authIds: { phone: "private" },
        future_field: "write to me@example.com or +47 912 34 567",
        prompts: [{ questionText: "Two truths", answerText: "I ski" }],
        distance_filter: 50,
        // An odd value in a minor field must not reject the upload.
        age_filter_min: "eighteen",
        city: {
          name: "Oslo",
          region: "Oslo",
          coords: { lat: 59.91, lon: 10.75 },
        },
        jobs: [
          {
            company: {
              displayed: true,
              name: "Acme",
              employee_id: "private",
            },
            title: { displayed: true, name: "Engineer" },
          },
        ],
      },
      Messages: [
        {
          match_id: "provider-match",
          partner_id: "private",
          messages: [
            {
              to: 1,
              from: "You",
              message: "hello",
              sent_date: "2026-01-12T12:00:00.000Z",
              recipient_phone: "private",
              edited: true,
            },
            {
              to: 1,
              from: "aB3dE9x",
              message: "the match's own words",
              sent_date: "2026-01-12T12:05:00.000Z",
            },
          ],
        },
      ],
      Photos: [
        {
          id: "provider-photo-id",
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
          type: "photo",
          url: "https://example.com/photo.jpg",
          prompt_id: "provider-prompt-id",
          prompt_text: "My public prompt",
          filename: "private-filename.jpg",
          fb_id: "private-facebook-id",
        },
      ],
    };

    const payload = await extractTinderData(
      JSON.stringify(exportWithPrivateMetadata),
    );
    const publicData = payload.anonymizedTinderJson;

    expect(Object.keys(publicData).sort()).toEqual([
      "Messages",
      "Photos",
      "Usage",
      "User",
      "extra",
    ]);
    expect(publicData.extra).toEqual({
      Purchases: {
        subscription: [
          { product_type: "gold", create_date: "2025-03-01T00:00:00.000Z" },
        ],
      },
    });
    expect(publicData.User).toHaveProperty("extra", {
      future_field: "write to [removed] or [removed]",
      prompts: [{ questionText: "Two truths", answerText: "I ski" }],
      distance_filter: 50,
      age_filter_min: "eighteen",
    });
    expect(extraFieldNames(publicData)).toContain("User.prompts");
    // The server accepts exactly what the browser saves.
    expect(
      parseAnonymizedTinderData(JSON.parse(JSON.stringify(publicData))).extra,
    ).toEqual(publicData.extra);
    expect(publicData.Usage).not.toHaveProperty("advertising_id");
    expect(publicData.Usage).not.toHaveProperty("idfa");
    expect(publicData.Usage).not.toHaveProperty("future_private_metric");
    expect(publicData.User).not.toHaveProperty("ip_address");
    expect(publicData.User).not.toHaveProperty("pos");
    expect(publicData.User).not.toHaveProperty("travel_pos");
    expect(publicData.User).not.toHaveProperty("authIds");
    expect(publicData.User.city).toEqual({ name: "Oslo", region: "Oslo" });
    expect(publicData.User.jobs?.[0]?.company).toEqual({
      displayed: true,
      name: "Acme",
    });
    expect(publicData.Messages[0]).toEqual({
      match_id: "provider-match",
      messages: [
        {
          to: 1,
          sender: "user",
          message: "hello",
          sent_date: "2026-01-12T12:00:00.000Z",
          extra: { edited: true },
        },
        {
          to: 1,
          sender: "match",
          message: "the match's own words",
          sent_date: "2026-01-12T12:05:00.000Z",
        },
      ],
    });
    expect(publicData.Photos).toEqual([
      {
        type: "photo",
        url: "https://example.com/photo.jpg",
        prompt_text: "My public prompt",
        extra: {
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        },
      },
    ]);

    const withoutOptionalConsent = filterPayloadByConsent(payload, {
      blurred: false,
      originals: false,
      work: false,
      terms: true,
    });
    expect(withoutOptionalConsent.anonymizedTinderJson.Photos).toEqual([]);
    expect(withoutOptionalConsent.anonymizedTinderJson.User.jobs).toEqual([
      { title: { displayed: true, name: "Engineer" } },
    ]);
  });
});
