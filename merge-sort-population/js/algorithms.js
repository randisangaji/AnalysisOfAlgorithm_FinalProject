/**
 * algorithms.js
 * Manual implementations of Recursive (Top-Down) and Iterative (Bottom-Up) Merge Sort,
 * correctness validation (without built-in sort), and real-operation visualization step generators.
 *
 * Strictly avoids Array.prototype.sort() and Array.prototype.toSorted().
 */

(function (globalScope) {
  'use strict';

  /**
   * Stable merge helper shared by both Recursive and Iterative Merge Sort.
   * Preserves original relative order when population values are equal.
   *
   * @param {Array<{region: string, year: number, population: number}>} left
   * @param {Array<{region: string, year: number, population: number}>} right
   * @param {'asc'|'desc'} order
   * @returns {Array<{region: string, year: number, population: number}>}
   */
  function merge(left, right, order = 'asc') {
    const result = new Array(left.length + right.length);
    let i = 0;
    let j = 0;
    let k = 0;

    if (order === 'desc') {
      while (i < left.length && j < right.length) {
        if (left[i].population >= right[j].population) {
          result[k++] = left[i++];
        } else {
          result[k++] = right[j++];
        }
      }
    } else {
      while (i < left.length && j < right.length) {
        if (left[i].population <= right[j].population) {
          result[k++] = left[i++];
        } else {
          result[k++] = right[j++];
        }
      }
    }

    while (i < left.length) {
      result[k++] = left[i++];
    }

    while (j < right.length) {
      result[k++] = right[j++];
    }

    return result;
  }

  /**
   * Algorithm 1: Recursive Merge Sort (Top-Down)
   * Recurrence: T(n) = 2T(n/2) + Theta(n), T(1) = Theta(1)
   * Standard implementation without early-exit optimization.
   *
   * @param {Array<{region: string, year: number, population: number}>} arr
   * @param {'asc'|'desc'} order
   * @returns {Array<{region: string, year: number, population: number}>}
   */
  function recursiveMergeSort(arr, order = 'asc') {
    // 1. Check the base case
    if (arr.length <= 1) {
      return arr.slice();
    }

    // 2. Divide the array into two halves
    const mid = Math.floor(arr.length / 2);
    const leftHalf = arr.slice(0, mid);
    const rightHalf = arr.slice(mid);

    // 3. Recursively sort the left half
    const sortedLeft = recursiveMergeSort(leftHalf, order);

    // 4. Recursively sort the right half
    const sortedRight = recursiveMergeSort(rightHalf, order);

    // 5. Merge both sorted halves & 6. Return the sorted result
    return merge(sortedLeft, sortedRight, order);
  }

  /**
   * Algorithm 2: Iterative Merge Sort (Bottom-Up)
   * Starts with subarrays of size 1, merges adjacent subarrays,
   * and doubles subarray size (1 -> 2 -> 4 -> 8 -> ...) on each pass.
   *
   * @param {Array<{region: string, year: number, population: number}>} arr
   * @param {'asc'|'desc'} order
   * @returns {Array<{region: string, year: number, population: number}>}
   */
  function iterativeMergeSort(arr, order = 'asc') {
    const n = arr.length;
    if (n <= 1) {
      return arr.slice();
    }

    const current = arr.slice();

    // 1. Start with subarrays of size 1, 3. Double size after every pass
    for (let size = 1; size < n; size *= 2) {
      // 2. Merge adjacent subarrays [leftStart..mid-1] and [mid..rightEnd-1]
      for (let leftStart = 0; leftStart < n; leftStart += 2 * size) {
        const mid = Math.min(leftStart + size, n);
        const rightEnd = Math.min(leftStart + 2 * size, n);

        if (mid < rightEnd) {
          const left = current.slice(leftStart, mid);
          const right = current.slice(mid, rightEnd);
          const merged = merge(left, right, order);

          for (let m = 0; m < merged.length; m++) {
            current[leftStart + m] = merged[m];
          }
        }
      }
    }

    return current;
  }

  /**
   * Validate sorted output against original subset without using built-in sorting.
   * Verifies:
   * 1) Record count matches
   * 2) Population order matches requested asc/desc
   * 3) Exact multiset integrity (region, year, population preserved)
   *
   * @param {Array<Object>} sorted
   * @param {Array<Object>} originalSubset
   * @param {'asc'|'desc'} order
   * @returns {{ valid: boolean, orderPassed: boolean, integrityPassed: boolean, error?: string }}
   */
  function validateSortedOutput(sorted, originalSubset, order = 'asc') {
    if (!Array.isArray(sorted) || !Array.isArray(originalSubset)) {
      return {
        valid: false,
        orderPassed: false,
        integrityPassed: false,
        error: 'Validation failed: Invalid array input.',
      };
    }

    if (sorted.length !== originalSubset.length) {
      return {
        valid: false,
        orderPassed: false,
        integrityPassed: false,
        error: `Record count mismatch: expected ${originalSubset.length}, got ${sorted.length}.`,
      };
    }

    // Verify monotonic population order
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i].population;
      const b = sorted[i + 1].population;
      if (order === 'desc' ? a < b : a > b) {
        return {
          valid: false,
          orderPassed: false,
          integrityPassed: true,
          error: `Ordering error at index ${i}: ${a} followed by ${b} for ${order} order.`,
        };
      }
    }

    // Verify record integrity using frequency map (no records lost, added, or mutated)
    const freqMap = new Map();
    for (let i = 0; i < originalSubset.length; i++) {
      const r = originalSubset[i];
      const key = `${r.region}::${r.year}::${r.population}`;
      freqMap.set(key, (freqMap.get(key) || 0) + 1);
    }

    for (let i = 0; i < sorted.length; i++) {
      const r = sorted[i];
      const key = `${r.region}::${r.year}::${r.population}`;
      const count = freqMap.get(key) || 0;
      if (count <= 0) {
        return {
          valid: false,
          orderPassed: true,
          integrityPassed: false,
          error: `Record integrity error: unexpected or corrupted record ${r.region} (${r.year}).`,
        };
      }
      freqMap.set(key, count - 1);
    }

    return {
      valid: true,
      orderPassed: true,
      integrityPassed: true,
    };
  }

  /**
   * Compare outputs from Recursive and Iterative Merge Sort for exact equality.
   * @param {Array<Object>} recursiveResult
   * @param {Array<Object>} iterativeResult
   * @returns {{ identical: boolean, mismatchIndex?: number }}
   */
  function compareAlgorithmResults(recursiveResult, iterativeResult) {
    if (!Array.isArray(recursiveResult) || !Array.isArray(iterativeResult)) {
      return { identical: false, mismatchIndex: -1 };
    }
    if (recursiveResult.length !== iterativeResult.length) {
      return { identical: false, mismatchIndex: -1 };
    }

    for (let i = 0; i < recursiveResult.length; i++) {
      const a = recursiveResult[i];
      const b = iterativeResult[i];
      if (a.region !== b.region || a.year !== b.year || a.population !== b.population) {
        return { identical: false, mismatchIndex: i };
      }
    }

    return { identical: true };
  }

  /**
   * Generate step-by-step visualization snapshots using actual Recursive Merge Sort operations.
   * Kept completely separate from benchmark execution.
   *
   * @param {Array<Object>} records
   * @param {'asc'|'desc'} order
   * @returns {Array<Object>}
   */
  function generateRecursiveSteps(records, order = 'asc') {
    const working = records.map((r) => ({ ...r }));
    const steps = [];

    const pushStep = (phase, description, range, extra = {}) => {
      steps.push({
        phase,
        description,
        range,
        array: working.map((r) => ({ ...r })),
        ...extra,
      });
    };

    pushStep('INIT', `Initial array of ${working.length} population records (Top-Down Recursive Merge Sort).`, [0, working.length - 1]);

    function sortRange(start, end, depth) {
      if (start >= end) {
        pushStep(
          'BASE_CASE',
          `Base case reached at index ${start} (${working[start].region}, ${working[start].year}) — single element is already sorted.`,
          [start, end],
          { depth, activeIndices: [start] }
        );
        return;
      }

      const mid = Math.floor((start + end) / 2);
      pushStep(
        'DIVIDE',
        `Divide range [${start}..${end}] at midpoint ${mid} into [${start}..${mid}] and [${mid + 1}..${end}] (depth ${depth}).`,
        [start, end],
        { depth, mid, leftRange: [start, mid], rightRange: [mid + 1, end] }
      );

      sortRange(start, mid, depth + 1);
      sortRange(mid + 1, end, depth + 1);

      // Merge [start..mid] and [mid+1..end]
      const left = working.slice(start, mid + 1);
      const right = working.slice(mid + 1, end + 1);
      const merged = merge(left, right, order);

      for (let k = 0; k < merged.length; k++) {
        working[start + k] = merged[k];
      }

      pushStep(
        'MERGE',
        `Merged [${start}..${mid}] and [${mid + 1}..${end}] into sorted subarray [${start}..${end}].`,
        [start, end],
        { depth, mid, mergedRange: [start, end] }
      );
    }

    if (working.length > 0) {
      sortRange(0, working.length - 1, 0);
    }

    pushStep('COMPLETE', 'Recursive Merge Sort completed. All subarrays merged into final sorted order.', [0, working.length - 1]);
    return steps;
  }

  /**
   * Generate step-by-step visualization snapshots using actual Iterative Merge Sort operations.
   * Kept completely separate from benchmark execution.
   *
   * @param {Array<Object>} records
   * @param {'asc'|'desc'} order
   * @returns {Array<Object>}
   */
  function generateIterativeSteps(records, order = 'asc') {
    const working = records.map((r) => ({ ...r }));
    const n = working.length;
    const steps = [];

    const pushStep = (phase, description, range, extra = {}) => {
      steps.push({
        phase,
        description,
        range,
        array: working.map((r) => ({ ...r })),
        ...extra,
      });
    };

    pushStep('INIT', `Initial array of ${n} records treated as ${n} sorted subarrays of size 1 (Bottom-Up Iterative Merge Sort).`, [0, n - 1], { subarraySize: 1 });

    for (let size = 1; size < n; size *= 2) {
      pushStep(
        'PASS_START',
        `Pass with subarray size = ${size}: merging adjacent subarrays of size ${size}.`,
        [0, n - 1],
        { subarraySize: size }
      );

      for (let leftStart = 0; leftStart < n; leftStart += 2 * size) {
        const mid = Math.min(leftStart + size, n);
        const rightEnd = Math.min(leftStart + 2 * size, n);

        if (mid < rightEnd) {
          const left = working.slice(leftStart, mid);
          const right = working.slice(mid, rightEnd);
          const merged = merge(left, right, order);

          for (let m = 0; m < merged.length; m++) {
            working[leftStart + m] = merged[m];
          }

          pushStep(
            'MERGE',
            `Merged [${leftStart}..${mid - 1}] and [${mid}..${rightEnd - 1}] (size ${size}) -> sorted [${leftStart}..${rightEnd - 1}].`,
            [leftStart, rightEnd - 1],
            { subarraySize: size, leftRange: [leftStart, mid - 1], rightRange: [mid, rightEnd - 1] }
          );
        } else {
          pushStep(
            'CARRY',
            `Subarray [${leftStart}..${rightEnd - 1}] has no right pair in this pass; carried forward unchanged.`,
            [leftStart, rightEnd - 1],
            { subarraySize: size }
          );
        }
      }
    }

    pushStep('COMPLETE', 'Iterative Merge Sort completed. All passes finished.', [0, n - 1]);
    return steps;
  }

  const AlgorithmsModule = {
    merge,
    recursiveMergeSort,
    iterativeMergeSort,
    validateSortedOutput,
    compareAlgorithmResults,
    generateRecursiveSteps,
    generateIterativeSteps,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AlgorithmsModule;
  } else {
    globalScope.AlgorithmsModule = AlgorithmsModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
