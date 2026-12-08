require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

// Database connect - but don't block server start
connectDB();

const app = express();

// Middleware
app.use(express.json());
app.use(cors());

// Frontend (HTML/CSS/JS) serve karna - public folder se
app.use(express.static(path.join(__dirname, 'public')));

/* ROUTES */
app.use('/api/users', require('./routes/users'));
app.use('/api/students', require('./routes/student'));
app.use('/api/parents', require('./routes/parents'));
app.use('/api/teachers', require('./routes/teachers'));
app.use('/api/advisors', require('./routes/advisors'));
app.use('/api/programs', require('./routes/programs'));
app.use('/api/batches', require('./routes/batches'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/enrollments', require('./routes/enrollments'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/complaints', require('./routes/complaints'));
app.use('/api/meetings', require('./routes/meetings'));
app.use('/api/results', require('./routes/results'));
app.use('/api/feeSchedules', require('./routes/feeSchedules'));
app.use('/api/feeSubmissions', require('./routes/feeSubmissions'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/timetable', require('./routes/Timetable'));
app.use('/api/allocation', require('./routes/allocation'));

app.get('/ping', (req, res) => {
  res.send('pong');
});

/* FRONTEND PAGE ROUTES (clean URLs, .html ke bina) */
app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});
app.get('/advisor-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'advisor-portal.html'));
});
app.get('/student-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'student-portal.html'));
});
app.get('/teacher-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'teacher-portal.html'));
});
app.get('/parent-portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'parent-portal.html'));
});

module.exports = app;
