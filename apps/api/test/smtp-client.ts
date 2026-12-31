import * as net from 'net';

/** A sender that shows every answer as it is, and sends exactly what it is told to. */
export async function connectSmtp() {
  const socket = net.connect(Number(process.env.SMTP_PORT), '127.0.0.1');
  const replies: string[] = [];
  const waiting: ((reply: string) => void)[] = [];
  let buffered = '';

  const deliver = (reply: string) => (waiting.length ? waiting.shift()(reply) : replies.push(reply));
  socket.on('data', (data) => {
    buffered += data.toString();
    let end: number;
    while ((end = buffered.indexOf('\r\n')) >= 0) {
      const line = buffered.slice(0, end);
      buffered = buffered.slice(end + 2);
      // "250-..." is followed by more lines of the same answer.
      if (line[3] !== '-') deliver(line);
    }
  });
  socket.on('error', () => undefined);
  socket.on('close', () => waiting.splice(0).forEach((resolve) => resolve('closed')));

  const next = () =>
    new Promise<string>((resolve) => {
      if (replies.length) return resolve(replies.shift());
      if (socket.destroyed) return resolve('closed');
      waiting.push(resolve);
    });
  const command = (line: string) => {
    socket.write(`${line}\r\n`);
    return next();
  };
  /** Waits until the data is on its way, so that large emails do not pile up here. */
  const write = (data: string | Buffer) =>
    new Promise<void>((resolve) => {
      if (!socket.writable) return resolve();
      socket.write(data, () => resolve());
    });

  return {
    greeting: await next(),
    next,
    command,
    write,
    /** MAIL and RCPT; resolves with the answer to each recipient. */
    async envelope(recipients: string[]) {
      await command('EHLO sender.example.org');
      await command('MAIL FROM:<sender@example.org>');
      const answers: string[] = [];
      for (const recipient of recipients) answers.push(await command(`RCPT TO:<${recipient}>`));
      return answers;
    },
    /** DATA with a message that uses CRLF and has no line starting with a dot. */
    async data(message: string) {
      await command('DATA');
      await write(message);
      return command('.');
    },
    close: () => socket.destroy(),
  };
}
