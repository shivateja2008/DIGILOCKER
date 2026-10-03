# 2-Minute Hackathon Demo Script
## Buildion Beginner Hackathon — Problem Statement 02: Student Digital Locker

**Presenter Pitch:**
> *"Judges and evaluators, students keep essential documents scattered across phones, messaging apps, and email chains. We built the **Student Digital Locker**—a secure, placement-ready personal locker that goes beyond basic storage with tamper-evident canvas redactions, server-side encrypted certificate vaults, 24-hour expiring share links, and instant placement readiness evaluation."*

---

### Step-by-Step 2-Minute Presentation Walkthrough

#### ⏱️ 0:00 - 0:20 | Quick Account Signup with OTP Verification
1. Open `http://localhost:5000` (or `http://localhost:5173`).
2. Click **"Sign Up"** and toggle to **"Phone (+91)"**.
3. Click the handy **"✨ Demo Fill: Rahul Kumar"** button (or enter name: `Rahul Kumar`, phone: `9876543210`, password: `Student@123`).
4. Click **"Sign Up & Send OTP"**.
5. The screen prompts for the 6-digit OTP. Notice the green **Dev Mode OTP box** (and check the server terminal console).
6. Click **"Click to Auto-Fill OTP"** (or type `123456`) and click **"Verify & Continue"**.
7. You are instantly authenticated into your personal locker!

#### ⏱️ 0:20 - 0:40 | Redact Sensitive Info & Watermark Before Sharing (Signature Feature)
1. In the Dashboard, click **"Upload First Document"**.
2. Select an ID card or sample image and choose category **"Identity"**.
3. Once uploaded, click the **"Redact & Watermark" (Sparkles icon)** on the document card.
4. **Interactive Canvas Studio opens:**
   - Click and drag black redaction boxes over sensitive sections (e.g., Aadhaar number or address).
   - In the watermark input, type: `"Shared with TCS for campus drive only"`. Notice the tiled diagonal watermark across the canvas.
   - Click **"Burn & Save Copy"**. The redactions and watermark are burned into the pixels permanently as a new protected document, leaving the original intact!

#### ⏱️ 0:40 - 1:00 | Protected Certificates Vault (Server-Side Enforced)
1. Go to **"Documents"** and click on the **"Protected Certificates"** folder with the red lock icon.
2. The **Vault Setup Modal** appears.
3. Enter a 8+ character vault password (e.g. `VaultKey@2026`) and confirm. Notice the dynamic password strength bar.
4. Click **"Set Password & Unlock"**.
5. The vault unlocks, showing an active countdown timer (`10:00`) in the header and sidebar.
6. Upload a sample degree or provisional certificate here.
7. Click the green **"Vault Unlocked"** pill in the top header. The vault locks immediately!
8. Try previewing or downloading the degree certificate—the server strictly blocks access with `VAULT_LOCKED` until the vault password is typed again!

#### ⏱️ 1:00 - 1:20 | File Converter Studio & 24-Hour Secure Share Link
1. Click **"File Tools"** in the left sidebar.
2. Open **"Images to PDF"**:
   - Add two images, click the up/down arrows to reorder pages.
   - Click **"Compile PDF"** and then **"Save to Locker"** into Academic folder.
3. Switch back to **"Documents"** tab:
   - On any document card, click the **"Share" (Share2 icon)**.
   - Select expiration (`24 Hours`) and click **"Generate Read-Only Link"**.
   - Copy the public share link and open it in an Incognito tab (`/s/:token`). Show the clean read-only viewer with the verified student badge!

#### ⏱️ 1:20 - 1:40 | Opportunity Packs & Document Health Score
1. Click **"Opportunity Packs"** in the sidebar.
2. Select **"Internship Placement Pack"**:
   - The checklist instantly compares your uploads against recruiters' required dossier (Resume, College ID, Marksheet, NOC).
   - Point out missing documents with practical actionable tips (e.g., *"Request NOC from Training & Placement Cell"*).
   - Show the 1-click **"Export ZIP"** bundle button!
3. Click **"Dashboard"** to inspect the **Document Health Score ring (out of 100)**:
   - Point out the priority action list (e.g., "Upload your Academic document +10 pts" or "Resolve name mismatch +15 pts").

#### ⏱️ 1:40 - 2:00 | Storage Meter, Razorpay Upgrade & Theme Switcher
1. On the Dashboard, show the **Storage Meter** (used vs 1 GB free limit).
2. Click **"Upgrade Plan"** to navigate to **"Billing & Plans"**:
   - Point out the comparison table (Free 1GB, Student Plus 5GB, Campus Pro 20GB).
   - Click **"Upgrade to Student Plus"**.
   - The test Razorpay payment modal pops up.
   - Click **"Complete Test Payment"**.
   - The backend verifies HMAC signature, increases the storage limit to 5 GB, and generates a downloadable invoice receipt!
3. Open **"Settings"**:
   - Toggle theme to **Light Mode** and **Dark Mode** (#04060d).
   - Show language switch to **हिन्दी** or **తెలుగు**.
4. Click **"Logout"** in the bottom sidebar. A modal confirms logout, clears sessions, and locks all vaults.

---
**Closing Statement:**
> *"Student Digital Locker delivers institutional-grade security, frictionless placement preparation, and student peace of mind in a single lightweight application. Thank you!"*
