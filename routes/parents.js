// routes/parent.js
const express = require('express');
const router = express.Router();
const Parent = require('../models/Parent');
const User = require('../models/User');
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// UPLOAD PARENT EXCEL (With Advanced Sanitization)
// ==========================================
router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'parents');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

        const templateError = checkTemplate(data, [['cnic'], ['address']], 'Parent Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        let insertedCount = 0;
        let skippedCount = 0;

        for (let index = 0; index < data.length; index++) {
            const item = data[index];

            // 1. Strict String Conversion (Handles number formats from Excel safely)
            let rawCnic = item.cnic !== undefined && item.cnic !== null ? item.cnic.toString().trim() : null;
            let username = item.username !== undefined && item.username !== null ? item.username.toString().trim() : null;
            let email = item.email !== undefined && item.email !== null ? item.email.toString().trim().toLowerCase() : null;
            let password = item.password !== undefined && item.password !== null ? item.password.toString().trim() : "123456";
            let contact_no = item.contact_no !== undefined && item.contact_no !== null ? item.contact_no.toString().trim() : "N/A";
            let address = item.address !== undefined && item.address !== null ? item.address.toString().trim() : "N/A";
            let roleInput = item.role ? item.role.toString().trim().toLowerCase() : "parent";

            // 2. Floating point cleanup (e.g., if Excel parses 12345 as 12345.0)
            if (rawCnic && rawCnic.includes('.')) {
                rawCnic = rawCnic.split('.')[0];
            }
            if (contact_no && contact_no.includes('.')) {
                contact_no = contact_no.split('.')[0];
            }

            // 3. Remove dashes or spaces from CNIC for precise matching
            if (rawCnic) {
                rawCnic = rawCnic.replace(/[^0-9a-zA-Z]/g, "");
            }

            // Guard Check: Skip row if essential keys are missing
            if (!rawCnic || !username || !email) {
                console.log(`[Row ${index + 1} Missing Data]: Skipped.`);
                skippedCount++;
                continue;
            }

            // 4. Duplicate Lookup Execution
            const parentExists = await Parent.findOne({ cnic: rawCnic });
            const userExists = await User.findOne({ email: email });

            if (parentExists || userExists) {
                console.log(`[Row ${index + 1} Skipped]: Parent with CNIC ${rawCnic} or Email ${email} already exists.`);
                skippedCount++;
                continue;
            }

            // STEP A: Insert to Core Auth Table (User)
            const newUser = await User.create({
                username: username,
                email: email,
                password: password,
                contact_no: contact_no,
                role: roleInput
            });

            // STEP B: Insert to Profile Table (Parent) linked with user._id
            await Parent.create({
                user: newUser._id,
                cnic: rawCnic,
                username: username,
                contact_no: contact_no,
                address: address
            });

            insertedCount++;
        }

        return res.status(200).json({ 
            success: true, 
            message: "Excel parsing completed successfully!",
            inserted: insertedCount,
            skipped: skippedCount
        });

    } catch (err) {
        console.error("Excel Processing Core Error:", err);
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// GET ALL PARENTS
// ==========================================
router.get('/all', async (req, res) => {
    try {
        const parents = await Parent.find({}).populate('user').sort({ createdAt: -1 });
        return res.status(200).json(parents);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});
// ==========================================
// 3. UPDATE PARENT
// ==========================================
router.put('/:id', async (req, res) => {
    try {
        const parent = await Parent.findById(req.params.id);
        if (!parent) return res.status(404).json({ message: "Parent record not found" });

        const updatedParent = await Parent.findByIdAndUpdate(
            req.params.id,
            { $set: req.body },
            { new: true }
        ).populate('user');

        if (req.body.username || req.body.contact_no) {
            await User.findByIdAndUpdate(parent.user, {
                $set: {
                    username: req.body.username || parent.username,
                    contact_no: req.body.contact_no || parent.contact_no
                }
            });
        }

        return res.status(200).json(updatedParent);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// ==========================================
// 4. DELETE PARENT & USER ACCOUNT
// ==========================================
router.delete('/:id', async (req, res) => {
    try {
        const parent = await Parent.findById(req.params.id);
        if (!parent) return res.status(404).json({ message: "Parent record not found" });

        await User.findByIdAndDelete(parent.user);
        await Parent.findByIdAndDelete(req.params.id);

        return res.status(200).json({ success: true, message: "Parent and associated account deleted!" });
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

module.exports = router;