const express = require('express');
const router = express.Router();
const Enrollment = require('../models/Enrollment');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// GET ALL
router.get('/all', async (req, res) => {
  try {
    const enrollments = await Enrollment.find().sort({ createdAt: -1 });
    res.json(enrollments);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET ALL (frontend calls plain /api/enrollments too)
router.get('/', async (req, res) => {
  try {
    const enrollments = await Enrollment.find().sort({ createdAt: -1 });
    res.json(enrollments);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// UPLOAD EXCEL
router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer', cellDates: true });
    saveUploadCopy(req.file, 'enrollments');
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(sheet, { raw: false });

    if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

    const templateError = checkTemplate(data, [['Reg.No'], ['Courses'], ['Enroll Date']], 'Enrollment Upload');
    if (templateError) return res.status(400).json({ message: templateError });

    const enrollments = data.map(item => ({
      reg_no: item['Reg.No']?.toString(),
      name: item['Name'],
      courses: item['Courses'],
      enroll_date: item['Enroll Date']?.toString(),
      status: item['Status'],
      section: item['Section'],
      batch: item['Batch']?.toString()
    }));

    await Enrollment.insertMany(enrollments);
    res.status(201).json({ message: "Success" });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// UPDATE
router.put('/:id', async (req, res) => {
  try {
    const updated = await Enrollment.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// DELETE
router.delete('/:id', async (req, res) => {
  try {
    await Enrollment.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;