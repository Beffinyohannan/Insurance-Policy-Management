# Insurance Policy Management API

A production-oriented Node.js REST API for importing insurance policies, searching policies by user, aggregating policies per user, monitoring CPU usage in a separate process, and scheduling messages persistently through MongoDB.

## Features

- Policy import from CSV, XLS, and XLSX files.
- Worker Thread based spreadsheet parsing so large imports do not block the API event loop.
- Batch upserts and idempotent imports keyed by `policyNumber`.
- Partial import reports with row-level failures.
- Policy lookup by user email with agent, account, category, and carrier details.
- MongoDB aggregation pipeline for per-user policy totals.
- Separate CPU monitor process using the Node.js `os` module.
- Persistent message scheduler with atomic claims, retries, stale-lock recovery, and exactly-once message insertion.
- PM2 ecosystem for API, CPU monitor, and scheduler processes.
- Postman collection and sample import file.

## Tech Stack

- Node.js 18.11+
- Express
- MongoDB with Mongoose
- Worker Threads
- Multer
- CSV Parse
- SheetJS XLSX
- Winston
- PM2 for process management

## Architecture

```text
Client
  |
  v
Express API process
  |-- Policy import route -> Worker Thread -> batched MongoDB writes
  |-- Policy search route -> populated MongoDB reads
  |-- Policy aggregation route -> MongoDB aggregation pipeline
  |-- Message scheduling route -> ScheduledMessage collection
  |
  +--> MongoDB
          ^
          |
  Message scheduler process (PM2) -> atomic claim -> Message collection
  CPU monitor process (PM2) -> os.cpus() deltas -> structured logs
```

## Project Structure

```text
.
├── ecosystem.config.js
├── postman/
│   ├── Insurance Policy Management API.postman_collection.json
│   └── Insurance Policy Management API.postman_environment.json
├── samples/
│   └── policies.sample.csv
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── modules/
│   │   ├── health/
│   │   ├── imports/
│   │   ├── messages/
│   │   └── policies/
│   ├── monitors/
│   ├── scheduler/
│   ├── tests/
│   ├── utils/
│   └── workers/
└── README.md
```

## Prerequisites

- Node.js 18.11 or newer
- MongoDB running locally or a reachable MongoDB connection string
- PM2 installed globally if you want to run the managed multi-process setup

## Setup

```bash
npm install
```

Create the environment file:

```bash
# macOS / Linux
cp .env.example .env

# Windows Command Prompt
copy .env.example .env
```

Update `.env` as needed. The minimum required value is `MONGODB_URI`.

Run the API:

```bash
npm start
```

Development mode with automatic restart:

```bash
npm run dev
```

Default API URL:

```text
http://localhost:3000
```

## Environment Variables

| Variable | Default | Description |
|---|---:|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | required | MongoDB connection string |
| `LOG_LEVEL` | `info` | Winston log level |
| `LOG_DIR` | `logs` | Log directory |
| `UPLOAD_DIR` | `uploads` | Temporary upload directory |
| `IMPORT_BATCH_SIZE` | `500` | Rows sent per worker batch |
| `IMPORT_MAX_ROWS` | `50000` | Maximum rows per import |
| `IMPORT_MAX_REPORTED_FAILURES` | `1000` | Maximum failures included in a report |
| `IMPORT_MAX_FILE_SIZE_BYTES` | `10485760` | Upload size limit, 10 MB |
| `IMPORT_WORKER_TIMEOUT_MS` | `300000` | Import worker timeout |
| `MONGO_SERVER_SELECTION_TIMEOUT_MS` | `10000` | MongoDB server selection timeout |
| `CPU_MONITOR_INTERVAL_MS` | `5000` | CPU sampling interval |
| `CPU_MONITOR_THRESHOLD_PERCENT` | `80` | High CPU warning threshold |
| `CPU_MONITOR_SUSTAINED_SAMPLES` | `3` | Consecutive samples required before warning |
| `SCHEDULER_POLL_INTERVAL_MS` | `5000` | Scheduler polling interval |
| `SCHEDULER_BATCH_SIZE` | `20` | Maximum schedules processed per tick |
| `SCHEDULER_LOCK_TIMEOUT_MS` | `60000` | Processing lock timeout |
| `SCHEDULER_RETRY_BASE_DELAY_MS` | `30000` | First retry delay |
| `SCHEDULER_RETRY_MAX_DELAY_MS` | `3600000` | Maximum retry delay |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | Graceful shutdown timeout |

