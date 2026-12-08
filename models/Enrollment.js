const mongoose = require('mongoose');

const EnrollmentSchema = new mongoose.Schema({
  reg_no: { type: String, required: true },
  name: { type: String, required: true },
  courses: { type: String, required: true },
  enroll_date: { type: String, required: true },
  status: { type: String, enum: ['Enrolled', 'Not Enrolled'], default: 'Not Enrolled' },
  section: { type: String, required: true },
  batch: { type: String, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Enrollment', EnrollmentSchema);