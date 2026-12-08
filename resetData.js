// resetData.js
// Poora database ek command se clean karne ke liye: node resetData.js
// Sab collections ko safe (dependency-respecting) order mein delete karta hai.

require('dotenv').config();
const mongoose = require('mongoose');
const readline = require('readline');

const User           = require('./models/User');
const Student        = require('./models/Student');
const Teacher        = require('./models/Teacher');
const Parent         = require('./models/Parent');
const Advisor        = require('./models/Advisor');
const Program        = require('./models/Program');
const Batch          = require('./models/Batch');
const Session        = require('./models/Session');
const Course         = require('./models/Course');
const Allocation     = require('./models/Allocation');
const Timetable      = require('./models/Timetable');
const Enrollment     = require('./models/Enrollment');
const Attendance     = require('./models/Attendance');
const Result         = require('./models/Result');
const FeeSchedule    = require('./models/FeeSchedule');
const FeeSubmission  = require('./models/FeeSubmission');
const Complaint      = require('./models/Complaint');
const Meeting        = require('./models/Meeting');

// Delete order: sab se zyada dependent (child) pehle, independent (parent) sab se aakhir
const DELETE_ORDER = [
  ['Complaints',        Complaint],
  ['Meetings',          Meeting],
  ['Fee Submissions',   FeeSubmission],
  ['Attendance',        Attendance],
  ['Results',           Result],
  ['Enrollments',       Enrollment],
  ['Course Allocation', Allocation],
  ['Timetable',         Timetable],
  ['Advisors',          Advisor],
  ['Students',          Student],
  ['Parents',           Parent],
  ['Teachers',          Teacher],
  ['Courses',           Course],
  ['Fee Schedules',     FeeSchedule],
  ['Batches',           Batch],
  ['Sessions',          Session],
  ['Programs',          Program],
  ['Users (logins)',    User],
];

async function resetAll() {
  const mongoURI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/advisorAssistant';
  await mongoose.connect(mongoURI);
  console.log('✅ MongoDB connected\n');

  let totalDeleted = 0;
  for (const [label, Model] of DELETE_ORDER) {
    // Admin ka login account User collection mein hi hota hai (role: 'admin') - usko chhod dein
    const filter = Model === User ? { role: { $ne: 'admin' } } : {};
    const result = await Model.deleteMany(filter);
    console.log(`🗑️  ${label}: ${result.deletedCount} records deleted`);
    totalDeleted += result.deletedCount;
  }

  console.log(`\n✅ Done. Total ${totalDeleted} records deleted across ${DELETE_ORDER.length} collections. (Admin account safe rakha gaya)`);
  await mongoose.disconnect();
  process.exit(0);
}

// Safety confirmation - accidental run se bachne ke liye
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log('⚠️  Ye script POORA database khali kar dega (sab students, teachers, parents, advisors, fee, results, waghera).');
console.log('✅ Admin ka login account safe rahega, delete nahi hoga.');
console.log('⚠️  Ye action wapis nahi ho sakta.\n');
rl.question('Confirm karne ke liye "YES" type karein: ', (answer) => {
  rl.close();
  if (answer.trim() === 'YES') {
    resetAll().catch((err) => {
      console.error('❌ Error:', err.message);
      process.exit(1);
    });
  } else {
    console.log('❌ Cancel ho gaya. Kuch delete nahi hua.');
    process.exit(0);
  }
});
