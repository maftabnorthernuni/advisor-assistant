const express = require('express');
const Course = require('../models/Course');
const Program = require('../models/Program');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');
const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'courses');

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

    if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

    const templateError = checkTemplate(data, [['Course Code'], ['Course Title'], ['Program']], 'Course Upload');
    if (templateError) return res.status(400).json({ message: templateError });

    let inserted = 0;
    let skipped = 0;

    for (const item of data) {
      const course_code = item['Course Code'] ? item['Course Code'].toString().trim() : null;
      const course_title = item['Course Title'] ? item['Course Title'].toString().trim() : null;
      const credit_hrs = item['Credit Hours'] !== undefined ? Number(item['Credit Hours']) : null;
      const programName = item['Program'] ? item['Program'].toString().trim() : null;

      if (!course_code || !course_title || !programName) {
        skipped++;
        continue;
      }

      // Program name case-insensitive / substring-tolerant match
      const program = await Program.findOne({ program_name: new RegExp('^' + programName + '$', 'i') })
        || await Program.findOne({ program_name: new RegExp(programName, 'i') });

      if (!program) {
        skipped++;
        continue;
      }

      await Course.create({
        course_code,
        course_title,
        credit_hrs: isNaN(credit_hrs) ? 0 : credit_hrs,
        program: program._id
      });
      inserted++;
    }

    res.status(201).json({ message: `${inserted} courses uploaded, ${skipped} skipped.`, inserted, skipped });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
  const course = await Course.create(req.body);
  res.status(201).json(course);
});

router.get('/', async (req, res) => {
  const courses = await Course.find().populate('program');
  res.json(courses);
});

router.get('/:id', async (req, res) => {
  const course = await Course.findById(req.params.id).populate('program');
  res.json(course);
});

router.put('/:id', async (req, res) => {
  const course = await Course.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(course);
});

router.delete('/:id', async (req, res) => {
  await Course.findByIdAndDelete(req.params.id);
  res.json({ message: 'Course deleted' });
});

module.exports = router;
