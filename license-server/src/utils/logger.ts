// license-server/src/utils/logger.ts

type LogLevel = 'INFO' | 'WARN' | 'ERROR';

function formatLog(level: LogLevel, module: string, message: string): string {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${level}] [${module}] ${message}`;
}

export const logger = {
  info(module: string, message: string): void {
    console.log(formatLog('INFO', module, message));
  },
  warn(module: string, message: string): void {
    console.warn(formatLog('WARN', module, message));
  },
  error(module: string, message: string): void {
    console.error(formatLog('ERROR', module, message));
  },
};
