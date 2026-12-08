const express = require('express');
const FeeSchedule = require('../models/FeeSchedule');
const router = express.Router();

router.get('/test', (req, res) => {
  res.send('Students route is working');
});

/* CREATE */
router.post('/', async (req, res) => {
  try {
    const feeSchedule = await FeeSchedule.create(req.body);
    res.status(201).json(feeSchedule);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

/* READ ALL */
router.get('/', async (req, res) => {
  try {
    const schedules = await FeeSchedule.find().populate('program').populate('session');
    res.json(schedules);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 🔥 FIX 1: Filter route ko baqi id routes se UPAR rakhein aur path '/filter' karein
/* FILTER FEE SCHEDULES */
router.get('/filter', async (req, res) => {
    try {
        const { session, program, semester } = req.query;
        let queryObj = {};

        if (session) queryObj.session = session;
        if (program) queryObj.program = program;
        if (semester) queryObj.semester = semester;

        console.log("🔍 [BACKEND FILTER QUERY]:", queryObj); // Debugging ke liye logs

        const feeStructures = await FeeSchedule.find(queryObj)
            .populate('program', 'program_name')
            .populate('session', 'session_name start_date');

        return res.status(200).json(feeStructures);
    } catch (err) {
        return res.status(500).json({ message: err.message });
    }
});

/* READ ONE (Hamesha generic id routes niche hone chahiye) */
router.get('/:id', async (req, res) => {
  try {
    const schedule = await FeeSchedule.findById(req.params.id).populate('program').populate('session');
    res.json(schedule);
  } catch (err) {
    res.status(404).json({ message: "Record not found" });
  }
});

/* UPDATE */
router.put('/:id', async (req, res) => {
  try {
    const schedule = await FeeSchedule.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(schedule);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

/* DELETE */
router.delete('/:id', async (req, res) => {
  try {
    await FeeSchedule.findByIdAndDelete(req.params.id);
    res.json({ message: 'fee schedule deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;