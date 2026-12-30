export async function GET(request: Request) {
  const token = process.env.TMDB_TOKEN?.trim();
  if (!token)
    return Response.json(
      { message: "Service not configured" },
      { status: 503 },
    );
  const params = new URL(request.url).searchParams;
  const query = params.get("query")?.trim();
  const page = params.get("page") ?? "1";
  if (!query || !/^[1-9]\d{0,2}$/.test(page) || Number(page) > 500)
    return Response.json({ message: "Invalid search" }, { status: 400 });
  const url = new URL("https://api.themoviedb.org/3/search/movie");
  url.searchParams.set("query", query);
  url.searchParams.set("page", page);
  try {
    const result = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(12000),
      redirect: "error",
    });
    if (!result.ok)
      return Response.json(
        { message: "Movie search failed" },
        { status: result.status },
      );
    return Response.json(await result.json(), {
      headers: { "Cache-Control": "public, s-maxage=60" },
    });
  } catch {
    return Response.json(
      { message: "Movie service unavailable" },
      { status: 502 },
    );
  }
}
