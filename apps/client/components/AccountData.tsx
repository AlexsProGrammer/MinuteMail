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
import { useTranslation } from 'react-i18next';

/** The settings to take one's data along, and to delete the account. */
const AccountData: React.FC = () => {
  const { t } = useTranslation();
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
      toast.error(limited ? t('data.exportLimit') : t('data.exportFailed'));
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
      toast.success(t('data.deleted'));
      navigate('/', { replace: true });
    } catch (failure) {
      setError(errorMessage(failure, t('data.deleteFailed')));
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Download className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('data.exportTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-fg-muted text-sm mb-4">
            {t('data.exportText')}
          </p>
          <Button variant="outline" onClick={exportData} isLoading={isExporting}>
            {t('data.export')}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-danger-fg">
            <Trash2 className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('data.deleteTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc pl-5 text-fg-muted text-sm mb-4 space-y-1">
            <li>{t('data.delete1')}</li>
            <li>{t('data.delete2')}</li>
            <li>{t('data.delete3')}</li>
            <li>{t('data.delete4')}</li>
          </ul>
          <Button variant="danger" onClick={() => setIsAsking(true)}>
            {t('data.deleteButton')}
          </Button>
        </CardContent>
      </Card>

      <Modal isOpen={isAsking} onClose={close} keepOpen={isDeleting || !!password} title={t('data.deleteTitle')}>
        <form onSubmit={confirm} className="space-y-4">
          <p className="text-fg-muted">{t('data.confirm')}</p>
          <Input
            id="delete-password"
            type="password"
            label={t('common.password')}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p role="alert" className="text-danger-fg text-sm">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" variant="danger" isLoading={isDeleting}>
              {t('data.forever')}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
};

export default AccountData;
