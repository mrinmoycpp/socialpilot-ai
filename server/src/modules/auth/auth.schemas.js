import { z } from "zod";

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please provide a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long.")
    .max(128, "Password cannot exceed 128 characters."),
  fullName: z.string().trim().min(1, "Full name is required.").max(150),
  workspaceName: z.string().trim().min(1).max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required.").max(128),
});
