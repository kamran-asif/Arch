const http = require('http');
const express = require('express');

const app = express();
app.use(express.json());

app.post('/api/notify', (req, res) => {
  const { userId, title, message } = req.body;
  console.log(`🔔 [NotificationService] Dispatching alert to user ${userId}: ${title} - ${message}`);
  res.json({ status: 'DISPATCHED', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 50055;
app.listen(PORT, () => {
  console.log(`🔔 Notification Service running on port ${PORT}`);
});
