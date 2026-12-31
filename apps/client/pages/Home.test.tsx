import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Home from './Home';
import Start from './Start';

const state = { user: null as { id: string } | null, registrationOpen: true };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: state.user, isLoading: false }) }));
vi.mock('../context/ConfigContext', () => ({
  useConfig: () => ({ registrationOpen: state.registrationOpen, aliasGraceHours: 24 }),
}));

const open = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<Start />} />
        <Route path="/about" element={<Home />} />
        <Route path="*" element={<OtherPage />} />
      </Routes>
    </MemoryRouter>,
  );
function OtherPage() {
  return <p>{window.location.pathname} elsewhere</p>;
}
const getStarted = () => fireEvent.click(screen.getByRole('button', { name: /Get started/ }));

describe('Home Page', () => {
  beforeEach(() => {
    state.user = null;
    state.registrationOpen = true;
  });

  it('leads to the registration', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/register" element={<p>Registration</p>} />
        </Routes>
      </MemoryRouter>,
    );
    getStarted();
    expect(screen.getByText('Registration')).toBeInTheDocument();
  });

  it('explains the invite and leads to the login while registration is closed', () => {
    state.registrationOpen = false;
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<p>Login</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText(/you need an invite link/)).toBeInTheDocument();
    getStarted();
    expect(screen.getByText('Login')).toBeInTheDocument();
  });

  it('sends who is logged in to the dashboard, except from "about"', () => {
    state.user = { id: '1' };
    open('/');
    expect(screen.queryByRole('button', { name: /Get started/ })).not.toBeInTheDocument();
    expect(screen.getByText(/elsewhere/)).toBeInTheDocument();
    open('/about');
    expect(screen.getByRole('button', { name: /Get started/ })).toBeInTheDocument();
  });
});
