const corsHeaders = {
  "Access-Control-Allow-Origin": "https://faiz2008-com.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "GET") return json({ error: "Method not allowed." }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== "https://faiz2008-com.github.io") {
    return json({ error: "Origin not allowed." }, 403);
  }

  const token = Deno.env.get("TMDB_READ_ACCESS_TOKEN");
  if (!token) return json({ error: "TMDB belum dikonfigurasi pada server." }, 503);

  const url = new URL(req.url);
  const query = (url.searchParams.get("query") || "").trim();
  if (query.length < 2) return json({ error: "Masukkan minimal 2 karakter." }, 400);
  if (query.length > 120) return json({ error: "Kata kunci terlalu panjang." }, 400);

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };

  try {
    const base = "https://api.themoviedb.org/3";
    const [searchResponse, genreResponse] = await Promise.all([
      fetch(`${base}/search/movie?${new URLSearchParams({
        query,
        include_adult: "false",
        language: "id-ID",
        page: "1",
      })}`, { headers }),
      fetch(`${base}/genre/movie/list?language=id-ID`, { headers }),
    ]);

    if (!searchResponse.ok) {
      const detail = await searchResponse.text();
      console.error("TMDB search failed:", searchResponse.status, detail.slice(0, 300));
      return json({ error: "TMDB gagal memproses pencarian film." }, 502);
    }

    const searchData = await searchResponse.json();
    const genreData = genreResponse.ok ? await genreResponse.json() : { genres: [] };
    const genreMap = new Map<number, string>(
      (Array.isArray(genreData.genres) ? genreData.genres : [])
        .map((g: { id: number; name: string }) => [g.id, g.name]),
    );

    const results = (Array.isArray(searchData.results) ? searchData.results : [])
      .slice(0, 12)
      .map((movie: {
        id: number;
        title?: string;
        original_title?: string;
        overview?: string;
        poster_path?: string | null;
        genre_ids?: number[];
        release_date?: string;
      }) => ({
        id: movie.id,
        title: movie.title || movie.original_title || "Tanpa judul",
        overview: movie.overview || "",
        posterUrl: movie.poster_path
          ? `https://image.tmdb.org/t/p/w185${movie.poster_path}`
          : "",
        genres: (Array.isArray(movie.genre_ids) ? movie.genre_ids : [])
          .map((id: number) => genreMap.get(id))
          .filter(Boolean),
        releaseDate: movie.release_date || "",
      }));

    return json({ results });
  } catch (error) {
    console.error("TMDB proxy error:", error);
    return json({ error: "Server pencarian TMDB sedang mengalami gangguan." }, 502);
  }
});
