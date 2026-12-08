const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const Student = require('../models/Student');
const Parent = require('../models/Parent');

// Unified Bulk Complaint Pipeline
// routes/complaint.js POST — senderRole flexible karo
router.post('/', async (req, res) => {
    try {
        let { 
            senderId, senderRole,  // ✅ senderRole ab dynamic hai, 'Advisor' ya 'Teacher'
            receiverId, receiverRole, category,
            description, complaintDate, studentId, parentId 
        } = req.body;

        if (receiverRole === 'Student' && studentId) {
            const studentRecord = await Student.findById(studentId);
            if (studentRecord && studentRecord.parent_id) {
                parentId = studentRecord.parent_id.toString();
            }
        }

        // 🔧 FIX: Pehle parentId sirf Student->Parent link case mein set hota tha,
        // isliye jab Parent khud sender ya receiver ho to parentId hamesha null
        // reh jata tha (kuch complaints mein show, kuch mein nahi). Ab dono
        // direction resolve karte hain: senderId/receiverId (User._id) se apna
        // Parent._id nikal kar parentId hamesha consistently set karo.
        if (!parentId) {
            if (senderRole === 'Parent' && senderId) {
                const parentRecord = await Parent.findOne({ user: senderId });
                if (parentRecord) parentId = parentRecord._id.toString();
            } else if (receiverRole === 'Parent' && receiverId) {
                const parentRecord = await Parent.findOne({ user: receiverId });
                if (parentRecord) parentId = parentRecord._id.toString();
            }
        }

        const newComplaint = new Complaint({
            senderId,
            senderRole: senderRole || 'Advisor',  // ✅ default Advisor, Teacher bhi aa sakta
            receiverId,
            receiverRole,
            category,
            description,
            complaintDate,
            studentId: studentId || null,
            parentId: parentId || null
        });

        const savedComplaint = await newComplaint.save();
        return res.status(201).json(savedComplaint);

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

// Advisor ke Home feed ke liye: jo complaints advisor ne khud teacher role mein bheji
// (senderRole:'Teacher') AUR jo student/parent ne advisor ko bheji (receiverRole:'Advisor' ya legacy 'Teacher') - dono
router.get('/advisor-teacher-fetch/:userId', async (req, res) => {
    try {
        // 🔥 FIX: Advisor jab khud complaint bhejta hai (senderRole:'Advisor'),
        // to senderId Teacher._id hoti hai, User._id nahi — is liye ab tak ye
        // complaint kabhi bhi advisor ki apni "My Complaints" table mein show
        // nahi hoti thi (chahe koi bhi recipient ho). User._id se
        // Teacher._id resolve karke teesra $or condition add kar diya.
        const Teacher = require('../models/Teacher');
        const teacherRecord = await Teacher.findOne({ user: req.params.userId });
        const teacherMongoId = teacherRecord ? teacherRecord._id.toString() : null;

        const complaints = await Complaint.find({
            $or: [
                { senderId: req.params.userId, senderRole: 'Teacher' },
                { receiverId: req.params.userId, receiverRole: { $in: ['Advisor', 'Teacher'] } },
                { senderId: teacherMongoId, senderRole: 'Advisor' }
            ]
        }).sort({ createdAt: -1 });

        res.status(200).json(complaints);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/student-fetch/:studentId', async (req, res) => {
    try {
        const complaints = await Complaint.find({ 
            studentId: req.params.studentId  // ✅ Meeting wali same field
        }).sort({ createdAt: -1 });
        
        res.status(200).json(complaints);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/:id/read', async (req, res) => {
    try {
        const complaint = await Complaint.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );
        res.status(200).json({ success: true, data: complaint });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/teacher-fetch/:teacherId', async (req, res) => {
    try {
        const Teacher = require('../models/Teacher');
        
        const teacherRecord = await Teacher.findById(req.params.teacherId);
        if (!teacherRecord) {
            return res.status(404).json({ message: "Teacher not found" });
        }
        
        const userIdInComplaint = teacherRecord.user.toString();
        
        // 🔥 FIX: Pehle sirf received complaints (jo isko bheji gayi hain) fetch
        // hoti thi. Jo complaint teacher ne khud (jaise Advisor ko) bheji ho
        // (sent), wo apni hi table mein nahi dikhti thi — meetings wala hi bug.
        const complaints = await Complaint.find({
            $or: [
                { receiverId: userIdInComplaint, receiverRole: 'Teacher' },
                { senderId: req.params.teacherId, senderRole: 'Teacher' }
            ]
        }).sort({ createdAt: -1 });
        
        console.log(`Teacher complaints found: ${complaints.length}`);
        res.status(200).json(complaints);
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


router.get('/parent-fetch/:userId', async (req, res) => {
    try {
        const Parent = require('../models/Parent');
 
        const parentRecord = await Parent.findOne({ user: req.params.userId });
        if (!parentRecord) {
            return res.status(404).json({ message: "Parent not found" });
        }
 
        const parentMongoId = parentRecord._id.toString();
 
        // ✅ FIX: sirf wo complaints jo directly Parent ko bheji hain
        const complaints = await Complaint.find({
            $or: [
                { parentId: parentMongoId, receiverRole: 'Parent' },
                { senderId: req.params.userId, senderRole: 'Parent' }
            ]
        }).sort({ createdAt: -1 });
 
        console.log(`Parent complaints found: ${complaints.length}`);
        res.status(200).json(complaints);
 
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
 

router.put('/:id/parent-read', async (req, res) => {
    try {
        const complaint = await Complaint.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );
        res.status(200).json({ success: true, data: complaint });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Advisor apne receiverId(=apna User._id) + receiverRole:'Advisor' wali complaints yahan se dekh sakta hai
router.get('/advisor-fetch/:advisorId', async (req, res) => {
    try {
        const Advisor = require('../models/Advisor');
        const advisorRecord = await Advisor.findById(req.params.advisorId);
 
        if (!advisorRecord) {
            return res.status(404).json({ message: "Advisor not found" });
        }
 
        const Teacher = require('../models/Teacher');
        const teacherRecord = await Teacher.findById(advisorRecord.teacher);
        const userIdInComplaint = teacherRecord ? teacherRecord.user.toString() : null;
 
        const complaints = await Complaint.find({
            receiverId: userIdInComplaint,
            receiverRole: { $in: ['Advisor', 'Teacher'] }
        }).sort({ createdAt: -1 });
 
        res.status(200).json(complaints);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.put('/:id/advisor-read', async (req, res) => {
    try {
        const complaint = await Complaint.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );
        res.status(200).json({ success: true, data: complaint });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

module.exports = router;


