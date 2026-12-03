const fs = require('fs');
const path = require('path');
const winston = require('winston');
const env = require('./env');

const logDirectory = path.resolve(process.cwd(), env.logDir);

fs.mkdirSync(logDirectory, { recursive: true });

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  winston.format.errors({ stack: true }),
  winston.format.splat(),
  winston.format.json()
);

const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    return `${timestamp} [${level}]: ${stack || message}`;
  })
);

const serviceName = process.env.SERVICE_NAME || 'insurance-policy-api';

const logger = winston.createLogger({
  level: env.logLevel,
  format: logFormat,
  defaultMeta: { service: serviceName, environment: env.nodeEnv },
  transports: [
    new winston.transports.File({
      filename: path.join(logDirectory, 'error.log'),
      level: 'error'
    }),
    new winston.transports.File({
      filename: path.join(logDirectory, 'combined.log')
    })
  ],
  exitOnError: false
});

if (env.nodeEnv !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat
    })
  );
}

module.exports = logger;
