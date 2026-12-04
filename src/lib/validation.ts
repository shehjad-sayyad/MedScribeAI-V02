import { z } from "zod";

export const inquirySchema = z.object({
  kind: z.enum(["contact", "demo"]),
  name: z.string().trim().min(2).max(100),
  email: z.email().trim().max(254),
  message: z.string().trim().min(10).max(2000),
});

export const credentialsSchema = z.object({
  email: z.email().trim().max(254),
  password: z
    .string()
    .min(12)
    .max(72)
    .refine((value) => new TextEncoder().encode(value).length <= 72),
});
