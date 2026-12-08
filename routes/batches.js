const express = require('express');
const Batch = require('../models/Batch');
const router = express.Router();

// 1. Dropdown Names Router (Must be at the TOP)
// 1. Dropdown Names Router (FIXED MAPPING)
router.get('/list-names', async (req, res) => {
    try {
        const batches = await Batch.find(); // Pull active instances
        
        // ⚠️ CRITICAL BACKEND FIX: Schema ke mutabiq b.batch_id ko map karein!
        // Agar aap chahte hain ke "2022-2026" jaisa format show ho, toh fallback lagayein.
        const list = batches.map(b => {
            if (b.batch_id) return b.batch_id;
            if (b.start_year && b.end_year) return `${b.start_year}-${b.end_year}`;
            return "Unknown Batch";
        });
        
        console.log("-> Batches fetched for dropdown successfully:", list);
        return res.status(200).json(list);
    } catch (err) {
        console.error("-> Error in Batch /list-names:", err);
        return res.status(500).json([]);
    }
});

// 2. Create Batch
router.post('/', async (req, res) => {
    try {
        const batch = await Batch.create(req.body);
        res.status(201).json(batch);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// 3. Get All Batches
router.get('/', async (req, res) => {
    try {
        const batches = await Batch.find().sort({ createdAt: -1 });
        res.json(batches);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 4. Get Single Batch By ID
router.get('/:id', async (req, res) => {
    try {
        const batch = await Batch.findById(req.params.id);
        if (!batch) return res.status(404).json({ message: "Batch not found" });
        res.json(batch);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 5. Update Batch
router.put('/:id', async (req, res) => {
    try {
        const batch = await Batch.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true }
        );
        res.json(batch);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 6. Delete Batch
router.delete('/:id', async (req, res) => {
    try {
        const batch = await Batch.findByIdAndDelete(req.params.id);
        if (!batch) return res.status(404).json({ message: "Batch not found" });
        res.json({ message: 'Batch deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;