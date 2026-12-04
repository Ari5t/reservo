import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

export interface FieldError {
  field: string;
  message: string;
}

/** Validates a request body against a Zod schema; 400 with field-level messages on failure. */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const errors: FieldError[] = result.error.issues.flatMap((issue) =>
      issue.code === 'unrecognized_keys'
        ? issue.keys.map((key) => ({ field: key, message: 'Unknown field' }))
        : [{ field: issue.path.join('.') || '(body)', message: issue.message }],
    );
    // Messages describe the rule broken, never echo the submitted value.
    throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors });
  }
}
