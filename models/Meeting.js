const mongoose = require('mongoose');


const MeetingSchema = new mongoose.Schema({
  senderId: { type: String, required: true }, // Advisor/Teacher User Mongo ID
  senderRole: { type: String, required: true }, // 'Advisor'
  
  receiverId: { type: String, required: true }, // Reg No (Student), CNIC (Parent), ya User ID (Teacher)
  receiverRole: { type: String, enum: ['Student', 'Parent', 'Teacher', 'Advisor'], required: true },
  
  // 🔥 NEW FIELDS: Database integrity maintain karne ke liye Mongo IDs
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    default: null
  },
  parentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Parent',
    default: null
  },

    student_reply: { type: String, default: null },
  teacher_reply: { type: String, default: null },
  parent_reply: { type: String, default: null },
  advisorRead: { type: Boolean, default: false } ,
  
  description: { type: String, required: true },
  meetingDate: { type: String, required: true },
  startTime: { type: String, required: true },
  slotTime: { type: String, default: '15 Mins' },
  status: { type: String, default: 'Pending' },
  isRead: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Meeting', MeetingSchema);