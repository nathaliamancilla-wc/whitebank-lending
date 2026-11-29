/**
 * The stack trace lines only (the first line of `stack` is "Name: message").
 * Error messages can quote input values, so log lines carry the error's name
 * and these lines, never the message (non-negotiable 13).
 */
export function stackWithoutMessage(e: Error): string {
  return (e.stack ?? '').split('\n').slice(1).join('\n');
}
