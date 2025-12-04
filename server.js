const express = require("express");
const session = require("express-session");
const bodyParser = require("body-parser");
const crypto = require("crypto");
const path = require("path");

const app = express();

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static("public"));

// Session configuration
app.use(
  session({
    secret: "my-secret-key-12345",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  }),
);

// In-memory "database"
const users = new Map();
// users.set('username', { password: 'hashedpwd', balance: 1000 })

// Helper function to generate CSRF token
function generateCsrfToken() {
  return crypto.randomBytes(32).toString("hex");
}

// ============================================
// ROUTES
// ============================================

// Homepage - redirect to login or dashboard
app.get("/", (req, res) => {
  if (req.session.username) {
    res.redirect("/dashboard");
  } else {
    res.redirect("/login");
  }
});

// Login page
app.get("/login", (req, res) => {
  res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Bank Login</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 400px;
                    margin: 50px auto;
                    padding: 20px;
                    border: 1px solid #ddd;
                    border-radius: 8px;
                }
                input {
                    width: 100%;
                    padding: 10px;
                    margin: 10px 0;
                    box-sizing: border-box;
                }
                button {
                    width: 100%;
                    padding: 10px;
                    background-color: #4CAF50;
                    color: white;
                    border: none;
                    cursor: pointer;
                    font-size: 16px;
                }
                button:hover {
                    background-color: #45a049;
                }
                .message {
                    color: green;
                    margin: 10px 0;
                }
                .error {
                    color: red;
                    margin: 10px 0;
                }
            </style>
        </head>
        <body>
            <h1>🏦 Secure Bank</h1>
            <h2>Login</h2>

            <div class="message" id="message"></div>

            <form action="/login" method="POST">
                <input type="text" name="username" placeholder="Username" required>
                <input type="password" name="password" placeholder="Password" required>
                <button type="submit">Login</button>
            </form>

            <hr>

            <h2>Register New Account</h2>
            <form action="/register" method="POST">
                <input type="text" name="username" placeholder="Choose Username" required>
                <input type="password" name="password" placeholder="Choose Password" required>
                <button type="submit">Register</button>
            </form>

            <script>
                const urlParams = new URLSearchParams(window.location.search);
                const msg = urlParams.get('message');
                const err = urlParams.get('error');

                if (msg) {
                    document.getElementById('message').textContent = msg;
                }
                if (err) {
                    const errDiv = document.createElement('div');
                    errDiv.className = 'error';
                    errDiv.textContent = err;
                    document.getElementById('message').appendChild(errDiv);
                }
            </script>
        </body>
        </html>
    `);
});

// Register new user
app.post("/register", (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.redirect("/login?error=Username and password required");
  }

  if (users.has(username)) {
    return res.redirect("/login?error=Username already exists");
  }

  // Create new user with $1000 starting balance
  users.set(username, {
    password: password, // In real app: hash this!
    balance: 1000,
  });

  console.log(`✅ New user registered: ${username}`);
  res.redirect("/login?message=Account created! Please login.");
});

// Login
app.post("/login", (req, res) => {
  const { username, password } = req.body;

  const user = users.get(username);

  if (!user || user.password !== password) {
    return res.redirect("/login?error=Invalid credentials");
  }

  // Create session
  req.session.username = username;
  req.session.csrfProtectionEnabled = true; // Enable by default

  req.session.save((err) => {
    if (err) {
      console.log("Session save error:", err);
      return res.redirect("/login?error=Session error");
    }
    console.log(`✅ User logged in: ${username}`);
    res.redirect("/dashboard");
  });
});

// Dashboard (protected route)
app.get("/dashboard", (req, res) => {
  if (!req.session.username) {
    return res.redirect("/login");
  }

  const username = req.session.username;
  const user = users.get(username);

  // Generate CSRF token
  const csrfToken = generateCsrfToken();
  req.session.csrfToken = csrfToken;

  // Check if protection is enabled
  const protectionEnabled = req.session.csrfProtectionEnabled !== false;

  res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Dashboard</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 600px;
                    margin: 50px auto;
                    padding: 20px;
                }
                .balance {
                    font-size: 32px;
                    color: #4CAF50;
                    margin: 20px 0;
                }
                .form-container {
                    border: 2px solid #ddd;
                    padding: 20px;
                    margin: 20px 0;
                    border-radius: 8px;
                }
                input {
                    padding: 10px;
                    margin: 10px 0;
                    width: calc(100% - 22px);
                }
                button {
                    padding: 10px 20px;
                    background-color: #4CAF50;
                    color: white;
                    border: none;
                    cursor: pointer;
                    font-size: 16px;
                }
                .danger {
                    background-color: #f44336;
                }
                button:hover {
                    opacity: 0.8;
                }
                .info {
                    background-color: #f0f0f0;
                    padding: 15px;
                    margin: 20px 0;
                    border-radius: 5px;
                    font-family: monospace;
                    font-size: 12px;
                }
                .toggle-protection {
                    background-color: #2196F3;
                    margin: 10px 0;
                    width: 100%;
                }
                .status-enabled {
                    color: green;
                }
                .status-disabled {
                    color: red;
                    font-weight: bold;
                }
            </style>
        </head>
        <body>
            <h1>🏦 Welcome, ${username}!</h1>
            <div class="balance">Balance: $${user.balance}</div>

            <div class="info">
                <strong>🔐 Security Info:</strong><br>
                Session ID: ${req.sessionID.substring(0, 20)}...<br>
                CSRF Token: ${csrfToken.substring(0, 20)}...<br>
                <span class="${protectionEnabled ? "status-enabled" : "status-disabled"}">
                    ${protectionEnabled ? "✅ CSRF Protection: ENABLED" : "❌ CSRF Protection: DISABLED (VULNERABLE!)"}
                </span>
            </div>

            <form action="/toggle-csrf" method="POST" style="margin: 20px 0;">
                <button type="submit" class="toggle-protection">
                    Toggle CSRF Protection (for demo)
                </button>
            </form>

            <div class="form-container">
                <h2>💸 Transfer Money</h2>
                <form action="/transfer" method="POST">
                    <!-- CSRF Token (hidden input) -->
                    <input type="hidden"
                           name="csrf_token"
                           value="${csrfToken}">

                    <input type="text"
                           name="to"
                           placeholder="Recipient username"
                           required>

                    <input type="number"
                           name="amount"
                           placeholder="Amount"
                           min="1"
                           max="${user.balance}"
                           required>

                    <button type="submit">Send Money</button>
                </form>
            </div>

            <button class="danger" onclick="logout()">Logout</button>

            <hr>

            <h3>🔗 Test Links:</h3>
            <p>
                <a href="/evil.html" target="_blank">
                    Open Evil Site in New Tab (simulates visiting attacker's site)
                </a>
            </p>

            <script>
                function logout() {
                    if (confirm('Are you sure you want to logout?')) {
                        window.location.href = '/logout';
                    }
                }
            </script>
        </body>
        </html>
    `);
});

