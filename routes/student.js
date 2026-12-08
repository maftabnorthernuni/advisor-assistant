// routes/student.js
const express = require('express');
const router = express.Router();
const Student = require('../models/Student');
const User = require('../models/User');
const Parent = require('../models/Parent')
const Advisor = require('../models/Advisor')
const multer = require('multer');
const xlsx = require('xlsx');
const { saveUploadCopy } = require('../utils/saveUpload');
const { checkTemplate } = require('../utils/excelValidator');

const upload = multer({ storage: multer.memoryStorage() });

// routes/student.js (Excel Upload Block with Auto Parent Lookup)
router.post('/upload-excel', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        saveUploadCopy(req.file, 'students');

        const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
        const data = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);

        if (data.length === 0) return res.status(400).json({ message: "Excel file is empty" });

        const templateError = checkTemplate(data, [['reg_no'], ['f_cnic']], 'Student Upload');
        if (templateError) return res.status(400).json({ message: templateError });

        let insertedCount = 0;
        let skippedCount = 0;

        for (let index = 0; index < data.length; index++) {
            const item = data[index];

            const reg_no = item.reg_no ? item.reg_no.toString().trim() : null;
            const username = item.username ? item.username.toString().trim() : null;
            const email = item.email ? item.email.toString().trim() : null;
            const password = item.password ? item.password.toString().trim() : "123456"; 
            let roleInput = item.role ? item.role.toString().trim().toLowerCase() : "student";
            
            let rawFatherCnic = item.f_cnic ? item.f_cnic.toString().trim().replace(/[^0-9a-zA-Z]/g, "") : "N/A";

            if (!reg_no || !username || !email) {
                skippedCount++;
                continue;
            }

            const studentExists = await Student.findOne({ reg_no: reg_no });
            
            // 🔥 FIX: Student upload mein bhi username validation check lagaya
            const userExists = await User.findOne({ 
                $or: [
                    { email: email },
                    { username: username }
                ]
            });

            if (studentExists || userExists) {
                console.log(`[Student Row ${index + 1} Skipped]: Reg No (${reg_no}), Email (${email}), or Username (${username}) already exists.`);
                skippedCount++;
                continue;
            }

            // 🔍 Parent lookup filter layer (Ab Parent defined hai, toh error nahi aayega!)
            let matchedParentId = null;
            if (rawFatherCnic !== "N/A" && rawFatherCnic !== "") {
                const foundParent = await Parent.findOne({ cnic: rawFatherCnic });
                if (foundParent) {
                    matchedParentId = foundParent._id;
                    console.log(`🎯 [MATCH FOUND]: Linked ${username} with Parent ID: ${matchedParentId}`);
                }
            }

            const newUser = await User.create({
                username: username,
                email: email,
                password: password,
                contact_no: item.contact_no ? item.contact_no.toString().trim() : "N/A",
                role: roleInput
            });

            await Student.create({
                user: newUser._id, 
                reg_no: reg_no,
                username: username,
                contact_no: item.contact_no ? item.contact_no.toString().trim() : "N/A",
                batch: item.batch ? item.batch.toString().trim() : "N/A",
                program: item.program ? item.program.toString().trim().toUpperCase() : "N/A",
                section: item.section ? item.section.toString().trim().toUpperCase() : "A",
                f_cnic: rawFatherCnic,
                parent_id: matchedParentId 
            });

            insertedCount++;
        }

        return res.status(200).json({ 
            success: true, 
            message: "Excel parsing executed safely with automated checks!",
            inserted: insertedCount,
            skipped: skippedCount
        });

    } catch (err) {
        console.error("Student Excel Upload Error:", err);
        return res.status(500).json({ message: err.message });
    }
});

