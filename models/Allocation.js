const mongoose = require('mongoose');

const CourseAllocationSchema = new mongoose.Schema({
  batch: { type: String, required: true },       // e.g., "2022-2026"
  section: { type: String, required: true },     // e.g., "A"
  teacher_name: { type: String, required: true },// e.g., "Dr. Kamran"
  subject: { type: String, required: true },     // e.g., "Mobile App Development" (Course)
  program: { type: String, required: true },     // e.g., "BSCS"
  session: { type: String, default: "N/A" }      // e.g., "Fall"
}, { timestamps: true });

module.exports = mongoose.model('CourseAllocation', CourseAllocationSchema);