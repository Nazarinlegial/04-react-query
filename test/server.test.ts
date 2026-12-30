import { afterEach, expect, it, vi } from "vitest";
import { GET } from "../api/movies";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("restricts request parameters and keeps authorization on the server", async () => {
  vi.stubEnv("TMDB_TOKEN", "test-session");
  const serve = vi.fn().mockResolvedValue(Response.json({ results: [] }));
  vi.stubGlobal("fetch", serve);
  const result = await GET(
    new Request(
      "http://localhost/api/movies?query=demo&page=1&url=unused&token=unused",
    ),
  );
  const [upstream, opts] = serve.mock.calls[0];
  expect(upstream.origin + upstream.pathname).toBe(
    "https://api.themoviedb.org/3/search/movie",
  );
  expect(upstream.searchParams.has("url")).toBe(false);
  expect(upstream.searchParams.has("token")).toBe(false);
  expect(opts.headers.Authorization).toBe("Bearer test-session");
  expect(await result.text()).not.toContain("test-session");
});
it("does not contact upstream without credentials", async () => {
  vi.stubEnv("TMDB_TOKEN", "");
  const serve = vi.fn();
  vi.stubGlobal("fetch", serve);
  expect(
    (await GET(new Request("http://localhost/api/movies?query=demo&page=1")))
      .status,
  ).toBe(503);
  expect(serve).not.toHaveBeenCalled();
});
it("rejects an invalid page", async () => {
  vi.stubEnv("TMDB_TOKEN", "test-session");
  const serve = vi.fn();
  vi.stubGlobal("fetch", serve);
  expect(
    (await GET(new Request("http://localhost/api/movies?page=0&query=x")))
      .status,
  ).toBe(400);
  expect(serve).not.toHaveBeenCalled();
});
