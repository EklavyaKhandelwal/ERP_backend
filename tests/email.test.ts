import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createTransactionalEmailService,
  smtpTransportOptions,
  type EmailMessage,
} from '../src/email.js';

test('configures Gmail SMTP with STARTTLS on port 587', () => {
  const options = smtpTransportOptions({
    host: 'smtp.gmail.com',
    port: 587,
    user: 'test@example.com',
    pass: 'test-app-password',
  });

  assert.equal(options.host, 'smtp.gmail.com');
  assert.equal(options.port, 587);
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  assert.deepEqual(options.auth, { user: 'test@example.com', pass: 'test-app-password' });
});

test('sends setup and HR password-reset emails with their existing links and content', async () => {
  const messages: EmailMessage[] = [];
  const service = createTransactionalEmailService('accounts@example.com', async message => {
    messages.push(message);
    return { accepted: [message.to], rejected: [], messageId: 'smtp-message-id' };
  });

  const setupResult = await service.sendEmployeeAccessEmail(
    'employee@example.com',
    'https://erp.example/account/setup?token=setup-token',
    'setup',
  );
  const resetResult = await service.sendEmployeeAccessEmail(
    'employee@example.com',
    'https://erp.example/account/password-reset?source=hr#token=reset-token',
    'reset',
  );

  assert.deepEqual(setupResult, { accepted: true, messageId: 'smtp-message-id' });
  assert.deepEqual(resetResult, { accepted: true, messageId: 'smtp-message-id' });
  assert.equal(messages[0].subject, 'Set up your AAVIL ERP employee account');
  assert.match(messages[0].text, /complete onboarding/);
  assert.match(messages[0].html, /setup-token/);
  assert.equal(messages[1].subject, 'Reset your AAVIL ERP password');
  assert.match(messages[1].text, /do not need to submit your onboarding details again/);
  assert.match(messages[1].html, /reset-token/);
});

test('sends self-service password resets with the existing 60-minute expiry', async () => {
  let sentMessage: EmailMessage | undefined;
  const service = createTransactionalEmailService('accounts@example.com', async message => {
    sentMessage = message;
    return { accepted: [message.to], rejected: [], messageId: 'reset-message-id' };
  });

  const result = await service.sendPasswordResetEmail(
    'employee@example.com',
    'https://erp.example/account/password-reset#token=reset-token',
  );

  assert.deepEqual(result, { accepted: true, messageId: 'reset-message-id' });
  assert.equal(sentMessage?.subject, 'Reset your AAVIL ERP password');
  assert.match(sentMessage?.text ?? '', /expires in 60 minutes/);
  assert.match(sentMessage?.html ?? '', /reset-token/);
});

test('reports rejected recipients and propagates SMTP authentication or connection errors', async () => {
  const rejectedService = createTransactionalEmailService('accounts@example.com', async () => ({
    accepted: [],
    rejected: ['employee@example.com'],
    messageId: 'rejected-message-id',
  }));
  await assert.rejects(
    rejectedService.sendPasswordResetEmail('employee@example.com', 'https://erp.example/reset'),
    /SMTP server did not accept the email recipient/,
  );

  const failingService = createTransactionalEmailService('accounts@example.com', async () => {
    throw new Error('SMTP authentication failed.');
  });
  await assert.rejects(
    failingService.sendPasswordResetEmail('employee@example.com', 'https://erp.example/reset'),
    /SMTP authentication failed/,
  );
});
