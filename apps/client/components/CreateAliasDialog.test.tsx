import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateAliasDialog from './CreateAliasDialog';
import api from '../api/axios';

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { emailVerified: true } }) }));

const writeText = vi.fn();
const onDone = vi.fn();
const alias = { id: '1', address: 'a@example.com', expiresAt: new Date().toISOString() };

const open = () =>
  render(
    <MemoryRouter>
      <CreateAliasDialog onClose={vi.fn()} onCreated={vi.fn()} onDone={onDone} />
    </MemoryRouter>,
  );
const type = (value: string) => fireEvent.change(screen.getByLabelText(/^Name/), { target: { value } });
const wait = () => act(() => vi.advanceTimersByTimeAsync(500));
const submit = () => screen.getByRole('button', { name: /Alias$/ });

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  localStorage.clear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  writeText.mockResolvedValue(undefined);
  vi.mocked(api.post).mockResolvedValue({ data: alias });
});
afterEach(() => vi.useRealTimers());

describe('CreateAliasDialog name', () => {
  it('starts in the name field and checks from the first key press', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { available: true } });
    open();
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();

    type('abc');
    expect(screen.getByText('Checking availability...')).toBeInTheDocument();
    expect(submit()).toBeDisabled();
    await wait();
    expect(screen.getByText('✓ Available')).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  it('never calls a taken name available, also with answers in the wrong order', async () => {
    const answers = new Map<string, (available: boolean) => void>();
    vi.mocked(api.get).mockImplementation(
      (url) =>
        new Promise((resolve) => {
          answers.set(url.split('/').pop()!, (available) => resolve({ data: { available, reason: 'taken' } }));
        }),
    );
    open();

    type('free');
    await wait();
    type('taken');
    // The answer for the earlier text arrives while the later one is being typed and checked.
    await act(async () => answers.get('free')!(true));
    expect(screen.queryByText('✓ Available')).not.toBeInTheDocument();
    await wait();
    await act(async () => answers.get('taken')!(false));
    await act(async () => answers.get('free')!(true));
    expect(screen.queryByText('✓ Available')).not.toBeInTheDocument();
    expect(screen.getByText('This name is already taken')).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it('shows a wrong format at once, without asking', async () => {
    open();
    type('a..b');
    expect(screen.getByText('No dot at the start or end, and no two in a row')).toBeInTheDocument();
    await wait();
    expect(api.get).not.toHaveBeenCalled();
  });

  it('lets a name be tried when the check fails', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    open();
    type('abc');
    await wait();
    expect(screen.getByText('Could not check. You can still try to create it.')).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });
});

describe('CreateAliasDialog creating', () => {
  it('creates with Enter, copies the address and remembers the lifetime', async () => {
    open();
    expect(screen.getByLabelText('1 hour')).toBeChecked();
    fireEvent.click(screen.getByLabelText('1 day'));
    // What Enter does in the field.
    await act(async () => void fireEvent.submit(screen.getByLabelText(/^Name/).closest('form')!));

    expect(api.post).toHaveBeenCalledWith('/aliases', { slug: undefined, duration: '1day' });
    expect(writeText).toHaveBeenCalledWith('a@example.com');
    expect(onDone).toHaveBeenCalledWith(alias);
    expect(localStorage.getItem('alias_duration')).toBe('1day');
  });

  it('shows a large copy button if the browser refuses to copy', async () => {
    writeText.mockRejectedValueOnce(new Error('no'));
    open();
    await act(async () => void fireEvent.click(submit()));

    expect(onDone).not.toHaveBeenCalled();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copy address' })));
    expect(onDone).toHaveBeenCalledWith(alias);
  });
});
