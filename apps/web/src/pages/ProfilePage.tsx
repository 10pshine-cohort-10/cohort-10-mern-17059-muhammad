import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '../components/AppHeader';
import { FormAlert } from '../features/auth/components/FormAlert';
import { FormField } from '../features/auth/components/FormField';
import { SubmitButton } from '../features/auth/components/SubmitButton';
import { useAuth } from '../features/auth/context/AuthContext';
import type { PublicUser } from '../features/auth/types';
import { getAuthErrorMessage, getFieldErrors } from '../features/auth/utils/form-errors';
import { validateName, type FieldErrors } from '../features/auth/validation';

type ProfileLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; user: PublicUser };

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date);
}

export function ProfilePage() {
  const { refreshProfile, updateProfile } = useAuth();
  const [loadState, setLoadState] = useState<ProfileLoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<'name'>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ status: 'loading' });
    setFormError(null);

    void refreshProfile(controller.signal)
      .then((user) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadState({ status: 'ready', user });
        setName(user.name);
        setFieldErrors({});
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadState({
          status: 'error',
          message: getAuthErrorMessage(error),
        });
      });

    return () => {
      controller.abort();
    };
  }, [attempt, refreshProfile]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const nameError = validateName(name);
    setFormError(null);

    if (nameError !== undefined) {
      setFieldErrors({ name: nameError });
      return;
    }

    setFieldErrors({});
    setSaving(true);

    try {
      const updated = await updateProfile({ name: name.trim() });
      setLoadState({ status: 'ready', user: updated });
      setName(updated.name);
      toast.success('Profile updated.');
    } catch (error) {
      const errors = getFieldErrors(error, ['name'] as const);

      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
      } else {
        setFormError(getAuthErrorMessage(error));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />

      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">
            Account
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {loadState.status === 'ready'
              ? `Welcome, ${loadState.user.name}`
              : 'Your profile'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Review your account details and keep your display name up to date.
          </p>
        </div>

        {loadState.status === 'loading' && (
          <section
            role="status"
            aria-label="Loading profile"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <p className="text-sm font-medium text-slate-700">Loading profile…</p>
            <div className="mt-5 space-y-4" aria-hidden="true">
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
            </div>
          </section>
        )}

        {loadState.status === 'error' && (
          <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
            <div role="alert" className="text-sm leading-6 text-rose-800">
              <h2 className="text-lg font-semibold text-slate-900">
                Unable to load your profile
              </h2>
              <p className="mt-2">{loadState.message}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAttempt((current) => current + 1);
              }}
              className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              Try again
            </button>
          </section>
        )}

        {loadState.status === 'ready' && (
          <>
            <section
              aria-labelledby="profile-details-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2
                id="profile-details-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Profile details
              </h2>

              <dl className="mt-5 divide-y divide-slate-100">
                <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-sm font-medium text-slate-500">Name</dt>
                  <dd className="break-words text-sm text-slate-900 sm:col-span-2">
                    {loadState.user.name}
                  </dd>
                </div>
                <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-sm font-medium text-slate-500">Email</dt>
                  <dd className="break-all text-sm text-slate-900 sm:col-span-2">
                    {loadState.user.email}
                  </dd>
                </div>
                <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
                  <dt className="text-sm font-medium text-slate-500">Member since</dt>
                  <dd className="text-sm text-slate-900 sm:col-span-2">
                    {formatDate(loadState.user.createdAt)}
                  </dd>
                </div>
              </dl>
            </section>

            <section
              aria-labelledby="profile-edit-heading"
              className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h2
                id="profile-edit-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Edit profile
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Update the display name shown across the app. Your email address cannot
                be changed here.
              </p>

              <form onSubmit={handleSubmit} noValidate className="mt-5 max-w-xl space-y-5">
                {formError !== null && <FormAlert>{formError}</FormAlert>}

                <FormField
                  label="Name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Ada Lovelace"
                  hint="Up to 100 characters."
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setFormError(null);
                    setFieldErrors((current) => {
                      if (current.name === undefined) {
                        return current;
                      }

                      const next = { ...current };
                      delete next.name;
                      return next;
                    });
                  }}
                  error={fieldErrors.name}
                />

                <SubmitButton loading={saving} loadingLabel="Saving changes…">
                  Save changes
                </SubmitButton>
              </form>
            </section>

            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">Notes workspace</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Your notes are private to your account. Open the dashboard to create,
                edit, or remove notes.
              </p>
              <Link
                to="/notes"
                className="mt-4 inline-flex w-fit items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Open notes
              </Link>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
