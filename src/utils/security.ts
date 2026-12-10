
/**
 * Security utilities for sanitizing user input before passing to system commands.
 */

/**
 * Sanitizes a string for use inside a PowerShell double-quoted string.
 * It escapes double quotes, backticks, and dollar signs which are special in PS double-quoted strings.
 */
export const sanitizeForPowerShell = (input: string): string => {
  if (!input) return '';
  // In PowerShell double-quoted strings:
  // ` -> ``
  // " -> `"
  // $ -> `$
  return input
    .replace(/`/g, '``')
    .replace(/"/g, '`"')
    .replace(/\$/g, '`$');
};

/**
 * Validates if a string contains only characters allowed for Windows usernames.
 * Windows usernames cannot contain: / \ [ ] : ; | = , + * ? < > @
 */
export const isValidWindowsUsername = (username: string): boolean => {
  const invalidChars = /[/\\\[\]:;|=,+*?< >@]/;
  return !invalidChars.test(username) && username.length > 0 && username.length <= 20;
};

/**
 * Sanitizes a filename to prevent path traversal and invalid characters.
 */
export const sanitizeFilename = (filename: string): string => {
  return filename.replace(/[^a-z0-9ㄱ-ㅎㅏ-ㅣ가-힣._-]/gi, '_');
};
