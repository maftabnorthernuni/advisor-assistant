// models/Advisor.js
const mongoose = require('mongoose');

const AdvisorSchema = new mongoose.Schema({
  // Teacher table se relationship link (F_id se fetch kiya hua object)
  teacher: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Teacher', 
    required: true 
  },
  // Faculty Id string formats ko display panel ke liye direct save rakhne ke liye
  advisor_id: { 
    type: String, 
    required: true, 
    trim: true 
  },
  // Teacher ka name tracking array references ko aasan banane ke liye
  name: { 
    type: String, 
    required: true, 
    trim: true 
  },
  // Excel ka 'session' column yahan batch/session level par save hoga
  assigned_batch: { 
    type: String, 
    default: "N/A", 
    trim: true 
  },
  assigned_program: { 
    type: String, 
    default: "N/A", 
    trim: true 
  },
  section: { 
    type: String, 
    default: "A", 
    trim: true 
  }
}, { 
  timestamps: true 
});

const Advisor = mongoose.model('Advisor', AdvisorSchema);

// Purane indexes ka structural clash clean karne ke liye trigger
Advisor.cleanIndexes().catch(err => console.log("Advisor Index Cleanup tracking:", err));

module.exports = Advisor;