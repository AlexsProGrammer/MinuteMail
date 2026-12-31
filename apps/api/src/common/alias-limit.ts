import { ConfigService } from '@nestjs/config';
import { MAX_ALIASES_PER_USER_DEFAULT } from '../config/env.schema';

export const maxAliases = (config: ConfigService) =>
  Number(config.get('MAX_ALIASES_PER_USER') ?? MAX_ALIASES_PER_USER_DEFAULT);
