import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';
import { loginDto, refreshDto, registerDto } from '@reservo/contracts';
import { ZodValidationPipe, type FieldError } from './zod-validation.pipe.js';

const fieldErrors = (schema: z.ZodType, body: unknown): FieldError[] => {
  try {
    new ZodValidationPipe(schema).transform(body);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return ((error as BadRequestException).getResponse() as { errors: FieldError[] }).errors;
  }
  throw new Error('expected validation to fail');
};

const valid = { email: 'ann@example.com', password: 'correct-horse' };

test('a valid registration passes and trims the email', () => {
  const body = new ZodValidationPipe(registerDto).transform({
    ...valid,
    email: ' ann@example.com ',
  });
  expect(body.email).toBe('ann@example.com');
});

test('short password is rejected and names the field', () => {
  expect(fieldErrors(registerDto, { ...valid, password: 'short1' })).toEqual([
    expect.objectContaining({ field: 'password' }),
  ]);
});

test('password longer than 128 characters is rejected', () => {
  expect(fieldErrors(registerDto, { ...valid, password: 'x'.repeat(129) })[0]?.field).toBe(
    'password',
  );
});

test('invalid email is rejected and names the field', () => {
  expect(fieldErrors(registerDto, { ...valid, email: 'not-an-email' })[0]?.field).toBe('email');
});

test('a role at sign-up is an unknown field', () => {
  expect(fieldErrors(registerDto, { ...valid, role: 'operator' })).toEqual([
    { field: 'role', message: 'Unknown field' },
  ]);
});

test('errors never echo the submitted value', () => {
  const errors = fieldErrors(registerDto, { email: 'secret-value', password: 'tiny' });
  expect(JSON.stringify(errors)).not.toMatch(/secret-value|tiny/);
});

test('login and refresh bodies are validated too', () => {
  expect(fieldErrors(loginDto, { email: 'ann@example.com' })[0]?.field).toBe('password');
  expect(fieldErrors(refreshDto, {})[0]?.field).toBe('refreshToken');
});
