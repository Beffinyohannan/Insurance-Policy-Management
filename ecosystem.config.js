module.exports = {
  apps: [
    {
      name: 'insurance-policy-api',
      script: './src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      kill_timeout: 10000,
      time: true,
      merge_logs: true,
      env: {
        SERVICE_NAME: 'insurance-policy-api'
      }
    },
    {
      name: 'insurance-policy-cpu-monitor',
      script: './src/monitors/cpu.monitor.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      restart_delay: 5000,
      max_memory_restart: '128M',
      kill_timeout: 5000,
      time: true,
      merge_logs: true,
      env: {
        SERVICE_NAME: 'insurance-policy-cpu-monitor'
      }
    },
    {
      name: 'insurance-policy-message-scheduler',
      script: './src/scheduler/message.scheduler.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      restart_delay: 5000,
      max_memory_restart: '192M',
      kill_timeout: 10000,
      time: true,
      merge_logs: true,
      env: {
        SERVICE_NAME: 'insurance-policy-message-scheduler'
      }
    }
  ]
};
