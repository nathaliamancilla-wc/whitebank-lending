/**
 * The body of an action that takes no input (e.g. approve, retry). Declares
 * no fields, so the global ValidationPipe (whitelist + forbidNonWhitelisted)
 * refuses any field sent with 400 (add-booking design D1).
 */
export class EmptyBodyDto {}
