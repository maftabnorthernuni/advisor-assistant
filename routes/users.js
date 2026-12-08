// routes/auth.js
const express = require('express');
const User = require('../models/User');
const Teacher = require('../models/Teacher'); // Double-check reference requirements
const Advisor = require('../models/Advisor'); // Double-check reference requirements
const router = express.Router();

// ==============================
// CREATE USER (With missing field checks fixed)
// ==============================
router.post('/', async (req, res) => {
  try {
    const { username, email, password, role, contact_no } = req.body;

    if (!username || !email || !password || !role) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const user = await User.create({
      username,
      email,
      password,
      role,
      contact_no: contact_no || "N/A",
    });

    res.status(201).json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==============================
// LOGIN USER (With Advisor Double-Check Implementation)
// ==============================
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    if (user.password !== password) {
      return res.status(400).json({ message: "Invalid password" });
    }

    // --- Core Role Execution Framework ---
    let isAdvisor = false;
    let teacherId = null;
    let advisorId = null;

    // Double check system if role is teacher
    if (user.role === 'teacher') {
      const teacherRecord = await Teacher.findOne({ user: user._id });
      if (teacherRecord) {
        teacherId = teacherRecord._id;
        
        // Check if this teacher has an allocation mapping instance in Advisor table
        const advisorRecord = await Advisor.findOne({ teacher: teacherId });
        if (advisorRecord) {
          isAdvisor = true;
          advisorId = advisorRecord._id;
        }
      }
    }

    res.status(200).json({
      message: "Login successful",
      is_advisor: isAdvisor,
      teacher_id: teacherId,
      advisor_id: advisorId,
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==============================
// GET ALL USERS
// ==============================
router.get('/', async (req, res) => {
  try {
    const users = await User.find();
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==============================
// GET USER BY ID
// ==============================
router.get('/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==============================
// UPDATE USER
// ==============================
router.put('/:id', async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==============================
// DELETE USER
// ==============================
router.delete('/:id', async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json({ message: "User deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;