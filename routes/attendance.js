const express = require('express');
const Attendance = require('../models/Attendance');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');
const router = express.Router();

const upload = multer({ storage: multer.memoryStorage() });

// Excel date cell Date object, serial number, ya string - kisi bhi format mein ho sake, safely parse karta hai
function parseAttendanceDate(val) {
  if (!val) return new Date();
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  if (typeof val === 'number') {
    const parsed = xlsx.SSF.parse_date_code(val);
    if (parsed) return new Date(parsed.y, parsed.m - 1, parsed.d);
  }
  const str = val.toString().trim();

  // DD-MM-YYYY ya DD/MM/YYYY format (jaise "22-06-2026") - JS Date isko khud nahi samajhta
  const ddmmyyyy = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
  if (ddmmyyyy) {
    const day = parseInt(ddmmyyyy[1], 10);
    const month = parseInt(ddmmyyyy[2], 10);
    const year = parseInt(ddmmyyyy[3], 10);
    const d = new Date(year, month - 1, day);
    if (!isNaN(d.getTime())) return d;
  }

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
}

router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'attendance');

    const workbook = xlsx.read(req.file.buffer, { type: 'buffer', cellDates: true });
    const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

    if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

    const templateError = checkTemplate(data, [
      ['Reg_No', 'reg_no', 'Reg No'],
      ['Std name', 'student_name', 'Std Name'],
      ['Teacher Name', 'teacher_name'],
      ['Subject name', 'subject_name', 'Subject Name']
    ], 'Attendance Upload');
    if (templateError) return res.status(400).json({ message: templateError });

    let inserted = 0;
    let skipped = 0;

    for (const item of data) {
      const reg_no = (item['Reg_No'] || item['reg_no'] || item['Reg No'] || '').toString().trim();
      const student_name = (item['Std name'] || item['student_name'] || item['Std Name'] || '').toString().trim();
      const teacher_name = (item['Teacher Name'] || item['teacher_name'] || '').toString().trim();
      const subject_name = (item['Subject name'] || item['subject_name'] || item['Subject Name'] || '').toString().trim();
      const status = (item['status'] || item['Status'] || 'Present').toString().trim();
      const rawDate = item['date'] || item['Date'];
      const parsedDate = parseAttendanceDate(rawDate);

      if (!reg_no || !student_name || !parsedDate) {
        skipped++;
        continue;
      }

      await Attendance.create({
        reg_no,
        student_name,
        teacher_name,
        subject_name,
        status,
        date: parsedDate
      });
      inserted++;
    }

    res.status(201).json({ message: `${inserted} attendance records uploaded, ${skipped} skipped.`, inserted, skipped });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
  const attendance = await Attendance.create(req.body);
  res.status(201).json(attendance);
});

router.get('/', async (req, res) => {
  const records = await Attendance.find()
    .populate('student')
    .populate('course');
  res.json(records);
});

router.get('/:id', async (req, res) => {
  const record = await Attendance.findById(req.params.id)
    .populate('student course');
  res.json(record);
});

router.put('/:id', async (req, res) => {
  const record = await Attendance.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(record);
});

router.delete('/:id', async (req, res) => {
  await Attendance.findByIdAndDelete(req.params.id);
  res.json({ message: 'Attendance deleted' });
});

module.exports = router;
