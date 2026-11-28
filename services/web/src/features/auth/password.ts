/** Password rule shared by reset, invite accept and change password: 12+ chars, not one character class. */
export function passwordProblem(pw: string, confirm: string): string | null {
  if (pw.length < 12) return "Use at least 12 characters";
  if (/^\d+$/.test(pw) || /^[a-z]+$/i.test(pw)) return "Mix letters with numbers or symbols";
  if (pw !== confirm) return "Passwords don't match";
  return null;
}
