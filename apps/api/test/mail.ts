import { AddressInfo } from 'net';
import { simpleParser } from 'mailparser';
import { SMTPServer } from 'smtp-server';

export interface CaughtMail {
  to: string;
  subject: string;
  html: string;
}

/**
 * Plays the outgoing mail server, and points the app at it. Call before createApp().
 */
export async function catchMail() {
  const mails: CaughtMail[] = [];
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData: (stream, session, done) => {
      simpleParser(stream).then((parsed) => {
        for (const { address } of session.envelope.rcptTo) {
          mails.push({ to: address, subject: parsed.subject, html: String(parsed.html) });
        }
        done();
      }, done);
    },
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_MAIL_PORT = String((server.server.address() as AddressInfo).port);

  const to = (address: string) => mails.filter((mail) => mail.to === address);

  return {
    to,
    /** The token of the newest link sent to the address, once there are `count` emails. */
    async token(address: string, count = 1): Promise<string> {
      for (let i = 0; i < 100 && to(address).length < count; i++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const mail = to(address)[count - 1];
      if (!mail) throw new Error(`No email ${count} for ${address}`);
      return mail.html.match(/(?:token|invite)=([a-f0-9]{64})/)[1];
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
