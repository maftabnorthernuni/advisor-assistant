const mongoose = require('mongoose');

const FeeSubmissionSchema = new mongoose.Schema({
  reg_no: { type: String, required: true },
  username: { type: String, required: true },
  amount: { type: Number, required: true },
  submission_date: { type: String, default: "N/A" }, // Formatted String from Excel
  contact_no: { type: String, default: "N/A" },
  status: { type: String, default: "Unpaid" }, // Paid, Unpaid
  batch: { type: String, required: true },
  section: { type: String, required: true },
  program: { type: String, required: true }
}, { timestamps: true });

// Optimizing search performance via indexes
FeeSubmissionSchema.index({ reg_no: 1, batch: 1 });

module.exports = mongoose.model('FeeSubmission', FeeSubmissionSchema);