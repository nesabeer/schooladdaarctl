const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const path = require('path');
const admin = require('firebase-admin');
const multer = require('multer');

// Multer setup for file uploads
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB
    },
});

// Firebase Admin SDK setup
const serviceAccount = require('./serviceAccountKey.json');
const firebaseConfig = require('./firebase-config');
const axios = require('axios');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: `https://${serviceAccount.project_id}.firebaseio.com`,
  storageBucket: serviceAccount.project_id ? `${serviceAccount.project_id}.appspot.com` : undefined
});
const db = admin.firestore();
const bucket = admin.storage().bucket();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

const session = require('express-session');

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Session middleware
app.use(session({
    secret: 'your-secret-key', // Replace with a real secret key
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // Set to true if using HTTPS
}));

// Routes
app.get('/', async (req, res) => {
    const sessionCookie = req.cookies.session || '';
    let loggedIn = false;
    try {
        await admin.auth().verifySessionCookie(sessionCookie, true);
        loggedIn = true;
    } catch (error) {
        // Not logged in
    }
    const { article_submitted } = req.query;

    const page = parseInt(req.query.page) || 1;
    const articlesPerPage = 5;
    let articles = [];
    let totalArticles = 0;
    let totalPages = 1;

    try {
        const articlesSnapshot = await db.collection('articles')
            .where('status', '==', 'approved')
            .orderBy('createdAt', 'desc')
            .get();

        totalArticles = articlesSnapshot.size;
        totalPages = Math.ceil(totalArticles / articlesPerPage);

        const paginatedSnapshot = await db.collection('articles')
            .where('status', '==', 'approved')
            .orderBy('createdAt', 'desc')
            .limit(articlesPerPage)
            .offset((page - 1) * articlesPerPage)
            .get();

        paginatedSnapshot.forEach(doc => {
            articles.push({ id: doc.id, ...doc.data() });
        });

    } catch (error) {
        console.error("Error fetching articles:", error);
    }

    res.render('index', {
        title: 'Home',
        loggedIn,
        article_submitted,
        articles,
        currentPage: page,
        totalPages
    });
});

// Middleware to check if user is logged in
async function isAuthenticated(req, res, next) {
    const sessionCookie = req.cookies.session || '';
    try {
        const decodedClaims = await admin.auth().verifySessionCookie(sessionCookie, true);
        req.user = decodedClaims;
        next();
    } catch (error) {
        res.redirect('/login');
    }
}

// Admin routes
const adminRoutes = require('./routes/admin');
app.use('/admin', adminRoutes);

// Auth routes
app.get('/logout', (req, res) => {
    res.clearCookie('session');
    res.redirect('/');
});

app.get('/login', (req, res) => {
    const { registered } = req.query;
    res.render('login', { registered: registered });
});

app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const apiKey = firebaseConfig.apiKey;
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`;

    try {
        const response = await axios.post(url, {
            email: email,
            password: password,
            returnSecureToken: true
        });

        const idToken = response.data.idToken;
        const expiresIn = 60 * 60 * 24 * 5 * 1000; // 5 days

        const sessionCookie = await admin.auth().createSessionCookie(idToken, { expiresIn });

        const options = { maxAge: expiresIn, httpOnly: true, secure: process.env.NODE_ENV === 'production' };
        res.cookie('session', sessionCookie, options);
        res.redirect('/');

    } catch (error) {
        console.error('Error logging in:', error.response.data);
        res.render('login', { error: 'Invalid email or password.' });
    }
});

app.get('/register', (req, res) => {
    res.render('register');
});

// Article submission routes
app.get('/submit-article', isAuthenticated, (req, res) => {
    res.render('submit-article');
});

app.post('/submit-article', isAuthenticated, upload.single('photo'), async (req, res) => {
    const { title, content } = req.body;
    const photo = req.file;
    const userId = req.user.uid;

    try {
        if (!photo) {
            throw new Error('Photo is required.');
        }

        const fileName = `${Date.now()}_${photo.originalname}`;
        const file = bucket.file(fileName);

        const stream = file.createWriteStream({
            metadata: {
                contentType: photo.mimetype,
            },
            resumable: false,
        });

        stream.on('error', (err) => {
            throw err;
        });

        stream.on('finish', async () => {
            const publicUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;

            await db.collection('articles').add({
                title,
                content,
                photoUrl: publicUrl,
                authorId: userId,
                status: 'pending',
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            res.redirect('/?article_submitted=true');
        });

        stream.end(photo.buffer);

    } catch (error) {
        console.error('Error submitting article:', error);
        res.render('submit-article', { error: 'Failed to submit article. Please try again.' });
    }
});

app.get('/article/:id', async (req, res) => {
    try {
        const articleId = req.params.id;
        const doc = await db.collection('articles').doc(articleId).get();

        if (!doc.exists || doc.data().status !== 'approved') {
            return res.status(404).send('Article not found');
        }

        res.render('article', { article: doc.data() });
    } catch (error) {
        console.error('Error fetching article:', error);
        res.status(500).send('Error fetching article');
    }
});

app.post('/register', async (req, res) => {
    const { email, password } = req.body;
    try {
        await admin.auth().createUser({
            email: email,
            password: password,
        });
        res.redirect('/login?registered=true');
    } catch (error) {
        console.error('Error creating user:', error);
        res.render('register', { error: 'Failed to create user. Please try again.' });
    }
});

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
