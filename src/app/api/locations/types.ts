// Generated from content/entities/location.json by npm run generate. Do not edit.
import { z } from "zod";

import { NewLocation, Location } from "@/lib/entities/location";

// The contract of /api/locations.

export const PostRequest = NewLocation;
export type PostRequest = z.input<typeof PostRequest>;

// GET: the newest first.
export const LocationsResponse = z.object({ locations: z.array(Location) });
export type LocationsResponse = z.infer<typeof LocationsResponse>;

// POST: the record just created.
export const LocationResponse = z.object({ location: Location });
export type LocationResponse = z.infer<typeof LocationResponse>;

export const ErrorResponse = z.object({
  error: z.string(),
  issues: z
    .array(
      z.looseObject({
        message: z.string(),
        path: z.array(z.union([z.string(), z.number()])),
      }),
    )
    .min(1),
});
export type ErrorResponse = { error: string; issues: z.ZodError["issues"] };
