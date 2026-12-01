import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerEmployeeRoutes } from './routes/employees.js';
import { registerLeaveRoutes } from './routes/leaves.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerTimesheetRoutes } from './routes/timesheets.js';
import { registerPayrollRoutes } from './routes/payroll.js';
import { registerAppraisalRoutes } from './routes/appraisals.js';
import { registerAccountRoutes } from './routes/accounts.js';
import { registerNotificationRoutes } from './routes/notifications.js';
import { registerResignationEscalation, registerResignationRoutes } from './routes/resignations.js';
import { registerDashboardRoutes } from './routes/dashboard.js';
import { registerAttendanceRoutes } from './routes/attendance.js';
import { pool } from './db/index.js';
import { authenticate } from './auth.js';
import { registerSalesRoutes } from './routes/sales.js';
import { registerSalesFollowUpNotificationSweep } from './sales-follow-up-notifications.js';

export function buildApp() {
  const app = Fastify({
    logger: true,
    trustProxy: false,
  });

  app.register(cookie);
  app.register(rateLimit, { global: false });
  app.addHook('preHandler', async (request, reply) => {
    const path = request.url.split('?')[0];
    if (
      path.startsWith('/api/auth/')
      || path === '/api/accounts/complete-setup'
      || path === '/api/accounts/onboarding'
      || path === '/api/accounts/access-link/status'
      || path === '/api/accounts/reset-password'
      || path === '/api/health'
    ) return;
    const user = await authenticate(request);
    if (user?.role === 'employee' && !user.onboardingComplete) {
      return reply.code(403).send({ error: 'Complete your employee onboarding before accessing the application.' });
    }
  });

  app.get('/api/health', async (request, reply) => {
    try {
      await db.execute(sql`select 1`);
      return reply.send({ status: 'ok' });
    } catch (error) {
      request.log.error({ err: error }, 'Backend readiness check failed');
      return reply.code(503).send({ status: 'unavailable' });
    }
  });

  app.register(registerAuthRoutes, { prefix: '/api/auth' });
  app.register(registerEmployeeRoutes, { prefix: '/api/employees' });
  app.register(registerLeaveRoutes, { prefix: '/api/leave-requests' });
  app.register(registerProjectRoutes, { prefix: '/api/projects' });
  app.register(registerTimesheetRoutes, { prefix: '/api/timesheets' });
  app.register(registerPayrollRoutes, { prefix: '/api/payroll' });
  app.register(registerAppraisalRoutes, { prefix: '/api/appraisals' });
  app.register(registerAccountRoutes, { prefix: '/api/accounts' });
  app.register(registerNotificationRoutes, { prefix: '/api/notifications' });
  app.register(registerResignationRoutes, { prefix: '/api/resignations' });
  app.register(registerDashboardRoutes, { prefix: '/api/dashboard' });
  app.register(registerAttendanceRoutes, { prefix: '/api/attendance' });
  app.register(registerSalesRoutes, { prefix: '/api/sales' });
  registerResignationEscalation(app);
  registerSalesFollowUpNotificationSweep(app);
  app.addHook('onClose', async () => {
    await pool.end();
  });

  return app;
}
