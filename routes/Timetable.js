const express = require('express');
const router = express.Router();
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');
const Timetable = require('../models/Timetable');

const upload = multer({ dest: process.env.VERCEL ? '/tmp' : 'uploads/' });

// --- Helper Function: Excel Decimal Time ko HH:MM mein convert karne ke liye ---
function formatExcelTime(excelTime) {
    if (typeof excelTime === 'number') {
        // Excel numbers ko total minutes mein convert karna (24 hours = 1440 mins)
        const totalMinutes = Math.round(excelTime * 24 * 60);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        
        // Zero padding lagana (e.g., "09:05")
        const formattedHours = hours.toString().padStart(2, '0');
        const formattedMinutes = minutes.toString().padStart(2, '0');
        
        return `${formattedHours}:${formattedMinutes}`;
    }
    // Agar pehle se string format mein hai toh trim karke bhej do
    return excelTime ? excelTime.toString().trim() : "";
}

// --- Upload Excel Data with Duplicate Validation & Time Fix ---
router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'timetable');

        const workbook = xlsx.readFile(req.file.path);
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

        const templateError = checkTemplate(data, [['day_of_week'], ['start_time'], ['end_time']], 'Timetable Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        let skippedCount = 0;
        let savedCount = 0;

        for (let row of data) {
            // 1. Time formats ko theek karein decimal se HH:MM mein
            const startTimeFormatted = formatExcelTime(row.start_time);
            const endTimeFormatted = formatExcelTime(row.end_time);

            // 2. Check karein ke kya yeh record pehle se database mein hai?
            const isDuplicate = await Timetable.findOne({
                semester: row.semester,
                section: row.section,
                day_of_week: row.day_of_week,
                start_time: startTimeFormatted
            });

            if (isDuplicate) {
                skippedCount++;
                console.log(`Skipped Duplicate: ${row.semester}-${row.section} on ${row.day_of_week} at ${startTimeFormatted}`);
                continue; // Agar duplicate hai toh is loop row ko skip karke agli par jao
            }

            // 3. Agar naya hai toh insert karein
            await Timetable.create({
                semester: row.semester,
                section: row.section,
                day_of_week: row.day_of_week,
                subject: row.subject,
                teacher: row.teacher,
                room: row.room,
                start_time: startTimeFormatted,
                end_time: endTimeFormatted
            });
            savedCount++;
        }

        res.status(201).json({ 
            message: `Processing done. Saved: ${savedCount}, Skipped Duplicates: ${skippedCount}` 
        });

    } catch (err) {
        console.error("Upload Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// --- Fetch Timetable Records ---
router.get('/', async (req, res) => {
    try {
        const records = await Timetable.find().sort({ semester: 1, section: 1, start_time: 1 });
        res.json(records);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ... (Upar wala purana code waise hi rahega, file ke end mein ye add karein)

// --- 1. UPDATE/EDIT A TIMETABLE SLOT ---
router.put('/:id', async (req, res) => {
    try {
        const { semester, section, day_of_week, start_time } = req.body;

        // Validation: Check karein ke kahin update karne ke baad naya data kisi aur slot se duplicate toh nahi ho raha?
        if (semester && section && day_of_week && start_time) {
            const isDuplicate = await Timetable.findOne({
                _id: { $ne: req.params.id }, // Jis slot ko update kar rahe hain usey chorr kar baki database check karein
                semester,
                section,
                day_of_week,
                start_time
            });

            if (isDuplicate) {
                return res.status(400).json({ message: "Error: This time slot conflicts with another class!" });
            }
        }

        const updatedSlot = await Timetable.findByIdAndUpdate(
            req.params.id, 
            { $set: req.body }, 
            { new: true } // new: true se updated data wapas milta hai
        );

        if (!updatedSlot) {
            return res.status(404).json({ message: "Timetable slot not found" });
        }

        res.status(200).json({ message: "Updated successfully", data: updatedSlot });
    } catch (err) {
        console.error("Update Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// --- 2. DELETE A TIMETABLE SLOT ---
router.delete('/:id', async (req, res) => {
    try {
        const deletedSlot = await Timetable.findByIdAndDelete(req.params.id);
        
        if (!deletedSlot) {
            return res.status(404).json({ message: "Timetable slot not found" });
        }

        res.status(200).json({ message: "Slot deleted successfully from MongoDB" });
    } catch (err) {
        console.error("Delete Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

module.exports = router;
