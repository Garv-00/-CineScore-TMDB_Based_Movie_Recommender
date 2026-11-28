# CineScore UI

A FastAPI backend and a React (Vite) frontend that show the CineScore pipeline working on every search:

```
movie name → name match (03_interactive.py logic) → semantic · TF-IDF · collaborative retrievers
           → merged candidate pool → LambdaMART ranker (17 features) → top-k
```

The page is built for normal users. Search a movie you liked and you get:
- a card for that movie
- your picks, each with plain-language reasons ("Same director", "Fans also watched")
- a "How we found these" pipeline
- the candidate web, which shows every film the three finders came up with
- a movie map of all 9,964 films, which can light up by any MovieLens genome tag of the searched movie

## Data

Put these in `backend/data/` (or point `CINESCORE_DATA_DIR` at them):

| File | Used for |
|---|---|
| `tmdb_catalog.csv` | titles, genres, keywords, cast, director, votes (features + info) |
| `tmdb_embeddings.npy`, `movie_neighbors.npy` | movie map (2-D projection + faint nearest-neighbour links), embedding-cosine feature |
| `semantic_pairs.parquet`, `tfidf_pairs.parquet` | content retrievers, top 50 per film |
| `kion_collaborative_pairs.parquet`, `movielens_collaborative_pairs.parquet` | collaborative retriever |
| `kion_user_history.csv`, `kion_test.csv` | training groups for the ranker, KION popularity feature |
| `movielens/genome-scores.csv`, `genome-tags.csv`, `links.csv` (ml-20m) | tag genome panels; cached to `movielens/genome.npz` on first start (~8 s) |

The old `cinescore_final.txt` model isn't used. It was trained on only `tmdb_id` and `source`, so its scores don't
depend on the query film.

## Train the ranker (once, about 2 minutes)

```bash
cd backend
pip install -r requirements.txt
python train_ranker.py        # writes data/model/ranker.txt + metrics.json
```

Task: for a KION user, the seed is their latest watch and the target is their held-out next watch. The ranker orders
the merged pool for that seed. Users are split 80/10/10 by id. Results on the 6,000 test users:

| | NDCG@10 | Recall@10 |
|---|---|---|
| LambdaMART ranker | 0.086 | 0.134 |
| popularity only | 0.063 | 0.106 |
| collaborative only | 0.028 | 0.050 |
| TF-IDF only | 0.024 | 0.036 |
| semantic only | 0.022 | 0.033 |

The retriever pool contains the next film for 21% of users, which caps every number above. These can't be compared
with the README's 0.8366. That figure was the old model's validation NDCG on its own sampled groups, not an
end-to-end metric.

## Run

```bash
cd backend && fastapi dev main.py            # API on :8000
cd frontend && npm install && npm run dev    # UI on :5173, /api is proxied to :8000
```

Tests: `cd backend && pytest test_api.py`

## Deploy

One container serves the API and the built UI. Mount the data folder, including `model/`:

```bash
docker build -t cinescore-ui .
docker run -p 8000:8000 -v $PWD/backend/data:/data cinescore-ui
```

The server holds about 1 GB in memory. Without Docker: `npm run build` in `frontend/`, then `fastapi run main.py` in
`backend/`.

## API

- `GET /api/recommend?q=&k=`: the matched film (with genome tags), retriever counts, the full ranked pool and the top-k with features
- `GET /api/search?q=`: type-ahead
- `GET /api/tag/{id}`: one genome tag's relevance for every film (colours the map)
- `GET /api/space`: 2-D projection and nearest neighbour of every film for the map
