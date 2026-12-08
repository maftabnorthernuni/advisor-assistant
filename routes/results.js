const express = require('express');
const router = express.Router();
const Result = require('../models/Result');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

router.get('/', async (req, res) => {
  const results = await Result.find().sort({ createdAt: -1 });
  res.json(results);
});

router.get('/all', async (req, res) => {
  try {
    const results = await Result.find().sort({ createdAt: -1 });
    res.status(200).json(results); // Yeh array return karega
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'results');

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

    if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

    const templateError = checkTemplate(data, [
      ['Reg_No', 'reg_no', 'Reg No'],
      ['Student Name', 'name', 'Name'],
      ['Subject', 'subject', 'course_name'],
      ['Grade', 'grade']
    ], 'Result Upload');
    if (templateError) return res.status(400).json({ message: templateError });

    let inserted = 0;
    let skipped = 0;

    for (const item of data) {
      const reg_no = (item['Reg_No'] || item['reg_no'] || item['Reg No'] || '').toString().trim();
      const name = (item['Student Name'] || item['Name'] || item['name'] || '').toString().trim();
      const section = (item['Section'] || item['section'] || 'N/A').toString().trim();
      const program = (item['Program'] || item['program'] || 'N/A').toString().trim();
      const course_name = (item['Subject'] || item['subject'] || item['Course Name'] || '').toString().trim();
      const grade = (item['Grade'] || item['grade'] || '').toString().trim();
      const gpaRaw = item['GPA'] !== undefined ? item['GPA'] : item['gpa'];
      const cgpaRaw = item['CGPA'] !== undefined ? item['CGPA'] : item['cgpa'];

      if (!reg_no || !name || !course_name || !grade) {
        skipped++;
        continue;
      }

      await Result.create({
        reg_no,
        name,
        section,
        program,
        course_name,
        grade,
        gpa: gpaRaw !== undefined && !isNaN(Number(gpaRaw)) ? Number(gpaRaw) : undefined,
        cgpa: cgpaRaw !== undefined && !isNaN(Number(cgpaRaw)) ? Number(cgpaRaw) : undefined
      });
      inserted++;
    }

    res.status(201).json({ message: `${inserted} results uploaded, ${skipped} skipped.`, inserted, skipped });
  } catch (err) { res.status(500).json({ message: err.message }); }
});



router.put('/:id', async (req, res) => {
  try {
    const updated = await Result.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ message: 'Result not found' });
    res.json(updated);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Result.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Result not found' });
    res.json({ message: 'Result deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;