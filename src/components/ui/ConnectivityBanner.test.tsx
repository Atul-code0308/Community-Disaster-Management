import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConnectivityBanner } from './ConnectivityBanner';

describe('ConnectivityBanner', () => {
  it('shows offline recovery guidance and dismisses the restored state', () => {
    vi.stubGlobal('navigator', { onLine: true });
    render(<ConnectivityBanner />);
    fireEvent(window, new Event('offline'));
    expect(screen.getByRole('alert')).toHaveTextContent('Database actions are paused');
    fireEvent(window, new Event('online'));
    expect(screen.getByRole('status')).toHaveTextContent('Connection restored');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
