import type { MetadataRoute } from "next";
import { env } from "@/env";
import { buildRobots, siteOrigin } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return buildRobots(siteOrigin(env.NEXTAUTH_URL));
}
