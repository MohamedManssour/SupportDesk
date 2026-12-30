import { z } from 'zod';
import { categories, priorities, statuses } from '../shared/tickets.js';

// TypeScript checks our code; Zod checks actual data arriving over the network.
export const newTicketSchema = z
  .object({
    customerName: z.string().trim().min(2, 'Use at least 2 characters.').max(80),
    customerEmail: z.string().trim().email('Enter a valid email address.').max(254).toLowerCase(),
    subject: z.string().trim().min(3, 'Use at least 3 characters.').max(140),
    description: z.string().trim().min(10, 'Please add at least 10 characters.').max(4000),
    category: z.enum(categories),
    assetId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const updateTicketSchema = z
  .object({
    version: z.number().int().positive(),
    status: z.enum(statuses).optional(),
    priority: z.enum(priorities).optional(),
    assetId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.status !== undefined || value.priority !== undefined || value.assetId !== undefined,
    {
      message: 'Provide a status, priority or asset to update.',
    },
  );

export const noteSchema = z
  .object({
    body: z.string().trim().min(3, 'Use at least 3 characters.').max(4000),
  })
  .strict();

export const listQuerySchema = z
  .object({
    status: z.enum(statuses).optional(),
    search: z.string().trim().max(200).default(''),
  })
  .strict();

export const ticketIdSchema = z.string().uuid();

const worksheetText = z.string().trim().max(2000);
export const investigationSchema = z
  .object({
    symptom: worksheetText,
    impact: worksheetText,
    stepsTried: worksheetText,
    findings: worksheetText,
    resolution: worksheetText,
    verification: worksheetText,
    userUpdate: worksheetText,
    verificationStatus: z.enum(['not_tested', 'passed', 'failed']),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.verificationStatus === 'passed') {
      for (const key of ['findings', 'resolution', 'verification'] as const) {
        if (value[key].length < 10)
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `Add at least 10 characters of ${key} evidence before marking verification passed.`,
          });
      }
    }
  });
export const investigationUpdateSchema = z
  .object({
    version: z.number().int().positive(),
    investigation: investigationSchema,
  })
  .strict();
export const diagnosticReportSchema = z
  .object({
    schemaVersion: z.literal(1),
    source: z.enum(['live', 'demo-fixture']),
    collectedAt: z.string().datetime(),
    deviceAlias: z.string().trim().min(1).max(60),
    checks: z
      .array(
        z
          .object({
            id: z
              .string()
              .regex(/^[a-z0-9-]+$/)
              .max(40),
            label: z.string().trim().min(1).max(80),
            status: z.enum(['ok', 'warning', 'error', 'unavailable']),
            summary: z.string().trim().min(1).max(300),
            details: z.string().max(1500),
          })
          .strict(),
      )
      .min(1)
      .max(12),
  })
  .strict()
  .refine((value) => new Set(value.checks.map((check) => check.id)).size === value.checks.length, {
    message: 'Diagnostic check IDs must be unique.',
  });
export const diagnosticUpdateSchema = z
  .object({
    version: z.number().int().positive(),
    report: diagnosticReportSchema,
  })
  .strict();
