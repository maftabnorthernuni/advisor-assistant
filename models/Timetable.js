const mongoose = require('mongoose');

const TimetableSchema = new mongoose.Schema({
    semester: { type: String, required: true },
    section: { type: String, required: true },
    day_of_week: { type: String, required: true },
    subject: { type: String, required: true },
    teacher: { type: String, required: true },
    room: { type: String, required: true },
    start_time: { type: String, required: true },
    end_time: { type: String, required: true }
}, { timestamps: true });

// Compound Index: Aik hi class, aik hi din aur aik hi time par double entry nahi ho sakti
TimetableSchema.index({ semester: 1, section: 1, day_of_week: 1, start_time: 1 }, { unique: true });

module.exports = mongoose.model('Timetable', TimetableSchema);