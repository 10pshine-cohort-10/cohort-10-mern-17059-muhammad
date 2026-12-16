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
  validateEmail,
  validateLoginForm,
  validateLoginPassword,
  type FieldErrors,
  type LoginField,
} from '../features/auth/validation';

interface LoginLocationState {
  email?: string;
  from?: string;
  notice?: string;
}

function readLoginLocationState(state: unknown): LoginLocationState {
  if (typeof state !== 'object' || state === null) {
    return {};
  }

  const record = state as Record<string, unknown>;
  const result: LoginLocationState = {};

  if (typeof record.email === 'string') {
    result.email = record.email;
  }

  if (
    typeof record.from === 'string' &&
    record.from.startsWith('/') &&
    !record.from.startsWith('//')
  ) {
    result.from = record.from;
  }

  if (typeof record.notice === 'string') {
    result.notice = record.notice;
  }

  return result;
}

export function LoginPage() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const locationState = readLoginLocationState(location.state);
  const [values, setValues] = useState({
    email: locationState.email ?? '',
    password: '',
  });
  const [errors, setErrors] = useState<FieldErrors<LoginField>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: LoginField, value: string): void {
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

  function validateOnBlur(field: LoginField): void {
    const error =
      field === 'email' ? validateEmail(values.email) : validateLoginPassword(values.password);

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

    const nextErrors = validateLoginForm(values);
    setErrors(nextErrors);
    setFormError(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSubmitting(true);

    try {
      await login({ email: values.email.trim(), password: values.password });
      toast.success('Welcome back!');
      navigate(locationState.from ?? '/profile', { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error, ['email', 'password'] as const);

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
      title="Welcome back"
      subtitle="Sign in to access your private notes."
      footer={
        <>
          New to Notes App?{' '}
          <Link
            to="/register"
            state={locationState.from !== undefined ? { from: locationState.from } : undefined}
            className="font-semibold text-sky-700 underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {locationState.notice !== undefined && (
          <FormAlert tone="info">{locationState.notice}</FormAlert>
        )}

        {formError !== null && <FormAlert>{formError}</FormAlert>}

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
          autoComplete="current-password"
          placeholder="Enter your password"
          value={values.password}
          onChange={(event) => {
            updateField('password', event.target.value);
          }}
          onBlur={() => {
            validateOnBlur('password');
          }}
          error={errors.password}
        />

        <SubmitButton loading={submitting} loadingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
