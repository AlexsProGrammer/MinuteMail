import i18n from '../i18n';

// The same rule as the API has for new passwords.
export const MIN_PASSWORD_LENGTH = 10;

export const passwordRule = () => i18n.t('common.passwordRule', { min: MIN_PASSWORD_LENGTH });
