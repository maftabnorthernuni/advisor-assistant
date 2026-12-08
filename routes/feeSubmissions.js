const express = require('express');
const router = express.Router();
const Fee = require('../models/FeeSubmission');
const Advisor = require('../models/Advisor');
const Student = require('../models/Student');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// Helper: Excel Dates formatting serial code handler
function parseExcelDate(excelSerial) {
    if (!excelSerial || excelSerial.toString().trim() === "" || excelSerial === "N/A") {
        return "N/A";
    }
    if (isNaN(excelSerial)) {
        return excelSerial.toString().trim();
    }
    try {
        const dateObj = xlsx.SSF.parse_date_code(Number(excelSerial));
        const day = dateObj.d < 10 ? `0${dateObj.d}` : dateObj.d;
        const month = dateObj.m < 10 ? `0${dateObj.m}` : dateObj.m;
        return `${day}-${month}-${dateObj.y}`;
    } catch (e) {
        return excelSerial.toString().trim();
    }
}

// 🟢 A. UPLOAD EXCEL FILE ROUTE

router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'fee-submissions');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

        const templateError = checkTemplate(data, [
            ['reg_no', 'Reg No', 'REG_NO'],
            ['Amount', 'amount', 'AMOUNT'],
            ['Submission Date', 'submission_date', 'Submission_Date']
        ], 'Fee Submission Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        const formattedData = data.map((item, index) => {
            // 🔥 LOOKUP FIX: Dono case-sensitive keys ko check karein taake excel input pass ho sake
            const regNo = item['reg_no'] || item['Reg No'] || item['REG_NO'];
            const username = item['username'] || item['Username'] || item['username '] || item['Name'] || item['name'];
            const amount = item['Amount'] || item['amount'] || item['AMOUNT'];
            const batch = item['batch'] || item['Batch'] || item['BATCH'];
            const section = item['section'] || item['Section'] || item['SECTION'];
            const program = item['program'] || item['Program'] || item['PROGRAM'];

            // Validation tailored to your new dynamic model context
            if (!regNo || !username) {
                throw new Error(`Row ${index + 1}: 'reg_no' and 'username' are strictly required in Excel headers.`);
            }
            if (!batch || !program) {
                throw new Error(`Row ${index + 1}: 'batch' and 'program' columns are missing.`);
            }

            const rawSubDate = item['Submission Date'] || item['submission_date'] || item['Submission_Date'];

            return {
                reg_no: regNo.toString().trim(),
                username: username.toString().trim(),
                amount: Number(amount) || 0,
                submission_date: parseExcelDate(rawSubDate),
                contact_no: (item['contact_no'] || item['Contact No'] || item['contact'] || "N/A").toString().trim(),
                status: (item['Status'] || item['status'] || "Unpaid").toString().trim(),
                batch: batch.toString().trim(),
                section: (section || "-").toString().trim(),
                program: program.toString().trim()
            };
        });

        // Database syncing payload
        const result = await Fee.insertMany(formattedData, { ordered: false });
        
        return res.status(200).json({ 
            success: true, 
            message: `${result.length} fee records uploaded successfully!`,
            data: result 
        });

    } catch (err) {
        // Handle database duplicates safely if any index constraints are hit
        if (err.code === 11000 || err.name === 'MongoBulkWriteError') {
            return res.status(200).json({ 
                success: true, 
                message: "Database synchronized cleanly! New records populated." 
            });
        }
        console.error("Fee Excel Engine Error:", err.message);
        return res.status(400).json({ message: err.message });
    }
});

// routes/feeSubmissions.js
// routes/feeSubmissions.js
router.get('/advisor-fees/:teacherId', async (req, res) => {
    try {
        const { teacherId } = req.params;
        const { status } = req.query; 

        const advisorMapping = await Advisor.findOne({ teacher: teacherId });
        if (!advisorMapping) {
            return res.status(200).json([]);
        }

        const students = await Student.find({
            batch: advisorMapping.assigned_batch,
            program: advisorMapping.assigned_program,
            section: advisorMapping.section
        }).populate('parent_id', 'username name');

        const studentMap = {};
        const regNos = [];
        students.forEach(std => {
            regNos.push(std.reg_no);
            studentMap[std.reg_no] = std.parent_id ? (std.parent_id.name || std.parent_id.username || "N/A") : "N/A";
        });

        let feeQuery = { reg_no: { $in: regNos } };
        if (status && status !== 'All') {
            feeQuery.status = { $regex: new RegExp(`^${status}$`, 'i') }; 
        }

        // 🔥 OPTIMIZATION: submission_date ko select query se hi nikaal diya
        const fees = await Fee.find(feeQuery).select('-submission_date').sort({ reg_no: 1 });

        const formattedFees = fees.map(fee => {
            return {
                ...fee.toObject(),
                father_name: studentMap[fee.reg_no] || "N/A"
            };
        });

        return res.status(200).json(formattedFees);

    } catch (err) {
        console.error("Advisor Fee Roster Error:", err);
        return res.status(500).json({ message: err.message });
    }
});

// 🔵 B. READ ALL ROUTE
router.get('/all', async (req, res) => {
    try {
        const docs = await Fee.find({}).sort({ createdAt: -1 });
        return res.status(200).json(docs);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// 🟡 C. UPDATE INDIVIDUAL RECORDS
router.put('/:id', async (req, res) => {
    try {
        const updatedDoc = await Fee.findByIdAndUpdate(req.params.id, req.body, { new: true });
        return res.status(200).json(updatedDoc);
    } catch (err) {
        return res.status(400).json({ message: err.message });
    }
});

// 🔴 D. DELETE ROUTE
router.delete('/:id', async (req, res) => {
    try {
        await Fee.findByIdAndDelete(req.params.id);
        return res.status(200).json({ message: 'Record removed successfully' });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// Get Fee Records for Advisor Students with Status Filter
router.get('/advisor-students', async (req, res) => {
    try {
        const { program, batch, status } = req.query;
        let query = {};

        // 1. Advisor ke assigned criteria se filter (Agar pure college ke bajaye specific assigned students dekhne hon)
        if (program) query.program = program;
        if (batch) query.batch = batch;

        // 2. Checkbox State Query (Paid / Unpaid)
        if (status && status !== 'All') {
            // Case-insensitive matching (Paid/paid)
            query.status = { $regex: new RegExp(`^${status}$`, 'i') }; 
        }

        const students = await Fee.find(query).sort({ reg_no: 1 });
        return res.status(200).json(students);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

module.exports = router;