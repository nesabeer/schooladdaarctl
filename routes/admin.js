const express = require('express');
const router = express.Router();

// GET /admin/login
router.get('/login', (req, res) => {
    res.render('admin/login');
});

// POST /admin/login
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (username === 'admin' && password === 'admin123') {
        req.session.isAdmin = true;
        res.redirect('/admin/dashboard');
    } else {
        res.render('admin/login', { error: 'Invalid username or password' });
    }
});

// Middleware to check if admin is logged in
function isAdmin(req, res, next) {
    if (req.session.isAdmin) {
        return next();
    }
    res.redirect('/admin/login');
}

// GET /admin/dashboard
router.get('/dashboard', isAdmin, (req, res) => {
    // For now, we'll render a static page.
    // Later, we'll fetch pending articles from Firestore.
    res.render('admin/dashboard');
});

// GET /admin/logout
router.get('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.redirect('/admin/dashboard');
        }
        res.clearCookie('connect.sid');
        res.redirect('/admin/login');
    });
});

module.exports = router;
