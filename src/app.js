const crypto = require('crypto');
const express = require('express');
const healthRoutes = require('./modules/health/health.routes');
const importRoutes = require('./modules/imports/import.routes');
const messageRoutes = require('./modules/messages/message.routes');
const policyRoutes = require('./modules/policies/policy.routes');
const errorHandler = require('./middleware/errorHandler');
const { sendError } = require('./utils/apiResponse');

const app = express();

app.disable('x-powered-by');

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use((req, res, next) => {
  req.id = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('x-request-id', req.id);
  next();
});

app.use('/api/health', healthRoutes);
app.use('/api/imports', importRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/policies', policyRoutes);

app.use((req, res) => {
  return sendError(res, {
    statusCode: 404,
    message: 'Route not found',
    code: 'ROUTE_NOT_FOUND'
  });
});

app.use(errorHandler);

module.exports = app;
