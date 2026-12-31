import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Dashboard from './Dashboard';
import api from '../api/axios';
import { BrowserRouter } from 'react-router-dom';

// Mock dependencies
vi.mock('../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  }
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: '1', emailVerified: true } }) }));

// Mock Timer to avoid complex interval logic in these tests
vi.mock('../components/Timer', () => ({
  default: () => <div data-testid="mock-timer">00:00</div>
}));

describe('Dashboard Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockAliases = [
    {
      id: '1',
      address: 'test1@example.com',
      expiresAt: new Date(Date.now() + 10000).toISOString(),
      createdAt: new Date().toISOString()
    },
    {
      id: '2',
      address: 'test2@example.com',
      expiresAt: new Date(Date.now() + 20000).toISOString(),
      createdAt: new Date().toISOString()
    }
  ];

  it('fetches and displays aliases on mount', async () => {
    (api.get as any).mockResolvedValue({ data: mockAliases });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    expect(screen.getByRole('status', { name: 'Loading aliases' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('test1@example.com')).toBeInTheDocument();
      expect(screen.getByText('test2@example.com')).toBeInTheDocument();
    });
  });

  it('shows an error with a way to try again', async () => {
    (api.get as any).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ data: mockAliases });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('test1@example.com')).toBeInTheDocument();
  });

  it('opens modal and creates new alias', async () => {
    (api.get as any).mockResolvedValue({ data: [] });
    (api.post as any).mockResolvedValue({ data: mockAliases[0] });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    // Wait for initial load
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());

    const newAliasBtn = screen.getByText('New Alias');
    fireEvent.click(newAliasBtn);

    expect(screen.getByText('Create New Alias')).toBeInTheDocument();

    const generateBtn = screen.getByText('Generate Random Alias');
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/aliases', { slug: undefined, duration: '1hour' });
    });
  });

  it('handles delete alias flow', async () => {
    (api.get as any).mockResolvedValue({ data: [mockAliases[0]] });
    (api.delete as any).mockResolvedValue({});

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    await waitFor(() => screen.getByText('test1@example.com'));

    // Find delete button (Trash icon)
    const deleteBtn = screen.getByTitle('Delete');
    fireEvent.click(deleteBtn);

    // Modal should appear
    expect(screen.getByText('Delete Forever')).toBeInTheDocument();

    // Confirm delete
    fireEvent.click(screen.getByText('Delete Forever'));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/aliases/1');
      // Optimistic update check: element should be gone
      expect(screen.queryByText('test1@example.com')).not.toBeInTheDocument();
    });
  });
  
  it('lists expired aliases apart, with a way to restore them', async () => {
    const expired = { id: '3', address: 'old@example.com', expiresAt: new Date(Date.now() - 1000).toISOString() };
    (api.get as any).mockResolvedValue({ data: [mockAliases[0], expired] });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Expired' })).toBeInTheDocument();
    expect(screen.getByTitle('Restore')).toBeInTheDocument();
  });

  it('keeps the unread count when an answer leaves it out', async () => {
    (api.get as any).mockResolvedValue({ data: [{ ...mockAliases[0], unreadCount: 7 }] });
    (api.patch as any).mockResolvedValue({ data: { isPaused: true } });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    fireEvent.click(await screen.findByTitle('Pause'));
    expect(await screen.findByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith('/aliases/1/pause', { paused: true });
  });

  it('sorts as chosen and remembers it', async () => {
    (api.get as any).mockResolvedValue({ data: [mockAliases[1], { ...mockAliases[0], unreadCount: 1 }] });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    await screen.findByText('test1@example.com');
    const order = () => screen.getAllByText(/test\d@example\.com/).map((element) => element.textContent);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'unread' } });
    expect(order()).toEqual(['test1@example.com', 'test2@example.com']);
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'expiring' } });
    expect(order()).toEqual(['test1@example.com', 'test2@example.com']);
    expect(localStorage.getItem('alias_sort')).toBe('expiring');
    localStorage.clear();
  });

  it('says what deleting removes', async () => {
    (api.get as any).mockResolvedValue({ data: [{ ...mockAliases[0], emailCount: 3 }] });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    fireEvent.click(await screen.findByTitle('Delete'));
    expect(screen.getByText('3 emails will be deleted. The address cannot be used again.')).toBeInTheDocument();
  });

  it('filters by address and note', async () => {
    (api.get as any).mockResolvedValue({ data: [{ ...mockAliases[0], note: 'Online shop' }, mockAliases[1]] });

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    const filter = await screen.findByLabelText('Filter by address or note');
    fireEvent.change(filter, { target: { value: 'SHOP' } });
    expect(screen.getByText('test1@example.com')).toBeInTheDocument();
    expect(screen.queryByText('test2@example.com')).not.toBeInTheDocument();
    fireEvent.change(filter, { target: { value: 'test2' } });
    expect(screen.queryByText('test1@example.com')).not.toBeInTheDocument();
    fireEvent.change(filter, { target: { value: 'nothing' } });
    expect(screen.getByText('No address matches.')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
    fireEvent.change(filter, { target: { value: '' } });
  });

  it('calls extend alias api', async () => {
    (api.get as any).mockResolvedValue({ data: [mockAliases[0]] });
    (api.patch as any).mockResolvedValue({});

    render(
      <BrowserRouter>
        <Dashboard />
      </BrowserRouter>
    );

    await waitFor(() => screen.getByText('test1@example.com'));

    fireEvent.click(screen.getByTitle('Extend time'));
    fireEvent.click(screen.getByRole('button', { name: '+1 hour' }));

    await waitFor(() => {
       expect(api.patch).toHaveBeenCalledWith('/aliases/1/extend', { duration: '1hour' });
    });
  });
});
