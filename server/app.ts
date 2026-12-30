import { getDashboard, dashboardQuerySchema } from './dashboard.js';
import {
  createAsset,
  getAsset,
  listAssets,
  updateAsset,
  exportAssets,
  assetSchema,
  assetUpdateSchema,
  assetQuerySchema,
} from './assets.js';
import express, { type ErrorRequestHandler } from 'express';
import type { PGlite } from '@electric-sql/pglite';
import { ZodError } from 'zod';
import { HttpError } from './errors.js';
import {
  addNote,
  createTicket,
  getTicket,
  listTickets,
  updateTicket,
  saveEvidence,
} from './tickets.js';
import {
  listQuerySchema,
  investigationUpdateSchema,
  diagnosticUpdateSchema,
  newTicketSchema,
  noteSchema,
  ticketIdSchema,
  updateTicketSchema,
} from './validation.js';

export function createApp(db: PGlite) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok', milestone: 3, database: 'embedded-postgresql', aiEnabled: false });
  });

  app.get('/api/dashboard', async (req, res) => {
    const query = dashboardQuerySchema.parse(req.query);
    res.json(await getDashboard(db, Number(query.days)));
  });
  app.get('/api/assets/export.csv', async (req, res) => {
    const query = assetQuerySchema.parse(req.query);
    res.setHeader('Content-Disposition', 'attachment; filename="supportdesk-assets.csv"');
    res.type('text/csv').send(await exportAssets(db, query));
  });
  app.get('/api/assets', async (req, res) =>
    res.json(await listAssets(db, assetQuerySchema.parse(req.query))),
  );
  app.post('/api/assets', async (req, res) => {
    const detail = await createAsset(db, assetSchema.parse(req.body));
    res.status(201).location(`/api/assets/${detail.asset.id}`).json(detail);
  });
  app.get('/api/assets/:id', async (req, res) =>
    res.json(await getAsset(db, ticketIdSchema.parse(req.params.id))),
  );
  app.put('/api/assets/:id', async (req, res) => {
    const id = ticketIdSchema.parse(req.params.id);
    const input = assetUpdateSchema.parse(req.body);
    res.json(await updateAsset(db, id, input.version, input.asset));
  });

  app.get('/api/tickets', async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    res.json(await listTickets(db, query.status, query.search));
  });

  app.post('/api/tickets', async (req, res) => {
    const input = newTicketSchema.parse(req.body);
    const detail = await createTicket(db, input);
    res.status(201).location(`/api/tickets/${detail.ticket.id}`).json(detail);
  });

  app.get('/api/tickets/:id', async (req, res) => {
    res.json(await getTicket(db, ticketIdSchema.parse(req.params.id)));
  });

  app.patch('/api/tickets/:id', async (req, res) => {
    const id = ticketIdSchema.parse(req.params.id);
    res.json(await updateTicket(db, id, updateTicketSchema.parse(req.body)));
  });

  app.post('/api/tickets/:id/notes', async (req, res) => {
    const id = ticketIdSchema.parse(req.params.id);
    res.status(201).json(await addNote(db, id, noteSchema.parse(req.body).body));
  });

  app.put('/api/tickets/:id/investigation', async (req, res) => {
    const id = ticketIdSchema.parse(req.params.id);
    const input = investigationUpdateSchema.parse(req.body);
    res.json(
      await saveEvidence(db, id, input.version, {
        kind: 'investigation',
        value: input.investigation,
      }),
    );
  });
  app.put('/api/tickets/:id/diagnostics', async (req, res) => {
    const id = ticketIdSchema.parse(req.params.id);
    const input = diagnosticUpdateSchema.parse(req.body);
    res.json(
      await saveEvidence(db, id, input.version, { kind: 'diagnostic', value: input.report }),
    );
  });

  app.use('/api', (_req, res) => {
    res
      .status(404)
      .json({ error: { code: 'NOT_FOUND', message: 'This API route does not exist.' } });
  });

  const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please check the submitted fields.',
          fields: error.flatten().fieldErrors,
        },
      });
    } else if (error instanceof HttpError) {
      res.status(error.status).json({ error: { code: error.code, message: error.message } });
    } else if (error?.type === 'entity.parse.failed') {
      res
        .status(400)
        .json({ error: { code: 'INVALID_JSON', message: 'The request body must be valid JSON.' } });
    } else if (error?.type === 'entity.too.large') {
      res
        .status(413)
        .json({ error: { code: 'BODY_TOO_LARGE', message: 'This request is too large.' } });
    } else {
      console.error('Unexpected API error:', error);
      res.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
      });
    }
  };
  app.use(handleError);
  return app;
}
