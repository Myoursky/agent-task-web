import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const passwordSchema = z.string().min(8).max(128);

export const registerInputSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export const loginInputSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});

export const userOutputSchema = z.strictObject({
  id: z.uuid(),
  email: z.email(),
  createdAt: z.iso.datetime(),
});

export const authResponseSchema = z.strictObject({
  data: z.strictObject({
    user: userOutputSchema,
  }),
  requestId: z.uuid(),
});

export type RegisterInput = z.output<typeof registerInputSchema>;
export type LoginInput = z.output<typeof loginInputSchema>;
export type AuthResponse = z.output<typeof authResponseSchema>;
