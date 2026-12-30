import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Paginate from "react-paginate";
import toast, { Toaster } from "react-hot-toast";
import type { Movie } from "../../types/movie";
import { fetchMovies } from "../../services/movieService";
import SearchBar from "../SearchBar/SearchBar";
import MovieGrid from "../MovieGrid/MovieGrid";
import MovieModal from "../MovieModal/MovieModal";
import Loader from "../Loader/Loader";
import ErrorMessage from "../ErrorMessage/ErrorMessage";
import css from "./App.module.css";

// The production build can wrap the CommonJS component in a default export.
function resolvePaginate(
  component: typeof Paginate | { default: typeof Paginate },
) {
  return typeof component === "function" ? component : component.default;
}
const ReactPaginate = resolvePaginate(Paginate);

export default function App() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["movies", query, page],
    queryFn: ({ signal }) => fetchMovies(query, page, signal),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === query ? previousData : undefined,
    enabled: Boolean(query),
  });
  const movies = data?.results ?? [];
  const totalPages = Math.min(data?.total_pages ?? 0, 500);

  useEffect(() => {
    if (data?.results.length === 0) {
      toast.error("No movies found for your request.", { id: "no-results" });
    }
  }, [data, query]);

  function search(term: string) {
    setSelectedMovie(null);
    setQuery(term);
    setPage(1);
    if (term === query && page === 1) void refetch();
  }

  return (
    <div className={css.app}>
      <SearchBar onSubmit={search} />
      {isLoading && <Loader />}
      {isError && <ErrorMessage />}
      {totalPages > 1 && (
        <ReactPaginate
          pageCount={totalPages}
          pageRangeDisplayed={5}
          marginPagesDisplayed={1}
          onPageChange={({ selected }) => setPage(selected + 1)}
          forcePage={page - 1}
          containerClassName={css.pagination}
          activeClassName={css.active}
          nextLabel="→"
          previousLabel="←"
        />
      )}
      {movies.length > 0 && (
        <MovieGrid movies={movies} onSelect={setSelectedMovie} />
      )}
      {selectedMovie && (
        <MovieModal
          movie={selectedMovie}
          onClose={() => setSelectedMovie(null)}
        />
      )}
      <Toaster />
    </div>
  );
}
