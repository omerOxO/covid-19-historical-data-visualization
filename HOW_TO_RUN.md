# How to run the COVID-19 Dashboard

The zip already contains the processed data, so you only need **Node.js** to see the dashboard.
Python is only needed if you want to rebuild the data from scratch (Option B).

---

## Option A: just run the dashboard (recommended, about 2 minutes)

### 1. Install Node.js (one time)
Download the **LTS** version from https://nodejs.org and install it with the default options.
To check it worked, open a new terminal (Command Prompt / PowerShell / Terminal) and run:
```
node --version
```
It should print something like `v20.x` or `v22.x`.

### 2. Unzip the project
Extract `covid_viz.zip` anywhere, e.g. `Desktop\covid_viz`.

### 3. Start it

**Windows (easiest):** double-click **`run.bat`** inside the `covid_viz` folder.

**Windows / Mac / Linux (manual):**
```
cd path/to/covid_viz/web
npm install
npm run dev
```
`npm install` takes 1–2 minutes the first time (it needs internet).

### 4. Open it
Open **http://localhost:5173** in your browser (Chrome / Edge / Firefox).
To stop the server, go back to the terminal and press `Ctrl + C`.

---

## Option B: rebuild the data with Python (optional)

Needs **Python 3.10+** from https://www.python.org (on Windows, tick *"Add Python to PATH"* during install).

```
cd path/to/covid_viz
pip install -r requirements.txt
python src/download.py     # downloads ~100 MB of raw CSVs
python src/clean.py        # cleans and merges -> data/processed/covid.parquet
python src/export.py       # analytics + forecasts -> web/public/data/
```
Then start the dashboard as in Option A.

To look at the analysis notebook: `jupyter notebook notebooks/eda.ipynb`

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `'node' / 'npm' is not recognized` | Node.js isn't installed or the terminal was open during install: reinstall Node.js, then open a **new** terminal. |
| `Port 5173 is in use` | Vite picks another port automatically; open the URL it prints in the terminal. |
| Page says **"Data not found"** | The `web/public/data` folder is missing; run Option B. |
| `npm install` fails | Check your internet connection and run it again. |
| Charts are blank | Refresh the page; use a modern browser (not Internet Explorer). |
| `pip` not recognized | Use `python -m pip install -r requirements.txt` instead. |

See `README.md` for what the project does, the data sources and the analysis methods.
