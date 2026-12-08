const mongoose = require('mongoose');

const ComplaintSchema = new mongoose.Schema({
  senderId: { type: String, required: true }, // Advisor User Mongo ID
  senderRole: { type: String, default: 'Advisor' },
  
  receiverId: { type: String, required: true }, // Reg No (Student), CNIC (Parent), ya User ID (Teacher)
  receiverRole: { type: String, enum: ['Student', 'Parent', 'Teacher', 'Advisor'], required: true },
  
  category: { 
    type: String, 
    enum: ['Academic', 'Administrative', 'Behaviour', 'Fee', 'Attendance', 'Result', 'Other'], 
    required: true 
  },
  description: { type: String, required: true },
  complaintDate: { type: String, required: true },
  status: { type: String, default: 'Pending' },
  isRead: { type: Boolean, default: false },

  // Integrity Fields for strict aggregation
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', default: null }
}, { timestamps: true });

module.exports = mongoose.model('Complaint', ComplaintSchema);