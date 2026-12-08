const mongoose = require('mongoose');

const FeeScheduleSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  installment_no: { type: String, required: true }, 
  semester: { type: String, required: true }, // 🔥 FIX 1: Added explicit semester tracker field node
  last_date: { type: Date, required: true },
  program: { type: mongoose.Schema.Types.ObjectId, ref: 'Program', required: true },
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session', required: true } 
}, { timestamps: true });

module.exports = mongoose.model('FeeSchedule', FeeScheduleSchema);