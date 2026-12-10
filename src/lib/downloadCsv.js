/**
 * Save a CSV string the server built (never one the browser assembled from
 * rows it fetched piecemeal) to the user's downloads.
 */
export function downloadCsvText(csv, filename) {
  const blob = new Blob([String(csv ?? '')], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'export.csv';
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  a.remove();
}

export default downloadCsvText;