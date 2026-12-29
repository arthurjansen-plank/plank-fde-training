// Generated from content/entities/location.json by npm run generate. Do not edit.
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET, POST } from "../route";
import { ErrorResponse, LocationResponse, LocationsResponse } from "../types";

const URL = "http://localhost/api/locations";

function post(body: object): NextRequest {
  return new NextRequest(URL, { method: "POST", body: JSON.stringify(body) });
}

const valid = {
  name: "Sample",
  city: "Sample",
};

describe("/api/locations", () => {
  it("creates a record from the required fields", async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    const { location: record } = LocationResponse.parse(await res.json());
    expect(record).toMatchObject(valid);
    const list = LocationsResponse.parse(await (await GET()).json());
    expect(list.locations).toContainEqual(record);
  });

  it("is refused without name", async () => {
    const res = await POST(post({ ...valid, name: undefined }));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual(["name"]);
  });
});