router.get('/all', async (req, res) => {
    try {
        const students = await Student.find({}).populate('user').sort({ createdAt: -1 });
        return res.status(200).json(students);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// routes/student.js
// router.get('/my-advised-roster/:teacherId', async (req, res) => {
//     try {
//         const { teacherId } = req.params;

//         // 1. Advisor ki allocation profile nikalwain (e.g., Batch: 2022, Program: BSCS, Section: A)
//         const advisorMapping = await Advisor.findOne({ teacher: teacherId });
        
//         if (!advisorMapping) {
//             return res.status(200).json({
//                 advisor_info: null,
//                 students: []
//             });
//         }

//         console.log(`🔍 [ROSTER ENGINE]: Fetching students for Advisor allocation: ${advisorMapping.assigned_program}-${advisorMapping.assigned_batch} (${advisorMapping.section})`);

//         // 2. 🔥 FIX: Code ko smart banaya. Ab yeh direct batch, program aur section se automatic filter karega!
// const students = await Student.find({
//     batch: advisorMapping.assigned_batch,
//     program: advisorMapping.assigned_program,
//     section: advisorMapping.section
// })
// .populate('user', 'username email')
// .populate('parent_id', 'username'); // 🔥 FIX: Parent ka naam bhi sath layen

// // routes/student.js
// const formattedStudents = students.map(student => {
//     // Check karein k parent_id object hai ya nahi
//     const parentName = student.parent_id 
//         ? (student.parent_id.name || student.parent_id.username || "N/A") 
//         : "N/A";

//     return {
//         std_id: student.reg_no,        
//         std_name: student.username,    
//         father_name: parentName, // Yahan ab sahi naam aayega
//         contact_no: student.contact_no || "N/A",
//         semester_no: student.batch || "N/A", 
//         section: student.section,
//         program: student.program
//     };
// });

//         return res.status(200).json({
//             advisor_info: {
//                 batch: advisorMapping.assigned_batch,
//                 program: advisorMapping.assigned_program,
//                 section: advisorMapping.section
//             },
//             students: formattedStudents
//         });

//     } catch (err) {
//         console.error("Auto Roster Link Failure:", err);
//         return res.status(500).json({ message: err.message });
//     }
// });

router.get('/my-advised-roster/:teacherId', async (req, res) => {
    try {
        const { teacherId } = req.params;
        const advisorMapping = await Advisor.findOne({ teacher: teacherId });
        
        if (!advisorMapping) {
            return res.status(200).json({ advisor_info: null, students: [] });
        }

        // Parent table ko full populate karain taake cnic aur username dono milain
        const students = await Student.find({
            batch: advisorMapping.assigned_batch,
            program: advisorMapping.assigned_program,
            section: advisorMapping.section
        })
        .populate('user', 'username email')
        .populate('parent_id'); // Pura parent object leak/populate karain
                
        const formattedStudents = students.map(student => {
            const parentObj = student.parent_id;
            
            // 🔥 CRITICAL FIX: Ensure values are strict nulls instead of empty strings if missing
            const sMongoId = student._id ? student._id.toString() : null;
            const pMongoId = (parentObj && parentObj._id) ? parentObj._id.toString() : null;

            return {
                student_mongo_id: sMongoId, // Student ki database Mongo ID
                std_id: student.reg_no,        
                std_name: student.username,    
                father_name: parentObj ? (parentObj.name || parentObj.username || "N/A") : "N/A",
                father_cnic: parentObj ? (parentObj.cnic || "N/A") : (student.f_cnic || "N/A"),
                parent_mongo_id: pMongoId, // Parent ki database Mongo ID
                contact_no: student.contact_no || "N/A",
                section: student.section,
                program: student.program
            };
        });

        return res.status(200).json({
            advisor_info: {
                batch: advisorMapping.assigned_batch,
                program: advisorMapping.assigned_program,
                section: advisorMapping.section
            },
            students: formattedStudents
        });

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// routes/student.js (Add at the bottom before module.exports)

// ==========================================================
// SYNC ALL UNLINKED STUDENTS WITH PARENTS (CNIC Matching)
// ==========================================================
router.post('/sync-parents-mapping', async (req, res) => {
    try {
        console.log("🔄 [SYNC ENGINE]: Parent-Student linking triggered...");
        
        // Un sab students ko find karo jinka parent_id abhi tak assigned nahi hai (null ya default text hai)
        const unlinkedStudents = await Student.find({
            $or: [
                { parent_id: null },
                { parent_id: "N/A" }
            ]
        });

        let syncSuccessCount = 0;

        for (let student of unlinkedStudents) {
            if (student.f_cnic && student.f_cnic !== "N/A" && student.f_cnic !== "") {
                
                // Sanitize string matching safeguard
                const sanitizedCnic = student.f_cnic.trim().replace(/[^0-9a-zA-Z]/g, "");

                // Check parent table
                const dynamicParent = await Parent.findOne({ cnic: sanitizedCnic });

                if (dynamicParent) {
                    // Update current iteration target student document node
                    student.parent_id = dynamicParent._id;
                    await student.save();
                    syncSuccessCount++;
                }
            }
        }

        return res.status(200).json({
            success: true,
            message: `Synchronization complete. Map engine linked ${syncSuccessCount} students with their respective parents.`,
            total_scanned: unlinkedStudents.length,
            successfully_linked: syncSuccessCount
        });

    } catch (err) {
        console.error("Sync Engine Failure:", err);
        return res.status(500).json({ success: false, message: err.message });
    }
});

router.get('/by-user/:userId', async (req, res) => {
    try {
        const student = await Student.findOne({ user: req.params.userId });
        if (!student) return res.status(404).json({ message: "Student not found" });
        res.status(200).json({ studentId: student._id });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// router.get('/student/meetings/:studentId', async (req, res) => {
//     try {
//         const { studentId } = req.params;
//         // Sirf is student ki meetings query karein aur latest upar layein
//         const studentMeetings = await Meeting.find({ student_id: studentId }).sort({ createdAt: -1 });
//         res.status(200).json(studentMeetings);
//     } catch (error) {
//         res.status(500).json({ error: error.message });
//     }
// });

// router.post('/student/meetings/reply', async (req, res) => {
//     try {
//         const { meetingId, status, studentReply } = req.body;

//         // Specific meeting row ko target karke status aur comment update karna
//         const updatedMeeting = await Meeting.findByIdAndUpdate(
//             meetingId,
//             { 
//                 status: status,              // 'Approved' ya 'Rejected'
//                 student_reply: studentReply  // Student ka message/reason
//             },
//             { new: true }
//         );

//         if (!updatedMeeting) return res.status(404).json({ message: "Meeting record not found" });

//         // Note: Jab Advisor apna portal kholega ya reload kareya, toh usey 
//         // status 'Approved'/'Rejected' aur student ka comment saaf dikhayi dega.
//         res.status(200).json({ success: true, data: updatedMeeting });
//     } catch (error) {
//         res.status(500).json({ error: error.message });
//     }
// });

// router.get('/meetings/student-fetch/:studentId', async (req, res) => {
//     try {
//         // Frontend se aane wali logged-in student ki ID
//         const loggedInStudentId = req.params.studentId;

//         // Table/Collection mein filter lagaya: Sirf wahi meetings laao jahan ID match kare
//         const myMeetings = await Meeting.find({ student_id: loggedInStudentId }).sort({ createdAt: -1 });

//         res.status(200).json(myMeetings);
//     } catch (error) {
//         console.error("Meetings fetch error:", error);
//         res.status(500).json({ message: "Database query failed", error });
//     }
// });

// ==========================================
// EDIT SINGLE STUDENT RECORD
// ==========================================
router.put('/:id', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student record not found' });

    const updatedStudent = await Student.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          reg_no: req.body.reg_no,
          username: req.body.username,
          batch: req.body.batch,
          program: req.body.program,
          section: req.body.section,
          contact_no: req.body.contact_no
        }
      },
      { new: true, runValidators: true }
    );

    // Sync name changes back to the login account too
    if (student.user) {
      await User.findByIdAndUpdate(student.user, { $set: { username: req.body.username } });
    }

    res.status(200).json(updatedStudent);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// CASCADE DELETE STUDENT & USER ACCOUNT
// ==========================================
router.delete('/:id', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student record not found' });

    if (student.user) await User.findByIdAndDelete(student.user);
    await Student.findByIdAndDelete(req.params.id);

    res.status(200).json({ success: true, message: 'Student record deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// GET CHILDREN + OWN PROFILE FOR LOGGED-IN PARENT
// Parent Portal ka Home/Meeting/Complaint sab isi endpoint par depend karte hain
// ==========================================
router.get('/by-parent/:userId', async (req, res) => {
  try {
    const parentRecord = await Parent.findOne({ user: req.params.userId });
    if (!parentRecord) {
      return res.status(404).json({ message: "Parent not found" });
    }

    const students = await Student.find({ parent_id: parentRecord._id })
      .populate({ path: 'advisor', populate: { path: 'teacher' } });

    const children = students.map((s) => {
      let advisorName = null;
      let advisorUserId = null;
      if (s.advisor && s.advisor.teacher) {
        advisorName = s.advisor.name;
        advisorUserId = s.advisor.teacher.user ? s.advisor.teacher.user.toString() : null;
      }
      return {
        studentId: s._id.toString(),
        studentName: s.username,
        regNo: s.reg_no,
        batch: s.batch,
        program: s.program,
        section: s.section,
        advisorName: advisorName,
        advisorUserId: advisorUserId
      };
    });

    res.status(200).json({
      children,
      parent: {
        cnic: parentRecord.cnic,
        username: parentRecord.username,
        contact_no: parentRecord.contact_no,
        address: parentRecord.address
      }
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;