export interface Binding {
  readonly exchange: string;
  readonly key: string;
  /** The event-type prefix every message on this exchange must carry. */
  readonly producer: string;
}
