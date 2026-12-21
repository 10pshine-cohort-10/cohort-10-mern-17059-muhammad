import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { FullPageLoader } from '../features/auth/components/FullPageLoader';
import { GuestRoute } from '../features/auth/routes/GuestRoute';
import { RequireAuth } from '../features/auth/routes/RequireAuth';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { NotesDashboardPage } from '../pages/NotesDashboardPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RegisterPage } from '../pages/RegisterPage';

// Tiptap and ProseMirror are only needed in the editor, so load that route on demand.
const NoteEditorPage = lazy(() =>
  import('../pages/NoteEditorPage').then((module) => ({
    default: module.NoteEditorPage,
  })),
);

function renderNoteEditorPage(): ReactNode {
  return (
    <Suspense fallback={<FullPageLoader message="Loading editor…" />}>
      <NoteEditorPage />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <HomePage />,
  },
  {
    element: <GuestRoute />,
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        path: '/register',
        element: <RegisterPage />,
      },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/notes',
        element: <NotesDashboardPage />,
      },
      {
        path: '/notes/new',
        element: renderNoteEditorPage(),
      },
      {
        path: '/notes/:noteId',
        element: renderNoteEditorPage(),
      },
      {
        path: '/profile',
        element: <ProfilePage />,
      },
    ],
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
]);
