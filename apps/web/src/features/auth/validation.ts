export const NAME_MAX_LENGTH = 100;
export const EMAIL_MAX_LENGTH = 254;
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export type LoginField = 'email' | 'password';
export type RegisterField = 'confirmPassword' | 'email' | 'name' | 'password';

export type FieldErrors<TField extends string> = Partial<Record<TField, string>>;

export interface LoginFormValues {
  email: string;
  password: string;
}

export interface RegisterFormValues {
  confirmPassword: string;
  email: string;
  name: string;
  password: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(name: string): string | undefined {
  const trimmed = name.trim();

  if (trimmed.length === 0) {
    return 'Name is required.';
  }

  if (trimmed.length > NAME_MAX_LENGTH) {
    return `Name must be at most ${NAME_MAX_LENGTH} characters.`;
  }

  return undefined;
}

export function validateEmail(email: string): string | undefined {
  const trimmed = email.trim();

  if (trimmed.length === 0) {
    return 'Email is required.';
  }

  if (trimmed.length > EMAIL_MAX_LENGTH) {
    return `Email must be at most ${EMAIL_MAX_LENGTH} characters.`;
  }

  if (!EMAIL_PATTERN.test(trimmed)) {
    return 'Enter a valid email address.';
  }

  return undefined;
}

export function validateRegisterPassword(password: string): string | undefined {
  if (password.length === 0) {
    return 'Password is required.';
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  }

  return undefined;
}

export function validateLoginPassword(password: string): string | undefined {
  if (password.length === 0) {
    return 'Password is required.';
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  }

  return undefined;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | undefined {
  if (confirmPassword.length === 0) {
    return 'Confirm your password.';
  }

  if (password !== confirmPassword) {
    return 'Passwords do not match.';
  }

  return undefined;
}

export function validateLoginForm(values: LoginFormValues): FieldErrors<LoginField> {
  const errors: FieldErrors<LoginField> = {};
  const emailError = validateEmail(values.email);
  const passwordError = validateLoginPassword(values.password);

  if (emailError !== undefined) {
    errors.email = emailError;
  }

  if (passwordError !== undefined) {
    errors.password = passwordError;
  }

  return errors;
}

export function validateRegisterForm(values: RegisterFormValues): FieldErrors<RegisterField> {
  const errors: FieldErrors<RegisterField> = {};
  const nameError = validateName(values.name);
  const emailError = validateEmail(values.email);
  const passwordError = validateRegisterPassword(values.password);
  const confirmPasswordError = validateConfirmPassword(
    values.password,
    values.confirmPassword,
  );

  if (nameError !== undefined) {
    errors.name = nameError;
  }

  if (emailError !== undefined) {
    errors.email = emailError;
  }

  if (passwordError !== undefined) {
    errors.password = passwordError;
  }

  if (confirmPasswordError !== undefined) {
    errors.confirmPassword = confirmPasswordError;
  }

  return errors;
}
