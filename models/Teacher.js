// models/Teacher.js
const mongoose = require('mongoose');

const TeacherSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true 
  },
  f_id: { 
    type: String, 
    required: true, 
    unique: true, 
    trim: true 
  },
  username: { 
    type: String, 
    required: true, 
    trim: true 
  },
  designation: { 
    type: String, 
    default: "Lecturer", 
    trim: true 
  },
  department: { 
    type: String, 
    default: "CS", 
    trim: true 
  }
}, { 
  timestamps: true 
});

const Teacher = mongoose.model('Teacher', TeacherSchema);

// Clear out conflicting data structures from background operations
Teacher.cleanIndexes().catch(err => console.log("Teacher indexing warning:", err));

module.exports = Teacher;