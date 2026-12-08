import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

import { countCodePoints } from '../utils/code-points';

/**
 * `@MaxLength` counts UTF-16 code units, so 140 emoji (140 code points, 280
 * units) would be rejected even though the character fits both the product
 * contract and `VARCHAR(140)`. This validator applies the same limit in Unicode
 * code points and reports the caller's message unchanged.
 *
 * It only validates: the value is never normalized, trimmed or truncated, and
 * non-string values fail exactly as they do under `@MaxLength` (the companion
 * `@IsString` stays responsible for the type message).
 */
export function MaxCodePoints(
  max: number,
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return (target: object, propertyName: string | symbol): void => {
    registerDecorator({
      name: 'maxCodePoints',
      target: target.constructor,
      propertyName: propertyName as string,
      constraints: [max],
      options: validationOptions,
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          if (typeof value !== 'string') return false;
          return countCodePoints(value) <= (args.constraints[0] as number);
        },
      },
    });
  };
}
