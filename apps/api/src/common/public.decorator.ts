import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Marks a route that works without a login. Every other route needs a session. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
