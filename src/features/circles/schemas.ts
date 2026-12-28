import { z } from "zod";

export const circleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Circle name must be at least 3 characters.")
    .max(80, "Circle name must be 80 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or fewer."),
});

export const circleIdSchema = z.string().uuid("Invalid circle.");

export const invitationSchema = z.object({
  circleId: circleIdSchema,
  expiresInHours: z.coerce.number().int().min(1).max(720),
});

export const invitationTokenSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "Invitation is invalid or expired.");

export const invitationUrlSchema = z
  .string()
  .trim()
  .url("Paste the full invitation link.");

export type CircleFieldErrors = Partial<Record<"name" | "description", string>>;

export type CircleActionState = {
  error?: string;
  fieldErrors?: CircleFieldErrors;
  invitationUrl?: string;
};
