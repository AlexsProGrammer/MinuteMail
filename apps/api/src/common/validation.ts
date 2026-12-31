import { BadRequestException, ValidationError } from '@nestjs/common';

/** Which field broke which rule, such as { field: 'password', rule: 'minLength' }. */
export interface FieldError {
  field: string;
  rule: string;
}

const flatten = (errors: ValidationError[], prefix = ''): FieldError[] =>
  errors.flatMap(({ property, constraints, children }) => [
    ...Object.keys(constraints ?? {}).map((rule) => ({ field: prefix + property, rule })),
    ...flatten(children ?? [], `${prefix}${property}.`),
  ]);

export const validationError = (errors: ValidationError[]) =>
  new BadRequestException({ code: 'validation', errors: flatten(errors) });
