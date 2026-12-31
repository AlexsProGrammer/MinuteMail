import React, { useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/errors';
import { saveFile } from '../utils/saveFile';
import Button from './Button';
import { Card, CardContent, CardHeader, CardTitle } from './Card';
import Input from './Input';
import Modal from './Modal';

/** The settings to take one's data along, and to delete the account. */
const AccountData: React.FC = () => {
  const { deleteAccount } = useAuth();
  const navigate = useNavigate();
  const [isExporting, setIsExporting] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const exportData = async () => {
    setIsExporting(true);
    try {
      const { data } = await api.get<Blob>('/account/export', { responseType: 'blob' });
      saveFile(data, 'minutemail-export.zip');
    } catch (failure) {
      const limited = (failure as { response?: { status?: number } }).response?.status === 429;
      toast.error(limited ? 'You can export your data once per hour.' : 'Could not export your data.');
    } finally {
      setIsExporting(false);
    }
  };

  const close = () => {
    setIsAsking(false);
    setPassword('');
    setError(null);
  };

  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsDeleting(true);
    setError(null);
    try {
      await deleteAccount(password);
      toast.success('Your account was deleted.');
      navigate('/', { replace: true });
    } catch (failure) {
      setError(errorMessage(failure, 'Could not delete the account.'));
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Download className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            Export Data
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-slate-600 text-sm mb-4">
            A ZIP file with your account, your addresses and every email as an .eml file. Once per hour.
          </p>
          <Button variant="outline" onClick={exportData} isLoading={isExporting}>
            Export my data
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-red-700">
            <Trash2 className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            Delete Account
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc pl-5 text-slate-600 text-sm mb-4 space-y-1">
            <li>All your addresses and emails are deleted at once. This cannot be undone.</li>
            <li>You are logged out on all devices.</li>
            <li>Your addresses stay reserved, so that nobody else can receive your emails.</li>
            <li>Backups of the server keep copies until they are removed.</li>
          </ul>
          <Button variant="danger" onClick={() => setIsAsking(true)}>
            Delete account
          </Button>
        </CardContent>
      </Card>

      <Modal isOpen={isAsking} onClose={close} keepOpen={isDeleting || !!password} title="Delete Account">
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-slate-600">Enter your password to delete your account for good.</p>
          <Input
            id="delete-password"
            type="password"
            label="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p role="alert" className="text-red-700 text-sm">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" isLoading={isDeleting}>
              Delete forever
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default AccountData;
