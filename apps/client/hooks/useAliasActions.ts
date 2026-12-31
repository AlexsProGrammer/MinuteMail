import { Dispatch, SetStateAction } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Alias, ExtendDuration } from '../types';
import { errorMessage } from '../utils/errors';

/**
 * What can be done with an address in a list. The table and the cards of the
 * dashboard both use it, so that they cannot behave differently.
 */
export function useAliasActions(setAliases: Dispatch<SetStateAction<Alias[]>>) {
  const change = async (id: string, path: string, body: object, failure: string) => {
    try {
      const { data } = await api.patch<Alias>(`/aliases/${id}${path}`, body);
      // Answers may leave out fields, so they never replace what is known.
      setAliases((current) => current.map((alias) => (alias.id === id ? { ...alias, ...data } : alias)));
    } catch (error) {
      console.error(failure, error);
      toast.error(errorMessage(error, failure));
    }
  };

  return {
    extend: (id: string, duration: ExtendDuration) =>
      change(id, '/extend', { duration }, 'Failed to extend duration.'),
    setPaused: (id: string, paused: boolean) => change(id, '/pause', { paused }, 'Failed to toggle pause.'),
    saveNote: (id: string, note: string) => change(id, '', { note }, 'Could not save the note.'),
    /** Whether it is gone. */
    remove: async (id: string) => {
      try {
        await api.delete(`/aliases/${id}`);
        setAliases((current) => current.filter((alias) => alias.id !== id));
        return true;
      } catch (error) {
        console.error('Failed to delete alias', error);
        toast.error(errorMessage(error, 'Failed to delete alias.'));
        return false;
      }
    },
  };
}
