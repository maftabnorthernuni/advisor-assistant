// models/Parent.js
const mongoose = require('mongoose');

const ParentSchema = new mongoose.Schema({
  user: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User',
    required: true 
  },
  cnic: { 
    type: String, 
    required: true, 
    unique: true, 
    trim: true 
  },
  username: { 
    type: String, 
    required: true, 
    trim: true 
  },
  contact_no: { 
    type: String, 
    default: "N/A", 
    trim: true 
  },
  address: { 
    type: String, 
    default: "N/A", 
    trim: true 
  }
}, { 
  timestamps: true 
});

const Parent = mongoose.model('Parent', ParentSchema);

// Force clear any broken unique cache indexes
Parent.cleanIndexes().catch(err => console.log("Index cleanup tracking:", err));

module.exports = Parent;