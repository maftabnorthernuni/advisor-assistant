const express = require('express');
const router = express.Router();
const Meeting = require('../models/Meeting');
const Student = require('../models/Student');
const Parent = require('../models/Parent');

const Advisor = require('../models/Advisor');

// routes/meeting.js — POST route update
router.post('/', async (req, res) => {
    try {
        let {
            senderId, senderRole, receiverId, receiverRole,
            description, meetingDate, startTime, slotTime,
            studentId, parentId
        } = req.body;

        // ✅ KEY FIX: Agar Teacher as Teacher send kar raha hai
        // toh senderId = Teacher.user (User._id) hona chahiye
        // Agar Advisor send kar raha hai toh senderId = Teacher._id (Advisor.teacher)
        // Frontend se senderRole correctly aana chahiye: 'Teacher' ya 'Advisor'

        if (receiverRole === 'Student' && studentId) {
            const studentRecord = await Student.findById(studentId);
            if (studentRecord && studentRecord.parent_id) {
                parentId = studentRecord.parent_id.toString();
            }
        }

        // 🔧 FIX: Pehle parentId sirf Student->Parent link case mein set hota tha,
        // isliye jab Parent khud sender ya receiver ho to parentId hamesha null
        // reh jata tha (kuch meetings mein show, kuch mein nahi). Ab dono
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

        const newMeeting = new Meeting({
            senderId,      // Frontend se sahi bhejo (neeche explain)
            senderRole,    // 'Advisor' ya 'Teacher'
            receiverId,
            receiverRole,
            description,
            meetingDate,
            startTime,
            slotTime,
            studentId: studentId || null,
            parentId: parentId || null
        });

        const savedMeeting = await newMeeting.save();
        return res.status(201).json(savedMeeting);

    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

router.get('/student-fetch/:studentId', async (req, res) => {
    try {
        const meetings = await Meeting.find({ 
            studentId: req.params.studentId  // camelCase — model se match
        }).sort({ createdAt: -1 });
        
        res.status(200).json(meetings);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

router.post('/reply', async (req, res) => {
    try {
        const { meetingId, status, studentReply, teacherReply, parentReply } = req.body;
 
        if (!meetingId) {
            return res.status(400).json({ message: "meetingId required" });
        }
 
        const updateFields = {
            advisorRead: false, // ✅ Advisor ko notify karo — unread ho jayegi
        };
 
        if (status) updateFields.status = status;
        if (studentReply) updateFields.student_reply = studentReply;
        if (teacherReply) updateFields.teacher_reply = teacherReply;
        if (parentReply) updateFields.parent_reply = parentReply;
 
        const updatedMeeting = await Meeting.findByIdAndUpdate(
            meetingId,
            updateFields,
            { new: true }
        );
 
        if (!updatedMeeting) {
            return res.status(404).json({ message: "Meeting not found" });
        }
 
        console.log(`✅ Reply saved: Meeting ${meetingId}`);
        res.status(200).json({ success: true, data: updatedMeeting });
 
    } catch (error) {
        console.error("Reply save error:", error);
        res.status(500).json({ error: error.message });
    }
});

router.put('/:id/read', async (req, res) => {
    try {
        const meeting = await Meeting.findByIdAndUpdate(
            req.params.id, 
            { isRead: true }, 
            { new: true }
        );
        res.status(200).json({ success: true, data: meeting });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});


router.get('/teacher-fetch/:teacherId', async (req, res) => {
    try {
        const Teacher = require('../models/Teacher'); // apna model path adjust karo
        
        // Step 1: Teacher record se user ID nikalo
        const teacherRecord = await Teacher.findById(req.params.teacherId);
        
        if (!teacherRecord) {
            return res.status(404).json({ message: "Teacher not found" });
        }
        
        const userIdInMeeting = teacherRecord.user.toString();
        console.log(`Teacher _id: ${req.params.teacherId}`);
        console.log(`Mapped user ID: ${userIdInMeeting}`);
        
        // Step 2: Is user ID se meetings fetch karo
        // 🔥 FIX: Pehle sirf received meetings (jo isko bheji gayi hain) fetch
        // hoti thi. Jo meeting teacher ne khud advisor ko bheji ho (sent),
        // wo apni hi "Meeting Requests" table mein nahi dikhti thi. Ab dono
        // direction ki meetings aati hain — Parent/Advisor fetch ke pattern jaisa.
        const meetings = await Meeting.find({
            $or: [
                { receiverId: userIdInMeeting, receiverRole: 'Teacher' },
                { senderId: req.params.teacherId, senderRole: 'Teacher' }
            ]
        }).sort({ createdAt: -1 });
        
        console.log(`Meetings found: ${meetings.length}`);
        res.status(200).json(meetings);
        
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Teacher ka isRead mark
router.put('/:id/teacher-read', async (req, res) => {
    try {
        const meeting = await Meeting.findByIdAndUpdate(
            req.params.id, 
            { isRead: true }, 
            { new: true }
        );
        res.status(200).json({ success: true, data: meeting });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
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
 
        // ✅ FIX: sirf wo meetings jo directly Parent ko schedule hain
        const meetings = await Meeting.find({
            $or: [
                { parentId: parentMongoId, receiverRole: 'Parent' },
                { senderId: req.params.userId, senderRole: 'Parent' }
            ]
        }).sort({ createdAt: -1 });
 
        console.log(`Parent meetings found: ${meetings.length}`);
        res.status(200).json(meetings);
 
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});
 

router.put('/:id/parent-read', async (req, res) => {
    try {
        const meeting = await Meeting.findByIdAndUpdate(
            req.params.id,
            { isRead: true },
            { new: true }
        );
        res.status(200).json({ success: true, data: meeting });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

router.get('/advisor-fetch/:teacherId', async (req, res) => {
    try {
        const Advisor = require('../models/Advisor'); // Ensure correct model path
        const Teacher = require('../models/Teacher');

        // ✅ FIX: Find Advisor using the 'teacher' field, NOT '_id'
        const advisorRecord = await Advisor.findOne({ teacher: req.params.teacherId });

        if (!advisorRecord) {
            // Agar advisor record nahi mila, toh status 404 return karein
            return res.status(404).json({ message: "Advisor record not found for this teacher ID" });
        }

        // Advisor ke apne User (login) ID nikalein - student/parent jab advisor ko
        // meeting bhejte hain to receiverId isi User ID se match hota hai
        const teacherRecord = await Teacher.findById(req.params.teacherId);
        const teacherUserId = teacherRecord ? teacherRecord.user.toString() : null;

        // Dono direction ki meetings: jo advisor ne khud bheji (sent) AUR jo
        // student/parent ne advisor ko bheji (received) — 'Advisor' naya tag hai,
        // 'Teacher' purana/legacy tag hai jo pehle galti se use hota tha, dono pakadte hain
        const meetings = await Meeting.find({
            $or: [
                { senderId: req.params.teacherId },
                { receiverId: teacherUserId, receiverRole: { $in: ['Advisor', 'Teacher'] } }
            ]
        })
        .populate('studentId', 'name rollNo profilePic')
        .sort({ createdAt: -1 });

        console.log(`Meetings found for Teacher ID ${req.params.teacherId}: ${meetings.length}`);
        res.status(200).json(meetings);

    } catch (error) {
        console.error("Advisor fetch error:", error);
        res.status(500).json({ error: error.message });
    }
});

router.put('/:id/advisor-read', async (req, res) => {
    try {
        const meeting = await Meeting.findByIdAndUpdate(
            req.params.id,
            { advisorRead: true },
            { new: true }
        );
        res.status(200).json({ success: true, data: meeting });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
 

router.put('/:id/status', async (req, res) => {
    try {
        const { status, studentReply, teacherReply, parentReply } = req.body;
 
        if (!['Approved', 'Rejected', 'Pending'].includes(status)) {
            return res.status(400).json({ message: "Invalid status value" });
        }
 
        const updateFields = {
            status: status,
            isRead: false,      // Receiver (Student/Teacher/Parent) ko notify
            advisorRead: true   // Advisor ne khud status change kiya toh unread nahi
        };
        // 🔥 FIX: Ab Advisor bhi Approve/Reject ke sath ek remark save kar
        // sakta hai — sahi role wali reply field mein (jo bheja gaya senderRole
        // ke mutabiq frontend decide karta hai).
        if (studentReply) updateFields.student_reply = studentReply;
        if (teacherReply) updateFields.teacher_reply = teacherReply;
        if (parentReply) updateFields.parent_reply = parentReply;
 
        const updated = await Meeting.findByIdAndUpdate(
            req.params.id,
            updateFields,
            { new: true }
        );
 
        if (!updated) {
            return res.status(404).json({ message: "Meeting not found" });
        }
 
        console.log(`✅ Status updated: Meeting ${req.params.id} → ${status}`);
        res.status(200).json({ success: true, data: updated });
 
    } catch (error) {
        console.error("Status update error:", error);
        res.status(500).json({ error: error.message });
    }
});

router.get('/advisor-teacher-fetch/:userId', async (req, res) => {
    try {
        const userId = req.params.userId; // Ye Flutter se aane wala User _id hai (...1dbc)
        
        const meetings = await Meeting.find({
            $or: [
                { senderId: userId, senderRole: 'Teacher' },
                { receiverId: userId, receiverRole: 'Teacher' } // ✅ Ye condition aapki image wali meeting ko fetch karegi!
            ]
        })
        // .populate('studentId', 'name rollNo profilePic') // Agar zaroorat ho toh uncomment karein
        .sort({ createdAt: -1 });

        res.status(200).json(meetings);
    } catch (error) {
        console.error("Teacher fetch error:", error);
        res.status(500).json({ error: error.message });
    }
});
 


module.exports = router;