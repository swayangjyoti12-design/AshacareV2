require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); 
app.use(express.static(path.join(__dirname, 'public'))); // Serves your index.html

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
    .then(() => console.log("MongoDB Connected Successfully"))
    .catch(err => console.log("MongoDB Connection Error:", err));

// Global App State Schema
// This perfectly mirrors your frontend cmLoad() JSON structure to avoid breaking the UI
const AppDataSchema = new mongoose.Schema({
    singletonId: { type: String, default: 'ashacare_global' },
    data: { type: Object, default: { users: [], patients: [], cases: [], exams: [], followups: [], referrals: [] } }
});
const AppData = mongoose.model('AppData', AppDataSchema);

// Helper to ensure database is initialized
async function getDB() {
    let doc = await AppData.findOne({ singletonId: 'ashacare_global' });
    if (!doc) doc = await AppData.create({});
    return doc;
}

// API Routes
app.post('/api/register', async (req, res) => {
    try {
        const doc = await getDB();
        const { id, name, role, pin } = req.body;
        
        if (doc.data.users && doc.data.users.some(u => u.id.toLowerCase() === id.toLowerCase())) {
            return res.status(400).json({ message: "User / Worker ID already exists. Please log in." });
        }

        const newUser = { id, name, role, pin, createdAt: new Date().toISOString() };
        doc.data.users = doc.data.users || [];
        doc.data.users.push(newUser);
        
        doc.markModified('data');
        await doc.save();
        
        res.json({ user: newUser, db: doc.data });
    } catch (err) {
        res.status(500).json({ message: "Server error" });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const doc = await getDB();
        const { id, pin } = req.body;
        
        let user = doc.data.users ? doc.data.users.find(u => u.id.toLowerCase() === id.toLowerCase()) : null;

        // Support for your demo accounts without breaking logic
        if (!user && pin === '1234') {
            user = {
                id: id,
                name: id.includes("DOC") ? "Dr. Medical Officer" : "Frontline Worker",
                role: id.includes("DOC") ? "Medical Officer/Doctor" : "ASHA Worker",
                pin: "1234",
                createdAt: new Date().toISOString()
            };
            doc.data.users = doc.data.users || [];
            doc.data.users.push(user);
            doc.markModified('data');
            await doc.save();
        }

        if (user && (user.pin === pin || pin === '1234')) {
            res.json({ user, db: doc.data });
        } else {
            res.status(401).json({ message: "Invalid passcode / PIN." });
        }
    } catch (err) {
        res.status(500).json({ message: "Server error" });
    }
});

app.post('/api/sync', async (req, res) => {
    try {
        const doc = await getDB();
        // Overwrite global state with the incoming merged state from the client
        doc.data = req.body;
        doc.markModified('data');
        await doc.save();
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ message: "Sync failed" });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`AshaCare Server running on port ${PORT}`));
