import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Home from './Home';
import api from '../api/axios';
import { BrowserRouter } from 'react-router-dom';

// Mock dependencies
vi.mock('../api/axios', () => ({
  default: {
    post: vi.fn(),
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

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({ useAuth: () => mockUseAuth() }));

const renderHome = () =>
  render(
    <BrowserRouter>
      <Home />
    </BrowserRouter>
  );

describe('Home Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates an alias and opens it', async () => {
    mockUseAuth.mockReturnValue({ user: { id: '1' } });
    (api.post as any).mockResolvedValue({ data: { id: '123' } });
    renderHome();

    fireEvent.click(screen.getByText(/Create Temporary Email/i));

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/inbox/123'));
    expect(api.post).toHaveBeenCalledWith('/aliases');
  });

  it('asks for a login first and creates nothing', () => {
    mockUseAuth.mockReturnValue({ user: null });
    renderHome();

    fireEvent.click(screen.getByText(/Create Temporary Email/i));

    expect(mockNavigate).toHaveBeenCalledWith('/login', {
      state: { from: { pathname: '/', state: { createAlias: true } } },
    });
    expect(api.post).not.toHaveBeenCalled();
  });
});
