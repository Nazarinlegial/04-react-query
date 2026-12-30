// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import toast from "react-hot-toast";
import App from "../src/components/App/App";
import type { Movie } from "../src/types/movie";
vi.mock("axios", () => ({ default: { get: vi.fn() } }));
const get = vi.mocked(axios.get);
const movie: Movie = {
  id: 1,
  title: "Arrival",
  poster_path: "/poster.jpg",
  backdrop_path: "/still.jpg",
  overview: "A linguist interprets an unknown language.",
  release_date: "2016-11-11",
  vote_average: 8,
};
beforeEach(() => {
  vi.stubEnv("VITE_TMDB_TOKEN", "test-value");
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  toast.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  document.body.style.overflow = "";
});
function start() {
  const user = userEvent.setup();
  const client = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 300000, retry: false, gcTime: Infinity },
    },
  });
  const { container } = render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
  const search = async (text: string) => {
    await user.clear(screen.getByRole("textbox"));
    await user.type(screen.getByRole("textbox"), text + "{Enter}");
  };
  return { user, search, container };
}
it("keeps movies visible while loading the next page of the same search", async () => {
  get
    .mockResolvedValueOnce({ data: { results: [movie], total_pages: 2 } })
    .mockImplementationOnce(() => new Promise(() => {}));
  const { user, search } = start();
  await search("arrival");
  await user.click(await screen.findByText("2"));
  expect(get).toHaveBeenCalledTimes(2);
  expect(screen.getByText(movie.title)).toBeTruthy();
});
it("rejects empty searches and reports no results", async () => {
  get.mockResolvedValue({ data: { results: [] } });
  const { search } = start();
  await search("   ");
  await screen.findByText("Please enter your search query.");
  expect(get).not.toHaveBeenCalled();
  await search("  missing  ");
  await screen.findByText("No movies found for your request.");
  expect(get).toHaveBeenCalledWith(
    "https://api.themoviedb.org/3/search/movie",
    expect.objectContaining({
      params: { query: "missing", page: 1 },
      headers: { Authorization: "Bearer test-value" },
    }),
  );
  expect(screen.queryByRole("list")).toBeNull();
});
it("replaces the previous list with loading, then handles a rejected request", async () => {
  get.mockResolvedValueOnce({ data: { results: [movie] } });
  const { search } = start();
  await search("film");
  await screen.findByText(movie.title);
  const response = Promise.withResolvers<never>();
  get.mockReturnValueOnce(response.promise);
  await search("again");
  await screen.findByText("Loading movies, please wait...");
  expect(screen.queryByRole("list")).toBeNull();
  response.reject(new Error("offline"));
  await screen.findByText("There was an error, please try again...");
});
it("ignores a stale response", async () => {
  const first = Promise.withResolvers<{ data: { results: Movie[] } }>();
  get
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ data: { results: [movie] } });
  const { search } = start();
  await search("old");
  await search("new");
  await screen.findByText(movie.title);
  expect(get.mock.calls[0][1]?.signal?.aborted).toBe(true);
  first.resolve({ data: { results: [] } });
  await first.promise;
  expect(screen.getByText(movie.title)).toBeTruthy();
});
it.each(["escape", "button", "backdrop"])(
  "closes the portal via %s and restores scrolling",
  async (method) => {
    document.body.style.overflow = "auto";
    get.mockResolvedValue({ data: { results: [movie] } });
    const { user, container, search } = start();
    await search("arrival");
    await user.click(await screen.findByRole("img", { name: movie.title }));
    const dialog = screen.getByRole("dialog");
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.style.overflow).toBe("hidden");
    await user.click(screen.getByText(movie.overview));
    expect(screen.getByRole("dialog").textContent).toContain("8/10");
    if (method === "escape") await user.keyboard("{Escape}");
    else if (method === "button")
      await user.click(screen.getByLabelText("Close modal"));
    else await user.click(dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("auto");
  },
);
it("never sends a request with a missing token", async () => {
  vi.stubEnv("VITE_TMDB_TOKEN", "");
  await start().search("film");
  await screen.findByText("There was an error, please try again...");
  expect(get).not.toHaveBeenCalled();
});
it("loads the requested page, restores cached pages and resets on a new title", async () => {
  get
    .mockResolvedValueOnce({ data: { results: [movie], total_pages: 3 } })
    .mockResolvedValueOnce({
      data: { results: [{ ...movie, id: 2, title: "Second" }], total_pages: 3 },
    })
    .mockResolvedValueOnce({
      data: { results: [{ ...movie, id: 3, title: "Other" }], total_pages: 1 },
    });
  const { user, search } = start();
  expect(get).not.toHaveBeenCalled();
  await search("arrival");
  await user.click(await screen.findByText("2"));
  await screen.findByText("Second");
  expect(get.mock.calls[1][1]?.params).toEqual({ query: "arrival", page: 2 });
  await user.click(screen.getByText("1"));
  await screen.findByText(movie.title);
  expect(get).toHaveBeenCalledTimes(2);
  await user.click(screen.getByText("2"));
  await screen.findByText("Second");
  await search("other");
  await screen.findByText("Other");
  expect(get.mock.calls[2][1]?.params).toEqual({ query: "other", page: 1 });
  expect(screen.queryByText("→")).toBeNull();
});
it("retries the same query after a network failure", async () => {
  get
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ data: { results: [movie], total_pages: 1 } });
  const { search } = start();
  await search("arrival");
  await screen.findByText("There was an error, please try again...");
  await search("arrival");
  await screen.findByText(movie.title);
  expect(get).toHaveBeenCalledTimes(2);
});
