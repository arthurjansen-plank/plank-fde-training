// Generated from content/entities/vendor.json by npm run generate. Do not edit.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET, POST } from "../route";
import { ErrorResponse, VendorResponse, VendorsResponse } from "../types";

const URL = "http://localhost/api/vendors";

function post(body: object): NextRequest {
  return new NextRequest(URL, { method: "POST", body: JSON.stringify(body) });
}

const valid = {
  name: "Sample",
  email: "someone@example.com",
};

describe("/api/vendors", () => {
  it("creates a record from the required fields", async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    const { vendor: record } = VendorResponse.parse(await res.json());
    expect(record).toMatchObject(valid);
    const list = VendorsResponse.parse(await (await GET()).json());
    expect(list.vendors).toContainEqual(record);
  });

  it("is refused without name", async () => {
    const res = await POST(post({ ...valid, name: undefined }));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["name"]);
  });
});