## Running the Processes

### API only

```bash
npm start
```

### CPU monitor only

```bash
npm run cpu-monitor
```

### Message scheduler only

```bash
npm run scheduler
```

### All processes with PM2

Install PM2 globally:

```bash
npm install -g pm2
```

Start the ecosystem:

```bash
npm run pm2:start
```

Useful commands:

```bash
npm run pm2:status
npm run pm2:logs
npm run pm2:reload
npm run pm2:stop
```

PM2 processes:

| Process | Script | Purpose |
|---|---|---|
| `insurance-policy-api` | `src/server.js` | HTTP API |
| `insurance-policy-cpu-monitor` | `src/monitors/cpu.monitor.js` | CPU monitoring |
| `insurance-policy-message-scheduler` | `src/scheduler/message.scheduler.js` | Persistent scheduler |

PM2 is intentionally not a project dependency because currently available PM2 versions introduce high-severity audit findings. Install it globally when needed.

## API Response Format

Successful response:

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

Error response:

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email"
    }
  ]
}
```

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Health and database connection status |
| `POST` | `/api/imports/policies` | Import policy spreadsheet |
| `GET` | `/api/policies/search?username=email` | Search policies for a user |
| `GET` | `/api/policies/aggregate` | Aggregate policies by user |
| `POST` | `/api/messages/schedule` | Schedule a message |
| `GET` | `/api/messages/scheduled/:id` | Get scheduled message status |

## Health

```http
GET /api/health
```

Healthy response:

```json
{
  "success": true,
  "message": "Service is healthy",
  "data": {
    "status": "healthy",
    "timestamp": "2026-01-01T00:00:00.000Z",
    "uptimeSeconds": 120,
    "environment": "development",
    "database": "connected"
  }
}
```

Returns `503 DATABASE_UNAVAILABLE` when MongoDB is disconnected.

## Policy Import

```http
POST /api/imports/policies
Content-Type: multipart/form-data
```

Form field:

| Field | Type | Required |
|---|---|---|
| `file` | File | Yes |

Supported extensions:

- `.csv`
- `.xlsx`
- `.xls`

A sample file is available at `samples/policies.sample.csv`.

### Required Columns

Import is header-alias tolerant, but each file must provide these required concepts:

| Required Group | Example Headers |
|---|---|
| Policy number | `policyNumber` |
| Start date | `policyStartDate` |
| End date | `policyEndDate` |
| User reference | `userId`, `email`, or `userSourceKey` |
| Category reference | `policyCategoryId` or `category_name` |
| Carrier reference | `companyId` or `company_name` |

### Optional Columns

| Field | Purpose |
|---|---|
| `firstName` | User first name |
| `dob` | User date of birth |
| `address` | User address |
| `phone` | User phone |
| `state` | User state |
| `zipCode` | User ZIP code |
| `gender` | User gender |
| `userType` | User type |
| `agentId`, `agentSourceKey`, `agentName` | Agent reference or creation |
| `userAccountId`, `accountSourceKey`, `accountName` | Account reference or creation |
| `categorySourceKey` | Stable LOB source key |
| `companySourceKey` | Stable carrier source key |

### Date Formats

- ISO date: `YYYY-MM-DD`
- Slash date: `YYYY/MM/DD`
- Day-first date: `DD/MM/YYYY` or `D/M/YYYY`
- Excel date serial values

### Import Behavior

- Policies are upserted by `policyNumber`.
- Users are matched by normalized email or `userSourceKey`.
- Agents, accounts, LOBs, and carriers can be created from names with stable source keys.
- Empty cells do not overwrite existing values.
- Duplicate `policyNumber` values inside one file are rejected as row failures.
- Parsing and validation run in a Worker Thread.
- MongoDB writes run in batches on the main thread after worker acknowledgement.

Example response:

```json
{
  "success": true,
  "message": "Policy import completed",
  "data": {
    "fileName": "policies.sample.csv",
    "fileType": "csv",
    "fileSizeBytes": 450,
    "startedAt": "2026-01-01T00:00:00.000Z",
    "completedAt": "2026-01-01T00:00:01.000Z",
    "durationMs": 1000,
    "totalRows": 2,
    "successfulRecords": 2,
    "failedRecords": 0,
    "invalidRecords": 0,
    "validationFailedRecords": 0,
    "duplicateRecords": 0,
    "databaseFailures": 0,
    "insertedPolicies": 2,
    "updatedPolicies": 0,
    "failures": [],
    "failuresTruncated": false
  }
}
```

## Policy Search

```http
GET /api/policies/search?username=jane@example.com
```

Returns the matching user, agent, account, and all policies with category and carrier details.

Errors:

- `400 VALIDATION_ERROR` when `username` is missing or not a valid email.
- `404 USER_NOT_FOUND` when no user exists for the email.

Example response:

```json
{
  "success": true,
  "message": "Policies retrieved successfully",
  "data": {
    "user": {
      "id": "...",
      "firstName": "Jane",
      "email": "jane@example.com",
      "agent": {
        "id": "...",
        "agentName": "Agent A"
      },
      "userAccount": {
        "id": "...",
        "accountName": "Account A"
      }
    },
    "policyCount": 1,
    "policies": [
      {
        "id": "...",
        "policyNumber": "POL-1001",
        "policyStartDate": "2027-01-01T00:00:00.000Z",
        "policyEndDate": "2028-01-01T00:00:00.000Z",
        "category": {
          "id": "...",
          "category_name": "Health"
        },
        "carrier": {
          "id": "...",
          "company_name": "Acme"
        }
      }
    ]
  }
}
```

## Policy Aggregation

```http
GET /api/policies/aggregate
```

Uses `$lookup`, `$unwind`, `$group`, `$project`, and `$sort` to aggregate policies by user.

Example response:

```json
{
  "success": true,
  "message": "Policies aggregated by user successfully",
  "data": {
    "userCount": 1,
    "users": [
      {
        "userId": "...",
        "firstName": "Jane",
        "email": "jane@example.com",
        "userType": "primary",
        "totalPolicies": 2,
        "categories": ["Health", "Auto"],
        "carriers": ["Acme", "Zenith"],
        "policies": [
          {
            "policyId": "...",
            "policyNumber": "POL-1001",
            "policyStartDate": "2027-01-01T00:00:00.000Z",
            "policyEndDate": "2028-01-01T00:00:00.000Z",
            "category": "Health",
            "carrier": "Acme"
          }
        ]
      }
    ]
  }
}
```

## Schedule a Message

```http
POST /api/messages/schedule
Content-Type: application/json
```

```json
{
  "message": "Policy renewal reminder",
  "day": "2030-01-15",
  "time": "09:30",
  "timezone": "Asia/Kolkata",
  "maxAttempts": 3
}
```

Rules:

- `message` is required, trimmed, and limited to 5000 characters.
- `day` must be a real date in `YYYY-MM-DD` format.
- `time` must use `HH:mm` format.
- `timezone` must be a valid IANA timezone and defaults to `Asia/Kolkata`.
- `maxAttempts` is optional and must be between `1` and `20`.
- The calculated UTC time must be in the future.
- Duplicate message/time/timezone combinations return `409 SCHEDULE_EXISTS`.

Example response:

```json
{
  "success": true,
  "message": "Message scheduled successfully",
  "data": {
    "id": "...",
    "message": "Policy renewal reminder",
    "day": "2030-01-15",
    "time": "09:30",
    "timezone": "Asia/Kolkata",
    "scheduledAt": "2030-01-15T04:00:00.000Z",
    "status": "pending",
    "attempts": 0,
    "maxAttempts": 3,
    "nextAttemptAt": null,
    "lastError": null,
    "completedAt": null,
    "failedAt": null
  }
}
```

## Scheduled Message Status

```http
GET /api/messages/scheduled/:id
```

Returns the current schedule status: `pending`, `processing`, `completed`, or `failed`.

## Scheduler Guarantees

- Schedules are stored persistently in MongoDB.
- Due schedules are claimed atomically with `findOneAndUpdate`.
- Scheduler ticks do not overlap.
- Stale processing locks are recovered.
- Transient failures use exponential backoff.
- Exhausted schedules are marked failed.
- Message insertion is exactly once using unique `scheduledMessageId` and `executionKey`.
- Schedules are processed in `scheduledAt` order.

## CPU Monitor

The CPU monitor runs separately from the API:

```bash
npm run cpu-monitor
```

It calculates usage from `os.cpus()` time deltas. When usage stays above the threshold for the configured number of samples, it writes a structured warning. When usage recovers, it writes an info log.

Relevant settings:

- `CPU_MONITOR_INTERVAL_MS`
- `CPU_MONITOR_THRESHOLD_PERCENT`
- `CPU_MONITOR_SUSTAINED_SAMPLES`

## Data Models

| Collection | Purpose |
|---|---|
| `agents` | Agent names and optional source keys |
| `users` | Policy users, email, demographics, agent/account references |
| `useraccounts` | User account names and optional source keys |
| `lobs` | Lines of business categories |
| `carriers` | Insurance carriers |
| `policies` | Policies with user, category, and carrier references |
| `scheduledmessages` | Persistent message schedules, locks, retries |
| `messages` | Exactly-once processed message records |

Key constraints:

- `Policy.policyNumber` is required and unique.
- `User.email` is normalized, lowercase, unique, and sparse.
- `ScheduledMessage.executionKey` is unique.
- `Message.scheduledMessageId` and `Message.executionKey` are unique.

## Postman

Import these files into Postman:

- `postman/Insurance Policy Management API.postman_collection.json`
- `postman/Insurance Policy Management API.postman_environment.json`

Select the environment and adjust:

- `baseUrl`, default `http://localhost:3000`
- `policyEmail`, used by policy search
- Import a file for the policy import request, for example `samples/policies.sample.csv`

