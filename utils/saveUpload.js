const fs = require('fs');
const path = require('path');

// Uploaded Excel file ki asli copy disk par (uploads/<category>/) save karta hai,
// taake sirf MongoDB mein data hi nahi, khud file bhi mehfooz rahe.
//
// NOTE: Ye function sirf ek BACKUP copy save karta hai — Excel ka actual data
// (rows, columns) hamesha memory (req.file.buffer) se hi xlsx.read() ke zariye
// process hota hai, is function ke success/fail hone se import kabhi nahi rukta.
// Isliye agar ye fail bhi ho jaye, upload ka data DB mein phir bhi chala jayega —
// bas physical .xlsx copy uploads/ folder mein nahi bachegi.
function saveUploadCopy(file, category) {
  try {
    if (!file || !file.buffer) {
      console.warn('[saveUploadCopy] Skipped — no file/buffer received for category:', category);
      return null;
    }

    const dir = (process.env.VERCEL ? path.join('/tmp', 'uploads', category) : path.join(__dirname, '..', 'uploads', category));
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const safeName = (file.originalname || 'upload.xlsx').replace(/[^a-zA-Z0-9.\-_]/g, '_');
    const filename = Date.now() + '-' + safeName;
    const filepath = path.join(dir, filename);

    fs.writeFileSync(filepath, file.buffer);
    console.log('[saveUploadCopy] ✅ Saved:', filepath);
    return filepath;
  } catch (err) {
    // Ye zyada tar tab hota hai jab hosting environment (Render/Vercel/Railway
    // free tier, Docker read-only volume, etc.) disk par likhne ki ijazat nahi
    // deta (EROFS/EACCES). Local machine par ye normally nahi hona chahiye.
    console.error('[saveUploadCopy] ❌ Failed to save copy for category "' + category + '":', err.message);
    return null;
  }
}

module.exports = { saveUploadCopy };
