import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import Button from '../../components/Button';
import { Card, CardContent } from '../../components/Card';
import CopyButton from '../../components/CopyButton';
import Input from '../../components/Input';
import LoadError from '../../components/LoadError';
import { useConfig } from '../../context/ConfigContext';
import { Invite } from '../../types';
import { errorMessage } from '../../utils/errors';
import { inviteUrl } from '../../utils/invite';
import Spinner from '../../components/Spinner';

const status = (invite: Invite) => {
  if (invite.usedAt) return <span className="text-slate-500">Used</span>;
  if (new Date(invite.expiresAt) < new Date()) return <span className="text-red-700">Expired</span>;
  return <span className="text-green-700">Active</span>;
};

const Invites: React.FC = () => {
  const { mailEnabled } = useConfig();
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const load = async () => {
    try {
      setInvites((await api.get<Invite[]>('/invites')).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the invites.'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const { data } = await api.post<Invite>('/invites', { email: email || undefined, expiresInDays: 7 });
      setLink(inviteUrl(data.token));
      setEmail('');
      if (data.emailSent === false) {
        toast.error(
          mailEnabled
            ? 'The invite email could not be sent. Copy the link and send it yourself.'
            : 'This server sends no email. Copy the link and send it yourself.',
        );
      } else if (data.emailSent) {
        toast.success('Invite sent by email.');
      }
      load();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to create the invite.'));
    } finally {
      setIsCreating(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await api.delete(`/invites/${id}`);
      load();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to revoke the invite.'));
    }
  };

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-slate-600 text-sm">
          An invite lets one person register, also while registration is closed.
        </p>
        <form onSubmit={create} className="flex flex-col sm:flex-row sm:items-end gap-2">
          <Input
            id="invite-email"
            type="email"
            label="Restrict to an address (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" isLoading={isCreating} className="shrink-0">
            <Plus className="h-4 w-4 mr-1" aria-hidden />
            Create Invite
          </Button>
        </form>

        {link && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm text-green-800 font-medium mb-2">Invite link created:</p>
            <div className="flex items-center space-x-2">
              <code className="flex-1 min-w-0 break-all text-xs bg-white px-2 py-1 rounded border">
                {link}
              </code>
              <CopyButton text={link} title="Copy link" />
            </div>
          </div>
        )}

        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : !invites ? (
          <Spinner label="Loading invites" />
        ) : invites.length === 0 ? (
          <p className="text-sm text-slate-500">No invites yet.</p>
        ) : (
          <div className="border rounded-lg overflow-x-auto">
            <table className="stacked w-full text-sm">
              <thead className="bg-slate-50 border-b text-left text-slate-600">
                <tr>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Expires</th>
                  <th className="px-4 py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invites.map((invite) => (
                  <tr key={invite.id}>
                    <td className="px-4 py-2 break-all">{invite.email || 'Any'}</td>
                    <td data-label="Status" className="px-4 py-2">{status(invite)}</td>
                    <td data-label="Expires" className="px-4 py-2 text-slate-600">
                      {new Date(invite.expiresAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2 text-right space-x-1">
                      {!invite.usedAt && new Date(invite.expiresAt) > new Date() && (
                        <>
                          <CopyButton text={inviteUrl(invite.token)} title="Copy link" />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revoke(invite.id)}
                            title="Revoke"
                            aria-label={`Revoke invite for ${invite.email || 'anyone'}`}
                            className="text-red-700"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Invites;
