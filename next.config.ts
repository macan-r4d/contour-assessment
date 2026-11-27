import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Stops `next dev` writing generated tooling files into the project root.
   */
  agentRules: false,

  /**
   * Hosts allowed to request `/_next/*` in development.
   *
   * Without this, the dev server answers **403** to asset requests whose
   * origin isn't the one it was started on — so a page served to
   * `127.0.0.1:3000` renders its server HTML and then silently fails to load
   * a single JavaScript chunk. React never hydrates, and the result is a page
   * that looks completely normal and responds to nothing.
   *
   * `localhost` and `127.0.0.1` are the same machine but different origins,
   * and both are reasonable things to type. Allowing both removes a failure
   * mode whose only symptom is "the page is frozen".
   *
   * Development only; it has no effect on a production build.
   */
  allowedDevOrigins: ["localhost", "127.0.0.1"],

  /**
   * `cacheComponents` is deliberately not enabled.
   *
   * It came from the starter template, and it asks every route to be
   * prerenderable unless the parts that read request data are wrapped in
   * `<Suspense>` or opted out. Nothing in this application is prerenderable:
   * every page sits behind authentication, and the layouts resolve the signed-in
   * user — and their role — before deciding what to render at all. Enabling it
   * would mean marking each route as blocking to satisfy a feature none of them
   * can benefit from.
   *
   * Worth revisiting the day this app grows a genuinely shared, cacheable
   * surface, such as a public landing page.
   */
};

export default nextConfig;
