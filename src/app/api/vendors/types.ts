// Generated from content/entities/vendor.json by npm run generate. Do not edit.
import { z } from "zod";

import { NewVendor, Vendor } from "@/lib/entities/vendor";

// The contract of /api/vendors.

export const PostRequest = NewVendor;
export type PostRequest = z.input<typeof PostRequest>;

// GET: the newest first.
export const VendorsResponse = z.object({ vendors: z.array(Vendor) });
export type VendorsResponse = z.infer<typeof VendorsResponse>;

// POST: the record just created.
export const VendorResponse = z.object({ vendor: Vendor });
export type VendorResponse = z.infer<typeof VendorResponse>;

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
