# MergeSort Population Analyzer

**Performance Comparison of Recursive and Iterative Merge Sort for Indonesian Population Data**  
Final Project — Analysis of Algorithm Complexity, Telkom University.

---

## 1. Project Description

MergeSort Population Analyzer is an interactive web application designed to sort official Indonesian provincial population data (2015–2020) and empirically compare the execution time and scaling behavior of **Recursive Merge Sort (Top-Down)** and **Iterative Merge Sort (Bottom-Up)**.

Both algorithms share the same theoretical asymptotic time complexity of **$\Theta(n \log n)$** and auxiliary space complexity of **$O(n)$**, while differing in control flow (recursive call stack $O(\log n)$ vs. iterative bottom-up passes $O(1)$ stack space).

---

## 2. Project Structure

```text
merge-sort-population/
│
├── index.html          # Main application layout and sections
├── style.css           # Minimalist academic UI (Black #000000, Off White #F5F5F5, Orange Red #EE4B2B)
├── script.js           # UI controller, DOM rendering, visualization playback, and Chart.js integration
│
├── js/
│   ├── algorithms.js   # Manual Recursive & Iterative Merge Sort, validation, and step generators
│   ├── benchmark.js    # Batched high-resolution performance benchmarking engine
│   └── dataset.js      # CSV parsing, validation, dynamic statistics, filtering, and CSV export
│
├── data/
│   └── population.csv  # Cleaned BPS Indonesian population dataset (204 records, 34 provinces, 2015–2020)
│
└── README.md           # Project documentation
```

---

## 3. Technology Stack

- **HTML5 & CSS3** — Semantic markup, CSS Grid/Flexbox, responsive design
- **Vanilla JavaScript (ES6+)** — Modular client-side architecture with zero backend dependencies
- **Chart.js (v4)** — Interactive performance line charts & PNG export
- **Papa Parse (v5)** — Reliable CSV parsing with custom validation

---

## 4. Installation & Running Locally (VS Code Live Server)

Because the application fetches `data/population.csv` via `fetch()`, opening `index.html` directly via `file://` may be blocked by browser CORS policies. Serve the folder over HTTP:

1. Open the `merge-sort-population/` folder in **Visual Studio Code**.
2. Install the **Live Server** extension (by Ritwick Dey) if not already installed.
3. Right-click `index.html` and select **Open with Live Server**.
4. The application will open at `http://127.0.0.1:5500/index.html`.

Alternatively, using any static HTTP server (e.g., `npx serve .` or `python -m http.server 8000`).

---

## 5. Dataset Information

- **Source:** Badan Pusat Statistik (BPS) — *Jumlah Penduduk Hasil Proyeksi Menurut Provinsi dan Jenis Kelamin* ([https://www.bps.go.id/](https://www.bps.go.id/))
- **Total Records:** 204
- **Total Provinces:** 34
- **Period:** 2015–2020 (34 records per year)
- **Columns:** `region,year,population` (population unit is individual persons)
- **Integrity:** All statistics are computed dynamically from the loaded CSV; original records are never modified during filtering or sorting.

---

## 6. Algorithm Implementation Overview

Both algorithms are implemented manually in `js/algorithms.js` without `Array.prototype.sort()` or `Array.prototype.toSorted()`, and share the same stable `merge()` helper:

- **Recursive Merge Sort (`recursiveMergeSort`):** Top-Down divide-and-conquer following $T(n) = 2T(n/2) + \Theta(n)$ without early-exit optimization.
- **Iterative Merge Sort (`iterativeMergeSort`):** Bottom-Up passes starting at subarray size `1`, merging adjacent pairs and doubling subarray size (`1 -> 2 -> 4 -> 8 -> ...`) until sorted.
- **Stability & Verification:** Preserves relative order for equal population keys and verifies sorted order, record count, multiset integrity, and identical output between both algorithms.

---

## 7. Benchmarking Methodology

Implemented in `js/benchmark.js` using `performance.now()`:

1. **Warm-up Runs:** Both algorithms are warmed up before measured batches.
2. **Pre-cloned Inputs:** Fresh array copies are prepared strictly outside `performance.now()` intervals.
3. **Adaptive Batching:** Small inputs ($n \le 204$) execute in microseconds, so each trial runs an adaptive number of sorting executions per batch and divides total elapsed time by batch size.
4. **Alternating Execution Order:** Even and odd trials alternate which algorithm executes first to reduce systematic bias.
5. **Descriptive Statistics:** Reports mean, min, max, median, and standard deviation across at least 10 measured batches per input size.
6. **Non-blocking Execution:** Yields to the browser event loop between steps to keep the UI and progress bar responsive.

---

## 8. Deployment Instructions

This is a 100% static website and can be deployed directly without build steps:

### Vercel
1. Push the `merge-sort-population/` directory to a GitHub repository.
2. Import the repository in [Vercel](https://vercel.com/).
3. Set Framework Preset to **Other** and Root Directory to `./` (or `merge-sort-population` if in a monorepo).
4. Click **Deploy**.

### GitHub Pages
1. Push the project files to a GitHub repository.
2. Go to **Settings > Pages**.
3. Select the `main` branch and `/ (root)` folder, then save.
