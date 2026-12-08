// models/User.js
const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  username: { type: String, required: true }, 
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  contact_no: { type: String, default: "N/A" },
  role: {
    type: String,
    enum: ['student', 'teacher', 'parent', 'admin'], // Core roles clean layer
    default: 'student'
  }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);