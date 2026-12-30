import { validateLoginForm, validateRegisterForm } from './validation';

describe('auth form validation', () => {
  it('reports missing login fields', () => {
    expect(validateLoginForm({ email: '', password: '' })).toEqual({
      email: 'Email is required.',
      password: 'Password is required.',
    });
  });

  it('rejects invalid login emails but does not enforce registration password length', () => {
    expect(
      validateLoginForm({ email: 'not-an-email', password: 'short' }),
    ).toEqual({
      email: 'Enter a valid email address.',
    });
  });

  it('validates registration fields and password confirmation', () => {
    expect(
      validateRegisterForm({
        name: '   ',
        email: 'ada@example.com',
        password: 'too-short',
        confirmPassword: 'different',
      }),
    ).toEqual({
      name: 'Name is required.',
      password: 'Password must be at least 12 characters.',
      confirmPassword: 'Passwords do not match.',
    });
  });

  it('accepts a valid registration form', () => {
    expect(
      validateRegisterForm({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'a-sufficiently-long-password',
        confirmPassword: 'a-sufficiently-long-password',
      }),
    ).toEqual({});
  });
});
