import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../../lib/api';
import { getHealth } from '../api/health-api';
import { BackendStatusCard } from './BackendStatusCard';

jest.mock('../api/health-api', () => ({
  getHealth: jest.fn(),
}));

const getHealthMock = jest.mocked(getHealth);

describe('BackendStatusCard', () => {
  it('shows the backend health details when the request succeeds', async () => {
    getHealthMock.mockResolvedValue({
      status: 'ok',
      timestamp: '2026-01-01T00:00:00.000Z',
      uptimeSeconds: 65,
    });

    render(<BackendStatusCard />);

    expect(screen.getByRole('status')).toHaveTextContent('Checking the backend connection');
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText(/Server uptime: 1m 5s/)).toBeInTheDocument();
  });

  it('shows a safe error and retries the health check', async () => {
    getHealthMock
      .mockRejectedValueOnce(
        new ApiError(
          0,
          'NETWORK_ERROR',
          'Unable to reach the server. Check your connection and try again.',
        ),
      )
      .mockResolvedValueOnce({
        status: 'ok',
        timestamp: '2026-01-01T00:00:00.000Z',
        uptimeSeconds: 5,
      });

    render(<BackendStatusCard />);

    const alert = await screen.findByRole('alert');

    expect(alert).toHaveTextContent('Not connected');
    expect(alert).toHaveTextContent('Unable to reach the server');

    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(getHealthMock).toHaveBeenCalledTimes(2);
  });
});
