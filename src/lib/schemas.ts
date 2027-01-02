import { z } from 'zod';
import { isYmd } from './dates';

export const ymdSchema = z.string().refine(isYmd, { message: 'Invalid date' });

export const mealSchema = z.enum(['lunch', 'dinner']);

export const langSchema = z.enum(['en', 'hi', 'mr']);

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'PIN must be 6 digits');

export const loginSchema = z.object({
  id: z.coerce.number().int().min(0),
  pin: pinSchema,
});

export const changePinSchema = z.object({
  currentPin: pinSchema.optional(),
  newPin: pinSchema,
});

export const adminLoginSchema = z.object({
  password: z.string().min(1),
});

export const setMyAbsenceSchema = z.object({
  from: ymdSchema,
  to: ymdSchema,
  meals: z.array(mealSchema).min(1),
  absent: z.boolean(),
});

export const adminMarkSchema = z.object({
  rawIds: z.string().max(10000),
  date: ymdSchema,
  meals: z.array(mealSchema).min(1),
  absent: z.boolean(),
});

export const memberCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  room: z.string().trim().max(40).default(''),
  monthlyFee: z.coerce.number().int().min(0).max(100000).default(0),
  feesPaid: z.coerce.number().int().min(0).max(100000).default(0),
  feeDueDate: z.union([ymdSchema, z.literal('')]).optional(),
  phone: z.string().trim().max(20).default(''),
  email: z.string().trim().max(120).default(''),
  lastRenewalDate: z.union([ymdSchema, z.literal('')]).optional(),
  isAdmin: z.boolean().default(false),
});

export const memberUpdateSchema = z.object({
  id: z.coerce.number().int().min(0),
  name: z.string().trim().min(1).max(80),
  room: z.string().trim().max(40).default(''),
  monthlyFee: z.coerce.number().int().min(0).max(100000).default(0),
  feesPaid: z.coerce.number().int().min(0).max(100000).default(0),
  feeDueDate: z.union([ymdSchema, z.literal('')]).optional(),
  phone: z.string().trim().max(20).default(''),
  email: z.string().trim().max(120).default(''),
  lastRenewalDate: z.union([ymdSchema, z.literal('')]).optional(),
  isAdmin: z.boolean().optional(),
});

export const menuSaveSchema = z.object({
  date: ymdSchema,
  lunch: z.string().trim().max(300),
  dinner: z.string().trim().max(300),
  notify: z.boolean().default(false),
});

export const closureToggleSchema = z.object({
  date: ymdSchema,
  meal: mealSchema,
  closed: z.boolean(),
});

const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const deadlinesSchema = z
  .object({
    lunchDeadline: hhmmSchema,
    dinnerDeadline: hhmmSchema,
  })
  .refine((d) => d.lunchDeadline < d.dinnerDeadline, {
    message: 'Lunch deadline must be before dinner deadline',
  });

export const adminPasswordSchema = z.object({
  newPassword: z.string().min(6).max(100),
});

export const guestMealSchema = z.object({
  studentId: z.coerce.number().int().min(0),
  guestName: z.string().trim().min(1).max(60),
  date: ymdSchema,
  meal: mealSchema,
  count: z.coerce.number().int().min(1).max(20).default(1),
  rate: z.coerce.number().int().min(0).max(5000).default(80),
});
