require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '60mb' }));
app.use(express.urlencoded({ extended: true, limit: '60mb' }));

// Health Check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Student Digital Locker API',
    timestamp: new Date().toISOString()
  });
});

// Mount Routes
app.use('/api', require('./routes/auth.routes'));
app.use('/api', require('./routes/profile.routes'));
app.use('/api/vault', require('./routes/vault.routes'));
app.use('/api/categories', require('./routes/categories.routes'));
app.use('/api/docs', require('./routes/docs.routes'));
app.use('/api', require('./routes/shares.routes'));
app.use('/api/storage', require('./routes/storage.routes'));
app.use('/api/billing', require('./routes/billing.routes'));
app.use('/api/info', require('./routes/personalInfo.routes'));
app.use('/api/health-score', require('./routes/health.routes'));
app.use('/api/eligibility', require('./routes/eligibility.routes'));
app.use('/api/log', require('./routes/log.routes'));
app.use('/api/password', require('./routes/password.routes'));

// Serve Frontend in Production / Built mode
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDistPath)) {
  console.log(`[Frontend] Serving pre-built client from ${clientDistPath}`);
  app.use(express.static(clientDistPath));
  app.use('/DIGILOCKER', express.static(clientDistPath));

  // SPA fallback
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Student Digital Locker API</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #04060d; color: #f1f5f9; padding: 40px; text-align: center; }
            .card { background: #0a1124; max-width: 600px; margin: 40px auto; padding: 32px; border-radius: 12px; border: 1px solid #1e293b; box-shadow: 0 10px 25px rgba(0,0,0,0.5); }
            h1 { color: #2f6bff; margin-bottom: 8px; }
            p { color: #94a3b8; line-height: 1.6; }
            .badge { display: inline-block; background: #2f6bff22; color: #2f6bff; border: 1px solid #2f6bff55; padding: 4px 12px; border-radius: 20px; font-size: 13px; font-weight: bold; margin-bottom: 20px; }
            .cmd { background: #030712; padding: 12px; border-radius: 6px; font-family: monospace; color: #38bdf8; text-align: left; }
          </style>
        </head>
        <body>
          <div class="card">
            <span class="badge">API Server Running</span>
            <h1>Student Digital Locker</h1>
            <p>The backend API is running on port <b>${PORT}</b>. Buildion Beginner Hackathon (Problem Statement 02).</p>
            <p>To run the React frontend in development mode with hot-reloading:</p>
            <div class="cmd">
              cd client<br/>
              npm install<br/>
              npm run dev
            </div>
            <p>Or build the client for full single-port serving:</p>
            <div class="cmd">
              npm run build<br/>
              npm start
            </div>
          </div>
        </body>
      </html>
    `);
  });
}

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[ServerError]', err.stack || err.message);
  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File exceeds the maximum allowed upload size of ${process.env.MAX_FILE_MB || 50} MB.`
        : err.message || 'File upload error';
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      success: false,
      message,
      code: err.code || 'UPLOAD_ERROR'
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request payload',
      code: 'INVALID_JSON'
    });
  }
  const status = err.status || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error',
    code: err.code || 'INTERNAL_ERROR'
  });
});

app.listen(PORT, () => {
  console.log('====================================================');
  console.log(`🚀 Student Digital Locker Server Running!`);
  console.log(`📡 URL     : http://localhost:${PORT}`);
  console.log(`🛡️  Dev OTP : ${process.env.DEV_MODE_OTP === 'true' ? 'ACTIVE (OTPs logged to console)' : 'Disabled'}`);
  console.log(`📦 Storage : ${process.env.STORAGE_DRIVER || 'local'} (${process.env.FREE_QUOTA_MB || 1024} MB free tier)`);
  console.log('====================================================');
});
