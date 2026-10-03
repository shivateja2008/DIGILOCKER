# 🛡️ Student Digital Locker
### *Buildion Beginner Hackathon — Problem Statement 02*

[![Node.js](https://img.shields.io/badge/Node.js-v20+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v3-38bdf8.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)

> **A secure, private personal digital locker tailored for students.** Beyond simple file storage, Student Digital Locker helps students get **placement-ready**, protect vital certificates behind an encrypted **server-locked vault**, burn **canvas redactions and security watermarks** before sharing, and compile **application dossiers** in 1 click.

---

## 📸 Screenshots & UI Showcase

```
+-----------------------------------------------------------------------------------+
|  [SHIELD] Student Digital Locker            [EN v]  [Dark/Light]  [Lock / 10:00]  |
+-------------------+---------------------------------------------------------------+
|  Rahul Kumar      |  [ALERT] 1 Document Expiring Soon: "College ID" (6 days left) |
|  rahul@campus.edu |                                                               |
|  [Plus Plan]      |  +-----------------------------+  +------------------------+  |
|                   |  |  DOCUMENT HEALTH SCORE      |  |  STORAGE METER (5 GB)  |  |
|  - Dashboard      |  |         ( 92 / 100 )        |  |  [====              ]  |  |
|  - Documents      |  |  ✓ Core categories uploaded |  |  420 MB of 5120 MB     |  |
|  - Personal Info  |  |  • 1 Name variation found   |  |  [ Upgrade Plan ]      |  |
|  - File Tools     |  +-----------------------------+  +------------------------+  |
|  - Opportunity    |                                                               |
|    Packs          |  FOLDERS & LOCKERS:                                           |
|  - Eligibility    |  [📁 Identity]  [📁 Academic]  [📁 Certificates]  [🔒 Vault]  |
|  - Share Links    |                                                               |
|  - Activity Log   |  RECENT UPLOADS:                                              |
|                   |  • B.Tech Degree Certificate.pdf  [🔒 Locked]                 |
|  - Settings       |  • College ID Front.jpg          [✨ Redact] [🔗 Share]      |
|  - Logout         |  • Resume_2026.pdf               [👁️ View]   [⬇️ Download]   |
+-------------------+---------------------------------------------------------------+
```

---

## ✨ Key Features

### 1. 🔐 Account Creation & Login (Email OR Indian Mobile)
- **Flexible Signup**: Choose **Email** or **Phone number (+91)**.
- **6-Digit OTP Verification**: 10-minute validity, 5 attempt lockout, 30-second resend cooldown.
- **Dev-Friendly OTP**: When `DEV_MODE_OTP=true`, OTPs are printed in the server terminal with a 1-click auto-fill button in the UI.
- **Login Options**: Password login or passwordless **Login with OTP**.
- **Forgot Password**: Verified via registered contact OTP.
- **Rate-Limited**: Brute-force protection on all auth endpoints.

### 2. 🗂️ Categories & Document Organization
- **Default Categories**: *Identity*, *Academic*, *Certificates*, *Projects*, *Internship*, *Other*, and *Protected Certificates*.
- **Custom Folders**: Create, rename, and delete custom categories (with smart prompt to migrate documents to *"Other"*).
- **Search & Filter**: Search documents by title across all folders (vault documents remain excluded until unlocked).
- **Move & Pin**: Move files between folders or pin vital documents to the top.

### 3. 🛡️ Protected Certificates Vault (Server-Side Enforced)
- **Dedicated Vault Password**: Distinct from the account login password (8+ characters with strength meter).
- **Server-Side Lockdown**: While locked, vault files **cannot be viewed, downloaded, converted, redacted, or shared**. Any direct file request returns HTTP `403 VAULT_LOCKED`.
- **Session Auto-Lock**: Configurable timer (5, 10, or 30 minutes) with real-time countdown badge and manual *"Lock Now"* button.
- **5-Attempt Lockout**: 5 failed vault password attempts trigger an automatic 15-minute lockout recorded in the security audit log.
- **AES-256-GCM Encryption**: Vault files are encrypted at rest on storage disk.
- **Folder Lock Switch**: Any custom folder can be converted into a vault-protected folder with 1 switch!

### 4. 🎨 Redact & Watermark Studio (Signature Feature)
- **Interactive Canvas Editor**: Click and drag black redaction boxes over sensitive numbers (Aadhaar, marks, roll number, DOB).
- **Tiled Diagonal Watermark**: Type custom text (e.g. *"Shared with TCS for internship only"*) rendered diagonally at configurable opacity.
- **Pixel-Burn Technology**: Redactions and watermarks are burned into the actual image pixels (`canvas.toBlob`), creating a brand new protected copy while leaving the original untouched.

### 5. 🛠️ File Converter & Compressor (File Tools)
- **Images to PDF**: Select multiple images, reorder pages with drag/arrow controls, and compile into a single A4 PDF.
- **Format Converter**: JPG ⟷ PNG ⟷ WEBP format conversion in the browser.
- **Image Compressor**: Shrink photos and signatures to **&lt; 50 KB, &lt; 100 KB, or &lt; 200 KB** to pass strict government and exam portal requirements.
- **1-Click Locker Save**: Save converted files directly to any category in the locker.

### 6. 💼 Opportunity Packs & Missing-Document Detector
- **Target Goals**: *Internship*, *Scholarship*, *Passport Application*, *Hostel Admission*, *Higher Studies*.
- **Instant Dossier Checklist**: Compares your uploads against required documents with progress percentage.
- **Actionable Tips**: Detailed guidance on where and how to obtain missing documents (e.g., bonafide certificate from T&P cell).
- **1-Click Bundle Export**: Export all ready documents into a single **ZIP Archive** or combined **Share Link**.

### 7. 🎯 Placement Readiness Index (Health Score & Eligibility)
- **Document Health Score (0-100)**: Evaluates core uploads, expiring credentials, duplicates, and name mismatches.
- **Top 3 Actionable Recommendations**: Instant guidance on how to boost readiness.
- **Name Mismatch Detector**: Flags discrepancies between account name and document names (e.g., *"Rahul K"* vs *"Rahul Kumar"*) before campus interviews.
- **Eligibility Checker**: Evaluates aggregate percentage, active backlogs, graduation year, and degree against recruiter cutoffs.

### 8. 💳 Storage Plans & Quota Management (Razorpay Integration)
- **Tier Configuration (`plans.config.json`)**:
  - **Free Tier**: 1 GB storage (lifetime free).
  - **Student Plus**: 5 GB storage (₹49/month or ₹499/year).
  - **Campus Pro**: 20 GB storage (₹149/month or ₹1499/year).
- **Server Quota Enforcement**: Blocks uploads that exceed plan storage with warning badges at 80% and 95%.
- **Free Up Space Helper**: Identifies largest files, SHA-256 duplicate copies, and trash items.
- **Razorpay Payment Verification**: Server-side HMAC-SHA256 signature verification and downloadable invoice receipts.

### 9. 🌐 Multilingual & Adaptive Dark Theme
- **Complete Translations**: English, हिन्दी (Hindi), and తెలుగు (Telugu).
- **High-Contrast Dark Theme**: Pure `#04060d` background, deep navy cards `#0a1124`, electric blue accent `#2f6bff`, and soft light mode.

---

## 📁 Project Structure

```
digilocker/
├── package.json                   # Root package: Express server and dev scripts
├── .env.example                   # Environment configuration template
├── .env                           # Configured environment file
├── .gitignore                     # Git exclusions (uploads, node_modules, temp data)
├── README.md                      # Comprehensive documentation and setup guide
├── HACKATHON_DEMO_SCRIPT.md       # 2-Minute hackathon demo walkthrough
├── uploads/                       # Local disk storage directory for uploaded files
├── server/
│   ├── server.js                  # Express entrypoint & SPA static asset server
│   ├── config/
│   │   ├── plans.config.json      # Storage plans, quotas, and pricing
│   │   └── packs.config.json      # Opportunity pack checklists and tips
│   ├── db/
│   │   ├── jsonStore.js           # Atomic JSON database engine (zero external dependencies)
│   │   └── index.js               # Collection exports and default category seeder
│   ├── middleware/
│   │   ├── auth.js                # JWT verification and user loading
│   │   ├── vaultAuth.js           # Server-side vault token verification
│   │   └── upload.js              # Multer configuration & MIME whitelist
│   ├── services/
│   │   ├── otpService.js          # OTP generation, attempt limiting, console/email/SMS
│   │   ├── storageService.js      # Disk storage, hash calculation, quota verification
│   │   ├── cryptoService.js       # AES-256-GCM vault encryption at rest
│   │   └── activityService.js     # Immutable audit logging service
│   └── routes/
│       ├── auth.routes.js         # Signup, login, OTP verify, password reset
│       ├── profile.routes.js      # Profile update, contact OTP, account delete
│       ├── vault.routes.js        # Vault setup, unlock, lock, password change
│       ├── categories.routes.js   # Category management & folder lock switch
│       ├── docs.routes.js         # Uploads, streaming, chunked uploads, trash
│       ├── shares.routes.js       # 24h share links and public viewer
│       ├── storage.routes.js      # Quota metrics, breakdown, duplicates, trash
│       ├── billing.routes.js      # Plans, Razorpay order/verify, receipts
│       ├── personalInfo.routes.js # Masked credentials label-value entries
│       ├── packs.routes.js        # Opportunity packs status and ZIP bundling
│       ├── health.routes.js       # Health score and name mismatch check
│       ├── eligibility.routes.js  # Criteria eligibility evaluation
│       ├── log.routes.js          # Security audit logs
│       └── password.routes.js     # Account password updates
└── client/
    ├── package.json               # React, Vite, Tailwind, Lucide, jsPDF
    ├── vite.config.js             # Vite configuration with proxy to port 5000
    ├── tailwind.config.js         # Blue & Black palette theme configuration
    ├── postcss.config.js          # PostCSS Tailwind plugins
    ├── index.html                 # HTML entrypoint with Plus Jakarta Sans
    ├── dist/                      # Pre-built production client assets
    └── src/
        ├── main.jsx               # React DOM root and context providers
        ├── App.jsx                # Router, navigation layout, authentication guards
        ├── index.css              # Custom scrollbars and styling
        ├── i18n/
        │   └── translations.js    # English, Hindi, and Telugu dictionaries
        ├── context/
        │   ├── AuthContext.jsx    # Session JWT and user state
        │   ├── VaultContext.jsx   # Auto-lock countdown and vault tokens
        │   ├── ThemeContext.jsx   # Light / Dark / System theme state
        │   └── LanguageContext.jsx# i18n language provider
        ├── components/
        │   ├── Sidebar.jsx        # Left navigation with profile and timers
        │   ├── Header.jsx         # Top bar with vault pill and language switch
        │   ├── VaultModal.jsx     # Vault unlock, setup, and reset modal
        │   ├── RedactEditorModal.jsx # Canvas redaction & watermark studio
        │   ├── ShareModal.jsx     # 24-Hour read-only share link generator
        │   ├── UploadModal.jsx    # Bulk file upload with chunked resumable support
        │   ├── HealthScoreGauge.jsx  # Circular SVG gauge with top actions
        │   ├── StorageMeter.jsx   # Visual storage progress and upgrade prompt
        │   └── ConfirmModal.jsx   # Generic confirmation dialog
        ├── pages/
        │   ├── AuthPage.jsx       # Email/Phone login and signup with OTP
        │   ├── DashboardPage.jsx  # Health score, storage meter, expiry alerts
        │   ├── DocumentsPage.jsx  # Folders, previews, move, and trash bin
        │   ├── PersonalInfoPage.jsx # Masked credentials with show/hide
        │   ├── FileToolsPage.jsx  # Images to PDF, format convert, compressor
        │   ├── OpportunityPacksPage.jsx # Pack checklists and ZIP bundle export
        │   ├── EligibilityPage.jsx# Placement cutoffs checker
        │   ├── ShareLinksPage.jsx # Active share links and revocation
        │   ├── ActivityLogPage.jsx# Full security audit log
        │   ├── ProfilePage.jsx    # Name, avatar, verified contact channels
        │   ├── SettingsPage.jsx   # Theme, language, auto-lock duration, deletion
        │   ├── PasswordsPage.jsx  # Password management & strength meters
        │   ├── BillingPage.jsx    # Razorpay test upgrade and invoice receipts
        │   └── PublicSharePage.jsx# Public viewer for `/s/:token`
        └── utils/
            ├── api.js             # Fetch wrapper with auto JWT and vault token injection
            └── helpers.js         # FormatBytes, dates, and password strength calculator
```

---

## 🚀 Quickstart & Setup Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (v18.0.0 or higher)
- npm (v9.0.0 or higher)

### 1. Installation
Clone the repository and install all dependencies:
```bash
# In the project root directory:
npm install

# Install client dependencies (or run npm run install:all)
cd client
npm install
cd ..
```

### 2. Environment Configuration
The `.env` file is pre-configured for frictionless local evaluation:
```env
PORT=5000
NODE_ENV=development
JWT_SECRET=super_secret_jwt_key_student_locker_2026_hackathon
VAULT_JWT_SECRET=super_secret_vault_jwt_key_2026
DEV_MODE_OTP=true
STORAGE_DRIVER=local
FREE_QUOTA_MB=1024
MAX_FILE_MB=50
RAZORPAY_KEY_ID=rzp_test_student_locker_demo
RAZORPAY_KEY_SECRET=rzp_test_student_secret_demo
```

### 3. Run the Application

#### Option A: Production Mode (Single Port 5000 — Recommended for Evaluators)
The React client is already pre-built inside `client/dist/`. Running `npm start` serves the entire application and API from a single port:
```bash
npm start
```
Open **[http://localhost:5000](http://localhost:5000)** in your browser!

#### Option B: Development Mode (Hot-Reloading)
To run both backend and Vite dev server concurrently:
```bash
# Terminal 1: Start Backend API (Port 5000)
npm run server

# Terminal 2: Start Vite Dev Server (Port 5173)
cd client
npm run dev
```
Open **[http://localhost:5173](http://localhost:5173)** in your browser!

---

## 🧪 Testing in Development Mode

### Testing OTP Verification
- In the signup or login screen, click **"✨ Demo Fill: Rahul Kumar"**.
- Click **"Sign Up & Send OTP"**.
- Because `DEV_MODE_OTP=true`, the 6-digit OTP is automatically printed to your terminal console:
  ```
  ====================================================
  🔑 [OTP DISPATCH] (SIGNUP)
  🎯 Recipient : rahul.student@campus.edu (Email)
  ⚡ OTP CODE  : 648219
  ⏱️  Expires   : 10 minutes (Attempts: 0/5)
  ====================================================
  ```
- Click the green **"Click to Auto-Fill OTP"** button in the UI (or type the code) and submit!

### Testing Razorpay Upgrades
- Go to the **Billing & Plans** page.
- Choose **"Student Plus (5 GB)"** or **"Campus Pro (20 GB)"** and click **Upgrade**.
- In the test payment modal, click **"Complete Test Payment (Razorpay Simulated)"**.
- The backend verifies the HMAC signature, credits storage space, updates the user's tier, and issues a downloadable invoice!

### Testing Server-Side Vault Lockdown
- In **Documents**, click the **Protected Certificates** folder.
- Set up a vault password (e.g. `VaultKey@2026`).
- Upload a file to this category.
- Click the green **"Vault Unlocked"** pill in the top header to lock the vault immediately.
- Try downloading the document via URL (`/api/docs/:id/file`) or viewing it. The server strictly rejects unauthorized requests with `403 VAULT_LOCKED`!

---

## 🏆 Innovation Highlights

| Feature | Student Digital Locker | Traditional Cloud Drives (Drive/Dropbox) |
|---|---|---|
| **Redact & Watermark Studio** | ✅ Built-in pixel-burn canvas redaction & diagonal watermark | ❌ None (Requires 3rd party paid tools) |
| **Server-Enforced Vault** | ✅ Dedicated secondary password & token validation | ❌ None (Account password opens everything) |
| **Placement Readiness Score** | ✅ 0-100 Health Score & name mismatch detection | ❌ None |
| **Opportunity Packs** | ✅ 1-click dossier bundles (ZIP/Share) for internships | ❌ Manual folder zipping |
| **Expiring Share Links** | ✅ 24-hour read-only self-expiring public links | ❌ Permanent sharing unless manually revoked |
| **Exam Image Compressor** | ✅ Shrink photos to &lt; 200 KB directly in browser | ❌ None |

---

## 📜 License
This project is developed for the **Buildion Beginner Hackathon 2026** under the MIT License.