The schedule request stores the returned schedule ID in the `scheduledMessageId` collection variable for the status request.

## Testing

```bash
npm test
```

The automated suite covers:

- Environment validation
- Response helpers
- Model fields and indexes
- CSV and XLSX worker parsing
- Import validation and failure reporting
- Policy search validation and mapping
- Aggregation pipeline and mapping
- CPU usage calculation and PM2 configuration
- Scheduler timezone conversion, validation, retry delay, due filter, and PM2 configuration

Current suite: **44 tests**.

## Example Import with cURL

```bash
curl -X POST http://localhost:3000/api/imports/policies \
  -F "file=@samples/policies.sample.csv"
```

## Example Policy Search with cURL

```bash
curl "http://localhost:3000/api/policies/search?username=jane@example.com"
```

## Example Message Schedule with cURL

```bash
curl -X POST http://localhost:3000/api/messages/schedule \
  -H "Content-Type: application/json" \
  -d "{\"message\":\"Policy renewal reminder\",\"day\":\"2030-01-15\",\"time\":\"09:30\",\"timezone\":\"Asia/Kolkata\"}"
```

## Assumptions

- Authentication and authorization are outside the scope of this assessment.
- The provided source data was not available, so the importer uses a canonical, alias-tolerant header contract.
- The default scheduling timezone is `Asia/Kolkata`.
- The import endpoint processes one file per request.
- The API uses a single MongoDB database.

## Error Codes

| Code | Meaning |
|---|---|
| `VALIDATION_ERROR` | Request validation failed |
| `ROUTE_NOT_FOUND` | Unknown route |
| `DATABASE_UNAVAILABLE` | Health check found MongoDB disconnected |
| `FILE_REQUIRED` | Import request did not include a file |
| `INVALID_FILE_TYPE` | Unsupported file extension |
| `INVALID_FILE_MIME_TYPE` | Unsupported MIME type |
| `FILE_TOO_LARGE` | Upload exceeded size limit |
| `IMPORT_TIMEOUT` | Import worker exceeded timeout |
| `IMPORT_WORKER_ERROR` | Import worker crashed |
| `USER_NOT_FOUND` | Policy search user was not found |
| `SCHEDULE_EXISTS` | Duplicate scheduled message |
| `SCHEDULE_NOT_FOUND` | Scheduled message ID was not found |
| `DUPLICATE_KEY` | Database unique constraint failed |
| `ERROR` | Unhandled server error without a specific code |
