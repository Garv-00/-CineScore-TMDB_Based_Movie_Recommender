# CineScore UI: setup

Step by step, from a fresh clone to the app running at http://localhost:8080.

## 1. Requirements

| Tool | Version |
|---|---|
| Python | 3.11 or newer |
| Node.js | 20.19 or newer (Vite 7) |
| RAM | about 2 GB free (the server holds ~1 GB) |
| Disk | about 1.5 GB for the data |

## 2. Get the data

Everything goes in `ui/backend/data/`, which git ignores. Create it if it doesn't exist.

**a) Model and retriever files** (from `Needed_zip.zip`). Unzip, then move the files directly into `ui/backend/data/`:

```
ui/backend/data/
├── tmdb_catalog.csv
├── tmdb_embeddings.npy
├── movie_neighbors.npy
├── semantic_pairs.parquet
├── tfidf_pairs.parquet
├── kion_collaborative_pairs.parquet
├── movielens_collaborative_pairs.parquet
├── kion_user_history.csv
└── kion_test.csv            (only needed to train the ranker)
```

The zip's other files aren't used: `movielens_candidates.csv`, the `*_pairs.csv` copies, `cinescore_final*`,
`movielens_test.csv`, `popular_movies.parquet`, `movie_similarities.npy` and `execution.log`.

**b) MovieLens genome** (from the shared Drive folder, MovieLens 20M). Put these 3 files in `ui/backend/data/movielens/`:

```
ui/backend/data/movielens/
├── genome-scores.csv   (~324 MB)
├── genome-tags.csv
└── links.csv
```

The first server start turns them into `movielens/genome.npz`. This takes about 8 seconds and only happens once.

## 3. Backend

```bash
cd ui/backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## 4. Train the ranker (once, about 2 minutes)

```bash
python train_ranker.py
```

This writes `data/model/ranker.txt` and `data/model/metrics.json`. The server won't start without `ranker.txt`.

## 5. Frontend

```bash
cd ../frontend
npm install
npm run build                      # creates frontend/dist, which the backend serves
```

## 6. Run

```bash
cd ../backend
fastapi run main.py --port 8000
```

Open http://localhost:8000.

### While editing the UI (hot reload)

Use two terminals:

```bash
# terminal 1
cd ui/backend && fastapi dev main.py --port 8000

# terminal 2
cd ui/frontend && npm run dev      # http://localhost:5173, forwards /api to port 8000
```

If you change the backend port, also change the proxy target in `frontend/vite.config.js`.

## 7. Tests

```bash
cd ui/backend
pip install pytest
pytest test_api.py
```

## 8. Docker (optional)

```bash
cd ui
docker build -t cinescore-ui .
docker run -p 8080:8000 -v "$PWD/backend/data:/data" cinescore-ui
```

Train the ranker (step 4) before you run the container, because the container reads `data/model/ranker.txt` from the
mounted folder.

## Troubleshooting

| Problem | Fix |
|---|---|
| `address already in use` | Another app is using that port. Use a different one: `--port 8090`. |
| `FileNotFoundError: .../model/ranker.txt` | Run step 4. |
| `FileNotFoundError` for a data file | Check the file names and folders in step 2. |
| `genome cache was built for a different catalog` | Delete `data/movielens/genome.npz` and restart. |
| `module 'numpy' has no attribute 'bitwise_count'` | numpy is too old: `pip install -U "numpy>=2"`. |
| The page loads but shows nothing | Check that `frontend/dist` exists (step 5) and restart the server. |
| No "Light up movies about" buttons | That film isn't in the MovieLens genome (it covers films up to 2015). |
