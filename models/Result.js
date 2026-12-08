const mongoose = require('mongoose');

const ResultSchema = new mongoose.Schema({
  reg_no: { type: String, required: true },
  name: { type: String, required: true },
  section: { type: String, default: "N/A" },
  program: { type: String, default: "N/A" },
  course_name: { type: String, required: true },
  grade: { type: String, required: true },
  gpa: { type: Number },
  cgpa: { type: Number }
}, { timestamps: true });

module.exports = mongoose.model('Result', ResultSchema);