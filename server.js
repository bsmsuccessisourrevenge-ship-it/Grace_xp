const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const multer = require("multer");
const path = require("path");
const Datastore = require("nedb-promises"); // 1. ADD THIS

const app = express();

// 2. INITIALIZE DATABASE (Creates a file named 'database.db')
const db = Datastore.create({ filename: "database.db", autoload: true });

app.use(session({ secret: "secret", resave: false, saveUninitialized: true }));
app.use(passport.initialize());
app.use(passport.session());

// Google Login setup (Keep your ID and Secret here)
passport.use(new GoogleStrategy({
  clientID: "1234567890-abc.apps.googleusercontent.com",
  clientSecret: "GOCSPX-xxxxxxxxxxxx",
  callbackURL: "http://localhost:3000/auth/google/callback"
}, (accessToken, refreshToken, profile, done) => {
  return done(null, profile);
}));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

const storage = multer.diskStorage({
  destination: "./uploads",
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});
const upload = multer({ storage });

// ROUTES
app.get("/", (req, res) => res.sendFile(__dirname + "/login.html"));

app.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

app.get("/auth/google/callback", 
  passport.authenticate("google", { failureRedirect: "/" }), 
  (req, res) => res.redirect("/index")
);

function isLoggedIn(req, res, next) {
  if (req.isAuthenticated()) return next();
  res.redirect("/");
}

// 3. UPDATED INDEX ROUTE: Fetch files from database and send them to the page
app.get("/index", isLoggedIn, async (req, res) => {
    const allFiles = await db.find({}); // Get everything from DB
    
    // We send a simple HTML string that loops through the files
    let fileListHTML = allFiles.map(f => 
        `<li>${f.name} (Uploaded by: ${f.user}) - <a href="/files/${f.path}" download>Download</a></li>`
    ).join("");

    res.send(`
        <h2>Welcome ${req.user.displayName}</h2>
        <form action="/upload" method="POST" enctype="multipart/form-data">
            <input type="file" name="file" required />
            <button type="submit">Upload</button>
        </form>
        <h3>Public Files:</h3>
        <ul>${fileListHTML}</ul>
    `);
});

// 4. UPDATED UPLOAD ROUTE: Save to DB
app.post("/upload", isLoggedIn, upload.single("file"), async (req, res) => {
  if (req.file) {
    const fileEntry = {
      name: req.file.originalname,
      path: req.file.filename,
      user: req.user.displayName,
      date: new Date()
    };
    await db.insert(fileEntry); // This saves it to the 'database.db' file
  }
  res.redirect("/index");
});

app.use("/files", express.static("uploads"));

app.listen(3000, () => console.log("Server running at http://localhost:3000"));