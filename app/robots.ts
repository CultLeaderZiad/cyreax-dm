import type { MetadataRoute } from "next"

/** Marketing pages stay crawlable. The product and the API do not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/api"],
    },
  }
}
