const mongoose = require('mongoose');

const AttendanceSchema = new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
  reg_no: String,
  student_name: String,
  teacher_name: String,
  subject_name: String,
  date: Date,
  status: String
});

module.exports = mongoose.model('Attendance', AttendanceSchema);
