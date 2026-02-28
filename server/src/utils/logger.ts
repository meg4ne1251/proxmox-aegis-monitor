// server/src/utils/logger.ts
type LogLevel = 'INFO' | 'WARN' | 'ERROR';

function formatTimestamp(): string {
  return new Date().toISOString();
}

function log(level: LogLevel, module: string, message: string): void {
  const timestamp = formatTimestamp();
  const output = `[${timestamp}] [${level}] [${module}] ${message}`;
  if (level === 'ERROR') {
    console.error(output);
  } else if (level === 'WARN') {
    console.warn(output);
  } else {
    console.log(output);
  }
}

export const logger = {
  info: (module: string, message: string) => log('INFO', module, message),
  warn: (module: string, message: string) => log('WARN', module, message),
  error: (module: string, message: string) => log('ERROR', module, message),
};
