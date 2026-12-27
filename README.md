# Fridge to Feast

**Fridge to Feast** is a full-stack web application that identifies visible ingredients from a fridge photo, lets you review and edit the detected list, recommends recipes ranked by ingredient match percentage, and helps you plan weekly meals with an automated shopping list.

## Features

- **Fridge Photo Scan & Preview**: Drag-and-drop or upload JPG, PNG, or WebP photos (up to 10 MB) with instant preview and server-side validation.
- **Vision AI + Demo Mode**:
  - Uses Google Gemini (`GEMINI_API_KEY`) or OpenAI (`OPENAI_API_KEY`) strictly on the backend so API keys stay off the browser.
  - Never guesses quantities, freshness, or food safety from photos, and highlights uncertain detections for user review.
  - Automatically runs in a clearly labeled **Demo Mode** if no AI key is configured, so you can test the entire app right away.
- **Editable Ingredient Review**: Add, rename, confirm uncertain detections, or remove ingredients before searching.
- **Smart Recipe Matching & Ranking**:
  - Seeded with **38 recipes**, including Indian vegetarian meals (Palak Paneer, Paneer Bhurji, Chana Masala, Yellow Dal Tadka, Aloo Gobi, Kanda Poha, Besan Chilla, etc.), simple breakfasts, and quick everyday dinners.
  - Normalizes ingredient names (e.g., *coriander/dhania -> cilantro*, *curd/dahi -> yogurt*, *capsicum -> bell pepper*, *cottage cheese -> paneer*, plurals, and prep words).
  - Match score formula: `(available required ingredients / total required ingredients) * 100`.
  - Filter by **Vegetarian only** and **Maximum cooking time**.
- **Recipe Details & Weekly Planner**: Save favorite recipes, assign them to **Monday–Sunday** (**Breakfast / Lunch / Dinner**), and generate a **combined shopping list** excluding ingredients already in your fridge.

---

## Project Structure

```text
.
├── backend/                  # Python + FastAPI + SQLAlchemy + PostgreSQL
│   ├── app/
│   │   ├── main.py           # FastAPI entry point & CORS config
│   │   ├── models.py         # PostgreSQL tables (recipes, ingredients, saved, meal_plan)
│   │   ├── seed_data.py      # 38 seeded recipes
│   │   ├── init_db.py        # Standalone DB table creation & seed script
│   │   ├── routers/          # /api/scan-fridge, /api/recipes, /api/meal-plan
│   │   └── services/         # Vision AI/Demo Mode, normalizer, recipe matcher
│   ├── tests/                # Pytest unit & API endpoint tests
│   ├── .env.example
│   ├── render.yaml
│   └── requirements.txt
├── frontend/                 # Next.js (App Router) + TypeScript + Tailwind CSS
│   ├── public/images/recipes/# Local SVG meal illustrations
│   ├── src/app/              # Home, /review, /recipes, /recipes/[id], /planner
│   ├── .env.example
│   └── package.json
└── .env.example
```

---

## Running Locally on a Mac (Beginner Guide)

### 1. Prerequisites

Make sure you have:
- **Node.js** (v18+ — check with `node -v`)
- **Python 3** (check with `python3 --version`)
- **PostgreSQL** (installed via [Postgres.app](https://postgresapp.com/), Homebrew `brew install postgresql@16`, or the official PostgreSQL installer)

### 2. Create the PostgreSQL Database

Start PostgreSQL if it isn't running, then create a database named `fridge_to_feast`:

```bash
createdb -U postgres fridge_to_feast
```

*(If `createdb` asks for a password, enter the password you chose when installing PostgreSQL. If you use Postgres.app or Homebrew without a `postgres` superuser, run `createdb fridge_to_feast` and use your Mac username in `DATABASE_URL`.)*

### 3. Configure & Run the Backend (FastAPI)

Open a terminal in the project root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env` and update `DATABASE_URL` with your PostgreSQL username/password:

```env
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/fridge_to_feast
FRONTEND_ORIGINS=http://localhost:3000
GEMINI_API_KEY=
```

*(Leave `GEMINI_API_KEY=` blank to use Demo Mode, or paste a free Gemini API key from Google AI Studio to scan real fridge photos.)*

Initialize and seed the database (optional — the backend also auto-creates & seeds on startup when `AUTO_INIT_DB=true`):

```bash
python -m app.init_db
```

Start the FastAPI server:

```bash
uvicorn app.main:app --reload --port 8000
```

Verify it is running by visiting [http://localhost:8000/api/health](http://localhost:8000/api/health).

### 4. Configure & Run the Frontend (Next.js)

Open a **second** terminal window in the project root:

```bash
cd frontend
npm install
cp .env.example .env.local
```

Verify `frontend/.env.local` contains:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the Next.js development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser!

---

## Running Tests

### Backend Tests (Pytest)

```bash
cd backend
.venv/bin/pytest -v
```

### Frontend Lint & Production Build Check

```bash
cd frontend
npm run lint
npm run build
```

---

## Deploying to Production (Render + Vercel)

### 1. Deploy the Backend & PostgreSQL on Render

1. Push this repository to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com/), create a **PostgreSQL** database and copy its **Internal Database URL** (or External URL).
3. Create a new **Web Service** on Render connected to your GitHub repo:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Add these **Environment Variables** on the Render Web Service:
   - `DATABASE_URL`: your Render PostgreSQL URL (the app automatically adapts `postgres://` and `postgresql://` for `psycopg`)
   - `AUTO_INIT_DB`: `true`
   - `FRONTEND_ORIGINS`: `http://localhost:3000` *(you will update this with your Vercel URL in Step 3 below)*
   - `GEMINI_API_KEY`: your Gemini API key (optional; omit to keep Demo Mode active)
5. Deploy and note your Render backend URL, e.g. `https://fridge-to-feast-api.onrender.com`.

### 2. Deploy the Frontend on Vercel

1. In the [Vercel Dashboard](https://vercel.com/), click **Add New → Project** and import your GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Add this **Environment Variable** in Vercel:
   - `NEXT_PUBLIC_API_URL`: `https://fridge-to-feast-api.onrender.com` *(your Render backend URL, with no trailing slash)*
4. Deploy and copy your Vercel site URL, e.g. `https://fridge-to-feast.vercel.app`.

### 3. Allow Your Frontend Origin in Render CORS

`ALLOW_VERCEL_ORIGINS=true` is enabled by default so `https://*.vercel.app` deployments (including Vercel preview URLs) work automatically. If you use a custom domain on Vercel, add it to `FRONTEND_ORIGINS` on Render (comma-separated, with `https://` and no trailing slash):

```env
FRONTEND_ORIGINS=https://your-custom-domain.com,https://fridge-to-feast.vercel.app,http://localhost:3000
```

Save changes in Render so the backend restarts with the updated CORS origin.
