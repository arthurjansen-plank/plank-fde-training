import type { MetadataRoute } from "next";

// GET /robots.txt: crawlers may index the pages, but not the API.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: "/api/",
    },
  };
}
