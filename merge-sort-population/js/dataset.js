/**
 * dataset.js
 * Handles CSV loading, parsing, validation, dynamic statistics, filtering, and CSV export
 * for Indonesian Population Data (Badan Pusat Statistik).
 */

(function (globalScope) {
  'use strict';

  const DEFAULT_DATASET_PATH = 'data/population.csv';
  const REQUIRED_COLUMNS = ['region', 'year', 'population'];

  /**
   * Fallback RFC-4180 compatible CSV parser if Papa Parse is unavailable (e.g. in Node tests).
   * @param {string} csvText
   * @returns {Array<Object>}
   */
  function fallbackParseCSV(csvText) {
    const lines = csvText
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line) => line.trim() !== '');

    if (lines.length === 0) {
      return [];
    }

    const splitRow = (rowStr) => {
      const cells = [];
      let current = '';
      let inQuotes = false;

      for (let i = 0; i < rowStr.length; i++) {
        const char = rowStr[i];
        if (char === '"') {
          if (inQuotes && rowStr[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      cells.push(current.trim());
      return cells;
    };

    const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
    const rows = [];

    for (let i = 1; i < lines.length; i++) {
      const values = splitRow(lines[i]);
      const obj = {};
      for (let j = 0; j < headers.length; j++) {
        obj[headers[j]] = values[j] !== undefined ? values[j] : '';
      }
      rows.push(obj);
    }

    return rows;
  }

  /**
   * Parse CSV text into raw row objects using Papa Parse when available.
   * @param {string} csvText
   * @returns {{ rows: Array<Object>, headers: Array<string> }}
   */
  function parseCSV(csvText) {
    if (typeof csvText !== 'string' || csvText.trim() === '') {
      throw new Error('The CSV file is empty or unreadable.');
    }

    if (typeof globalScope.Papa !== 'undefined' && globalScope.Papa.parse) {
      const parsed = globalScope.Papa.parse(csvText, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h) => String(h).trim().toLowerCase(),
      });

      if (parsed.errors && parsed.errors.length > 0) {
        const criticalError = parsed.errors.find(
          (e) => e.type !== 'Delimiter' && e.code !== 'UndetectableDelimiter'
        );
        if (criticalError) {
          throw new Error(`CSV parsing error at row ${criticalError.row}: ${criticalError.message}`);
        }
      }

      const headers = (parsed.meta && parsed.meta.fields) ? parsed.meta.fields : [];
      return { rows: parsed.data || [], headers };
    }

    const rows = fallbackParseCSV(csvText);
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { rows, headers };
  }

  /**
   * Validate parsed CSV rows and convert them into normalized population records.
   * @param {Array<Object>} rawRows
   * @param {Array<string>} [headers]
   * @returns {{ valid: boolean, records: Array<Object>, stats: Object, error?: string }}
   */
  function validateDataset(rawRows, headers) {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return {
        valid: false,
        records: [],
        stats: null,
        error: 'Dataset is empty. Please provide a CSV file with population records.',
      };
    }

    const availableHeaders = (headers && headers.length > 0)
      ? headers.map((h) => String(h).trim().toLowerCase())
      : Object.keys(rawRows[0]).map((h) => String(h).trim().toLowerCase());

    const missingCols = REQUIRED_COLUMNS.filter((col) => !availableHeaders.includes(col));
    if (missingCols.length > 0) {
      return {
        valid: false,
        records: [],
        stats: null,
        error: `Required CSV columns are missing: ${missingCols.join(', ')}. Expected: region, year, population.`,
      };
    }

    const records = [];
    const seenKeys = new Set();

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const rowNumber = i + 2; // 1-indexed + header row

      const regionRaw = row.region !== undefined ? String(row.region).trim() : '';
      const yearRaw = row.year !== undefined ? String(row.year).trim() : '';
      const popRaw = row.population !== undefined ? String(row.population).trim() : '';

      if (!regionRaw) {
        return {
          valid: false,
          records: [],
          stats: null,
          error: `Invalid province/region name at CSV row ${rowNumber}.`,
        };
      }

      const yearNum = Number(yearRaw);
      if (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > 2100) {
        return {
          valid: false,
          records: [],
          stats: null,
          error: `Invalid year "${yearRaw}" at CSV row ${rowNumber}.`,
        };
      }

      // Allow clean integers/decimals without altering original unit values
      const cleanedPop = popRaw.replace(/\s+/g, '');
      const popNum = Number(cleanedPop);
      if (cleanedPop === '' || !Number.isFinite(popNum) || popNum < 0) {
        return {
          valid: false,
          records: [],
          stats: null,
          error: `Invalid population value "${popRaw}" for ${regionRaw} (${yearNum}) at CSV row ${rowNumber}.`,
        };
      }

      const uniqueKey = `${regionRaw.toUpperCase()}::${yearNum}`;
      if (seenKeys.has(uniqueKey)) {
        return {
          valid: false,
          records: [],
          stats: null,
          error: `Duplicate province-year record detected: ${regionRaw} (${yearNum}) at CSV row ${rowNumber}.`,
        };
      }
      seenKeys.add(uniqueKey);

      records.push({
        region: regionRaw,
        year: yearNum,
        population: popNum,
      });
    }

    const stats = computeDatasetStats(records);
    return { valid: true, records, stats };
  }

  /**
   * Compute dataset statistics dynamically without hardcoding.
   * @param {Array<Object>} records
   * @returns {Object}
   */
  function computeDatasetStats(records) {
    const provincesSet = new Set();
    const yearCounts = {};

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      provincesSet.add(rec.region.toUpperCase());
      yearCounts[rec.year] = (yearCounts[rec.year] || 0) + 1;
    }

    // Extract and sort years numerically using simple insertion sort (no Array.sort)
    const years = Object.keys(yearCounts).map((y) => Number(y));
    for (let i = 1; i < years.length; i++) {
      const key = years[i];
      let j = i - 1;
      while (j >= 0 && years[j] > key) {
        years[j + 1] = years[j];
        j--;
      }
      years[j + 1] = key;
    }

    const countsArray = years.map((y) => yearCounts[y]);
    let uniformPerYear = null;
    if (countsArray.length > 0) {
      const firstCount = countsArray[0];
      const allEqual = countsArray.every((c) => c === firstCount);
      uniformPerYear = allEqual ? firstCount : null;
    }

    return {
      totalRecords: records.length,
      totalProvinces: provincesSet.size,
      years,
      minYear: years.length > 0 ? years[0] : null,
      maxYear: years.length > 0 ? years[years.length - 1] : null,
      yearCounts,
      recordsPerYearLabel: uniformPerYear !== null
        ? `${uniformPerYear}`
        : `${Math.min(...countsArray)}–${Math.max(...countsArray)}`,
    };
  }

  /**
   * Filter dataset by year and/or province search query without mutating original array.
   * @param {Array<Object>} records
   * @param {{ year?: string|number, search?: string }} options
   * @returns {Array<Object>}
   */
  function filterDataset(records, options = {}) {
    const yearFilter = options.year !== undefined ? String(options.year).trim() : 'ALL';
    const searchFilter = options.search !== undefined ? String(options.search).trim().toLowerCase() : '';

    const result = [];
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const matchesYear = yearFilter === 'ALL' || yearFilter === '' || String(rec.year) === yearFilter;
      const matchesSearch = searchFilter === '' || rec.region.toLowerCase().includes(searchFilter);

      if (matchesYear && matchesSearch) {
        result.push({
          region: rec.region,
          year: rec.year,
          population: rec.population,
        });
      }
    }
    return result;
  }

  /**
   * Load default CSV dataset from path.
   * @param {string} [path]
   * @returns {Promise<{ records: Array<Object>, stats: Object, rawCsv: string }>}
   */
  async function loadDataset(path = DEFAULT_DATASET_PATH) {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Failed to load default dataset (${path}): HTTP ${response.status}`);
    }
    const csvText = await response.text();
    const { rows, headers } = parseCSV(csvText);
    const validation = validateDataset(rows, headers);

    if (!validation.valid) {
      throw new Error(validation.error);
    }

    return {
      records: validation.records,
      stats: validation.stats,
      rawCsv: csvText,
    };
  }

  /**
   * Format integer/number with thousands separators (e.g., 5,018,700).
   * @param {number} num
   * @returns {string}
   */
  function formatPopulation(num) {
    return Number(num).toLocaleString('en-US');
  }

  /**
   * Escape a CSV field safely.
   * @param {string|number} value
   * @returns {string}
   */
  function escapeCsvField(value) {
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /**
   * Trigger a CSV file download in the browser.
   * @param {string} csvContent
   * @param {string} filename
   */
  function downloadCSV(csvContent, filename) {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Convert population records array to CSV string.
   * @param {Array<Object>} records
   * @returns {string}
   */
  function recordsToCSV(records) {
    const lines = ['region,year,population'];
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      lines.push(`${escapeCsvField(r.region)},${escapeCsvField(r.year)},${escapeCsvField(r.population)}`);
    }
    return lines.join('\n');
  }

  const DatasetModule = {
    DEFAULT_DATASET_PATH,
    loadDataset,
    parseCSV,
    validateDataset,
    computeDatasetStats,
    filterDataset,
    formatPopulation,
    recordsToCSV,
    downloadCSV,
    escapeCsvField,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DatasetModule;
  } else {
    globalScope.DatasetModule = DatasetModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
