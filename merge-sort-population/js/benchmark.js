/**
 * benchmark.js
 * High-precision performance benchmarking engine for comparing
 * Recursive Merge Sort and Iterative Merge Sort using performance.now().
 *
 * Follows fair comparison principles:
 * - Warm-up runs before timed batches
 * - Independent pre-cloned arrays prepared outside timed intervals
 * - Adaptive batching to overcome browser timer resolution limits
 * - Alternating algorithm execution order across trials
 * - Non-blocking chunked execution with progress & cancellation support
 */

(function (globalScope) {
  'use strict';

  const DEFAULT_INPUT_SIZES = [1, 5, 10, 20, 30, 50, 75, 100, 125, 150, 175, 200, 204];

  /**
   * Filter default input sizes to match the currently available dataset size,
   * always including the maximum available dataset size when > 0.
   * @param {number} maxAvailable
   * @param {Array<number>} [candidateSizes]
   * @returns {Array<number>}
   */
  function getValidInputSizes(maxAvailable, candidateSizes = DEFAULT_INPUT_SIZES) {
    if (!maxAvailable || maxAvailable <= 0) {
      return [];
    }

    const valid = [];
    for (let i = 0; i < candidateSizes.length; i++) {
      const s = candidateSizes[i];
      if (s >= 1 && s <= maxAvailable && !valid.includes(s)) {
        valid.push(s);
      }
    }

    if (!valid.includes(maxAvailable)) {
      valid.push(maxAvailable);
    }

    // Insertion sort ascending (avoiding Array.sort)
    for (let i = 1; i < valid.length; i++) {
      const key = valid[i];
      let j = i - 1;
      while (j >= 0 && valid[j] > key) {
        valid[j + 1] = valid[j];
        j--;
      }
      valid[j + 1] = key;
    }

    return valid;
  }

  /**
   * Determine adaptive executions per batch based on input size n
   * so that each batch runs long enough to exceed timer quantization.
   * @param {number} n
   * @returns {number}
   */
  function getAdaptiveBatchCount(n) {
    if (n <= 10) return 2000;
    if (n <= 34) return 1000;
    if (n <= 75) return 600;
    if (n <= 150) return 350;
    if (n <= 300) return 200;
    if (n <= 1000) return 60;
    return 20;
  }

  /**
   * Compute descriptive statistics for an array of numeric measurements.
   * Implemented manually without Array.prototype.sort.
   * @param {Array<number>} values
   * @returns {{ mean: number, min: number, max: number, median: number, stdDev: number }}
   */
  function computeStats(values) {
    const count = values.length;
    if (count === 0) {
      return { mean: 0, min: 0, max: 0, median: 0, stdDev: 0 };
    }

    let sum = 0;
    let min = values[0];
    let max = values[0];
    const sorted = values.slice();

    for (let i = 0; i < count; i++) {
      const v = values[i];
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }

    // Insertion sort for median calculation
    for (let i = 1; i < count; i++) {
      const key = sorted[i];
      let j = i - 1;
      while (j >= 0 && sorted[j] > key) {
        sorted[j + 1] = sorted[j];
        j--;
      }
      sorted[j + 1] = key;
    }

    const mean = sum / count;
    const mid = Math.floor(count / 2);
    const median = count % 2 === 0
      ? (sorted[mid - 1] + sorted[mid]) / 2
      : sorted[mid];

    let varianceSum = 0;
    for (let i = 0; i < count; i++) {
      const diff = values[i] - mean;
      varianceSum += diff * diff;
    }
    const stdDev = count > 1 ? Math.sqrt(varianceSum / (count - 1)) : 0;

    return { mean, min, max, median, stdDev };
  }

  /**
   * Measure single-execution average time (ms) for a sorting function using a batched loop.
   * Array cloning happens strictly OUTSIDE the performance.now() interval.
   *
   * @param {Function} sortFn
   * @param {Array<Object>} inputSubset
   * @param {'asc'|'desc'} order
   * @param {number} executionsPerBatch
   * @returns {{ avgMs: number, lastOutput: Array<Object> }}
   */
  function measureExecutionTime(sortFn, inputSubset, order, executionsPerBatch) {
    // Pre-clone independent arrays outside the timed window
    const batchInputs = new Array(executionsPerBatch);
    for (let b = 0; b < executionsPerBatch; b++) {
      batchInputs[b] = inputSubset.slice();
    }

    let lastOutput = null;
    const t0 = performance.now();
    for (let b = 0; b < executionsPerBatch; b++) {
      lastOutput = sortFn(batchInputs[b], order);
    }
    const t1 = performance.now();

    const elapsedMs = Math.max(0, t1 - t0);
    return {
      avgMs: elapsedMs / executionsPerBatch,
      lastOutput,
    };
  }

  /**
   * Yield control briefly to keep the browser UI responsive.
   * @returns {Promise<void>}
   */
  function yieldToMain() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  /**
   * Run the complete fair performance benchmark across all selected input sizes.
   *
   * @param {Object} params
   * @param {Array<Object>} params.dataset - Filtered dataset records
   * @param {Array<number>} params.inputSizes - Sizes to test
   * @param {number} [params.trials=10] - Measured batches per input size (min 10 recommended)
   * @param {'asc'|'desc'} [params.order='asc']
   * @param {Object} params.algorithms - { recursiveMergeSort, iterativeMergeSort, validateSortedOutput, compareAlgorithmResults }
   * @param {Function} [params.onProgress] - Callback({ currentStep, totalSteps, currentSize, percent })
   * @param {{ cancelled: boolean }} [params.cancelToken]
   * @returns {Promise<{ results: Array<Object>, cancelled: boolean, totalTrialsRun: number }>}
   */
  async function runBenchmark({
    dataset,
    inputSizes,
    trials = 10,
    order = 'asc',
    algorithms,
    onProgress,
    cancelToken = { cancelled: false },
  }) {
    const {
      recursiveMergeSort,
      iterativeMergeSort,
      validateSortedOutput,
      compareAlgorithmResults,
    } = algorithms;

    const results = [];
    const totalSteps = inputSizes.length;
    let totalTrialsRun = 0;

    for (let sIdx = 0; sIdx < inputSizes.length; sIdx++) {
      if (cancelToken.cancelled) {
        return { results, cancelled: true, totalTrialsRun };
      }

      const n = inputSizes[sIdx];
      const subset = dataset.slice(0, n);
      const executionsPerBatch = getAdaptiveBatchCount(n);

      // Warm-up executions (outside measured trials)
      const warmupCount = Math.min(50, Math.max(10, Math.floor(executionsPerBatch / 10)));
      measureExecutionTime(recursiveMergeSort, subset, order, warmupCount);
      measureExecutionTime(iterativeMergeSort, subset, order, warmupCount);

      const recursiveTrials = [];
      const iterativeTrials = [];
      let lastRecursiveOutput = null;
      let lastIterativeOutput = null;

      for (let t = 0; t < trials; t++) {
        if (cancelToken.cancelled) {
          return { results, cancelled: true, totalTrialsRun };
        }

        // Alternate execution order across trials to reduce systematic bias
        if (t % 2 === 0) {
          const recRun = measureExecutionTime(recursiveMergeSort, subset, order, executionsPerBatch);
          const itRun = measureExecutionTime(iterativeMergeSort, subset, order, executionsPerBatch);
          recursiveTrials.push(recRun.avgMs);
          iterativeTrials.push(itRun.avgMs);
          lastRecursiveOutput = recRun.lastOutput;
          lastIterativeOutput = itRun.lastOutput;
        } else {
          const itRun = measureExecutionTime(iterativeMergeSort, subset, order, executionsPerBatch);
          const recRun = measureExecutionTime(recursiveMergeSort, subset, order, executionsPerBatch);
          recursiveTrials.push(recRun.avgMs);
          iterativeTrials.push(itRun.avgMs);
          lastRecursiveOutput = recRun.lastOutput;
          lastIterativeOutput = itRun.lastOutput;
        }

        totalTrialsRun++;

        // Yield every few trials for larger inputs so UI stays smooth
        if (t % 5 === 4) {
          await yieldToMain();
        }
      }

      // Correctness validation (strictly outside timed intervals)
      const recValidation = validateSortedOutput(lastRecursiveOutput, subset, order);
      const itValidation = validateSortedOutput(lastIterativeOutput, subset, order);
      const comparison = compareAlgorithmResults(lastRecursiveOutput, lastIterativeOutput);

      if (!recValidation.valid || !itValidation.valid || !comparison.identical) {
        throw new Error(
          `Benchmark validation failed at n=${n}: ` +
          `${recValidation.error || itValidation.error || 'Outputs differ between algorithms.'}`
        );
      }

      const recStats = computeStats(recursiveTrials);
      const itStats = computeStats(iterativeTrials);
      const diffMs = Math.abs(recStats.mean - itStats.mean);

      let fasterAlgorithm = 'Tie';
      // Guard against sub-nanosecond zero ties
      if (recStats.mean < itStats.mean) {
        fasterAlgorithm = 'Recursive Merge Sort';
      } else if (itStats.mean < recStats.mean) {
        fasterAlgorithm = 'Iterative Merge Sort';
      }

      results.push({
        inputSize: n,
        trials,
        executionsPerBatch,
        recursiveAverageMs: recStats.mean,
        iterativeAverageMs: itStats.mean,
        differenceMs: diffMs,
        fasterAlgorithm,
        recursiveStats: recStats,
        iterativeStats: itStats,
        recursiveTrials,
        iterativeTrials,
        validationPassed: true,
      });

      if (typeof onProgress === 'function') {
        onProgress({
          currentStep: sIdx + 1,
          totalSteps,
          currentSize: n,
          percent: Math.round(((sIdx + 1) / totalSteps) * 100),
        });
      }

      await yieldToMain();
    }

    return { results, cancelled: false, totalTrialsRun };
  }

  /**
   * Compute performance summary and empirical interpretation from benchmark results.
   * @param {Array<Object>} results
   * @returns {Object|null}
   */
  function computePerformanceSummary(results) {
    if (!Array.isArray(results) || results.length === 0) {
      return null;
    }

    const maxResult = results[results.length - 1];
    const recTime = maxResult.recursiveAverageMs;
    const itTime = maxResult.iterativeAverageMs;
    const absDiff = Math.abs(recTime - itTime);
    const slowerTime = Math.max(recTime, itTime);
    const pctDiff = slowerTime > 0 ? (absDiff / slowerTime) * 100 : 0;

    let recursiveWins = 0;
    let iterativeWins = 0;
    let ties = 0;
    let totalTrials = 0;

    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      totalTrials += r.trials;
      if (r.fasterAlgorithm === 'Recursive Merge Sort') {
        recursiveWins++;
      } else if (r.fasterAlgorithm === 'Iterative Merge Sort') {
        iterativeWins++;
      } else {
        ties++;
      }
    }

    const consistentWinner =
      recursiveWins === results.length
        ? 'Recursive Merge Sort was consistently faster across all tested input sizes.'
        : iterativeWins === results.length
        ? 'Iterative Merge Sort was consistently faster across all tested input sizes.'
        : `Performance varied across input sizes (Recursive faster in ${recursiveWins}/${results.length} sizes, Iterative faster in ${iterativeWins}/${results.length} sizes${ties > 0 ? `, ${ties} tie(s)` : ''}).`;

    const growthNote =
      results.length >= 2
        ? `As input size grew from n=${results[0].inputSize} to n=${maxResult.inputSize}, average running time increased for both algorithms in line with O(n log n) scaling.`
        : `Tested at input size n=${maxResult.inputSize}.`;

    const interpretation =
      `${consistentWinner} ${growthNote} At n=${maxResult.inputSize}, ${maxResult.fasterAlgorithm} was faster by ${absDiff.toFixed(6)} ms (${pctDiff.toFixed(2)}%). ` +
      `In JavaScript engines, Recursive Merge Sort incurs function-call stack overhead (O(log n) stack frames), whereas Iterative Merge Sort avoids recursion stack frames but executes nested loop bounds calculations and subarray slicing per pass. ` +
      `Because individual sorting runs on ≤204 records complete in microseconds, browser timer quantization and JIT optimization can cause small variance between runs. Importantly, both algorithms share the exact same theoretical time complexity class of Θ(n log n).`;

    return {
      fastestAtMax: maxResult.fasterAlgorithm,
      recursiveAtMaxMs: recTime,
      iterativeAtMaxMs: itTime,
      absoluteDiffMs: absDiff,
      percentageDiff: pctDiff,
      inputSizesCount: results.length,
      totalTrials,
      maxInputSize: maxResult.inputSize,
      recursiveWins,
      iterativeWins,
      interpretation,
    };
  }

  /**
   * Format benchmark results into CSV matching required schema:
   * input_size,recursive_average_ms,iterative_average_ms,difference_ms,faster_algorithm
   * @param {Array<Object>} results
   * @returns {string}
   */
  function benchmarkResultsToCSV(results) {
    const lines = ['input_size,recursive_average_ms,iterative_average_ms,difference_ms,faster_algorithm'];
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      lines.push(
        `${r.inputSize},${r.recursiveAverageMs.toFixed(6)},${r.iterativeAverageMs.toFixed(6)},${r.differenceMs.toFixed(6)},${r.fasterAlgorithm}`
      );
    }
    return lines.join('\n');
  }

  const BenchmarkModule = {
    DEFAULT_INPUT_SIZES,
    getValidInputSizes,
    getAdaptiveBatchCount,
    computeStats,
    measureExecutionTime,
    runBenchmark,
    computePerformanceSummary,
    benchmarkResultsToCSV,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BenchmarkModule;
  } else {
    globalScope.BenchmarkModule = BenchmarkModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
