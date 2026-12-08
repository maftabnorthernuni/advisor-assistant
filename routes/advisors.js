// routes/advisor.js
const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const Advisor = require('../models/Advisor');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// EXCEL UPLOAD & CROSS-REFERENCE LINKING ENGINE
// ==========================================
router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'advisors');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel sheet is empty" });

        const templateError = checkTemplate(data, [['F_id'], ['reg_no'], ['session']], 'Advisor Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        let assignedCount = 0;
        let skippedCount = 0;

        for (let i = 0; i < data.length; i++) {
            const item = data[i];

            // Target your specific Excel headers: F_id, reg_no, session
            let f_id = item.F_id !== undefined && item.F_id !== null ? item.F_id.toString().trim() : null;
            let reg_no = item.reg_no !== undefined && item.reg_no !== null ? item.reg_no.toString().trim() : null;
            let session = item.session !== undefined && item.session !== null ? item.session.toString().trim() : "N/A";

            // Float dynamic cleanup for numeric formats
            if (f_id && f_id.includes('.')) f_id = f_id.split('.')[0];
            if (reg_no && reg_no.includes('.')) reg_no = reg_no.split('.')[0];
            if (session && session.includes('.')) session = session.split('.')[0];

            if (!f_id || !reg_no) {
                skippedCount++;
                continue;
            }

            // STEP 1: Teacher find karein database se using Excel F_id
            const teacherRecord = await Teacher.findOne({ f_id: f_id });
            
            // STEP 2: Student find karein database se using Excel reg_no
            const studentRecord = await Student.findOne({ reg_no: reg_no });

            // Safety Check: Agar system mein student ya teacher pehle se upload nahi hain to line skip ho jaye
            if (!teacherRecord || !studentRecord) {
                console.log(`[Advisor Sync Mismatch]: Row ${i + 1} skipped. Reason: Missing Teacher (${f_id}) or Student (${reg_no}) in DB.`);
                skippedCount++;
                continue;
            }

            // STEP 3: Advisor collection mein entries find ya create karein group mappings ke liye
            let advisorInstance = await Advisor.findOne({ advisor_id: f_id, assigned_batch: session });

            if (!advisorInstance) {
                // Agar is batch ke liye is advisor ka profile mapping session database mein nahi bana, toh naya create karein
                advisorInstance = await Advisor.create({
                    teacher: teacherRecord._id,
                    advisor_id: f_id,
                    name: teacherRecord.username, // Teacher component ka full user identity name mapping
                    assigned_batch: session,
                    assigned_program: studentRecord.program || "N/A",
                    section: studentRecord.section || "A"
                });
            }

            // STEP 4: Student table ke andar ja kar Advisor ki generated MongoDB Object _id reference save karein
            studentRecord.advisor = advisorInstance._id;
            studentRecord.batch = session; // Sync excel session back to student data layout
            await studentRecord.save();

            assignedCount++;
        }

        return res.status(200).json({
            success: true,
            assigned: assignedCount,
            skipped: skippedCount
        });

    } catch (err) {
        console.error("Advisor Master Linker Engine crashed:", err);
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// RETRIEVE ALL ADVISORS (For Frontend UI Grid rendering)
// ==========================================
router.get('/all', async (req, res) => {
    try {
        // Data records read execution query path
        const advisors = await Advisor.find({}).sort({ createdAt: -1 });
        return res.status(200).json(advisors);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// EDIT SINGLE ADVISOR RECORD
// ==========================================
router.put('/:id', async (req, res) => {
  try {
    const updated = await Advisor.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          advisor_id: req.body.advisor_id,
          name: req.body.name,
          assigned_batch: req.body.assigned_batch,
          assigned_program: req.body.assigned_program,
          section: req.body.section
        }
      },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Advisor record not found' });
    res.status(200).json(updated);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// DELETE ADVISOR ASSIGNMENT (Teacher/User account untouched)
// ==========================================
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Advisor.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Advisor record not found' });
    res.status(200).json({ success: true, message: 'Advisor assignment removed' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;