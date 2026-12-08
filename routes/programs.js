const express = require('express');
const Program = require('../models/Program');
const router = express.Router();

// 1. Dropdown Names Router (Must be at the TOP)
router.get('/list-names', async (req, res) => {
    try {
        const programs = await Program.find().select('program_name -_id'); 
        const list = programs.map(p => p.program_name); // Convert to simple array: ["BSCS", "BSSE"]
        
        console.log("-> Programs fetched for dropdown successfully:", list);
        return res.status(200).json(list);
    } catch (err) {
        console.error("-> Error in Program /list-names:", err);
        return res.status(500).json([]);
    }
});

// 2. Create Program (Direct Manual Entry Body Saving)
router.post('/', async (req, res) => {
    try {
        console.log("-> Incoming Manual Data from Flutter:", req.body);
        
        const { program_name, department_name } = req.body;
        
        if (!program_name || !department_name) {
            return res.status(400).json({ message: "Both program_name and department_name are required." });
        }

        const program = await Program.create({
            program_name: program_name.trim(),
            department_name: department_name.trim()
        });
        
        res.status(201).json(program);
    } catch (err) {
        console.error("-> Error creating program:", err);
        res.status(400).json({ message: err.message });
    }
});

// 3. Get All Programs
router.get('/', async (req, res) => {
    try {
        const programs = await Program.find().sort({ createdAt: -1 });
        res.json(programs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 4. Get Single Program By ID
router.get('/:id', async (req, res) => {
    try {
        const program = await Program.findById(req.params.id);
        if (!program) return res.status(404).json({ message: "Program not found" });
        res.json(program);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 5. Update Program
router.put('/:id', async (req, res) => {
    try {
        const program = await Program.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true }
        );
        res.json(program);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 6. Delete Program
router.delete('/:id', async (req, res) => {
    try {
        const program = await Program.findByIdAndDelete(req.params.id);
        if (!program) return res.status(404).json({ message: "Program not found" });
        res.json({ message: 'Program deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;