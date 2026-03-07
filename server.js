const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const multer = require("multer");
const path = require("path");
const Datastore = require("nedb-promises");

const app = express();

// Initialize Database
const db = Datastore.create({ filename: "database.db", autoload: true });

app.use(session({ secret: "secret", resave: false, saveUninitialized: true }));
app.use(passport.initialize());
app.use(passport.session());

// GOOGLE LOGIN SETUP
passport.use(new GoogleStrategy({
    clientID: "1234567890-abc.apps.googleusercontent.com", // Double check this ID!
    clientSecret: "GOCSPX-xxxxxxxxxxxx",                 // Double check this Secret!
    callbackURL: "/auth/google/callback"                  // CHANGED: Works for Vercel automatically
}, (accessToken, refreshToken, profile, done) => {
    return done(null, profile);
}));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

// FILE STORAGE
const storage = multer.diskStorage({
    destination: "./uploads",
    filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});
const upload = multer({ storage });

// --- ROUTES ---

// 1. LOGIN PAGE (The Front Door)
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "login.html"));
});

// 2. LOGOUT (Added this so you can go back to the login page)
app.get("/logout", (req, res) => {
    req.logout(() => {
        res.redirect("/");
    });
});

app.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

app.get("/auth/google/callback", 
    passport.authenticate("google", { failureRedirect: "/" }), 
    (req, res) => res.redirect("/index")
);

function isLoggedIn(req, res, next) {
    if (req.isAuthenticated()) return next();
    res.redirect("/");
}

// 3. UPLOAD DASHBOARD
app.get("/index", isLoggedIn, async (req, res) => {
    const allFiles = await db.find({});
    
    let fileListHTML = allFiles.map(f => 
        `<li>${f.name} (Uploaded by: ${f.user}) - <a href="/files/${f.path}" download>Download</a></li>`
    ).join("");

    res.send(`
        <div style="font-family: sans-serif; padding: 20px;">
            <h2>Welcome ${req.user.displayName}</h2>
            <a href="/logout" style="color: red;">Logout</a> | <a href="/">Back to Home</a>
            <hr>
            <form action="/upload" method="POST" enctype="multipart/form-data">
                <input type="file" name="file" required />
                <button type="submit">Upload</button>
            </form>
            <h3>Public Files:</h3>
            <ul>${fileListHTML}</ul>
        </div>
    `);
});

app.post("/upload", isLoggedIn, upload.single("file"), async (req, res) => {
    if (req.file) {
        const fileEntry = {
            name: req.file.originalname,
            path: req.file.filename,
            user: req.user.displayName,
            date: new Date()
        };
        await db.insert(fileEntry);
    }
    res.redirect("/index");
});

app.use("/files", express.static("uploads"));

// START SERVER
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));

module.exports = app;