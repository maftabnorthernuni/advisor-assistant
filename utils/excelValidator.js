// Excel template ke columns check karne ke liye chhota helper
// Taake galat portal ka file kisi aur upload box mein na chale (e.g. Enrollment file Advisor box mein)

function hasColumn(row, variants) {
  if (!row) return false;
  return variants.some(function (key) {
    return row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '';
  });
}

// requiredGroups: array of arrays. Har group mein se kam az kam ek column hona chahiye.
function checkTemplate(data, requiredGroups, templateLabel) {
  const firstRow = (data && data[0]) || {};
  const missing = requiredGroups.filter(function (group) {
    return !hasColumn(firstRow, group);
  });
  if (missing.length > 0) {
    const missingNames = missing.map(function (g) { return g[0]; }).join(', ');
    return `This is not a valid ${templateLabel} template. Please upload the correct ${templateLabel} excel file here (missing column: ${missingNames}).`;
  }
  return null;
}

module.exports = { hasColumn, checkTemplate };