// Toggle CSRF protection (for demo purposes)
app.post("/toggle-csrf", (req, res) => {
  const currentState = req.session.csrfProtectionEnabled !== false;
  req.session.csrfProtectionEnabled = !currentState;

  console.log(
    `🔄 CSRF protection toggled: ${!currentState ? "ENABLED" : "DISABLED"} for user ${req.session.username}`,
  );

  req.session.save((err) => {
    res.redirect("/dashboard");
  });
});

// Transfer money (the vulnerable endpoint)
app.post("/transfer", (req, res) => {
  if (!req.session.username) {
    return res.status(401).send("Not logged in");
  }

  const { to, amount, csrf_token } = req.body;
  const from = req.session.username;

  console.log("\n📨 Transfer request received:");
  console.log(`   From: ${from}`);
  console.log(`   To: ${to}`);
  console.log(`   Amount: $${amount}`);
  console.log(`   Submitted CSRF token: ${csrf_token || "NONE"}`);
  console.log(`   Expected CSRF token: ${req.session.csrfToken}`);
  console.log(`   Referer: ${req.headers.referer || "NONE"}`);
  console.log(`   Origin: ${req.headers.origin || "NONE"}`);

  // Check if CSRF protection is enabled for this session
  const csrfProtectionEnabled = req.session.csrfProtectionEnabled !== false;
  console.log(
    `   CSRF Protection: ${csrfProtectionEnabled ? "ENABLED" : "DISABLED"}`,
  );

  // ⭐ CSRF PROTECTION CHECK
  if (csrfProtectionEnabled) {
    if (!csrf_token || csrf_token !== req.session.csrfToken) {
      console.log("   ❌ CSRF TOKEN MISMATCH - ATTACK BLOCKED!\n");
      return res.status(403).send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>CSRF Attack Blocked</title>
                    <style>
                        body {
                            font-family: Arial, sans-serif;
                            max-width: 600px;
                            margin: 50px auto;
                            padding: 20px;
                            text-align: center;
                        }
                        .blocked {
                            font-size: 64px;
                            color: #f44336;
                        }
                        .details {
                            background-color: #f0f0f0;
                            padding: 15px;
                            margin: 20px 0;
                            text-align: left;
                            font-family: monospace;
                            font-size: 12px;
                        }
                    </style>
                </head>
                <body>
                    <div class="blocked">🛑</div>
                    <h1>CSRF Attack Detected!</h1>
                    <p>Invalid or missing CSRF token.</p>
                    <p>This request has been blocked for your security.</p>
                    <div class="details">
                        <strong>Attack Details:</strong><br>
                        From: ${req.headers.origin || req.headers.referer || "unknown"}<br>
                        Submitted token: ${csrf_token || "NONE"}<br>
                        Expected token: ${req.session.csrfToken.substring(0, 20)}...
                    </div>
                    <a href="/dashboard">Return to Dashboard</a>
                </body>
                </html>
            `);
    }
    console.log("   ✅ CSRF token valid - processing transfer\n");
  } else {
    console.log(
      "   ⚠️  CSRF PROTECTION DISABLED - PROCESSING WITHOUT TOKEN CHECK (VULNERABLE!)\n",
    );
  }

  const fromUser = users.get(from);
  const toUser = users.get(to);
  const amountNum = parseInt(amount);

  if (!toUser) {
    return res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Error</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        max-width: 600px;
                        margin: 50px auto;
                        padding: 20px;
                        text-align: center;
                    }
                </style>
            </head>
            <body>
                <h1>❌ Error</h1>
                <p>Recipient "${to}" not found</p>
                <a href="/dashboard">Go Back</a>
            </body>
            </html>
        `);
  }

  if (fromUser.balance < amountNum) {
    return res.send(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Error</title>
                <style>
                    body {
                        font-family: Arial, sans-serif;
                        max-width: 600px;
                        margin: 50px auto;
                        padding: 20px;
                        text-align: center;
                    }
                </style>
            </head>
            <body>
                <h1>❌ Error</h1>
                <p>Insufficient funds</p>
                <p>Your balance: $${fromUser.balance}</p>
                <p>Requested amount: $${amountNum}</p>
                <a href="/dashboard">Go Back</a>
            </body>
            </html>
        `);
  }

  // Perform transfer
  fromUser.balance -= amountNum;
  toUser.balance += amountNum;

  res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Transfer Successful</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    max-width: 600px;
                    margin: 50px auto;
                    padding: 20px;
                    text-align: center;
                }
                .success {
                    font-size: 64px;
                    color: #4CAF50;
                }
                .warning {
                    background-color: #fff3cd;
                    padding: 15px;
                    border: 2px solid #ffc107;
                    margin: 20px 0;
                    color: #856404;
                }
            </style>
        </head>
        <body>
            <div class="success">✅</div>
            <h1>Transfer Successful!</h1>
            <p>You sent <strong>$${amount}</strong> to <strong>${to}</strong></p>
            <p>New balance: <strong>$${fromUser.balance}</strong></p>
            ${!csrfProtectionEnabled ? '<div class="warning">⚠️ <strong>WARNING:</strong> CSRF protection was DISABLED for this transfer! This transaction was vulnerable to CSRF attacks.</div>' : ""}
            <a href="/dashboard">Return to Dashboard</a>
        </body>
        </html>
    `);
});

// Logout
app.get("/logout", (req, res) => {
  const username = req.session.username;
  req.session.destroy();
  console.log(`👋 User logged out: ${username}`);
  res.redirect("/login?message=Logged out successfully");
});

// Start server
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║   🏦 Bank Server Running               ║
║   http://localhost:${PORT}                ║
║                                        ║
║   Ready to demonstrate CSRF!           ║
╚════════════════════════════════════════╝
    `);
});
