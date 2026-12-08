const mongoose = require('mongoose');

const StudentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reg_no: { type: String, required: true, unique: true, trim: true },
  username: { type: String, required: true, trim: true },
  contact_no: { type: String, default: "N/A", trim: true },
  batch: { type: String, default: "N/A", trim: true },
  program: { type: String, default: "N/A", trim: true },
  section: { type: String, default: "A", toUpperCase: true, trim: true },
  f_cnic: { type: String, default: "N/A", trim: true },

  parent_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Parent', default: null },
  // Student Schema ke andar yeh key lazmi honi chahiye track rakhne ke liye:
  advisor: { type: mongoose.Schema.Types.ObjectId, ref: 'Advisor', default: null }
}, { 
  timestamps: true 
});

StudentSchema.index({ std_id: 1 }, { unique: false, sparse: true });

const Student = mongoose.model('Student', StudentSchema);

// DB se index ko clear karne ka trigger
Student.cleanIndexes().then(() => {
    console.log("[Mongoose Engine]: Old indexes cleaned successfully!");
}).catch(err => console.log("Index cleanup warning:", err));

module.exports = Student;