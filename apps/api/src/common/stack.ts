/**
 * The stack frame lines only (`    at …`), never the "Name: message" header or
 * any later line of a message that spans several lines. Error messages can
 * quote input values, so log lines carry the error's name and these frames,
 * never the message (non-negotiable 13, design D16).
 */
export function stackWithoutMessage(e: Error): string {
  return (e.stack ?? '')
    .split('\n')
    .filter((line) => /^\s+at /.test(line))
    .join('\n');
}
