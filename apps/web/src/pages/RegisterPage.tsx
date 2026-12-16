import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthLayout } from '../features/auth/components/AuthLayout';
import { FormAlert } from '../features/auth/components/FormAlert';
import { FormField } from '../features/auth/components/FormField';
import { PasswordField } from '../features/auth/components/PasswordField';
import { SubmitButton } from '../features/auth/components/SubmitButton';
import { useAuth } from '../features/auth/context/AuthContext';
import { getAuthErrorMessage, getFieldErrors } from '../features/auth/utils/form-errors';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validateRegisterForm,
  validateRegisterPassword,
  type FieldErrors,
  type RegisterField,
} from '../features/auth/validation';

function readRedirectPath(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }

  const { from } = state as Record<string, unknown>;

  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    return from;
  }

  return undefined;
}

export function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectPath = readRedirectPath(location.state);
  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState<FieldErrors<RegisterField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: RegisterField, value: string): void {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      const next = { ...current };
      delete next[field];
      return next;
    });
    setFormError(null);
  }

  function validateOnBlur(field: RegisterField): void {
    let error: string | undefined;

    switch (field) {
      case 'name':
        error = validateName(values.name);
        break;
      case 'email':
        error = validateEmail(values.email);
        break;
      case 'password':
        error = validateRegisterPassword(values.password);
        break;
      case 'confirmPassword':
        error = validateConfirmPassword(values.password, values.confirmPassword);
        break;
    }

    setErrors((current) => {
      const next = { ...current };

      if (error === undefined) {
        delete next[field];
      } else {
        next[field] = error;
      }

      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const nextErrors = validateRegisterForm(values);
    setErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      const signedIn = await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });

      if (signedIn) {
        toast.success('Account created. Welcome to Notes App!');
        navigate(redirectPath ?? '/profile', { replace: true });
        return;
      }

      toast.success('Account created. Please sign in to continue.');
      navigate('/login', {
        replace: true,
        state: {
          email: values.email.trim(),
          notice: 'Your account is ready. Sign in with your new credentials.',
        },
      });
    } catch (error) {
      const fieldErrors = getFieldErrors(error, [
        'name',
        'email',
        'password',
      ] as const);

      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      }

      setFormError(getAuthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start keeping your notes organized, private, and easy to find."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            state={redirectPath !== undefined ? { from: redirectPath } : undefined}
            className="font-semibold text-sky-700 underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError !== null && <FormAlert>{formError}</FormAlert>}

        <FormField
          label="Name"
          name="name"
          type="text"
          autoComplete="name"
          placeholder="Ada Lovelace"
          value={values.name}
          onChange={(event) => {
            updateField('name', event.target.value);
          }}
          onBlur={() => {
            validateOnBlur('name');
          }}
          error={errors.name}
        />

        <FormField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={values.email}
          onChange={(event) => {
            updateField('email', event.target.value);
          }}
          onBlur={() => {
            validateOnBlur('email');
          }}
          error={errors.email}
        />

        <PasswordField
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="Create a strong password"
          hint="Use at least 12 characters."
          value={values.password}
          onChange={(event) => {
            updateField('password', event.target.value);
          }}
          onBlur={() => {
            validateOnBlur('password');
          }}
          error={errors.password}
        />

        <PasswordField
          label="Confirm password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={values.confirmPassword}
          onChange={(event) => {
            updateField('confirmPassword', event.target.value);
          }}
          onBlur={() => {
            validateOnBlur('confirmPassword');
          }}
          error={errors.confirmPassword}
        />

        <SubmitButton loading={submitting} loadingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
