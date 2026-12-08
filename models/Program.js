const mongoose = require('mongoose');

const ProgramSchema = new mongoose.Schema({
  program_name: { 
    type: String, 
    required: true,
    trim: true 
  },
  // ⚠️ RELATIONAL REFERENCE REMOVED: Ab ye direct string save karega
  department_name: { 
    type: String, 
    required: true,
    trim: true 
  }
}, { timestamps: true });

module.exports = mongoose.model('Program', ProgramSchema);