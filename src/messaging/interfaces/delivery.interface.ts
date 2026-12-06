export type Verdict = 'ack' | 'retry';

export interface Delivery {
  readonly body: Buffer;
  readonly exchange: string;
  readonly routingKey: string;
}

export type MessageHandler = (delivery: Delivery) => Promise<Verdict>;
