// routes/teacher.js
const express = require('express');
const router = express.Router();
const Teacher = require('../models/Teacher');
const User = require('../models/User');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// 1. UPLOAD TEACHER BATCH VIA EXCEL
// ==========================================
router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'teachers');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel sheet is empty" });

        const templateError = checkTemplate(data, [['F_id'], ['Designation']], 'Teacher Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        let insertedCount = 0;
        let skippedCount = 0;

        for (let index = 0; index < data.length; index++) {
            const item = data[index];

            // Mapping exactly to your specified Excel sheet columns
            let f_id = item.F_id !== undefined && item.F_id !== null ? item.F_id.toString().trim() : null;
            let username = item.username !== undefined && item.username !== null ? item.username.toString().trim() : null;
            let email = item.email !== undefined && item.email !== null ? item.email.toString().trim().toLowerCase() : null;
            let designation = item.Designation !== undefined && item.Designation !== null ? item.Designation.toString().trim() : "Lecturer";
            let department = item.Department !== undefined && item.Department !== null ? item.Department.toString().trim() : "CS";
            let password = item.password !== undefined && item.password !== null ? item.password.toString().trim() : "123456";
            let contact = item.contact !== undefined && item.contact !== null ? item.contact.toString().trim() : "N/A";
            let roleInput = item.role ? item.role.toString().trim().toLowerCase() : "teacher";

            // Float points tracking filter for phone numbers/IDs
            if (f_id && f_id.includes('.')) f_id = f_id.split('.')[0];
            if (contact && contact.includes('.')) contact = contact.split('.')[0];

            // Validation check
            if (!f_id || !username || !email) {
                skippedCount++;
                continue;
            }

            // Conflict lookup query
            const teacherExists = await Teacher.findOne({ f_id: f_id });
            const userExists = await User.findOne({ email: email });

            if (teacherExists || userExists) {
                skippedCount++;
                continue;
            }

            // STEP A: Store Auth Info inside main User table
            const newUser = await User.create({
                username: username,
                email: email,
                password: password,
                contact_no: contact,
                role: roleInput
            });

            // STEP B: Store Profile mapping parameters inside Teacher table
            await Teacher.create({
                user: newUser._id, // Injecting relative identity reference token
                f_id: f_id,
                username: username,
                designation: designation,
                department: department
            });

            insertedCount++;
        }

        return res.status(200).json({
            success: true,
            inserted: insertedCount,
            skipped: skippedCount
        });

    } catch (err) {
        console.error("Teacher Engine Exception:", err);
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// 2. RETRIEVE ALL TEACHERS
// ==========================================


// GET: Fetch all teachers except the logged-in advisor
// GET: Fetch all teachers/advisors except the logged-in user with real designaton & f_id
router.get('/all-except/:loggedUserId', async (req, res) => {
    try {
        const { loggedUserId } = req.params;
        
        // 1. Pehle saare users nikalwain jinka role Teacher ya Advisor ho, except loggedUserId
        const users = await User.find({
            _id: { $ne: loggedUserId },
            role: { $in: ['teacher', 'advisor', 'Teacher', 'Advisor'] }
        }).select('username email role');

        const userIds = users.map(u => u._id);

        // 2. Ab Teacher/Faculty model se real designation aur f_id map karein
        // Note: Apne model name (e.g., Teacher ya Faculty) ke mutabiq name adjust kar lein
        const Teacher = require('../models/Teacher'); // Ya jo bhi aapka model hai
        const realTeachers = await Teacher.find({ user: { $in: userIds } }).populate('user');

        const formattedTeachers = realTeachers.map(t => ({
            teacher_id: t.user._id.toString(), // Unified User Mongo ID for meeting submission
            f_id: t.f_id || t.faculty_id || "T-GEN-01", // Aapka real core field name
            name: t.user.username,
            designation: t.designation || "Assistant Professor" // Real field value from db
        }));

        return res.status(200).json(formattedTeachers);
    } catch (err) {
        console.error("Teacher fetch matrix error:", err);
        return res.status(500).json({ message: err.message });
    }
});


router.get('/all', async (req, res) => {
    try {
        const teachers = await Teacher.find({}).populate('user').sort({ createdAt: -1 });
        return res.status(200).json(teachers);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// 3. EDIT SINGLE TEACHER OPERATION
// ==========================================
router.put('/:id', async (req, res) => {
    try {
        const teacher = await Teacher.findById(req.params.id);
        if (!teacher) return res.status(404).json({ message: "Faculty record not located" });

        // Update Teacher Collection parameters
        const updatedTeacher = await Teacher.findByIdAndUpdate(
            req.params.id,
            { 
                $set: {
                    username: req.body.username,
                    designation: req.body.designation,
                    department: req.body.department
                } 
            },
            { new: true }
        ).populate('user');

        // Simultaneously sync data changes back to main User authentication profile
        await User.findByIdAndUpdate(teacher.user, {
            $set: { username: req.body.username }
        });

        return res.status(200).json(updatedTeacher);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// 4. CASCADE DELETE TEACHER & USER ACCOUNT
// ==========================================
router.delete('/:id', async (req, res) => {
    try {
        const teacher = await Teacher.findById(req.params.id);
        if (!teacher) return res.status(404).json({ message: "Target profile missing" });

        await User.findByIdAndDelete(teacher.user); // Destroys auth account safely
        await Teacher.findByIdAndDelete(req.params.id); // Destroys relational record card

        return res.status(200).json({ success: true, message: "Faculty records flushed from cluster nodes." });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

module.exports = router;