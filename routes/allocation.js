const express = require('express');
const router = express.Router();
const CourseAllocation = require('../models/Allocation');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

// Multer Config in-memory buffering operations ke liye
const upload = multer({ storage: multer.memoryStorage() });

// 1. GET ALL ALLOCATIONS
router.get('/', async (req, res) => {
  try {
    const allocations = await CourseAllocation.find().sort({ createdAt: -1 });
    res.status(200).json(allocations);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. UPLOAD EXCEL SHEET & MULTI-INSERT
router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'allocation');

    // Read excel binary buffer array
    const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

    if (rawData.length === 0) return res.status(400).json({ message: "Excel file is empty" });

    const templateError = checkTemplate(rawData, [
        ['Teacher Name', 'teacher_name', 'Teacher', 'teacher'],
        ['Program', 'program'],
        ['Course', 'course', 'Subject', 'subject']
    ], 'Course Allocation Upload');
    if (templateError) return res.status(400).json({ message: templateError });

    // Dynamic field mapper strategy text transformation clean up ke sath
    const processedAllocations = rawData.map((item, idx) => {
      // Flexible key lookups (Excel case-insensitivity checks framework)
      const batch = item['Batch'] || item['batch'];
      const section = item['Section'] || item['section'] || item['Sec'] || item['sec'];
      const teacher = item['Teacher Name'] || item['teacher_name'] || item['Teacher'] || item['teacher'];
      const course = item['Course'] || item['course'] || item['Subject'] || item['subject'];
      const program = item['Program'] || item['program'];
      const session = item['Session'] || item['session'] || "N/A";

      // Strict Validation Checks
      if (!batch || !section || !teacher || !course || !program) {
        throw new Error(`Row ${idx + 2}: All columns (Batch, Section, Teacher Name, Course, Program) are mandatory.`);
      }

      return {
        batch: batch.toString().trim(),
        section: section.toString().trim(),
        teacher_name: teacher.toString().trim(),
        subject: course.toString().trim(),
        program: program.toString().trim(),
        session: session.toString().trim()
      };
    });

    // Bulk database dump injection orchestration
    const result = await CourseAllocation.insertMany(processedAllocations);
    res.status(201).json({
      success: true,
      message: `${result.length} course allocations synced successfully!`,
      data: result
    });

  } catch (err) {
    console.error("Excel Engine Allocation Parsing Error:", err.message);
    res.status(500).json({ message: err.message });
  }
});

// 3. UPDATE ALLOCATION ROW
router.put('/:id', async (req, res) => {
  try {
    const updatedRecord = await CourseAllocation.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!updatedRecord) return res.status(404).json({ message: "Allocation row not found" });
    res.status(200).json(updatedRecord);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. DELETE ALLOCATION ROW
router.delete('/:id', async (req, res) => {
  try {
    const deletedRecord = await CourseAllocation.findByIdAndDelete(req.params.id);
    if (!deletedRecord) return res.status(404).json({ message: "Allocation record not found" });
    res.status(200).json({ message: "Course allocation deleted cleanly" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;