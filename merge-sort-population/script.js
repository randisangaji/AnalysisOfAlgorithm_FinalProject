/**
 * script.js
 * UI controller connecting dataset management, Sorting Laboratory,
 * interactive Merge Sort visualization, Performance Benchmarking, and Chart.js rendering.
 */

(function () {
  'use strict';

  const {
    loadDataset,
    parseCSV,
    validateDataset,
    computeDatasetStats,
    filterDataset,
    formatPopulation,
    recordsToCSV,
    downloadCSV,
  } = window.DatasetModule;

  const {
    recursiveMergeSort,
    iterativeMergeSort,
    validateSortedOutput,
    compareAlgorithmResults,
    generateRecursiveSteps,
    generateIterativeSteps,
  } = window.AlgorithmsModule;

  const {
    getValidInputSizes,
    runBenchmark,
    computePerformanceSummary,
    benchmarkResultsToCSV,
  } = window.BenchmarkModule;

  // =========================================================================
  // Application State
  // =========================================================================
  const state = {
    originalRecords: [],
    datasetStats: null,
    rawDefaultCsv: '',
    // Dataset Explorer pagination
    dsFiltered: [],
    dsPage: 1,
    dsRowsPerPage: 20,
    // Sorting Lab state
    sortInputSlice: [],
    sortResultRecords: [],
    sortPage: 1,
    sortRowsPerPage: 20,
    // Visualization state
    vizSteps: [],
    vizStepIndex: 0,
    vizTimer: null,
    // Benchmark state
    benchmarkResults: [],
    benchmarkCancelToken: { cancelled: false },
    mainChart: null,
    normalizedChart: null,
  };

  // =========================================================================
  // DOM Helpers
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  function showAlert(message, isError = true) {
    const alertEl = $('globalAlert');
    const msgEl = $('globalAlertMessage');
    msgEl.textContent = message;
    alertEl.style.backgroundColor = isError ? '#EE4B2B' : '#000000';
    alertEl.classList.remove('hidden');
  }

  function hideAlert() {
    $('globalAlert').classList.add('hidden');
  }

  function createCell(text, className = '') {
    const td = document.createElement('td');
    td.textContent = String(text);
    if (className) td.className = className;
    return td;
  }

  // =========================================================================
  // Navigation & Scroll Spy
  // =========================================================================
  function initNavigation() {
    const navToggle = $('navToggle');
    const navLinksContainer = $('navLinks');
    const navLinks = document.querySelectorAll('.nav-link');

    navToggle.addEventListener('click', () => {
      const isOpen = navLinksContainer.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        navLinksContainer.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
        navLinks.forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
      });
    });

    const sections = document.querySelectorAll('main section[id]');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach((l) => {
              l.classList.toggle('active', l.getAttribute('data-section') === id);
            });
          }
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );

    sections.forEach((sec) => observer.observe(sec));
  }

  // =========================================================================
  // Dataset Management & Explorer Table
  // =========================================================================
  function applyLoadedDataset(records, stats, rawCsv = '') {
    state.originalRecords = records;
    state.datasetStats = stats;
    if (rawCsv) state.rawDefaultCsv = rawCsv;

    // Update Hero Stats
    $('heroStatRecords').textContent = formatPopulation(stats.totalRecords);
    $('heroStatProvinces').textContent = formatPopulation(stats.totalProvinces);
    $('heroStatYears').textContent =
      stats.minYear === stats.maxYear
        ? String(stats.minYear)
        : `${stats.minYear}–${stats.maxYear}`;

    // Update Dataset Section Stats
    $('dsStatTotalRecords').textContent = formatPopulation(stats.totalRecords);
    $('dsStatTotalProvinces').textContent = formatPopulation(stats.totalProvinces);
    $('dsStatYears').textContent =
      stats.minYear === stats.maxYear
        ? String(stats.minYear)
        : `${stats.minYear}–${stats.maxYear}`;
    $('dsStatPerYear').textContent = stats.recordsPerYearLabel;

    // Populate Dynamic Year Dropdowns (Dataset, Sorting, Benchmark)
    populateYearSelect($('datasetYearFilter'), stats.years, 'All Years');
    populateYearSelect($('sortYearSelect'), stats.years, 'All Years');
    populateYearSelect($('benchYearSelect'), stats.years, 'All Years (Full Dataset)');

    state.dsPage = 1;
    displayDataset();
    updateSortingSizeOptions();
    updateBenchmarkSizeCheckboxes();
    rebuildVisualization();
  }

  function populateYearSelect(selectEl, years, allLabel) {
    const previousValue = selectEl.value;
    selectEl.innerHTML = '';

    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = allLabel;
    selectEl.appendChild(allOpt);

    years.forEach((yr) => {
      const opt = document.createElement('option');
      opt.value = String(yr);
      opt.textContent = String(yr);
      selectEl.appendChild(opt);
    });

    if (previousValue && (previousValue === 'ALL' || years.includes(Number(previousValue)))) {
      selectEl.value = previousValue;
    } else {
      selectEl.value = 'ALL';
    }
  }

  function displayDataset() {
    const search = $('datasetSearchInput').value;
    const year = $('datasetYearFilter').value;
    state.dsRowsPerPage = Number($('datasetRowsPerPage').value) || 20;

    state.dsFiltered = filterDataset(state.originalRecords, { year, search });
    const total = state.dsFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.dsRowsPerPage));
    if (state.dsPage > totalPages) state.dsPage = totalPages;

    $('datasetRemainingCount').textContent = `Showing ${formatPopulation(total)} record${total === 1 ? '' : 's'}`;

    const tbody = $('datasetTableBody');
    tbody.innerHTML = '';

    if (total === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'table-empty';
      td.textContent = 'No records match the selected year or province search.';
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      const start = (state.dsPage - 1) * state.dsRowsPerPage;
      const end = Math.min(start + state.dsRowsPerPage, total);

      for (let i = start; i < end; i++) {
        const rec = state.dsFiltered[i];
        const tr = document.createElement('tr');
        tr.appendChild(createCell(i + 1, 'col-num mono'));
        tr.appendChild(createCell(rec.region));
        tr.appendChild(createCell(rec.year, 'col-year mono'));
        tr.appendChild(createCell(formatPopulation(rec.population), 'col-pop'));
        tbody.appendChild(tr);
      }
    }

    $('datasetPaginationInfo').textContent = `Page ${state.dsPage} of ${totalPages}`;
    $('dsPrevPageBtn').disabled = state.dsPage <= 1;
    $('dsNextPageBtn').disabled = state.dsPage >= totalPages;
  }

  async function initDefaultDataset() {
    try {
      const { records, stats, rawCsv } = await loadDataset();
      applyLoadedDataset(records, stats, rawCsv);
      hideAlert();
    } catch (err) {
      showAlert(`Dataset Load Error: ${err.message}. Ensure the site is served via Live Server or HTTP.`, true);
      $('datasetTableBody').innerHTML = '';
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'table-empty';
      td.textContent = err.message;
      tr.appendChild(td);
      $('datasetTableBody').appendChild(tr);
    }
  }

  function handleCsvUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const csvText = e.target.result;
        const { rows, headers } = parseCSV(csvText);
        const validation = validateDataset(rows, headers);

        if (!validation.valid) {
          showAlert(validation.error, true);
          return;
        }

        applyLoadedDataset(validation.records, validation.stats);
        showAlert(`Uploaded "${file.name}" successfully (${validation.records.length} records).`, false);
      } catch (err) {
        showAlert(`Invalid CSV file: ${err.message}`, true);
      } finally {
        event.target.value = '';
      }
    };
    reader.onerror = () => {
      showAlert('Failed to read uploaded CSV file.', true);
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // Sorting Laboratory
  // =========================================================================
  function getSortingFilteredPool() {
    const year = $('sortYearSelect').value;
    return filterDataset(state.originalRecords, { year });
  }

  function updateSortingSizeOptions() {
    const pool = getSortingFilteredPool();
    const maxN = pool.length;
    const validSizes = getValidInputSizes(maxN);
    const select = $('sortSizeSelect');
    const prev = Number(select.value);

    select.innerHTML = '';
    validSizes.forEach((size) => {
      const opt = document.createElement('option');
      opt.value = String(size);
      opt.textContent = `${size} record${size === 1 ? '' : 's'}`;
      select.appendChild(opt);
    });

    if (validSizes.includes(prev)) {
      select.value = String(prev);
    } else if (validSizes.length > 0) {
      select.value = String(validSizes[validSizes.length - 1]);
    }

    $('sortCustomSizeInput').max = String(maxN);
    $('sortMaxAvailableHint').textContent = `Max available: ${maxN} records`;
  }

  function executeSortingLab(forceCompareBoth = false) {
    const pool = getSortingFilteredPool();
    if (pool.length === 0) {
      showAlert('No records match the selected year in Sorting Laboratory.', true);
      return;
    }

    const customVal = $('sortCustomSizeInput').value.trim();
    const n = customVal !== '' ? Number(customVal) : Number($('sortSizeSelect').value);

    if (!Number.isInteger(n) || n < 1) {
      showAlert('Please enter a valid positive integer for input size.', true);
      return;
    }
    if (n > pool.length) {
      showAlert(`Input size (${n}) exceeds available records (${pool.length}) for the selected dataset.`, true);
      return;
    }

    const mode = forceCompareBoth ? 'both' : $('sortAlgorithmSelect').value;
    if (forceCompareBoth) {
      $('sortAlgorithmSelect').value = 'both';
    }
    const order = $('sortOrderSelect').value;
    const inputSubset = pool.slice(0, n);

    state.sortInputSlice = inputSubset;
    state.sortPage = 1;

    let recTimeMs = 0;
    let itTimeMs = 0;
    let recSorted = null;
    let itSorted = null;

    if (mode === 'recursive' || mode === 'both') {
      const clone = inputSubset.slice();
      const t0 = performance.now();
      recSorted = recursiveMergeSort(clone, order);
      const t1 = performance.now();
      recTimeMs = Math.max(0, t1 - t0);
    }

    if (mode === 'iterative' || mode === 'both') {
      const clone = inputSubset.slice();
      const t0 = performance.now();
      itSorted = iterativeMergeSort(clone, order);
      const t1 = performance.now();
      itTimeMs = Math.max(0, t1 - t0);
    }

    // Correctness Validation (strictly outside timed block)
    const primarySorted = recSorted || itSorted;
    const valRec = recSorted ? validateSortedOutput(recSorted, inputSubset, order) : { valid: true, orderPassed: true, integrityPassed: true };
    const valIt = itSorted ? validateSortedOutput(itSorted, inputSubset, order) : { valid: true, orderPassed: true, integrityPassed: true };

    const orderPassed = valRec.orderPassed && valIt.orderPassed;
    const integrityPassed = valRec.integrityPassed && valIt.integrityPassed;
    const allPassed = valRec.valid && valIt.valid;

    if (!allPassed) {
      showAlert(valRec.error || valIt.error || 'Sorting validation failed.', true);
    } else {
      hideAlert();
    }

    // Update Summary Metadata
    $('resAlgorithmLabel').textContent =
      mode === 'both'
        ? 'Recursive & Iterative'
        : mode === 'recursive'
        ? 'Recursive Merge Sort'
        : 'Iterative Merge Sort';
    $('resOrderLabel').textContent = order === 'asc' ? 'Ascending' : 'Descending';
    $('resInputSizeLabel').textContent = String(n);

    if (mode === 'both') {
      $('resExecTimeLabel').textContent = `Rec: ${recTimeMs.toFixed(4)} ms | Iter: ${itTimeMs.toFixed(4)} ms`;
    } else if (mode === 'recursive') {
      $('resExecTimeLabel').textContent = `${recTimeMs.toFixed(4)} ms`;
    } else {
      $('resExecTimeLabel').textContent = `${itTimeMs.toFixed(4)} ms`;
    }

    $('resStatusLabel').textContent = allPassed ? 'Completed' : 'Failed';

    // Verification Badges
    const orderBadge = $('verifOrderBadge');
    orderBadge.textContent = orderPassed ? 'Passed' : 'Failed';
    orderBadge.className = `verification-badge ${orderPassed ? 'passed' : 'failed'}`;

    const integrityBadge = $('verifIntegrityBadge');
    integrityBadge.textContent = integrityPassed ? 'Passed' : 'Failed';
    integrityBadge.className = `verification-badge ${integrityPassed ? 'passed' : 'failed'}`;

    const compareRow = $('verifCompareRow');
    const compareBadge = $('verifCompareBadge');
    if (mode === 'both') {
      compareRow.classList.remove('hidden');
      const cmp = compareAlgorithmResults(recSorted, itSorted);
      compareBadge.textContent = cmp.identical ? 'Identical' : `Mismatch at #${cmp.mismatchIndex}`;
      compareBadge.className = `verification-badge ${cmp.identical ? 'passed' : 'failed'}`;
    } else {
      compareRow.classList.add('hidden');
    }

    state.sortResultRecords = primarySorted;
    $('sortingResultsContainer').classList.remove('hidden');
    renderSortingComparisonTables();
  }

  function renderSortingComparisonTables() {
    const total = state.sortResultRecords.length;
    const totalPages = Math.max(1, Math.ceil(total / state.sortRowsPerPage));
    if (state.sortPage > totalPages) state.sortPage = totalPages;

    const start = (state.sortPage - 1) * state.sortRowsPerPage;
    const end = Math.min(start + state.sortRowsPerPage, total);

    const inputBody = $('inputSliceTableBody');
    const sortedBody = $('sortedResultTableBody');
    inputBody.innerHTML = '';
    sortedBody.innerHTML = '';

    for (let i = start; i < end; i++) {
      const orig = state.sortInputSlice[i];
      const trOrig = document.createElement('tr');
      trOrig.appendChild(createCell(i + 1, 'col-num mono'));
      trOrig.appendChild(createCell(orig.region));
      trOrig.appendChild(createCell(orig.year, 'col-year mono'));
      trOrig.appendChild(createCell(formatPopulation(orig.population), 'col-pop'));
      inputBody.appendChild(trOrig);

      const sorted = state.sortResultRecords[i];
      const trSort = document.createElement('tr');
      trSort.appendChild(createCell(i + 1, 'col-num mono'));
      trSort.appendChild(createCell(sorted.region));
      trSort.appendChild(createCell(sorted.year, 'col-year mono'));
      trSort.appendChild(createCell(formatPopulation(sorted.population), 'col-pop'));
      sortedBody.appendChild(trSort);
    }

    $('sortedPaginationInfo').textContent = `Page ${state.sortPage} of ${totalPages}`;
    $('sortedPrevBtn').disabled = state.sortPage <= 1;
    $('sortedNextBtn').disabled = state.sortPage >= totalPages;
  }

  function resetSortingLab() {
    $('sortAlgorithmSelect').value = 'both';
    $('sortYearSelect').value = 'ALL';
    $('sortOrderSelect').value = 'asc';
    $('sortCustomSizeInput').value = '';
    updateSortingSizeOptions();
    $('sortingResultsContainer').classList.add('hidden');
    state.sortInputSlice = [];
    state.sortResultRecords = [];
  }

  // =========================================================================
  // Algorithm Visualization
  // =========================================================================
  function stopVisualizationPlayback() {
    if (state.vizTimer) {
      clearInterval(state.vizTimer);
      state.vizTimer = null;
    }
    $('vizPlayBtn').disabled = false;
    $('vizPauseBtn').disabled = true;
  }

  function rebuildVisualization() {
    stopVisualizationPlayback();
    if (state.originalRecords.length === 0) return;

    let count = Number($('vizCountInput').value) || 10;
    if (count < 5) count = 5;
    if (count > 20) count = 20;
    count = Math.min(count, state.originalRecords.length);
    $('vizCountInput').value = String(count);

    const algo = $('vizAlgoSelect').value;
    const order = $('sortOrderSelect').value || 'asc';
    const subset = state.originalRecords.slice(0, count);

    state.vizSteps =
      algo === 'recursive'
        ? generateRecursiveSteps(subset, order)
        : generateIterativeSteps(subset, order);
    state.vizStepIndex = 0;

    renderVisualizationStep();
  }

  function renderVisualizationStep() {
    if (state.vizSteps.length === 0) return;

    const step = state.vizSteps[state.vizStepIndex];
    $('vizPhaseBadge').textContent = step.phase;
    $('vizStepDescription').textContent = step.description;
    $('vizStepCounter').textContent = `Step ${state.vizStepIndex + 1} / ${state.vizSteps.length}`;

    const stage = $('vizStage');
    stage.innerHTML = '';

    let maxPop = 1;
    for (let i = 0; i < step.array.length; i++) {
      if (step.array[i].population > maxPop) maxPop = step.array[i].population;
    }

    const [rangeStart, rangeEnd] = step.range || [-1, -1];
    const isAccentPhase = step.phase === 'MERGE' || step.phase === 'BASE_CASE' || step.phase === 'COMPLETE';

    for (let i = 0; i < step.array.length; i++) {
      const rec = step.array[i];
      const pct = Math.max(10, Math.round((rec.population / maxPop) * 100));

      const col = document.createElement('div');
      col.className = 'viz-bar-col';

      const valEl = document.createElement('span');
      valEl.className = 'viz-bar-val';
      valEl.textContent = `${(rec.population / 1e6).toFixed(1)}M`;

      const barEl = document.createElement('div');
      barEl.className = 'viz-bar';
      barEl.style.height = `${pct}%`;

      if (i >= rangeStart && i <= rangeEnd) {
        barEl.classList.add(isAccentPhase ? 'is-accent' : 'is-range');
      }

      const labelEl = document.createElement('span');
      labelEl.className = 'viz-bar-label';
      labelEl.title = `${rec.region} (${rec.year}): ${formatPopulation(rec.population)}`;
      labelEl.textContent = rec.region.split(' ')[0];

      col.appendChild(valEl);
      col.appendChild(barEl);
      col.appendChild(labelEl);
      stage.appendChild(col);
    }

    $('vizPrevBtn').disabled = state.vizStepIndex <= 0;
    $('vizNextBtn').disabled = state.vizStepIndex >= state.vizSteps.length - 1;
  }

  function playVisualization() {
    if (state.vizSteps.length === 0) return;
    if (state.vizStepIndex >= state.vizSteps.length - 1) {
      state.vizStepIndex = 0;
    }

    $('vizPlayBtn').disabled = true;
    $('vizPauseBtn').disabled = false;

    const speedMs = Number($('vizSpeedRange').value) || 600;
    state.vizTimer = setInterval(() => {
      if (state.vizStepIndex < state.vizSteps.length - 1) {
        state.vizStepIndex++;
        renderVisualizationStep();
      } else {
        stopVisualizationPlayback();
      }
    }, speedMs);
  }

  // =========================================================================
  // Performance Benchmark & Chart.js
  // =========================================================================
  function getBenchmarkFilteredPool() {
    const year = $('benchYearSelect').value;
    return filterDataset(state.originalRecords, { year });
  }

  function updateBenchmarkSizeCheckboxes() {
    const pool = getBenchmarkFilteredPool();
    const validSizes = getValidInputSizes(pool.length);
    const container = $('benchSizesCheckboxes');
    container.innerHTML = '';

    validSizes.forEach((size) => {
      const label = document.createElement('label');
      label.className = 'size-chip';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = String(size);
      cb.checked = true;

      const text = document.createTextNode(String(size));
      label.appendChild(cb);
      label.appendChild(text);
      container.appendChild(label);
    });
  }

  async function executeBenchmark() {
    const pool = getBenchmarkFilteredPool();
    if (pool.length === 0) {
      showAlert('No records available for the selected benchmark dataset.', true);
      return;
    }

    const checkedBoxes = document.querySelectorAll('#benchSizesCheckboxes input[type="checkbox"]:checked');
    const selectedSizes = Array.from(checkedBoxes).map((cb) => Number(cb.value));
    if (selectedSizes.length === 0) {
      showAlert('Please select at least one input size to benchmark.', true);
      return;
    }

    const trials = Number($('benchTrialsInput').value);
    if (!Number.isInteger(trials) || trials < 1) {
      showAlert('Number of trials must be a positive integer (recommended >= 10).', true);
      return;
    }

    const order = $('benchOrderSelect').value;
    state.benchmarkCancelToken = { cancelled: false };

    $('runBenchmarkBtn').disabled = true;
    $('cancelBenchmarkBtn').classList.remove('hidden');
    $('benchmarkProgressWrap').classList.remove('hidden');
    $('benchmarkProgressBar').style.width = '0%';
    $('benchmarkProgressPercent').textContent = '0%';
    $('benchmarkProgressText').textContent = 'Warming up & initializing trials...';

    try {
      const { results, cancelled } = await runBenchmark({
        dataset: pool,
        inputSizes: selectedSizes,
        trials,
        order,
        algorithms: {
          recursiveMergeSort,
          iterativeMergeSort,
          validateSortedOutput,
          compareAlgorithmResults,
        },
        cancelToken: state.benchmarkCancelToken,
        onProgress: ({ currentStep, totalSteps, currentSize, percent }) => {
          $('benchmarkProgressBar').style.width = `${percent}%`;
          $('benchmarkProgressPercent').textContent = `${percent}%`;
          $('benchmarkProgressText').textContent = `Testing n = ${currentSize} (${currentStep}/${totalSteps})...`;
        },
      });

      if (cancelled) {
        showAlert('Benchmark was cancelled by user.', false);
        return;
      }

      state.benchmarkResults = results;
      hideAlert();
      renderBenchmarkResults(results);
    } catch (err) {
      showAlert(`Benchmark Error: ${err.message}`, true);
    } finally {
      $('runBenchmarkBtn').disabled = false;
      $('cancelBenchmarkBtn').classList.add('hidden');
    }
  }

  function renderBenchmarkResults(results) {
    if (!results || results.length === 0) return;

    $('benchmarkResultsArea').classList.remove('hidden');

    // Summary
    const summary = computePerformanceSummary(results);
    if (summary) {
      $('sumMaxNLabel').textContent = String(summary.maxInputSize);
      $('sumFastestAlgo').textContent = summary.fastestAtMax;
      $('sumRecMaxMs').textContent = `${summary.recursiveAtMaxMs.toFixed(6)} ms`;
      $('sumItMaxMs').textContent = `${summary.iterativeAtMaxMs.toFixed(6)} ms`;
      $('sumAbsDiff').textContent = `${summary.absoluteDiffMs.toFixed(6)} ms`;
      $('sumPctDiff').textContent = `${summary.percentageDiff.toFixed(2)}%`;
      $('sumSizesCount').textContent = String(summary.inputSizesCount);
      $('sumTotalTrials').textContent = String(summary.totalTrials);
      $('sumMaxSizeTested').textContent = String(summary.maxInputSize);
      $('perfInterpretationText').textContent = summary.interpretation;
    }

    // Main Table
    const tbody = $('benchmarkTableBody');
    const statsBody = $('benchmarkStatsTableBody');
    tbody.innerHTML = '';
    statsBody.innerHTML = '';

    results.forEach((r) => {
      const tr = document.createElement('tr');
      tr.appendChild(createCell(r.inputSize, 'col-num mono'));
      tr.appendChild(createCell(r.recursiveAverageMs.toFixed(6), 'col-pop'));
      tr.appendChild(createCell(r.iterativeAverageMs.toFixed(6), 'col-pop'));
      tr.appendChild(createCell(r.differenceMs.toFixed(6), 'col-pop'));

      const winnerTd = document.createElement('td');
      const pill = document.createElement('span');
      pill.textContent = r.fasterAlgorithm;
      pill.className = 'winner-pill ' + (
        r.fasterAlgorithm === 'Recursive Merge Sort'
          ? 'winner-recursive'
          : r.fasterAlgorithm === 'Iterative Merge Sort'
          ? 'winner-iterative'
          : 'winner-tie'
      );
      winnerTd.appendChild(pill);
      tr.appendChild(winnerTd);
      tbody.appendChild(tr);

      // Detailed Dispersion Row
      const sTr = document.createElement('tr');
      sTr.appendChild(createCell(r.inputSize, 'mono'));
      sTr.appendChild(createCell(`${r.trials} x ${r.executionsPerBatch}`, 'mono'));
      sTr.appendChild(createCell(`${r.recursiveStats.min.toFixed(5)} / ${r.recursiveStats.max.toFixed(5)}`, 'mono'));
      sTr.appendChild(createCell(`${r.recursiveStats.median.toFixed(5)} ± ${r.recursiveStats.stdDev.toFixed(5)}`, 'mono'));
      sTr.appendChild(createCell(`${r.iterativeStats.min.toFixed(5)} / ${r.iterativeStats.max.toFixed(5)}`, 'mono'));
      sTr.appendChild(createCell(`${r.iterativeStats.median.toFixed(5)} ± ${r.iterativeStats.stdDev.toFixed(5)}`, 'mono'));
      statsBody.appendChild(sTr);
    });

    renderPerformanceChart(results);
  }

  /**
   * Render Chart.js line graphs with Off White (#F5F5F5) background,
   * Black (#000000) for Recursive, and Orange Red (#EE4B2B) for Iterative.
   */
  function renderPerformanceChart(results) {
    if (typeof window.Chart === 'undefined') {
      showAlert('Chart.js failed to load. Check your internet connection.', true);
      return;
    }

    const offWhiteBackgroundPlugin = {
      id: 'offWhiteCanvasBg',
      beforeDraw: (chart) => {
        const ctx = chart.canvas.getContext('2d');
        ctx.save();
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#F5F5F5';
        ctx.fillRect(0, 0, chart.width, chart.height);
        ctx.restore();
      },
    };

    const recPoints = results.map((r) => ({ x: r.inputSize, y: r.recursiveAverageMs }));
    const itPoints = results.map((r) => ({ x: r.inputSize, y: r.iterativeAverageMs }));

    if (state.mainChart) state.mainChart.destroy();
    const ctxMain = $('performanceChartCanvas').getContext('2d');

    state.mainChart = new window.Chart(ctxMain, {
      type: 'line',
      data: {
        datasets: [
          {
            label: 'Recursive Merge Sort (Top-Down)',
            data: recPoints,
            borderColor: '#000000',
            backgroundColor: '#000000',
            borderWidth: 2.5,
            pointRadius: 4.5,
            pointHoverRadius: 7,
            tension: 0.15,
          },
          {
            label: 'Iterative Merge Sort (Bottom-Up)',
            data: itPoints,
            borderColor: '#EE4B2B',
            backgroundColor: '#EE4B2B',
            borderWidth: 2.5,
            pointRadius: 4.5,
            pointHoverRadius: 7,
            tension: 0.15,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false },
        plugins: {
          title: {
            display: true,
            text: 'Input Size vs. Running Time',
            color: '#000000',
            font: { family: 'Inter', size: 15, weight: 'bold' },
          },
          legend: {
            labels: {
              color: '#000000',
              font: { family: 'Inter', size: 12, weight: '600' },
            },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y.toFixed(6)} ms`,
            },
          },
        },
        scales: {
          x: {
            type: 'linear',
            title: {
              display: true,
              text: 'Input Size (n)',
              color: '#000000',
              font: { family: 'Inter', size: 12, weight: 'bold' },
            },
            ticks: { color: '#000000' },
            grid: { color: 'rgba(0,0,0,0.08)' },
          },
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Average Running Time (ms)',
              color: '#000000',
              font: { family: 'Inter', size: 12, weight: 'bold' },
            },
            ticks: {
              color: '#000000',
              callback: (val) => Number(val).toFixed(4),
            },
            grid: { color: 'rgba(0,0,0,0.08)' },
          },
        },
      },
      plugins: [offWhiteBackgroundPlugin],
    });

    // Secondary Normalized Ratio Chart: Time / (n log2(n)), excluding n = 1
    const normResults = results.filter((r) => r.inputSize > 1);
    const recNorm = normResults.map((r) => ({
      x: r.inputSize,
      y: r.recursiveAverageMs / (r.inputSize * Math.log2(r.inputSize)),
    }));
    const itNorm = normResults.map((r) => ({
      x: r.inputSize,
      y: r.iterativeAverageMs / (r.inputSize * Math.log2(r.inputSize)),
    }));

    if (state.normalizedChart) state.normalizedChart.destroy();
    const ctxNorm = $('normalizedChartCanvas').getContext('2d');

    state.normalizedChart = new window.Chart(ctxNorm, {
      type: 'line',
      data: {
        datasets: [
          {
            label: 'Recursive: Time / (n log₂ n)',
            data: recNorm,
            borderColor: '#000000',
            backgroundColor: '#000000',
            borderWidth: 2,
            pointRadius: 3.5,
            tension: 0.15,
          },
          {
            label: 'Iterative: Time / (n log₂ n)',
            data: itNorm,
            borderColor: '#EE4B2B',
            backgroundColor: '#EE4B2B',
            borderWidth: 2,
            pointRadius: 3.5,
            tension: 0.15,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: '#000000', font: { family: 'Inter', size: 12 } },
          },
        },
        scales: {
          x: {
            type: 'linear',
            title: { display: true, text: 'Input Size (n > 1)', color: '#000000' },
            ticks: { color: '#000000' },
            grid: { color: 'rgba(0,0,0,0.08)' },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: 'ms / (n log₂ n)', color: '#000000' },
            ticks: { color: '#000000' },
            grid: { color: 'rgba(0,0,0,0.08)' },
          },
        },
      },
      plugins: [offWhiteBackgroundPlugin],
    });
  }

  function resetBenchmark() {
    state.benchmarkCancelToken.cancelled = true;
    state.benchmarkResults = [];
    $('benchmarkResultsArea').classList.add('hidden');
    $('benchmarkProgressWrap').classList.add('hidden');
    if (state.mainChart) {
      state.mainChart.destroy();
      state.mainChart = null;
    }
    if (state.normalizedChart) {
      state.normalizedChart.destroy();
      state.normalizedChart = null;
    }
  }

  // =========================================================================
  // Export Handlers
  // =========================================================================
  function exportResults(type) {
    if (type === 'original') {
      if (state.originalRecords.length === 0) return;
      downloadCSV(recordsToCSV(state.originalRecords), 'population_original.csv');
    } else if (type === 'sorted') {
      if (state.sortResultRecords.length === 0) return;
      downloadCSV(recordsToCSV(state.sortResultRecords), 'population_sorted.csv');
    } else if (type === 'benchmark') {
      if (state.benchmarkResults.length === 0) return;
      downloadCSV(benchmarkResultsToCSV(state.benchmarkResults), 'mergesort_benchmark_results.csv');
    } else if (type === 'chartPng') {
      if (!state.mainChart) return;
      const url = state.mainChart.toBase64Image('image/png', 1);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mergesort_performance_chart.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  // =========================================================================
  // Event Wiring & Bootstrapping
  // =========================================================================
  function bindEvents() {
    $('globalAlertClose').addEventListener('click', hideAlert);

    // Dataset Controls
    $('datasetSearchInput').addEventListener('input', () => {
      state.dsPage = 1;
      displayDataset();
    });
    $('datasetYearFilter').addEventListener('change', () => {
      state.dsPage = 1;
      displayDataset();
    });
    $('datasetRowsPerPage').addEventListener('change', () => {
      state.dsPage = 1;
      displayDataset();
    });
    $('dsPrevPageBtn').addEventListener('click', () => {
      if (state.dsPage > 1) {
        state.dsPage--;
        displayDataset();
      }
    });
    $('dsNextPageBtn').addEventListener('click', () => {
      state.dsPage++;
      displayDataset();
    });
    $('downloadOriginalCsvBtn').addEventListener('click', () => exportResults('original'));
    $('csvUploadInput').addEventListener('change', handleCsvUpload);
    $('restoreDefaultCsvBtn').addEventListener('click', initDefaultDataset);

    // Sorting Lab Controls
    $('sortYearSelect').addEventListener('change', updateSortingSizeOptions);
    $('runSortingBtn').addEventListener('click', () => executeSortingLab(false));
    $('compareAlgorithmsBtn').addEventListener('click', () => executeSortingLab(true));
    $('resetSortingBtn').addEventListener('click', resetSortingLab);
    $('exportSortedCsvBtn').addEventListener('click', () => exportResults('sorted'));
    $('sortedPrevBtn').addEventListener('click', () => {
      if (state.sortPage > 1) {
        state.sortPage--;
        renderSortingComparisonTables();
      }
    });
    $('sortedNextBtn').addEventListener('click', () => {
      state.sortPage++;
      renderSortingComparisonTables();
    });

    // Visualization Controls
    $('vizAlgoSelect').addEventListener('change', rebuildVisualization);
    $('vizCountInput').addEventListener('change', rebuildVisualization);
    $('vizPlayBtn').addEventListener('click', playVisualization);
    $('vizPauseBtn').addEventListener('click', stopVisualizationPlayback);
    $('vizPrevBtn').addEventListener('click', () => {
      stopVisualizationPlayback();
      if (state.vizStepIndex > 0) {
        state.vizStepIndex--;
        renderVisualizationStep();
      }
    });
    $('vizNextBtn').addEventListener('click', () => {
      stopVisualizationPlayback();
      if (state.vizStepIndex < state.vizSteps.length - 1) {
        state.vizStepIndex++;
        renderVisualizationStep();
      }
    });
    $('vizResetBtn').addEventListener('click', rebuildVisualization);
    $('vizSpeedRange').addEventListener('input', (e) => {
      $('vizSpeedLabel').textContent = `${e.target.value} ms`;
      if (state.vizTimer) {
        stopVisualizationPlayback();
        playVisualization();
      }
    });

    // Benchmark Controls
    $('benchYearSelect').addEventListener('change', updateBenchmarkSizeCheckboxes);
    $('runBenchmarkBtn').addEventListener('click', executeBenchmark);
    $('cancelBenchmarkBtn').addEventListener('click', () => {
      state.benchmarkCancelToken.cancelled = true;
    });
    $('resetBenchmarkBtn').addEventListener('click', resetBenchmark);
    $('exportBenchmarkCsvBtn').addEventListener('click', () => exportResults('benchmark'));
    $('downloadChartPngBtn').addEventListener('click', () => exportResults('chartPng'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    bindEvents();
    initDefaultDataset();
  });
})();
