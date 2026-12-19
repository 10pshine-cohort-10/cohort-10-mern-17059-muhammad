import { createBrowserRouter } from 'react-router-dom';
import { GuestRoute } from '../features/auth/routes/GuestRoute';
import { RequireAuth } from '../features/auth/routes/RequireAuth';
import { HomePage } from '../pages/HomePage';
import { LoginPage } from '../pages/LoginPage';
import { NoteEditorPage } from '../pages/NoteEditorPage';
import { NotesDashboardPage } from '../pages/NotesDashboardPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RegisterPage } from '../pages/RegisterPage';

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
        element: <NoteEditorPage />,
      },
      {
        path: '/notes/:noteId',
        element: <NoteEditorPage />,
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
