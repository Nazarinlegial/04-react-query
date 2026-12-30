import axios from "axios";
import type { Movie } from "../types/movie";

interface MovieResponse {
  results: Movie[];
  total_pages: number;
}

export async function fetchMovies(
  query: string,
  page: number,
  signal?: AbortSignal,
): Promise<MovieResponse> {
  const hosted = import.meta.env.PROD;
  const token = hosted ? undefined : import.meta.env.VITE_TMDB_TOKEN?.trim();
  if (!hosted && !token) throw new Error("VITE_TMDB_TOKEN is missing");
  const { data } = await axios.get<MovieResponse>(
    hosted ? "/api/movies" : "https://api.themoviedb.org/3/search/movie",
    {
      params: { query, page },
      headers: hosted ? undefined : { Authorization: `Bearer ${token}` },
      signal,
    },
  );
  return data;
}
